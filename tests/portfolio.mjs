import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const html = readFileSync(resolve(root, "index.html"), "utf8");
const expected = [
  [
    "house-prices",
    "House Prices",
    "https://github.com/cdexswzaq0110/House-Prices-Advanced-Regression-Techniques"
  ],
  [
    "machine-learning-labs",
    "Machine Learning Labs",
    "https://github.com/cdexswzaq0110/machine-learning-labs"
  ],
  [
    "deep-learning-labs",
    "Deep Learning Labs",
    "https://github.com/cdexswzaq0110/deep-learning-labs"
  ],
  [
    "algorithms",
    "Data Structures & Algorithms",
    "https://github.com/cdexswzaq0110/Data-Structures-Algorithms"
  ],
  [
    "titanic",
    "Titanic ML Control Tower",
    "https://github.com/cdexswzaq0110/Titanic-ML-Control-Tower"
  ],
  [
    "more-projects",
    "More Projects",
    "https://github.com/cdexswzaq0110?tab=repositories"
  ]
];
const decode = (value) => value.replaceAll("&amp;", "&").replaceAll("&quot;", '"');
const cards = [...html.matchAll(/<article class="project-card"[^>]*>[\s\S]*?<\/article>/g)].map(([card]) => ({
  id: card.match(/id="project-([^"]+)"/)[1],
  title: decode(card.match(/<h3>(.*?)<\/h3>/)[1]),
  href: card.match(/href="([^"]+)"/)[1],
  tags: card.match(/data-tags="([^"]+)"/)[1].split(/\s+/),
  image: card.match(/src="([^"]+)"/)[1],
  alt: card.match(/alt="([^"]+)"/)[1],
}));
assert.deepEqual(cards.map(({id, title, href}) => [id, title, href]), expected,
  "Project order, display names, and GitHub destinations must match the approved collection.");
assert.equal(new Set(cards.map(card => card.id)).size, expected.length);
assert.equal(new Set(cards.map(card => card.image)).size, expected.length, "Covers must not be reused across projects.");
for (const card of cards) {
  assert.ok(statSync(resolve(root, card.image)).size > 0, `Missing image: ${card.image}`);
  assert.ok(card.alt.length > 20, `Missing descriptive alt text: ${card.id}`);
}
assert.equal(Number(html.match(/data-project-total>(\d+)/)[1]), expected.length);
assert.deepEqual([...html.matchAll(/class="project-index">(\d+)/g)].map(m => Number(m[1])), [1, 2, 3, 4, 5, 6]);
assert.ok(!html.toLowerCase().includes("signalweave"));
const filters = [...html.matchAll(/<button[^>]*data-filter="([^"]+)"[^>]*>[\s\S]*?<sup>(\d+)<\/sup>/g)];
assert.equal(filters.length, 4);
for (const [, filter, total] of filters) {
  const count = cards.filter(card => filter === "all" || card.tags.includes(filter)).length;
  assert.equal(Number(total), count, `Incorrect initial filter total: ${filter}`);
}
for (const [file, canonical] of [["index.html", ""], ["resume.html", "resume.html"], ["links.html", "links.html"]]) {
  assert.ok(readFileSync(resolve(root, file), "utf8").includes(`rel="canonical" href="https://cdexswzaq0110.github.io/${canonical}"`));
}
/* The lab intro states a count in prose; it drifted once when cards were
   added, so hold it to the number of cards actually on the page. */
const WORDS = ["Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight"];
const ZH_WORDS = ["零", "一", "二", "三", "四", "五", "六", "七", "八"];
const labCards = [...html.matchAll(/class="lab-card/g)].length;
const labIntro = html.match(/<p data-split="words" data-zh="([^"]+)">([^<]+)<\/p>\s*<p class="section-count">No libraries/);
assert.ok(labIntro, "Lab intro paragraph not found");
assert.ok(labIntro[2].startsWith(`${WORDS[labCards]} ideas`),
  `Lab intro says "${labIntro[2].split(" ")[0]}" but there are ${labCards} cards`);
assert.ok(labIntro[1].startsWith(`${ZH_WORDS[labCards]}個`),
  `Chinese lab intro disagrees with ${labCards} cards`);

assert.ok(statSync(resolve(root, "google02af818ae84c33ec.html")).size > 0);
assert.ok(readFileSync(resolve(root, "robots.txt"), "utf8").includes("Sitemap: https://cdexswzaq0110.github.io/sitemap.xml"));

const cases = [...html.matchAll(/<details class="engineering-case" id="([^"]+)"[^>]*>([\s\S]*?)<\/details>/g)];
assert.deepEqual(cases.map(([, id]) => id), ["case-house-prices", "case-overfitting", "case-algorithms"]);
for (const [, id, content] of cases) {
  assert.ok(content.includes("<summary>"), `${id} must work without JavaScript.`);
  assert.equal([...content.matchAll(/<dt /g)].length, 3, `${id} needs problem, decision, and boundary.`);
  assert.ok(content.includes('href="https://github.com/'), `${id} needs a primary evidence link.`);
  assert.ok(content.includes("data-zh="), `${id} needs the Chinese overlay.`);
  assert.ok(readFileSync(resolve(root, "resume.html"), "utf8").includes(`index.html#${id}`));
}
assert.ok(html.includes("90 / 4,023") && html.includes("3 August 2026") && html.includes("scored worse on Kaggle"));
assert.ok(html.includes("MAE divided by the mean price") && html.includes("without a fixed seed"));
assert.ok(!/MAPE/.test(html + readFileSync(resolve(root, "resume.html"), "utf8")), "The house-price metric is MAE over mean price, not MAPE.");
assert.match(html, /href="assets\/Huang_Hua_Yu_Resume\.pdf"\s+download\b/);
assert.equal(html.match(/href="notes\.html"/g)?.length, 2);
const notes = readFileSync(resolve(root, "notes.html"), "utf8");
for (const target of ["articles", "daily"]) assert.ok(notes.includes('id="' + target + '"'));
assert.ok(!notes.includes("127.0.0.1"));
const sitemap = readFileSync(resolve(root, "sitemap.xml"), "utf8");
const base = "https://cdexswzaq0110.github.io/";
function checkMetadata(source, path) {
  const url = base + path;
  assert.ok(sitemap.includes(`<loc>${url}</loc>`), url);
  assert.ok(source.includes(`rel="canonical" href="${url}"`), url);
  assert.ok(source.includes(`property="og:url" content="${url}"`), url);
  assert.equal(source.match(/<h1\b/g)?.length, 1, url);
  assert.doesNotMatch(source, /<meta[^>]*noindex/i);
  const data = JSON.parse(source.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  assert.equal(data["@context"], "https://schema.org");
  return data;
}
const graph = checkMetadata(html, "")["@graph"];
const person = graph.find(item => item["@type"] === "Person");
assert.equal(person["@id"], base + "#person");
const profile = graph.find(item => item["@type"] === "ProfilePage");
assert.equal(profile.mainEntity["@id"], person["@id"]);
assert.equal(person.jobTitle, "Machine Learning Engineer");
const hero = html.split('id="top"')[1].split("</section>")[0];
const about = html.split('id="about"')[1].split("</section>")[0];
const portrait = about.match(/<img class="about-photo"[^>]+>/)[0];
const portraitPath = portrait.match(/src="([^"]+)"/)[1];
assert.match(portraitPath, /^assets\/[\w-]+\.(jpg|webp|png)$/);
assert.ok(statSync(resolve(root, portraitPath)).size > 0);
assert.ok(portrait.includes(person.name) && portrait.includes("TerryH Huang"));
assert.equal(person.image, base + portraitPath);
assert.equal(profile.primaryImageOfPage["@type"], "ImageObject");
assert.equal(profile.primaryImageOfPage.contentUrl, person.image);
for (const dimension of ["width", "height"]) {
  const size = profile.primaryImageOfPage[dimension];
  assert.ok(portrait.includes(dimension + '="' + size + '"'));
  assert.ok(html.includes('property="og:image:' + dimension + '" content="' + size + '"'));
}
assert.ok(!hero.includes(portraitPath));
assert.ok(hero.includes('src="assets/cappuccino.webp"'));
assert.ok(statSync(resolve(root, "assets/cappuccino.webp")).size > 0);
assert.ok(html.includes('rel="preload" as="image" href="assets/cappuccino.webp"'));
for (const tag of ["og:image", "twitter:image"]) {
  assert.ok(html.includes('"' + tag + '" content="' + person.image + '"'), tag);
}
const faq = graph.find(item => item["@type"] === "FAQPage");
const visibleFAQ = html.split('id="faq"')[1].split("</section>")[0];
for (const question of faq.mainEntity) {
  assert.ok(visibleFAQ.includes(question.name));
  assert.ok(visibleFAQ.includes(question.acceptedAnswer.text), question.name);
}
assert.ok(readFileSync(resolve(root, "llms.txt"), "utf8").includes(person.jobTitle));
for (const file of ["links.html", "resume.html"]) {
  const page = checkMetadata(readFileSync(resolve(root, file), "utf8"), file);
  assert.equal(page.about["@id"], person["@id"]);
  assert.equal(page.about.jobTitle, person.jobTitle);
  assert.equal(page.about.image, person.image);
}
for (const [_, id, content] of cases) assert.ok(content.includes(`href="#${id}"`));
const journal = checkMetadata(notes, "notes.html");
assert.equal(journal["@type"], "CollectionPage");
assert.equal(journal.author["@id"], person["@id"]);
assert.deepEqual(journal.hasPart.map(post => post.url),
  [...notes.matchAll(/<h3><a href="([^"]+)"/g)].map(match => base + match[1]));
for (const anchor of ["articles", "daily"]) assert.ok(html.includes('href="notes.html#' + anchor + '"'));
for (const [, href] of notes.matchAll(/href="(notes\/[^"]+\.html)"/g)) {
  const page = readFileSync(resolve(root, href), "utf8");
  const post = checkMetadata(page, href);
  assert.equal(post["@type"], "BlogPosting");
  assert.equal(post.author["@id"], person["@id"]);
  assert.equal(post.author.name, person.name);
  assert.equal(post.author.url, base);
  assert.equal(post.mainEntityOfPage, base + href);
  assert.ok(page.includes(`<time datetime="${post.datePublished}">${post.datePublished}</time>`));
  assert.equal(post.datePublished, href.slice(6, 16));
  const headline = post.headline.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
  assert.ok(page.includes(`<h1>${headline}</h1>`));
  assert.ok(page.includes('<article class="reader">'));
  assert.ok(page.includes('href="../notes.html#' + href.slice(6, -5) + '"'));
  assert.ok(sitemap.includes('https://cdexswzaq0110.github.io/' + href));
}
assert.ok(html.includes(notes.match(/<h3><a href="notes\/[^"]+\.html"/)[0]));
assert.ok(html.includes(notes.match(/<a class="source" href="[^"]+"/)[0]));
assert.ok(statSync(resolve(root, "assets/Huang_Hua_Yu_Resume.pdf")).size > 0);
for (const file of ["index.html", "resume.html", "links.html", "script.js"]) {
  const content = readFileSync(resolve(root, file), "utf8");
  assert.ok(content.includes("https://www.linkedin.com/in/huayu-huang/"));
  assert.ok(!content.includes("%E6%A8%BA%E8%A3%95-%E9%BB%83-terryh") && !content.includes("linkedin.com/in/樺裕"));
}
console.log("PASS: five projects and an archive link, unique covers, filters, lab count, portrait metadata, FAQ, SEO, three sourced bilingual cases, résumé access, and consistent LinkedIn.");
