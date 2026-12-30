import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const html = readFileSync(resolve(root, "index.html"), "utf8");
const read = (file) => readFileSync(resolve(root, file), "utf8").replaceAll("\r\n", "\n");

/* Four projects are shown in full and six as a list. */
const projects = [...html.matchAll(/id="(project-[^"]+)"[^>]*data-title="([^"]+)"[^>]*data-kind="([^"]+)"[^>]*data-href="([^"]+)"/g)]
  .map(([, id, title, kind, href]) => [id, title, kind, href]);
const hub = "https://github.com/cdexswzaq0110/";
const movieCode = hub + "machine-learning-labs/blob/main/Machine%20Learning%20with%20PyTorch%20and%20Scikit-Learn/ML_6.py";
const houseCode = hub + "deep-learning-labs/blob/main/House%20price%20prediction%20model.ipynb";
assert.deepEqual(projects, [
  ["project-wisdom-vision", "Wisdom Vision", "Capstone", "wisdom-vision.html"],
  ["project-newsbrief", "NewsBrief", "NLP", hub + "newsbrief"],
  ["project-movie-reviews", "Movie review sentiment", "Machine learning", movieCode],
  ["project-house-price", "House price prediction", "Deep learning", houseCode],
  ["project-build-moat", "System design portfolio", "System design", hub + "build-moat-system-design-portfolio"],
  ["project-machine-learning-labs", "Machine Learning Labs", "Machine learning", hub + "machine-learning-labs"],
  ["project-deep-learning-labs", "Deep Learning Labs", "Deep learning", hub + "deep-learning-labs"],
  ["project-data-structures", "Data Structures &amp; Algorithms", "C++", hub + "data-structures-algorithms"],
  ["project-indoor-positioning", "Indoor positioning rebuild", "Computer vision", hub + "Indoor-Positioning-System"],
  ["project-agora", "Agora", "Developer tools", hub + "Agora"],
]);
for (const [id, , , href] of projects) {
  const [before, after] = html.split(`id="${id}"`);
  const row = after.split(/<li [^<]*$/.test(before) ? "</li>" : "</article>")[0];
  assert.ok(row.includes(`href="${href}"`), `${id} must link to its work`);
}
/* The first four follow the résumé, in its order and with its numbers. */
const feature = html.split('id="project-wisdom-vision"')[1].split("</article>")[0];
for (const [, src, alt] of feature.matchAll(/<img src="([^"]+)"[^>]*?alt="([^"]+)"/gs)) {
  assert.ok(statSync(resolve(root, src)).size > 0, `Missing image: ${src}`);
  assert.ok(alt.length > 20, `Missing descriptive alt text: ${src}`);
}
assert.ok(feature.includes("I was responsible for") && feature.includes("我負責"), "A team project must say which part is mine.");
assert.ok(feature.includes('href="wisdom-vision.html"') && feature.includes("模型改進"), "Link the technical choices and say what the retest changed.");
for (const file of ["index.html", "resume.html"]) {
  for (const fact of ["615", "0.947", "50,000 IMDb", "0.90", "0.89", "21,613", "12.7%", "25 of 32", "522-hour", "1,508", "78.8%", "5.3 seconds"]) {
    assert.ok(read(file).includes(fact), `${file} is missing ${fact}`);
  }
}

/* Retired work and claims must not come back on any public page. */
for (const file of ["index.html", "resume.html", "links.html", "llms.txt", "script.js", "system.js"]) {
  assert.doesNotMatch(read(file), /House[- ]Prices|Kaggle|Titanic|VeloGuard|OrdoStack|Agent Kernel|前 ?1%|top 1%|LLM 應用工程師/i, file);
}
for (const [file, canonical] of [["index.html", ""], ["resume.html", "resume.html"], ["links.html", "links.html"]]) {
  assert.ok(readFileSync(resolve(root, file), "utf8").includes(`rel="canonical" href="https://cdexswzaq0110.github.io/${canonical}"`));
}
/* The machine learning system: six stages, real data, and an honest label. */
const system = html.split('id="lab"')[1].split("</section>")[0];
const design = html.split('id="system-design"')[1].split("</section>")[0];
for (const topic of ["Load balancing", "sharding", "CAP theorem", "Message queues", "rate limiting", "observability", "RAG",
  "in 25, hybrid in 24 and keyword in 17"]) assert.ok(design.includes(topic), topic);
assert.deepEqual([...system.matchAll(/data-stage="([^"]+)"/g)].map(([, stage]) => stage),
  ["data", "features", "train", "evaluate", "serve", "monitor"]);
assert.ok(statSync(resolve(root, system.match(/data-system="([^"]+)"/)[1])).size > 0);
assert.ok(system.includes("Large Movie Review Dataset"), "Credit the dataset.");
assert.ok(html.includes('src="system.js?'), "The system needs its script.");

assert.ok(statSync(resolve(root, "google02af818ae84c33ec.html")).size > 0);
assert.ok(readFileSync(resolve(root, "robots.txt"), "utf8").includes("Sitemap: https://cdexswzaq0110.github.io/sitemap.xml"));
assert.match(read("robots.txt"), /^User-agent: \*\nAllow: \/\n/);

/* Course scores stay off the site. The résumé page repeats the PDF's one line. */
for (const file of ["index.html", "links.html", "llms.txt", "script.js", "system.js", "wisdom-vision.html"]) {
  assert.doesNotMatch(read(file), /GPA|系排|3 ?\/ ?206|3rd of 206|99 分/, `${file} must not lead with grades`);
}
assert.equal(read("resume.html").match(/GPA 3\.95\/4\.00/g).length, 2, "GPA appears once in each language.");

/* The résumé's skill list, on both pages. */
for (const file of ["index.html", "resume.html"]) {
  const skills = read(file).split('class="skill-table"')[1].split("</dl>")[0];
  for (const skill of ["Python", "C/C++", "SQL", "C#", "Java", "scikit-learn", "XGBoost", "PyTorch", "TensorFlow/Keras", "OpenCV", "YOLO", "RAG", "LangChain",
    "Hugging Face", "Tool Calling", "Claude Code", "Codex", "Docker", "Kubernetes", "MLflow", "CI/CD", "Git/GitHub", "Linux", "pandas", "NumPy",
    "FastAPI", "Flask", "REST API", "MySQL", "PostgreSQL", "Oracle", "AWS"]) {
    assert.ok(skills.includes(skill), `${file} is missing ${skill}`);
  }
}

/* The page behind the capstone: its figures, its sources and its translation. */
const choices = read("wisdom-vision.html");
assert.equal(choices.match(/data-zh/g).length > 200, true, "Every sentence needs a Chinese version.");
// 825 is the whole public dataset; the 2024 model was trained on 615 of those images.
assert.doesNotMatch(choices + readFileSync(resolve(root, "resume.html"), "utf8"), /825 張影像|(?:trained|fine-tuned) on 825/);
// Visitors start in English whatever their browser language, and 中 switches.
assert.doesNotMatch(read("script.js"), /navigator\.languages?/);
// The contest is Chihlee University of Technology's 全國程式力競賽, and older drafts had the name wrong.
assert.doesNotMatch(read("resume.html"), /全國程式設計競賽|National Programming Contest/);
for (const [, src] of choices.matchAll(/<img src="(assets\/[^"]+)"/g)) assert.ok(statSync(resolve(root, src)).size > 0, src);
for (const id of ["system", "obstacle", "positioning", "results", "today", "limits", "sources"]) {
  assert.ok(choices.includes(`id="${id}"`), `Missing section: ${id}`);
}
for (const [, id] of choices.matchAll(/href="#([^"]+)"/g)) assert.ok(choices.includes(`id="${id}"`), `Broken anchor: ${id}`);
for (const credit of ["graph_detection", "CC BY 4.0", "youtube.com/watch?v=Ky7if3Iho5M"]) assert.ok(choices.includes(credit), `Missing credit: ${credit}`);
/* Nobody is asked to download anything: the home page links to the résumé
   page, which shows the PDF itself and links to it for phones. */
for (const file of ["index.html", "links.html", "resume.html"]) assert.doesNotMatch(read(file), /\sdownload\b/, `${file} must not offer a download`);
assert.doesNotMatch(html + read("script.js").split("function initResumePdf")[0], /\.pdf/);
assert.match(html, /href="resume\.html"/);
assert.match(read("resume.html"), /data-pdf-frame="assets\/Huang_Hua_Yu_Resume\.pdf/);
assert.match(read("resume.html"), /<a class="text-link" href="assets\/Huang_Hua_Yu_Resume\.pdf"/);
/* Articles stay one click from the home page: both menus, the side dots and a
   section that shows each reader the articles written in their language. */
for (const menu of ["site-nav", "nav-sheet-links"]) {
  assert.ok(html.split(`class="${menu}"`)[1].split("</nav>")[0].includes('href="notes.html"'), `${menu} must link to the articles.`);
}
assert.ok(html.split('class="section-rail"')[1].split("</nav>")[0].includes('href="#notes"'));
const excerpt = html.split("<!-- notes:begin -->")[1].split("<!-- notes:end -->")[0];
const written = (lang) => excerpt.split(`data-only="${lang}"`)[1].split("</div>")[0];
for (const lang of ["en", "zh"]) assert.match(written(lang), /<h3><a href="notes\/[^"]+\.html">/, `The home page must list ${lang} articles.`);
assert.doesNotMatch(excerpt.replace(/data-zh="[^"]*"/g, "").replace(written("zh"), ""), /[\u4e00-\u9fff]/, "The English home page must read in English.");
assert.match(read("links.html"), /href="notes\.html"/);
const notes = readFileSync(resolve(root, "notes.html"), "utf8");
for (const target of ["articles", "daily"]) assert.ok(notes.includes('id="' + target + '"'));
assert.ok(!notes.includes("127.0.0.1"));
const sitemap = readFileSync(resolve(root, "sitemap.xml"), "utf8");
const base = "https://cdexswzaq0110.github.io/";
assert.ok(sitemap.includes('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'));
const locations = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]);
assert.equal(new Set(locations).size, locations.length, "Sitemap locations must be unique.");
assert.equal(sitemap.match(/<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/g)?.length, locations.length);
for (const url of locations) {
  assert.ok(url.startsWith(base));
  assert.doesNotMatch(url, /\/(?:google[0-9a-f]+|404|index)\.html$|[?#]/);
  const file = decodeURIComponent(url.slice(base.length)) + (url.endsWith("/") ? "index.html" : "");
  assert.ok(read(file).includes(`rel="canonical" href="${url}"`), url);
}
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
assert.equal(person.name, "黃樺裕");
assert.equal(person.url, base);
assert.equal(person.alumniOf.alternateName, "淡江大學");
assert.ok(person.sameAs.includes("https://github.com/cdexswzaq0110"));
for (const alias of ["TerryH Huang", "Terry Huang", "TerryH", "cdexswzaq0110"]) {
  assert.ok(person.alternateName.includes(alias), alias);
}
const title = "黃樺裕 (TerryH Huang) | Machine Learning Engineer in Taipei";
assert.ok(html.includes(`<title>${title}</title>`));
assert.equal(html.match(/property="og:title"\s+content="([^"]+)"/)?.[1], title);
const description = html.match(/name="description"\s+content="([^"]+)"/)[1];
for (const term of ["黃樺裕 (TerryH Huang)", person.jobTitle, "淡江大學資訊管理學系", "機器學習", "深度學習", "LLM", "系統設計", "cdexswzaq0110"]) {
  assert.ok(description.includes(term), term);
}
assert.equal(html.match(/property="og:description"\s+content="([^"]+)"/)[1], description);
const hero = html.split('id="top"')[1].split("</section>")[0];
const lead = hero.match(/<p class="hero-lead"[^>]*>([\s\S]*?)<\/p>/)[1];
assert.match(lead, /黃樺裕.*cdexswzaq0110/);
assert.match(hero, /data-zh="黃樺裕">TerryH Huang</);
assert.match(hero, /data-zh="機器學習工程師">Machine Learning Engineer</);
assert.ok(hero.includes("machine learning and deep learning") && hero.includes("機器學習與深度學習") && hero.includes("資料結構與演算法"),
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
console.log("PASS: first screen, four projects and six repositories, technical choices page, machine learning system, full skill lists, no grades or job hunting, no retired work, no download buttons, portrait metadata, SEO, and one LinkedIn address.");
