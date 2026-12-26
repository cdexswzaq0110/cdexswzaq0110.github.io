/* A small machine learning system that really trains in the page.

   Six stages in a loop: data, features, train, evaluate, serve, monitor. The
   model is logistic regression on TF-IDF words, fitted by stochastic gradient
   descent on bags of words from the Large Movie Review Dataset. Every number
   on screen is computed here, from the settings the visitor has chosen. */
(function (scope) {
  "use strict";

  /* ---------------------------------------------------------------
     The maths — no page access, so the tests can run it in Node
     --------------------------------------------------------------- */

  /* Words 0–1999 are the vocabulary, most common first. The same words typed
     without vowels ("great" → "grt") get their own ids, starting at WORDS. */
  const WORDS = 2000;
  const EPOCHS = 30;
  const GUESS = Math.log(2);

  /* The stop words the project removes, so the page can say why a word is skipped. */
  const SKIPPED = new Set((
    "i me my myself we our ours ourselves you your yours yourself yourselves he him his himself she her hers herself it its itself they them their theirs themselves what which who whom this that these those am is are was were be been being have has had having do does did doing a an the and but if or because as until while of at by for with about against between into through during before after above below to from up down in out on off over under again further then once here there when where why how all any both each few more most other some such no nor not only own same so than too very s t can will just don should now d ll m o re ve y ain aren couldn didn doesn hadn hasn haven isn ma mightn mustn needn shan shouldn wasn weren won wouldn"
  ).split(" "));

  function generator(seed) {
    let state = seed >>> 0;

    return () => {
      state = (state + 0x6d2b79f5) | 0;
      let value = Math.imul(state ^ (state >>> 15), 1 | state);

      value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;

      return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
  }

  function bytes(text) {
    if (typeof scope.atob !== "function") return new Uint8Array(scope.Buffer.from(text, "base64"));

    const raw = scope.atob(text);
    const out = new Uint8Array(raw.length);

    for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);

    return out;
  }

  /* Each review is stored as gaps between sorted word ids, one or two bytes
     per word, with its label in the lowest bit of the word count. */
  function unpackSet(text) {
    const raw = bytes(text);
    const ids = new Uint16Array(raw.length);
    const start = [0];
    const labels = [];
    let at = 0;
    let used = 0;

    const next = () => {
      let value = 0;
      let shift = 0;
      let byte;

      do {
        byte = raw[at];
        at += 1;
        value |= (byte & 127) << shift;
        shift += 7;
      } while (byte & 128);

      return value;
    };

    while (at < raw.length) {
      const head = next();
      let last = -1;

      for (let left = head >> 1; left > 0; left -= 1) {
        last += next() + 1;
        ids[used] = last;
        used += 1;
      }

      start.push(used);
      labels.push(head & 1);
    }

    return {
      size: labels.length,
      labels: Uint8Array.from(labels),
      start: Uint32Array.from(start),
      ids: ids.slice(0, used),
    };
  }

  const dropVowels = (word) => word[0] + word.slice(1).replace(/[aeiou]/g, "");

  function unpack(file) {
    const words = file.words.split(" ");
    const index = new Map(words.map((word, id) => [word, id]));
    const shortIndex = new Map();
    const shortOf = new Uint16Array(WORDS);

    words.forEach((word, id) => {
      const form = dropVowels(word);

      if (index.has(form)) {
        shortOf[id] = index.get(form);
        return;
      }

      /* Different words can share a short form; the most common one names it. */
      if (!shortIndex.has(form)) shortIndex.set(form, WORDS + id);
      shortOf[id] = shortIndex.get(form);
    });

    return {
      words,
      index,
      shortIndex,
      shortOf,
      train: unpackSet(file.train),
      val: unpackSet(file.val),
      test: unpackSet(file.test),
    };
  }

  /* The same reviews with a share of their words typed without vowels. With
     every = 2 only half the reviews change, which is what training data looks
     like after new reviews have been added to the old ones. */
  function retype(data, set, share, every = 1) {
    if (!share) return set;

    const ids = new Uint16Array(set.ids.length);
    const start = new Uint32Array(set.size + 1);
    let used = 0;

    for (let row = 0; row < set.size; row += 1) {
      const from = used;

      for (let k = set.start[row]; k < set.start[row + 1]; k += 1) {
        const id = set.ids[k];
        const mixed = Math.imul(row + 1, 0x9e3779b1) ^ Math.imul(id + 1, 0x85ebca6b);
        const chance = (Math.imul(mixed ^ (mixed >>> 15), 0x2c1b3c6d) >>> 0) / 4294967296;
        const typed = row % every === 0 && chance < share ? data.shortOf[id] : id;

        if (ids.subarray(from, used).includes(typed)) continue;

        ids[used] = typed;
        used += 1;
      }

      start[row + 1] = used;
    }

    return { size: set.size, labels: set.labels, start, ids: ids.slice(0, used) };
  }

  const sigmoid = (z) => 1 / (1 + Math.exp(-z));

  /* TF-IDF with each review scaled to length one. A word the model never saw
     in training has no idf and is skipped, exactly as at serving time. */
  function vectorise(set, idf, size = set.size) {
    const start = new Uint32Array(size + 1);
    const ids = new Uint16Array(set.start[size]);
    const values = new Float32Array(set.start[size]);
    let used = 0;

    for (let row = 0; row < size; row += 1) {
      const from = used;
      let sum = 0;

      for (let k = set.start[row]; k < set.start[row + 1]; k += 1) {
        const weight = idf[set.ids[k]];

        if (!weight) continue;

        ids[used] = set.ids[k];
        values[used] = weight;
        sum += weight * weight;
        used += 1;
      }

      const norm = Math.sqrt(sum) || 1;

      for (let k = from; k < used; k += 1) values[k] /= norm;
      start[row + 1] = used;
    }

    return { size, start, ids, values };
  }

  function logit(x, row, w, bias) {
    let z = bias;

    for (let k = x.start[row]; k < x.start[row + 1]; k += 1) z += w[x.ids[k]] * x.values[k];

    return z;
  }

  function meanLoss(x, labels, w, bias) {
    let sum = 0;

    for (let row = 0; row < x.size; row += 1) {
      const z = labels[row] ? logit(x, row, w, bias) : -logit(x, row, w, bias);

      sum += z > -30 ? Math.log1p(Math.exp(-z)) : -z;
    }

    return sum / x.size;
  }

  /* settings: reviews, noise, vocab, l2, learned (how much of the new typing
     style the training data contains; 0 until the visitor retrains). */
  function fit(data, settings) {
    const { reviews, noise, vocab, l2, learned = 0 } = settings;
    const train = retype(data, data.train, learned, 2);
    const val = retype(data, data.val, learned, 2);
    const labels = train.labels.slice(0, reviews);
    const wrong = new Uint8Array(reviews);
    const order = Uint32Array.from({ length: reviews }, (_, i) => i);
    const shuffle = (list, random) => {
      for (let i = list.length - 1; i > 0; i -= 1) {
        const j = Math.floor(random() * (i + 1));
        const held = list[i];

        list[i] = list[j];
        list[j] = held;
      }
    };

    /* The same reviews go wrong first whatever the share, so moving the
       slider adds mistakes instead of drawing new ones. */
    const suspects = order.slice();
    shuffle(suspects, generator(5));
    suspects.subarray(0, Math.round(reviews * noise)).forEach((row) => {
      wrong[row] = 1;
      labels[row] = 1 - labels[row];
    });

    const seen = new Uint32Array(WORDS * 2);
    for (let k = 0; k < train.start[reviews]; k += 1) seen[train.ids[k]] += 1;

    const idf = new Float64Array(WORDS * 2);
    let known = 0;
    for (let id = 0; id < idf.length; id += 1) {
      if (!seen[id] || id % WORDS >= vocab) continue;
      idf[id] = Math.log((1 + reviews) / (1 + seen[id])) + 1;
      known += 1;
    }

    const x = vectorise(train, idf, reviews);
    const xVal = vectorise(val, idf);
    const w = new Float64Array(WORDS * 2);
    /* Epoch 0: with every weight at zero the model can only guess. */
    const history = [[GUESS, GUESS]];
    const random = generator(11);
    let bias = 0;
    /* Shrinking every weight on every step would be slow, so L2 lives in one
       shared scale that is folded back in at the end of each epoch. */
    let scale = 1;

    for (let epoch = 0; epoch < EPOCHS; epoch += 1) {
      const rate = 1 / (1 + 0.08 * epoch);

      shuffle(order, random);

      for (let step = 0; step < reviews; step += 1) {
        const row = order[step];
        const slope = sigmoid(logit(x, row, w, 0) * scale + bias) - labels[row];

        scale *= 1 - rate * l2;

        const move = (rate * slope) / scale;

        for (let k = x.start[row]; k < x.start[row + 1]; k += 1) w[x.ids[k]] -= move * x.values[k];
        bias -= rate * 0.1 * slope;
      }

      for (let id = 0; id < w.length; id += 1) w[id] *= scale;
      scale = 1;
      history.push([meanLoss(x, labels, w, bias), meanLoss(xVal, val.labels, w, bias)]);
    }

    const model = { w, bias, idf, known, history, wrong, labels };

    model.trainAccuracy = accuracy(predictAll(model, train, reviews), labels);

    return model;
  }

  function predictAll(model, set, size = set.size) {
    const x = vectorise(set, model.idf, size);

    return Float32Array.from({ length: size }, (_, row) => sigmoid(logit(x, row, model.w, model.bias)));
  }

  function accuracy(scores, labels, cut = 0.5) {
    let right = 0;

    for (let i = 0; i < scores.length; i += 1) right += (scores[i] >= cut ? 1 : 0) === labels[i] ? 1 : 0;

    return right / scores.length;
  }

  /* Counts behind precision and recall: [truly positive, truly negative]. */
  function confusion(scores, labels, cut) {
    const counts = { hit: 0, miss: 0, alarm: 0, pass: 0 };

    scores.forEach((score, i) => {
      if (labels[i]) counts[score >= cut ? "hit" : "miss"] += 1;
      else counts[score >= cut ? "alarm" : "pass"] += 1;
    });

    return counts;
  }

  /* One sentence, word by word: what the model sees and what each word adds. */
  function read(data, model, text) {
    const list = (text.replace(/<[^>]*>/g, " ").match(/[A-Za-z0-9]+(?:['’][A-Za-z]+)*/g) || []).map((shown) => {
      const parts = shown.toLowerCase().split(/['’]/).filter((part) => part.length > 1 && !SKIPPED.has(part));
      const id = parts.map((part) => data.index.get(part) ?? data.shortIndex.get(part)).find((value) => value !== undefined);

      if (!parts.length) return { shown, state: "skipped" };
      if (id === undefined || !model.idf[id]) return { shown, state: "unknown" };

      return { shown, state: "known", id, value: model.idf[id] };
    });
    const once = new Map();

    list.forEach((word) => { if (word.state === "known") once.set(word.id, word.value); });

    const norm = Math.sqrt([...once.values()].reduce((sum, value) => sum + value * value, 0)) || 1;
    let z = model.bias;

    once.forEach((value, id) => { z += (model.w[id] * value) / norm; });
    list.forEach((word) => {
      if (word.state !== "known") return;
      word.value /= norm;
      word.push = model.w[word.id] * word.value;
    });

    return { words: list, known: once.size, score: sigmoid(z) };
  }

  function strongest(data, model, sign, count) {
    return Array.from(model.w.keys())
      .filter((id) => model.w[id] * sign > 0)
      .sort((a, b) => (model.w[b] - model.w[a]) * sign)
      .slice(0, count)
      .map((id) => (id < WORDS ? data.words[id] : dropVowels(data.words[id - WORDS])));
  }

  const core = { WORDS, EPOCHS, GUESS, unpack, retype, dropVowels, fit, predictAll, accuracy, confusion, read, strongest, generator };

  if (typeof module === "object" && module.exports) {
    module.exports = core;
    return;
  }

  /* ---------------------------------------------------------------
     The page
     --------------------------------------------------------------- */

  const host = document.querySelector("[data-system]");

  if (!host) return;

  const page = document.documentElement;
  const moving = page.classList.contains("motion-ready");
  const part = (name) => host.querySelector(`[data-sys="${name}"]`);
  const zh = () => page.classList.contains("lang-zh");
  const t = (en, zhText) => (zh() ? zhText : en);
  const percent = (value) => `${Math.round(value * 100)}%`;
  const count = (value) => value.toLocaleString("en-US");

  const STAGES = ["data", "features", "train", "evaluate", "serve", "monitor"];
  const STEPS = {
    reviews: [50, 100, 250, 500, 1000, 2000],
    vocab: [50, 100, 250, 500, 1000, 2000],
    l2: [0, 0.00001, 0.0001, 0.0003, 0.001, 0.003, 0.01],
  };
  const HEALTHY = { reviews: 2000, noise: 0, vocab: 2000, l2: 0.0003, cut: 0.5, drift: 0, learned: 0 };
  const CASES = {
    healthy: { from: "data" },
    few: { from: "data", reviews: 100 },
    noisy: { from: "data", noise: 0.3 },
    narrow: { from: "features", vocab: 50 },
    loose: { from: "train", l2: 0 },
    strict: { from: "evaluate", cut: 0.8 },
    drift: { from: "monitor", drift: 1 },
  };
  const SAMPLES = {
    good: "A beautiful film with a great cast. The script is a little slow, but I loved it.",
    bad: "Two hours of my life I will never get back. Boring and badly acted.",
    plain: "Not bad at all",
    short: "grt flm, lvd th cst",
  };
  const BINS = 20;
  const BATCH = 100;
  const BATCHES = 36;
  /* New batches keep coming for this long after a change, then the chart rests. */
  const RUN = 30;

  const text = part("text");
  const cards = new Map([...host.querySelectorAll("[data-stage]")].map((card) => [card.dataset.stage, card]));
  const flows = [...cards.values()].map((card) => card.querySelector(".sys-flow"));
  const state = { ...HEALTHY };
  const result = {};
  const POINTS = EPOCHS + 1;
  /* What is on screen now; it eases towards the result after every change. */
  const view = { lit: 0, bars: new Float32Array(BINS * 2), curves: new Float32Array(POINTS * 2).fill(GUESS) };
  let data = null;
  let loading = null;
  let started = false;
  let active = "healthy";
  let batches = [];
  let drawn = 0;
  let left = RUN;
  let near = false;

  /* ---- Work out everything downstream of one change ---- */

  function compute(from) {
    const stage = STAGES.indexOf(from);

    if (stage <= 2) {
      const began = performance.now();

      result.model = fit(data, state);
      result.took = performance.now() - began;
      result.tests = retype(data, data.test, state.learned, 2);
      result.scores = predictAll(result.model, result.tests);
      result.good = strongest(data, result.model, 1, 5);
      result.poor = strongest(data, result.model, -1, 5);
    }

    const { labels } = data.test;

    result.accuracy = accuracy(result.scores, labels, state.cut);
    result.counts = confusion(result.scores, labels, state.cut);
    result.live = predictAll(result.model, retype(data, data.test, state.drift));
    result.liveAccuracy = accuracy(result.live, labels, state.cut);
    result.reply = read(data, result.model, text.value);
    /* Two standard errors around the test score: where nineteen batches in
       twenty land while new reviews still look like the test reviews. */
    result.slack = 2 * Math.sqrt((result.accuracy * (1 - result.accuracy)) / BATCH);

    result.bars = new Float32Array(BINS * 2);
    result.scores.forEach((score, i) => {
      result.bars[Math.min(Math.floor(score * BINS), BINS - 1) + (labels[i] ? 0 : BINS)] += 1;
    });
    result.curves = Float32Array.from({ length: POINTS * 2 }, (_, i) =>
      result.model.history[i % POINTS][i < POINTS ? 0 : 1]);

    left = RUN;
    if (!moving) {
      batches = [];
      for (let i = 0; i < BATCHES; i += 1) addBatch();
    }
  }

  /* One hundred new reviews arrive and are scored. */
  function addBatch() {
    const random = generator(977 + drawn * 31);
    let right = 0;

    drawn += 1;
    for (let i = 0; i < BATCH; i += 1) {
      const row = Math.floor(random() * data.test.size);

      right += (result.live[row] >= state.cut ? 1 : 0) === data.test.labels[row] ? 1 : 0;
    }

    batches.push({
      value: right / BATCH,
      low: result.accuracy - result.slack,
      high: Math.min(result.accuracy + result.slack, 1),
      released: result.released === true,
    });
    result.released = false;
    batches = batches.slice(-BATCHES);
  }

  const alarmed = () => batches.length > 2 && batches.slice(-3).every((batch) => batch.value < batch.low);

  /* ---- Say what just happened, with the numbers that show it ---- */

  function story() {
    const { reviews, noise, vocab, l2, cut, drift, learned } = state;
    const { accuracy: score, liveAccuracy: live, model, counts } = result;
    const precision = counts.hit / Math.max(counts.hit + counts.alarm, 1);
    const recall = counts.hit / (counts.hit + counts.miss);

    if (drift && learned) {
      return t(
        `Retrained with the new reviews added. Live accuracy is back to ${percent(live)}, and the model now knows words like “grt” and “lvd”.`,
        `加入新影評重新訓練後，上線準確率回到 ${percent(live)}，模型也認得 grt、lvd 這些字了。`,
      );
    }
    if (drift) {
      return t(
        `People start typing “great film” as “grt flm”. The test score still says ${percent(score)}, but live accuracy is down to ${percent(live)}. Press Retrain in step 06.`,
        `大家開始把 great film 打成 grt flm。測試成績還是 ${percent(score)}，實際上線的準確率卻只剩 ${percent(live)}。到第 06 站按「重新訓練」。`,
      );
    }
    if (cut >= 0.65) {
      return t(
        `At a threshold of ${cut.toFixed(2)}, the model says “positive” only when it is sure. It is right ${percent(precision)} of the time, but it finds only ${percent(recall)} of the positive reviews.`,
        `門檻調到 ${cut.toFixed(2)}，模型很有把握才說是正面。它說正面時有 ${percent(precision)} 是對的，但只找到 ${percent(recall)} 的正面影評。`,
      );
    }
    if (cut <= 0.35) {
      return t(
        `At a threshold of ${cut.toFixed(2)}, most reviews count as positive. It finds ${percent(recall)} of the positive reviews, but only ${percent(precision)} of what it calls positive really is.`,
        `門檻降到 ${cut.toFixed(2)}，大部分影評都算正面。它找到 ${percent(recall)} 的正面影評，但說是正面的只有 ${percent(precision)} 真的是。`,
      );
    }
    if (reviews <= 250) {
      return t(
        `With only ${reviews} reviews, the model memorises them. It gets ${percent(model.trainAccuracy)} right on the reviews it trained on and ${percent(score)} on new ones.`,
        `只有 ${reviews} 則影評，模型乾脆背下來。訓練過的答對 ${percent(model.trainAccuracy)}，沒看過的只有 ${percent(score)}。`,
      );
    }
    if (noise >= 0.1) {
      return t(
        `${percent(noise)} of the training labels are wrong, and the model learns from the mistakes too. It gets ${percent(score)} of new reviews right.`,
        `訓練資料有 ${percent(noise)} 標錯，模型連錯的也學進去。沒看過的影評只答對 ${percent(score)}。`,
      );
    }
    if (vocab <= 100) {
      return t(
        `The model knows only ${vocab} words, so most of a review is invisible to it. It gets ${percent(score)} of new reviews right.`,
        `模型只認得 ${vocab} 個字，一則影評大部分都看不到。沒看過的影評只答對 ${percent(score)}。`,
      );
    }
    if (l2 <= 0.00001) {
      return t(
        `Without regularisation, the model fits its training reviews perfectly (${percent(model.trainAccuracy)}) while the loss on new reviews starts to climb. That is overfitting.`,
        `不做正則化，訓練過的影評答對 ${percent(model.trainAccuracy)}，但沒看過的影評損失開始往上升，這就是過擬合。`,
      );
    }
    if (l2 >= 0.003) {
      return t(
        `Strong regularisation keeps every weight close to zero, so the model misses signals it should learn. It gets ${percent(score)} of new reviews right.`,
        `正則化太強，權重都被壓到接近 0，該學的也沒學到。沒看過的影評只答對 ${percent(score)}。`,
      );
    }

    return t(
      `Trained on ${count(reviews)} reviews in ${Math.max(Math.round(result.took), 1)} ms. It gets ${count(Math.round(score * data.test.size))} of ${count(data.test.size)} new reviews right.`,
      `用 ${count(reviews)} 則影評訓練，花了 ${Math.max(Math.round(result.took), 1)} 毫秒。${count(data.test.size)} 則沒看過的影評答對 ${count(Math.round(score * data.test.size))} 則。`,
    );
  }

  let announce;

  function writeText() {
    const { model, counts, reply } = result;
    const line = story();
    const { reviews, noise, vocab, l2, cut, drift, learned } = state;
    const set = (name, value) => { part(name).textContent = value; };

    set("story", line);
    window.clearTimeout(announce);
    announce = window.setTimeout(() => set("announce", line), 700);

    set("reviews", count(reviews));
    set("known", count(model.known));
    set("train-score", percent(model.trainAccuracy));
    set("test-score", percent(result.accuracy));
    /* The same 0–1 score the threshold cuts, so both cards tell one story. */
    set("reply-score", reply.score.toFixed(2));
    set("reply-word", !reply.known
      ? t("just a guess", "只是亂猜")
      : reply.score >= state.cut ? t("says positive", "判為正面") : t("says negative", "判為負面"));
    set("good", result.good.join(", "));
    set("poor", result.poor.join(", "));
    set("precision", percent(counts.hit / Math.max(counts.hit + counts.alarm, 1)));
    set("recall", percent(counts.hit / (counts.hit + counts.miss)));
    set("mistakes", String(counts.miss + counts.alarm));

    const shown = {
      reviews: count(reviews),
      noise: percent(noise),
      vocab: t(`${count(vocab)} words`, `${count(vocab)} 個字`),
      l2: l2 ? String(l2) : t("off", "關閉"),
      cut: cut.toFixed(2),
      drift: percent(drift),
    };

    host.querySelectorAll("[data-sys-set]").forEach((input) => {
      const name = input.dataset.sysSet;
      const at = STEPS[name] ? STEPS[name].indexOf(state[name]) : Math.round(state[name] * 100);

      input.value = String(at);
      input.style.setProperty("--fill", ((at - Number(input.min)) / (Number(input.max) - Number(input.min))).toFixed(3));
      input.setAttribute("aria-valuetext", shown[name]);
      input.closest(".sys-range").querySelector("b").textContent = shown[name];
    });

    const waiting = drift > 0 && learned !== drift;

    part("retrain").disabled = !waiting;
    part("retrain").classList.toggle("is-wanted", waiting);
    part("new-typing").hidden = !learned;

    host.querySelectorAll("[data-case]").forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.case === active));
    });
    cards.forEach((card, stage) => {
      card.classList.toggle("is-chosen", Boolean(active) && active !== "healthy" && CASES[active].from === stage);
    });

    writeWords();
  }

  /* Bars get shorter as the sentence wraps onto more lines. A sentence too
     long even for the shortest bars ends in an ellipsis. */
  function fitWords(list) {
    const items = [...list.children];

    if (!items.length) return;

    const gap = 6.4;
    const room = list.clientHeight;
    const line = items[0].lastChild.offsetHeight;
    const rows = [...new Set(items.map((item) => item.offsetTop))];
    const most = Math.max(1, Math.floor((room + gap) / (line + 12 + gap)));
    const used = Math.min(rows.length, most);

    if (rows.length > most) {
      const kept = items.filter((item) => item.offsetTop < rows[most]);

      items.slice(kept.length).forEach((item) => item.remove());
      kept.at(-1).lastChild.textContent = "…";
      kept.at(-1).style.setProperty("--value", 0);
    }

    list.style.setProperty("--rise", `${Math.min(Math.max((room - (used - 1) * gap) / used - line, 12), 104).toFixed(1)}px`);
  }

  /* The visitor's sentence goes in as text nodes only, never as markup. */
  function writeWords() {
    const { words, known, score } = result.reply;
    const list = part("words");
    const pushes = part("pushes");
    const seen = new Set();
    const top = words
      .filter((word) => word.state === "known" && !seen.has(word.id) && seen.add(word.id))
      .sort((a, b) => Math.abs(b.push) - Math.abs(a.push))
      .slice(0, 5);
    const widest = Math.max(...top.map((word) => Math.abs(word.push)), 0.5);

    list.replaceChildren(...words.slice(0, 40).map((word) => {
      const item = document.createElement("li");
      const name = document.createElement("span");
      const bar = document.createElement("i");

      item.dataset.state = word.state;
      item.style.setProperty("--value", (word.value || 0).toFixed(3));
      name.textContent = word.shown;
      item.title = word.state === "known"
        ? `TF-IDF ${word.value.toFixed(2)}`
        : word.state === "skipped" ? t("skipped: too common to help", "略過：太常見，沒有幫助") : t("not in the vocabulary", "不在字彙裡");
      item.append(bar, name);

      return item;
    }));

    fitWords(list);

    pushes.replaceChildren(...top.map((word) => {
      const item = document.createElement("li");
      const name = document.createElement("span");
      const track = document.createElement("i");
      const value = document.createElement("b");

      item.dataset.side = word.push >= 0 ? "good" : "poor";
      item.style.setProperty("--push", (Math.abs(word.push) / widest).toFixed(3));
      name.textContent = word.shown.toLowerCase();
      value.textContent = `${word.push >= 0 ? "+" : "−"}${Math.abs(word.push).toFixed(2)}`;
      item.append(name, track, value);

      return item;
    }));

    /* A bag of words loses "not": say so when the visitor's sentence shows it. */
    const denial = words.findIndex((word) => word.state === "skipped" && /^(not|no|nor|\w+n['’]t)$/i.test(word.shown));
    const denied = denial < 0 ? null : words.slice(denial + 1, denial + 4).find((word) => word.state === "known");
    const aside = part("aside");

    aside.hidden = known > 0 && !denied;
    aside.textContent = !known
      ? t("The model knows none of these words, so it can only guess.", "這些字模型一個都不認得，只能亂猜。")
      : denied
        ? t(`It skips “${words[denial].shown.toLowerCase()}” as too common, so all it sees is “${denied.shown.toLowerCase()}”.`,
          `「${words[denial].shown.toLowerCase()}」太常見被略過，模型只看到「${denied.shown.toLowerCase()}」。`)
        : "";
    part("gauge").style.setProperty("--score", score.toFixed(3));
    part("gauge").style.setProperty("--cut", state.cut.toFixed(2));
  }

  /* ---- Drawings ---- */

  const wall = part("wall");
  const css = getComputedStyle(host);
  const colour = (name) => css.getPropertyValue(name).trim();
  const ink = {
    good: colour("--sys-good"),
    poor: colour("--sys-poor"),
    wrong: colour("--sys-wrong"),
    off: colour("--sys-off"),
  };

  function drawWall() {
    const { clientWidth: width, clientHeight: height } = wall.parentElement;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const context = wall.getContext("2d");

    if (!context || !width || !height) return;

    if (wall.width !== Math.round(width * ratio) || wall.height !== Math.round(height * ratio)) {
      wall.width = Math.round(width * ratio);
      wall.height = Math.round(height * ratio);
    }

    const total = data.train.size;
    const columns = Math.ceil(Math.sqrt((total * width) / height));
    const rows = Math.ceil(total / columns);
    const stepX = width / columns;
    const stepY = height / rows;
    const radius = Math.min(stepX, stepY) * 0.34;
    const { wrong, labels } = result.model;
    const lit = Math.round(view.lit);
    const layers = { off: [], good: [], poor: [], wrong: [] };

    for (let i = 0; i < total; i += 1) {
      layers[i >= lit || i >= labels.length ? "off" : wrong[i] ? "wrong" : labels[i] ? "good" : "poor"].push(i);
    }

    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);

    Object.entries(layers).forEach(([name, list]) => {
      context.beginPath();
      list.forEach((i) => {
        const x = (i % columns) * stepX + stepX / 2;
        const y = Math.floor(i / columns) * stepY + stepY / 2;
        const size = name === "off" ? radius * 0.55 : name === "wrong" ? radius * 1.2 : radius;

        /* Reviews typed the new way are squares once they join the training data. */
        if (state.learned && i % 2 === 0 && name !== "off") {
          context.rect(x - size, y - size, size * 2, size * 2);
        } else {
          context.moveTo(x + size, y);
          context.arc(x, y, size, 0, Math.PI * 2);
        }
      });
      context.fillStyle = ink[name];
      context.fill();
    });
  }

  function svg(name, build) {
    const target = part(name);
    const { clientWidth: width, clientHeight: height } = target.parentElement;

    if (!width || !height) return;

    target.setAttribute("viewBox", `0 0 ${width} ${height}`);
    target.innerHTML = build(width, height);
  }

  const fixed = (value) => value.toFixed(1);
  const label = (x, y, words, more = "") => `<text x="${fixed(x)}" y="${fixed(y)}" ${more}>${words}</text>`;

  function drawCurves() {
    svg("curves", (width, height) => {
      const top = 0.8;
      const foot = height - 20;
      const right = width - 10;
      const x = (epoch) => 8 + (epoch / EPOCHS) * (right - 8);
      const y = (loss) => 8 + (1 - Math.min(loss, top) / top) * (foot - 8);
      const path = (offset) => Array.from({ length: POINTS }, (_, i) =>
        `${i ? "L" : "M"}${fixed(x(i))} ${fixed(y(view.curves[offset + i]))}`).join("");
      const ends = [y(view.curves[EPOCHS]), y(view.curves[EPOCHS + POINTS])];
      const guess = y(GUESS);
      /* The two labels sit on the outside of the pair, so they never collide. */
      const [trainAt, valAt] = ends[0] >= ends[1] ? [ends[0] + 15, ends[1] - 8] : [ends[0] - 8, ends[1] + 15];

      return `<path class="sys-rule" d="M8 ${fixed(foot)}H${fixed(right)}"/>
        <path class="sys-rule is-dashed" d="M8 ${fixed(guess)}H${fixed(right)}"/>
        ${label(right, guess - 6, t("guessing", "亂猜"), 'text-anchor="end" class="is-dim"')}
        <path class="sys-line is-new" d="${path(POINTS)}"/>
        <path class="sys-line" d="${path(0)}"/>
        ${label(right, Math.min(trainAt, foot - 4), t("training reviews", "訓練過的影評"), 'text-anchor="end" class="is-key"')}
        ${label(right, Math.max(valAt, guess + 14), t("new reviews", "沒看過的影評"), 'text-anchor="end"')}
        ${label(8, height - 5, t("start", "開始"), 'class="is-dim"')}
        ${label(right, height - 5, t(`epoch ${EPOCHS}`, `第 ${EPOCHS} 輪`), 'class="is-dim" text-anchor="end"')}`;
    });
  }

  function drawBars() {
    svg("bars", (width, height) => {
      const middle = height / 2;
      const room = middle - 20;
      const most = Math.max(...result.bars, 1);
      const step = width / BINS;
      const cut = Math.round(state.cut * BINS);
      let marks = "";

      for (let i = 0; i < BINS * 2; i += 1) {
        const up = i < BINS;
        const bin = i % BINS;
        const size = (view.bars[i] / most) * room;
        const right = (bin >= cut) === up;

        if (size < 0.4) continue;

        marks += `<rect x="${fixed(bin * step + 1.5)}" y="${fixed(up ? middle - size - 1 : middle + 1)}" width="${fixed(step - 3)}" height="${fixed(size)}" class="${up ? "is-good" : "is-poor"}${right ? "" : " is-miss"}"/>`;
      }

      const at = state.cut * width;
      const left = at > width * 0.6;

      return `${marks}<path class="sys-rule" d="M0 ${fixed(middle)}H${width}"/>
        <path class="sys-cut" d="M${fixed(at)} 0V${height}"/>
        ${label(at + (left ? -6 : 6), 11, t(left ? "says negative ←" : "→ says positive", left ? "判為負面 ←" : "→ 判為正面"), left ? 'text-anchor="end"' : "")}
        ${label(0, 28, t("really positive ↑", "實際是正面 ↑"), 'class="is-dim"')}
        ${label(width, height - 14, t("really negative ↓", "實際是負面 ↓"), 'class="is-dim" text-anchor="end"')}`;
    });
  }

  function drawMonitor() {
    svg("live", (width, height) => {
      const low = 0.4;
      const foot = height - 6;
      const y = (value) => 8 + (1 - (Math.max(value, low) - low) / (1 - low)) * (foot - 8);
      const x = (i) => 34 + (i / (BATCHES - 1)) * (width - 42);
      const first = BATCHES - batches.length;
      const edge = (key) => batches.map((batch, i) => `${fixed(x(first + i))} ${fixed(y(batch[key]))}`);
      const band = batches.length > 1 ? `<path class="sys-band" d="M${edge("high").join("L")}L${edge("low").reverse().join("L")}Z"/>` : "";
      const dots = batches.map((batch, i) => {
        const cx = fixed(x(first + i));

        return `${batch.released ? `<path class="sys-cut" d="M${cx} 0V${height}"/>` : ""}<circle cx="${cx}" cy="${fixed(y(batch.value))}" r="2.8" class="${batch.value < batch.low ? "is-out" : ""}"/>`;
      }).join("");
      const release = batches.findIndex((batch) => batch.released);
      const note = release > -1
        ? label(x(first + release) + (release > batches.length * 0.6 ? -6 : 6), 11, t("retrained", "重新訓練"), release > batches.length * 0.6 ? 'text-anchor="end"' : "")
        : "";

      return `${[0.5, 0.75, 1].map((tick) => `<path class="sys-rule is-dashed" d="M34 ${fixed(y(tick))}H${width}"/>${label(0, y(tick) + 4, percent(tick), 'class="is-dim"')}`).join("")}
        ${band}${dots}${note}`;
    });

    const alarm = alarmed();
    const status = part("status");
    const words = alarm ? t("▲ alert", "▲ 警示") : t("● in range", "● 正常");

    if (status.textContent !== words) status.textContent = words;
    cards.get("monitor").classList.toggle("is-alarmed", alarm);
  }

  function describe() {
    const { counts, model } = result;

    wall.setAttribute("aria-label", t(
      `${count(state.reviews)} of 2,000 training reviews in use, ${count(model.wrong.reduce((sum, value) => sum + value, 0))} with a wrong label.`,
      `使用 2,000 則訓練影評中的 ${count(state.reviews)} 則，其中 ${count(model.wrong.reduce((sum, value) => sum + value, 0))} 則標錯。`,
    ));
    part("curves").setAttribute("aria-label", t(
      `Loss after ${EPOCHS} epochs: ${model.history.at(-1)[0].toFixed(2)} on training reviews, ${model.history.at(-1)[1].toFixed(2)} on new reviews.`,
      `${EPOCHS} 輪後的損失：訓練過的影評 ${model.history.at(-1)[0].toFixed(2)}，沒看過的影評 ${model.history.at(-1)[1].toFixed(2)}。`,
    ));
    part("bars").setAttribute("aria-label", t(
      `Of 500 positive reviews ${counts.hit} are found and ${counts.miss} missed. Of 500 negative reviews ${counts.pass} are found and ${counts.alarm} are called positive.`,
      `500 則正面影評找到 ${counts.hit} 則、漏掉 ${counts.miss} 則；500 則負面影評判對 ${counts.pass} 則、誤判為正面 ${counts.alarm} 則。`,
    ));
    part("live").setAttribute("aria-label", t(
      `Live accuracy about ${percent(result.liveAccuracy)}, expected around ${percent(result.accuracy)}.`,
      `上線準確率約 ${percent(result.liveAccuracy)}，預期約 ${percent(result.accuracy)}。`,
    ));
  }

  /* ---- Ease the picture towards the result ---- */

  let easing = 0;

  function ease() {
    let far = 0;
    const towards = (from, to, slack) => {
      const next = Math.abs(to - from) < slack ? to : from + (to - from) * 0.2;

      if (next !== to) far += 1;

      return next;
    };

    view.lit = towards(view.lit, state.reviews, 4);
    for (let i = 0; i < view.bars.length; i += 1) view.bars[i] = towards(view.bars[i], result.bars[i], 0.3);
    for (let i = 0; i < view.curves.length; i += 1) view.curves[i] = towards(view.curves[i], result.curves[i], 0.002);
    paint();
    easing = far ? window.requestAnimationFrame(ease) : 0;
  }

  function paint() {
    drawWall();
    drawCurves();
    drawBars();
  }

  function show() {
    writeText();
    describe();
    drawMonitor();

    if (!moving) {
      view.lit = state.reviews;
      view.bars.set(result.bars);
      view.curves.set(result.curves);
      paint();
      return;
    }

    if (!easing) easing = window.requestAnimationFrame(ease);
  }

  /* A light runs along the loop from the stage that changed. */
  let pulsed = 0;

  function pulse(from) {
    if (!moving || performance.now() - pulsed < 500) return;

    const first = STAGES.indexOf(from);

    pulsed = performance.now();
    [...cards.values()].forEach((card, i) => {
      card.classList.remove("is-live");
      flows[i].classList.remove("is-live");
    });
    void host.offsetWidth;
    [...cards.values()].slice(first).forEach((card, i) => {
      const flow = flows[first + i];

      card.style.setProperty("--wait", `${i * 130}ms`);
      flow.style.setProperty("--wait", `${i * 130 + 60}ms`);
      card.classList.add("is-live");
      if (first + i < STAGES.length - 1) flow.classList.add("is-live");
    });
  }

  function update(from) {
    if (!data) return;

    compute(from);
    show();
    pulse(from);
  }

  /* Sliders fire faster than the screen refreshes. Train once per frame, or
     wait for a pause when the last run was slow. */
  let queued = 0;
  let queuedFrom = null;

  function queue(from) {
    if (queuedFrom === null || STAGES.indexOf(from) < STAGES.indexOf(queuedFrom)) queuedFrom = from;
    window.clearTimeout(queued);
    queued = window.setTimeout(() => {
      const start = queuedFrom;

      queuedFrom = null;
      update(start);
    }, result.took > 60 ? 140 : 16);
  }

  /* ---- Controls ---- */

  const OWNER = { reviews: "data", noise: "data", vocab: "features", l2: "train", cut: "evaluate", drift: "monitor" };

  host.addEventListener("input", (event) => {
    const { target } = event;

    if (target === text) {
      if (data) {
        result.reply = read(data, result.model, text.value);
        writeText();
      }
      return;
    }

    const name = target.dataset?.sysSet;

    if (!name) return;

    state[name] = STEPS[name] ? STEPS[name][Number(target.value)] : Number(target.value) / 100;
    active = Object.keys(CASES).find((key) => {
      const { from, ...changes } = CASES[key];
      const wanted = { ...HEALTHY, ...changes, learned: state.learned };

      return Object.keys(HEALTHY).every((setting) => wanted[setting] === state[setting]);
    }) || "";
    queue(OWNER[name]);
  });

  host.addEventListener("click", (event) => {
    const button = event.target.closest("button");

    if (!button || !data) return;

    if (button.dataset.case) {
      const { from, ...changes } = CASES[button.dataset.case];

      active = button.dataset.case;
      Object.assign(state, HEALTHY, changes);
      compute("data");
      /* The buttons sit above the fold and the monitor below it: let a few
         batches in, so its alert is already lit when the visitor gets there. */
      if (moving && !near) for (let i = 0; i < 4; i += 1) addBatch();
      show();
      pulsed = 0;
      pulse(from);
      return;
    }

    if (button.dataset.sample) {
      text.value = SAMPLES[button.dataset.sample];
      result.reply = read(data, result.model, text.value);
      writeText();
      pulsed = 0;
      pulse("serve");
      return;
    }

    if (button.dataset.sys === "retrain") {
      state.learned = state.drift;
      compute("data");
      result.released = true;
      if (!moving) {
        batches = [];
        for (let i = 0; i < BATCHES; i += 1) addBatch();
      }
      show();
      pulsed = 0;
      pulse("data");
      flows[STAGES.length - 1].classList.add("is-live");
    }
  });

  document.addEventListener("langchange", () => {
    if (!started) return;
    show();
    paint();
  });

  /* ---- Start when the visitor gets close ---- */

  function load() {
    loading = loading || window.fetch(host.dataset.system)
      .then((response) => {
        if (!response.ok) throw new Error(String(response.status));
        return response.json();
      })
      .then((file) => {
        data = unpack(file);
        compute("data");
        host.classList.add("is-ready");
        return data;
      })
      .catch((error) => {
        loading = null;
        part("story").textContent = t(
          "The reviews could not be loaded. Reload the page to try again.",
          "影評資料載入失敗，請重新整理頁面。",
        );
        throw error;
      });

    return loading;
  }

  function begin() {
    if (started) return;
    started = true;
    show();
    pulse("data");

    if ("ResizeObserver" in window) {
      new ResizeObserver(() => { paint(); drawMonitor(); writeWords(); }).observe(host);
    } else {
      window.addEventListener("resize", () => { paint(); drawMonitor(); writeWords(); });
    }

    if (!moving) return;

    for (let i = 0; i < 14; i += 1) addBatch();

    new IntersectionObserver(([entry]) => { near = entry.isIntersecting; }).observe(cards.get("monitor"));
    window.setInterval(() => {
      if (!near || !left || document.hidden) return;
      left -= 1;
      addBatch();
      drawMonitor();
    }, 520);
  }

  const whenNear = (margin, run) => {
    if (!("IntersectionObserver" in window)) {
      run();
      return;
    }

    const watcher = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      watcher.disconnect();
      run();
    }, { rootMargin: margin });

    watcher.observe(host);
  };

  part("story").textContent = t("Loading 3,400 reviews…", "正在載入 3,400 則影評……");
  text.value = SAMPLES.good;
  whenNear("900px 0px", () => load().catch(() => {}));
  whenNear("0px 0px -12%", () => load().then(begin).catch(() => {}));

  /* The terminal trains and queries the same model. */
  scope.movieSystem = {
    train: () => load().then(() => ({ ...result, reviews: state.reviews })),
    predict: (words) => load().then(() => ({ ...read(data, result.model, words), cut: state.cut })),
  };
})(typeof window === "undefined" ? globalThis : window);
