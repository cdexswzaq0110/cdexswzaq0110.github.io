import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const html = readFileSync(resolve(root, "index.html"), "utf8");
const read = (file) => readFileSync(resolve(root, file), "utf8").replaceAll("\r\n", "\n");

/* The capstone is the only project shown in full; anything built with AI
   help or for a course has to say so next to its name. */
const projects = [...html.matchAll(/id="(project-[^"]+)"[^>]*data-title="([^"]+)"[^>]*data-kind="([^"]+)"[^>]*data-href="([^"]+)"/g)]
  .map(([, id, title, kind, href]) => [id, title, kind, href]);
const hub = "https://github.com/cdexswzaq0110/";
assert.deepEqual(projects, [
  ["project-wisdom-vision", "Wisdom Vision", "Capstone", "wisdom-vision.html"],
  ["project-indoor-positioning", "Indoor positioning rebuild", "AI-assisted", hub + "Indoor-Positioning-System"],
  ["project-machine-learning-labs", "Machine Learning Labs", "Coursework", hub + "machine-learning-labs"],
  ["project-deep-learning-labs", "Deep Learning Labs", "Coursework", hub + "deep-learning-labs"],
  ["project-agora", "Agora", "AI-assisted", hub + "Agora"],
]);
for (const [id, , kind, href] of projects.slice(1)) {
  const row = html.split(`id="${id}"`)[1].split("</li>")[0];
  assert.ok(row.includes(`href="${href}"`), `${id} must link to its repository`);
  assert.match(row, kind === "Coursework" ? /課程練習[\s\S]*Coursework/ : /AI 協作[\s\S]*AI-assisted/, `${id} must say what kind of work it is`);
}
const feature = html.split('id="project-wisdom-vision"')[1].split("</article>")[0];
for (const [, src, alt] of feature.matchAll(/<img src="([^"]+)"[^>]*?alt="([^"]+)"/gs)) {
  assert.ok(statSync(resolve(root, src)).size > 0, `Missing image: ${src}`);
  assert.ok(alt.length > 20, `Missing descriptive alt text: ${src}`);
}
assert.ok(feature.includes("My part") && feature.includes("我負責"), "A team project must say which part is mine.");
assert.ok(feature.includes('href="wisdom-vision.html"') && feature.includes("今天重做"), "Link the technical choices and say what would change today.");

/* Retired work and claims must not come back on any public page. */
for (const file of ["index.html", "resume.html", "links.html", "llms.txt", "script.js"]) {
  assert.doesNotMatch(read(file), /House[- ]Prices|Kaggle|Titanic|VeloGuard|OrdoStack|Agent Kernel|前 ?1%|top 1%|LLM 應用工程師/i, file);
}
for (const [file, canonical] of [["index.html", ""], ["resume.html", "resume.html"], ["links.html", "links.html"]]) {
  assert.ok(readFileSync(resolve(root, file), "utf8").includes(`rel="canonical" href="https://cdexswzaq0110.github.io/${canonical}"`));
}
/* The lab intro states a count in prose; it drifted once when cards were
   added, so hold it to the number of cards actually on the page. */
const WORDS = ["Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight"];
const ZH_WORDS = ["零", "一", "二", "三", "四", "五", "六", "七", "八"];
const labCards = [...html.matchAll(/class="lab-card/g)].length;
const labIntro = html.match(/<p data-split="words" data-zh="([^"]+)">([^<]+)<\/p>\s*<p class="section-count"><span data-zh="AI 協作">AI-assisted</);
assert.ok(labIntro, "Lab intro paragraph not found");
assert.ok(labIntro[2].startsWith(`${WORDS[labCards]} ideas`),
  `Lab intro says "${labIntro[2].split(" ")[0]}" but there are ${labCards} cards`);
assert.ok(labIntro[1].startsWith(`${ZH_WORDS[labCards]}個`),
  `Chinese lab intro disagrees with ${labCards} cards`);

assert.ok(statSync(resolve(root, "google02af818ae84c33ec.html")).size > 0);
assert.ok(readFileSync(resolve(root, "robots.txt"), "utf8").includes("Sitemap: https://cdexswzaq0110.github.io/sitemap.xml"));

/* Course scores stay off the site. The résumé keeps one line with GPA and rank. */
for (const file of ["index.html", "links.html", "llms.txt", "script.js", "wisdom-vision.html"]) {
  assert.doesNotMatch(read(file), /GPA|系排|3 ?\/ ?206|3rd of 206|99 分/, `${file} must not lead with grades`);
}
assert.equal(read("resume.html").match(/3\/206/g).length, 1);

/* These are the tools a machine learning role asks for; keep the two lists complete. */
for (const file of ["index.html", "resume.html"]) {
  const skills = read(file).split(file === "index.html" ? 'class="skill-grid"' : 'id="skills-title"')[1].split("</section>")[0];
  for (const skill of ["scikit-learn", "XGBoost", "PyTorch", "TensorFlow/Keras", "YOLOv8", "OpenCV", "pandas", "NumPy", "MLflow", "Python", "C++", "SQL", "MySQL", "FastAPI", "Flask", "Docker", "Linux", "Git"]) {
    assert.ok(skills.includes(skill), `${file} is missing ${skill}`);
  }
}

/* The page behind the capstone: its figures, its sources and its translation. */
const choices = read("wisdom-vision.html");
assert.equal(choices.match(/data-zh/g).length > 200, true, "Every sentence needs a Chinese version.");
for (const [, src] of choices.matchAll(/<img src="(assets\/[^"]+)"/g)) assert.ok(statSync(resolve(root, src)).size > 0, src);
for (const id of ["system", "obstacle", "positioning", "results", "today", "limits", "sources"]) {
  assert.ok(choices.includes(`id="${id}"`), `Missing section: ${id}`);
}
for (const [, id] of choices.matchAll(/href="#([^"]+)"/g)) assert.ok(choices.includes(`id="${id}"`), `Broken anchor: ${id}`);
for (const credit of ["graph_detection", "CC BY 4.0", "youtube.com/watch?v=Ky7if3Iho5M"]) assert.ok(choices.includes(credit), `Missing credit: ${credit}`);
assert.match(html, /href="assets\/Huang_Hua_Yu_Resume\.pdf"\s+download\b/);
assert.doesNotMatch(html, /href="notes/, "Notes are linked from links.html, not from the home page.");
assert.match(read("links.html"), /href="notes\.html"/);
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
assert.match(hero, /data-zh="黃樺裕">TerryH Huang</);
assert.match(hero, /data-zh="機器學習工程師">Machine Learning Engineer</);
assert.ok(hero.includes("computer vision") && hero.includes("電腦視覺") && hero.includes("韌體"),
  "The first screen must state the role and what the work is.");
for (const file of ["index.html", "resume.html", "links.html", "wisdom-vision.html", "llms.txt", "script.js"]) {
  assert.doesNotMatch(read(file), /求職|找工作|想找|正在找|open to work|looking for a (job|role|position)/i, `${file}: state the role, not the job hunt`);
}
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
assert.ok(!graph.some(item => item["@type"] === "FAQPage"));
assert.equal(person.alumniOf.name, "Tamkang University");
assert.ok(read("llms.txt").toLowerCase().includes(person.jobTitle.toLowerCase()));
const report = checkMetadata(choices, "wisdom-vision.html");
assert.equal(report.author["@id"], person["@id"]);
assert.equal(report.author.name, person.name);
for (const file of ["links.html", "resume.html"]) {
  const page = checkMetadata(readFileSync(resolve(root, file), "utf8"), file);
  assert.equal(page.about["@id"], person["@id"]);
  assert.equal(page.about.jobTitle, person.jobTitle);
  assert.equal(page.about.image, person.image);
}
const journal = checkMetadata(notes, "notes.html");
assert.equal(journal["@type"], "CollectionPage");
assert.equal(journal.author["@id"], person["@id"]);
assert.deepEqual(journal.hasPart.map(post => post.url),
  [...notes.matchAll(/<h3><a href="([^"]+)"/g)].map(match => base + match[1]));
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
assert.ok(statSync(resolve(root, "assets/Huang_Hua_Yu_Resume.pdf")).size > 0);
for (const file of ["index.html", "resume.html", "links.html", "script.js"]) {
  assert.ok(read(file).includes("https://www.linkedin.com/in/%E6%A8%BA%E8%A3%95-%E9%BB%83-terryh/"), file);
}
for (const file of ["index.html", "resume.html", "links.html", "wisdom-vision.html", "llms.txt", "script.js", "README.md"]) {
  assert.doesNotMatch(read(file), /linkedin\.com\/in\/huayu-huang/, file);
}
console.log("PASS: first screen, capstone and four labelled projects, technical choices page, full skill lists, no grades or job hunting, no retired work, lab count, portrait metadata, SEO, résumé access, and one LinkedIn address.");
