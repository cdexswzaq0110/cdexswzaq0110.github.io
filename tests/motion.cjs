const assert = require("node:assert/strict");
const { chromium } = require("playwright");

// Run against the local preview by default; the same checks can verify Pages.
const url = process.env.PORTFOLIO_URL || "http://127.0.0.1:8765/";
// Name parts to run only those, for example: node tests/motion.cjs system mobile
const wanted = process.argv.slice(2);

(async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const errors = [];
  const watch = (page) => {
    page.setDefaultTimeout(10000);
    page.on("pageerror", (error) => errors.push(error.message));
    return page;
  };
  const ready = (page) => page.waitForFunction(() =>
    document.documentElement.classList.contains("motion-ready") &&
    document.querySelector(".hero").classList.contains("is-visible") &&
    !document.documentElement.classList.contains("is-loading"));
  const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  const open = async (options = {}) => {
    const page = watch(await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: "no-preference", locale: "en-US", ...options }));
    await page.goto(url);
    await ready(page);
    return page;
  };
  const openPhone = () => open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  async function checkPortrait(page) {
    const coffee = page.locator(".hero .portrait-media img");
    await coffee.evaluate(el => el.decode());
    assert.equal(await coffee.getAttribute("src"), "assets/cappuccino.webp");
    const image = page.locator("#about .about-photo");
    await image.evaluate(el => el.decode());
    assert.ok(await image.isVisible());
    const ratio = await coffee.evaluate(el => el.clientWidth / el.clientHeight);
    assert.ok(Math.abs(ratio - 3 / 4) < 0.01, "Coffee must fit its 3:4 frame at every viewport.");
    const {width, height} = await image.evaluate(el => ({ width: el.clientWidth, height: el.clientHeight }));
    assert.ok(width <= (page.viewportSize().width < 700 ? 88 : 112));
    assert.ok(Math.abs(width / height - 4 / 5) < 0.01, "Keep the original portrait ratio.");
    const preview = await page.locator('meta[property="og:image"]').getAttribute("content");
    const src = await image.evaluate(el => el.currentSrc);
    assert.equal(new URL(src).pathname, new URL(preview).pathname);
    assert.ok(await image.evaluate(el =>
      el.naturalWidth === Number(el.getAttribute("width")) &&
      el.naturalHeight === Number(el.getAttribute("height"))));
  }

  /* Text of one figure in the machine learning system. */
  const shown = (page, name) => page.locator(`[data-sys="${name}"]`).textContent();
  const number = async (page, name) => Number.parseFloat((await shown(page, name)).replaceAll(",", ""));
  const says = (page, pattern) => page.waitForFunction(([source]) =>
    new RegExp(source).test(document.querySelector('[data-sys="story"]').textContent), [pattern.source]);

  async function checkSystem(page, press) {
    await page.locator("#lab").scrollIntoViewIfNeeded();
    await says(page, /^Trained on 2,000 reviews in \d+ ms\. It gets 8[4-6]\d of 1,000 new reviews right\.$/);
    assert.equal(await page.locator(".sys-card").count(), 6);
    assert.equal(await shown(page, "reviews"), "2,000");
    assert.ok(Math.abs(await number(page, "test-score") - 85) <= 1);

    /* Every situation names its numbers, and the cards show the same ones. */
    for (const [name, story, score] of [
      ["few", /With only 100 reviews, the model memorises them\. It gets 100%/, [69, 73]],
      ["noisy", /30% of the training labels are wrong/, [70, 74]],
      ["narrow", /knows only 50 words/, [67, 71]],
      ["loose", /fits its training reviews perfectly \(100%\).*overfitting/, [82, 84]],
      ["strict", /threshold of 0\.80.*right 9\d% of the time.*only 3\d%/, [60, 66]],
    ]) {
      await press(page.locator(`[data-case="${name}"]`));
      await says(page, story);
      const value = await number(page, "test-score");
      assert.ok(value >= score[0] && value <= score[1], `${name}: ${value}%`);
      assert.equal(await page.locator('[data-case][aria-pressed="true"]').getAttribute("data-case"), name);
    }

    /* Users change: the test score stays, the monitor raises an alert, and
       retraining brings the live accuracy back. */
    const retrain = page.locator('[data-sys="retrain"]');
    await press(page.locator('[data-case="healthy"]'));
    assert.ok(await retrain.isDisabled(), "There is nothing to retrain for yet.");
    await press(page.locator('[data-case="drift"]'));
    await says(page, /test score still says 85%, but live accuracy is down to 5\d%/);
    await page.locator('[data-stage="monitor"]').scrollIntoViewIfNeeded();
    await page.waitForFunction(() => document.querySelector('[data-stage="monitor"]').classList.contains("is-alarmed"));
    assert.match(await shown(page, "status"), /alert/);
    await press(retrain);
    await says(page, /Live accuracy is back to 8\d%/);
    assert.ok(await retrain.isDisabled());
    await page.waitForFunction(() => !document.querySelector('[data-stage="monitor"]').classList.contains("is-alarmed"));
    assert.ok(await fits(page));
    await press(page.locator('[data-case="healthy"]'));
  }

  const parts = {
    async desktop() {
      const page = await open();
      await checkPortrait(page);
      assert.equal(await page.locator(".grain").evaluate(el => getComputedStyle(el).animationName), "grain-shift");
      const canvasBefore = await page.locator(".hero-canvas").evaluate(el => el.toDataURL());
      await page.waitForTimeout(200);
      assert.notEqual(await page.locator(".hero-canvas").evaluate(el => el.toDataURL()), canvasBefore, "Hero dot field must move.");

      await page.evaluate(() => {
        window.motionFrames = [];
        function sample() {
          window.motionFrames.push(window.scrollY);
          if (window.motionFrames.length < 60) requestAnimationFrame(sample);
        }
        requestAnimationFrame(sample);
      });
      await page.mouse.move(700, 600);
      await page.mouse.wheel(0, 260);
      await page.waitForFunction(() => window.motionFrames.length === 60);
      assert.ok(new Set(await page.evaluate(() => window.motionFrames)).size > 3, "Wheel scrolling must interpolate across frames.");

      await page.locator("#project-wisdom-vision .feature-body h3").scrollIntoViewIfNeeded();
      await page.waitForFunction(() => document.querySelector(".feature-body h3").classList.contains("is-visible"));
      const photo = page.locator("#project-wisdom-vision .feature-media img");
      await photo.evaluate(el => el.decode());
      assert.deepEqual(await photo.evaluate(el => [el.naturalWidth, el.naturalHeight]), [820, 561]);
      /* English is set in Consolas; Chinese keeps its own typefaces. */
      assert.match(await page.locator("#hero-title").evaluate(el => getComputedStyle(el).fontFamily), /^Consolas, .*(JhengHei|TC)/);
      console.log("PASS: desktop dot field, grain, inertial scroll, project reveal and typeface.");
    },

    async language() {
      const page = await open();
      /* Language: every browser starts in English, and a visitor's own choice
         survives a reload. */
      assert.equal(await page.locator("html").getAttribute("lang"), "en");
      assert.deepEqual(await page.locator("#hero-title .hero-line").allTextContents(), ["TerryH Huang", "Machine Learning Engineer"]);
      await page.locator("[data-lang-toggle]").click();
      assert.equal(await page.locator("html").getAttribute("lang"), "zh-Hant");
      assert.deepEqual(await page.locator("#hero-title .hero-line").allTextContents(), ["黃樺裕", "機器學習工程師"]);
      assert.match(await page.locator(".hero-lead").textContent(), /資料結構與演算法.*機器學習與深度學習/);
      assert.match(await page.locator("#project-wisdom-vision .feature-body").textContent(), /我負責.*模型改進/s);
      assert.match(await page.locator("#notes").innerText(), /AI 技術文章[\s\S]*[\u4e00-\u9fff]{6}/);
      assert.ok(await page.locator('#notes [data-only="en"]').isHidden(), "中 lists the Chinese articles.");
      await page.reload();
      await ready(page);
      assert.equal(await page.locator("html").getAttribute("lang"), "zh-Hant", "The chosen language must persist.");
      await page.locator("[data-lang-toggle]").click();
      assert.match(await page.locator(".hero-lead").textContent(), /data structures and algorithms.*machine learning and deep learning/);
      assert.ok(await page.locator('#notes [data-only="en"] h3 a').first().isVisible(), "The home page must show articles.");
      assert.doesNotMatch(await page.locator("#notes").innerText(), /[\u4e00-\u9fff]/, "EN lists the English articles.");
      for (const locale of ["zh-TW", "zh-CN", "ja-JP"]) {
        const visitor = await browser.newContext({ locale });
        const first = await visitor.newPage();
        watch(first);
        await first.goto(url);
        assert.equal(await first.locator("html").getAttribute("lang"), "en", `${locale} must start in English.`);
        assert.deepEqual(await first.locator("#hero-title .hero-line").allTextContents(), ["TerryH Huang", "Machine Learning Engineer"]);
        await visitor.close();
      }
      console.log("PASS: English by default, language switch and remembered choice.");

    },

    async menu() {
      const page = await open();
      await page.keyboard.press("Control+k");
      await page.locator(".cmdk input").fill("Wisdom Vision");
      await page.keyboard.press("Enter");
      await page.waitForURL("**/wisdom-vision.html");
      await page.goto(url);
      await ready(page);
      await page.keyboard.press("Control+k");
      await page.locator(".cmdk input").fill("Agora");
      await page.keyboard.press("Enter");
      await page.waitForURL("**/#project-agora");
      await page.waitForFunction(() => {
        const top = document.querySelector("#project-agora").getBoundingClientRect().top;
        return top > 0 && top < 200;
      });
      await page.waitForTimeout(300);
      await page.keyboard.press("Control+k");
      await page.locator(".cmdk input").fill("Monitor");
      await page.keyboard.press("Enter");
      await page.waitForURL("**/#sys-monitor");
      await page.keyboard.press("Control+k");
      await page.locator(".cmdk input").fill("pdf");
      assert.equal(await page.locator(".cmdk-item").count(), 0, "The menu must not offer a file.");
      await page.keyboard.press("Escape");
      const line = page.locator(".term input");
      const log = page.locator(".term-log");
      for (const [command, expected] of [["capstone", /YOLOv8n[\s\S]*AprilTag/], ["projects", /Wisdom Vision[\s\S]*Machine learning[\s\S]*Agora[\s\S]*Developer tools/], ["skills", /scikit-learn, XGBoost[\s\S]*PostgreSQL/], ["whoami", /Machine Learning Engineer/], ["open nothing", /no project matches/]]) {
        await line.fill(command);
        await line.press("Enter");
        assert.match(await log.textContent(), expected, command);
      }
      for (const [command, expected] of [["train", /2,000 movie reviews[\s\S]*epoch 30[\s\S]*85\.\d% right on 1,000 new reviews/], ["predict a wonderful film with a great cast", /positive  score 0\.[5-9]\d/], ["predict a boring waste of time", /negative  score 0\.[0-4]\d/], ["predict xyzzy", /knows none of these words/]]) {
        await line.fill(command);
        await line.press("Enter");
        await page.waitForFunction(([source]) => new RegExp(source).test(document.querySelector(".term-log").textContent), [expected.source]);
      }
      assert.equal(await page.locator('a[download], a[href$=".pdf"]').count(), 0, "The home page must not offer a file.");
      const pdf = await page.request.get(new URL("assets/Huang_Hua_Yu_Resume.pdf", url).href);
      assert.equal(pdf.status(), 200);
      assert.equal((await pdf.body()).subarray(0, 5).toString(), "%PDF-");
      console.log("PASS: command menu, terminal commands, the model in the terminal, and the résumé file.");
    },

    async still() {
      const reduced = watch(await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: "reduce" }));
      // Preserve the owner's existing motion-on default; verify the explicit off/on control.
      await reduced.addInitScript(() => {
        if (!localStorage.getItem("th-motion")) localStorage.setItem("th-motion", "off");
      });
      await reduced.goto(url);
      assert.equal(await reduced.locator("html").evaluate(el => el.classList.contains("motion-ready")), false);
      assert.equal(await reduced.locator(".grain").evaluate(el => getComputedStyle(el).animationName), "none");
      const stillCanvas = await reduced.locator(".hero-canvas").evaluate(el => el.toDataURL());
      await reduced.waitForTimeout(200);
      assert.equal(await reduced.locator(".hero-canvas").evaluate(el => el.toDataURL()), stillCanvas);
      assert.ok(await reduced.locator("#project-wisdom-vision .feature-body").isVisible());
      /* Without motion the system still trains, and its charts are complete at once. */
      await reduced.locator("#lab").scrollIntoViewIfNeeded();
      await says(reduced, /^Trained on 2,000 reviews/);
      assert.equal(await reduced.locator('[data-sys="live"] circle').count(), 36);
      assert.equal(await reduced.locator(".is-live").count(), 0);
      await Promise.all([reduced.waitForEvent("load"), reduced.locator("[data-motion-toggle]").click()]);
      await ready(reduced);
      assert.equal(await reduced.evaluate(() => localStorage.getItem("th-motion")), "on");
      assert.equal(await reduced.locator(".grain").evaluate(el => getComputedStyle(el).animationName), "grain-shift");
      console.log("PASS: explicit Motion Off/On with OS reduced-motion enabled.");
    },

    async mobile() {
      const mobile = await openPhone();
      await checkPortrait(mobile);
      assert.ok(await fits(mobile));
      await mobile.locator("#project-wisdom-vision .feature-lead").scrollIntoViewIfNeeded();
      await mobile.waitForFunction(() => document.querySelector(".feature-lead").classList.contains("is-visible"));
      /* On a phone the title comes first, then the picture, then the text. */
      const order = await mobile.locator("#project-wisdom-vision").evaluate(el =>
        ["h3", ".feature-media", ".feature-lead"].map(part => el.querySelector(part).getBoundingClientRect().top));
      assert.deepEqual(order, order.toSorted((a, b) => a - b));
      assert.ok(await fits(mobile));
      await mobile.locator(".nav-toggle").click();
      await mobile.locator('.nav-sheet a[href="notes.html"]').click();
      await mobile.waitForURL("**/notes.html");
      await mobile.goto(url);
      await ready(mobile);
      await mobile.locator(".nav-toggle").click();
      await mobile.locator('.nav-sheet a[href="links.html"]').click();
      await mobile.waitForURL("**/links.html");
      assert.ok(await fits(mobile));
      await mobile.locator('.link-list a[href="notes.html"]').click();
      await mobile.waitForURL("**/notes.html");
      assert.ok(await mobile.locator("#daily .source").count());
      assert.ok(await fits(mobile));
      await mobile.locator('nav a[href$="#articles"]').click();
      const story = mobile.locator(".story h3 a").first();
      const headline = (await story.textContent()).replace("↗", "").trim();
      await story.click();
      assert.equal(await mobile.locator(".reader h1").textContent(), headline);
      assert.ok(await fits(mobile));
      const back = mobile.locator(".reader .back");
      const returnURL = new URL(await back.getAttribute("href"), mobile.url());
      await back.click();
      await mobile.waitForURL(returnURL.href);
      await mobile.locator(".story:target").waitFor({ state: "visible" });
      assert.equal((await mobile.locator(".story:target h3 a").textContent()).replace("↗", "").trim(), headline);
      console.log("PASS: mobile menu, links page, notes, article and return link.");
    },

    async system() {
      const page = await open();
      await checkSystem(page, (button) => button.click());

      /* Sliders retrain too, from the keyboard as well. */
      const reviews = page.locator('[data-sys-set="reviews"]');
      await reviews.focus();
      await page.keyboard.press("ArrowLeft");
      await says(page, /^Trained on 1,000 reviews/);
      assert.equal(await page.locator('[data-case][aria-pressed="true"]').count(), 0);
      await page.keyboard.press("ArrowRight");
      await says(page, /^Trained on 2,000 reviews/);
      assert.equal(await reviews.getAttribute("aria-valuetext"), "2,000");

      /* The visitor's own sentence, which is shown as text and never as markup. */
      const text = page.locator('[data-sys="text"]');
      await text.fill("A boring waste of two hours");
      assert.equal(await shown(page, "reply-word"), "says negative");
      assert.ok(await number(page, "reply-score") < 0.5);
      await text.fill("xyzzy <img src=x onerror=document.title='broken'>");
      assert.equal(await page.locator(".system img").count(), 0);
      assert.doesNotMatch(await page.title(), /broken/);
      await text.fill("xyzzy");
      assert.equal(await shown(page, "reply-word"), "just a guess");
      await page.locator('[data-sample="plain"]').click();
      assert.match(await shown(page, "aside"), /skips “not”.*all it sees is “bad”/);
      await page.locator('[data-sample="good"]').click();
      assert.equal(await shown(page, "reply-word"), "says positive");

      /* Every label follows the language switch. */
      await page.locator("[data-lang-toggle]").click();
      await says(page, /^用 2,000 則影評訓練，花了 \d+ 毫秒。1,000 則沒看過的影評答對 8[4-6]\d 則。$/);
      assert.match(await shown(page, "status"), /正常|警示/);
      assert.equal(await shown(page, "reply-word"), "判為正面");
      assert.match(await page.locator('[data-sys="bars"]').textContent(), /判為正面/);
      await page.locator("[data-lang-toggle]").click();

      const phone = await openPhone();
      await checkSystem(phone, (button) => button.tap());
      console.log("PASS: machine learning system with mouse, keyboard and touch, in two languages.");
    },

    async pages() {
      const noJS = await browser.newPage({ javaScriptEnabled: false });
      await noJS.goto(url);
      await checkPortrait(noJS);
      assert.equal(await noJS.locator("[data-project]:visible").count(), 10);
      assert.ok(await noJS.locator(".hero-lead").isVisible());
      assert.match(await noJS.locator("#lab").innerText(), /needs JavaScript/);

      const page = await open();
      const mobile = await openPhone();
      await page.goto(new URL("index.html#project-wisdom-vision", url).href);
      await ready(page);
      await page.waitForFunction(() => {
        const { top } = document.querySelector("#project-wisdom-vision").getBoundingClientRect();
        return top > 0 && top < innerHeight / 2;
      });
      for (const file of ["resume.html", "links.html"]) {
        for (const view of [page, mobile]) {
          await view.goto(new URL(file, url).href);
          assert.ok(await view.locator('a[href="https://www.linkedin.com/in/%E6%A8%BA%E8%A3%95-%E9%BB%83-terryh/"]').count());
          assert.equal(await view.locator("a[download]").count(), 0);
          assert.ok(await fits(view));
        }
      }
      /* The résumé shows its PDF where the browser can, and links to it everywhere. */
      for (const [view, wide] of [[page, true], [mobile, false]]) {
        await view.goto(new URL("resume.html", url).href);
        const framed = wide && await view.evaluate(() => navigator.pdfViewerEnabled !== false);
        assert.equal(await view.locator(".resume-pdf-viewer").isVisible(), framed);
        assert.ok(await view.locator('.resume-pdf-open a[href="assets/Huang_Hua_Yu_Resume.pdf"]').isVisible());
      }

      /* The technical choices page: reached from the home page, readable in both
         languages, and its tables and diagram never scroll sideways. */
      await page.goto(url);
      await ready(page);
      await page.locator('.feature-links a[href="wisdom-vision.html"]').click();
      await page.waitForURL("**/wisdom-vision.html");
      for (const view of [page, mobile]) {
        await view.goto(new URL("wisdom-vision.html", url).href);
        const pictures = view.locator("main img");
        assert.ok(await pictures.count() >= 7);
        assert.ok(await pictures.evaluateAll(images => Promise.all(images.map(async image => {
          image.loading = "eager";
          await image.decode();
          return image.naturalWidth > 0;
        })).then(loaded => loaded.every(Boolean))));
        const toggle = view.locator("[data-lang-toggle]:visible").first();
        for (let turn = 0; turn < 2; turn += 1) {
          await toggle.click();
          const chinese = await view.locator("html").getAttribute("lang") === "zh-Hant";
          assert.match(await view.locator("#positioning").textContent(), chinese ? /室內定位.*換算座標/s : /Indoor positioning.*coordinates/s);
          assert.ok(await fits(view), "The page must fit its viewport in both languages.");
          const narrow = await view.locator(".case-table td").evaluateAll((cells, phone) =>
            cells.filter(cell => cell.getBoundingClientRect().width < (phone ? 300 : 90)).length, view.viewportSize().width < 760);
          assert.equal(narrow, 0, "No table cell may shrink to one word per line.");
        }
      }
      console.log("PASS: technical choices page in two languages and two widths.");
    },
  };

  try {
    for (const name of wanted.length ? wanted : Object.keys(parts)) await parts[name]();
    assert.deepEqual(errors, [], "No browser JavaScript errors.");
    console.log("PASS: no JavaScript errors.");
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
