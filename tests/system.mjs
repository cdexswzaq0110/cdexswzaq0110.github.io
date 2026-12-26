/* The machine learning system on the home page says what each change does.
   This runs the same code in Node and holds every one of those claims. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const core = createRequire(import.meta.url)(resolve(root, "system.js"));
const file = JSON.parse(readFileSync(resolve(root, "assets/movie-reviews.json"), "utf8"));
const { WORDS, EPOCHS, GUESS, unpack, retype, dropVowels, fit, predictAll, accuracy, confusion, read, strongest } = core;

/* The data: word numbers and labels only, never the reviews themselves. */
assert.deepEqual(Object.keys(file).sort(), ["source", "test", "train", "val", "words"]);
assert.match(file.source, /Maas/, "Credit the dataset.");
for (const set of ["train", "val", "test"]) assert.match(file[set], /^[A-Za-z0-9+/]+=*$/, `${set} must be packed numbers`);

const data = unpack(file);
assert.equal(new Set(data.words).size, WORDS);
for (const [name, size] of [["train", 2000], ["val", 400], ["test", 1000]]) {
  const set = data[name];
  const share = set.labels.reduce((sum, label) => sum + label, 0) / size;

  assert.equal(set.size, size);
  assert.ok(share > 0.45 && share < 0.55, `${name} must hold both kinds of review`);
  assert.ok(set.ids.every((id) => id < WORDS));
}

const HEALTHY = { reviews: 2000, noise: 0, vocab: 2000, l2: 0.0003, learned: 0 };
const run = (changes = {}, live = 0) => {
  const settings = { ...HEALTHY, ...changes };
  const model = fit(data, settings);
  const test = retype(data, data.test, settings.learned, 2);

  return {
    model,
    train: model.trainAccuracy,
    test: accuracy(predictAll(model, test), test.labels),
    live: accuracy(predictAll(model, retype(data, data.test, live)), test.labels),
  };
};
const near = (value, wanted, slack, what) =>
  assert.ok(Math.abs(value - wanted) <= slack, `${what}: ${value.toFixed(3)}, expected about ${wanted}`);

/* Healthy, and the same every time. */
const healthy = run();
near(healthy.train, 0.956, 0.01, "training accuracy");
near(healthy.test, 0.852, 0.01, "test accuracy");
assert.equal(healthy.model.history.length, EPOCHS + 1);
assert.deepEqual(healthy.model.history[0], [GUESS, GUESS], "Before training the model can only guess.");
assert.ok(healthy.model.history.at(-1)[1] < 0.45);
assert.deepEqual(run().model.w, healthy.model.w, "The same settings must give the same model.");
assert.ok(strongest(data, healthy.model, 1, 5).includes("great"));
assert.ok(strongest(data, healthy.model, -1, 5).includes("worst"));

/* Too little data, wrong labels, too few words. */
const few = run({ reviews: 100 });
assert.equal(few.train, 1, "One hundred reviews are memorised.");
near(few.test, 0.712, 0.02, "100 reviews");
near(run({ noise: 0.3 }).test, 0.722, 0.02, "30% wrong labels");
near(run({ vocab: 50 }).test, 0.69, 0.02, "50 words");

/* No regularisation: perfect in training while the loss on new reviews climbs. */
const loose = run({ l2: 0 });
const losses = loose.model.history.map(([, fresh]) => fresh);
assert.equal(loose.train, 1);
assert.ok(losses.at(-1) > Math.min(...losses) + 0.04, "Overfitting must show in the curve.");
assert.ok(run({ l2: 0.01 }).test < 0.7, "Too much regularisation must hurt.");

/* A strict threshold trades recall for precision. */
const strict = confusion(predictAll(healthy.model, data.test), data.test.labels, 0.8);
assert.ok(strict.hit / (strict.hit + strict.alarm) > 0.95);
assert.ok(strict.hit / (strict.hit + strict.miss) < 0.35);

/* Users change: the test score stays, live accuracy falls, retraining repairs it. */
assert.equal(dropVowels("great"), "grt");
const before = run({}, 1);
const after = run({ learned: 1 }, 1);
assert.equal(before.test, healthy.test);
near(before.live, 0.538, 0.03, "live accuracy after users change");
near(after.live, 0.841, 0.02, "live accuracy after retraining");
assert.ok(after.test > 0.79, "Retraining must keep the old reviews working too.");

/* One sentence at a time. */
const ask = (model, text) => read(data, model, text);
assert.ok(ask(healthy.model, "A beautiful film with a great cast. The script is a little slow, but I loved it.").score > 0.8);
assert.ok(ask(healthy.model, "Two hours of my life I will never get back. Boring and badly acted.").score < 0.3);
const denied = ask(healthy.model, "Not bad at all");
assert.equal(denied.words[0].state, "skipped");
assert.ok(denied.score < 0.1, "A bag of words reads “not bad” as bad, and the page says why.");
assert.ok(ask(after.model, "grt flm, lvd th cst").score > 0.9);
const blank = ask(healthy.model, "xyzzy <img src=x onerror=alert(1)>");
assert.equal(blank.known, 0);
near(blank.score, 0.5, 0.05, "a sentence of unknown words");

console.log(`PASS: movie review system. Test ${healthy.test.toFixed(3)}, 100 reviews ${few.test.toFixed(3)}, users change ${before.live.toFixed(3)}, retrained ${after.live.toFixed(3)}.`);
