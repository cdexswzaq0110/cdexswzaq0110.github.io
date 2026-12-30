import { globSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { isIP } from "node:net";

const base = "https://cdexswzaq0110.github.io/";
const path = file => new URL(file, import.meta.url);
const read = file => readFileSync(path(file), "utf8").replaceAll("\r\n", "\n");
const escape = text => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;").replaceAll('"', "&quot;");

function validateDate(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) ||
      new Date(date).toISOString().slice(0, 10) !== date) throw Error("Invalid date: " + date);
}

// Match Agora's selected export. Raw digests may contain private fields.
function renderLink({ title, url }, label = text => `<span>${escape(text)}</span>`) {
  const source = new URL(url);
  const host = source.hostname;
  if (!title?.trim() || source.protocol !== "https:" || source.username || source.password ||
      source.search || source.hash || !host.includes(".") || isIP(host) ||
      /\.(local|internal|localhost)$/.test(host.replace(/\.$/, ""))) {
    throw Error("Use a title and a public HTTPS source without credentials, query or fragment");
  }
  return `<a class="source" href="${escape(source.href)}" rel="noreferrer">${label(title)}<span aria-hidden="true">↗</span></a>`;
}

// Titles read "Name · 說明". The English homepage keeps the name and 中 adds the rest.
const homeLabel = title => `<span data-zh="${escape(title)}">${escape(title.split(" · ")[0])}</span>`;

const days = JSON.parse(read("daily.json")).sort((a, b) => b.date.localeCompare(a.date));
const daily = days.map(({ date, items }, index) => {
  validateDate(date);
  if (!Array.isArray(items) || !items.length || date === days[index - 1]?.date) throw Error("Empty or duplicate digest: " + date);
  return `<section class="digest" lang="zh-Hant"><time datetime="${date}">${date}</time>
${items.map(item => renderLink(item)).join("\n")}</section>`;
});

// A deliberately small Markdown subset. Escape all author text, including code.
function parseArticle(file) {
  const date = file.slice(0, 10);
  validateDate(date);
  const [heading, ...lines] = read(file).trim().split("\n");
  if (!heading.startsWith("# ") || !heading.slice(2).trim()) throw Error("Missing title: " + file);
  const blocks = [];
  let table = [];
  function flushTable() {
    if (!table.length) return;
    const [header, divider, ...rows] = table;
    if (!rows.length || table.some(row => row.length !== header.length) ||
        !divider.every(cell => /^-{3,}$/.test(cell))) throw Error("Malformed table in " + file);
    const headings = header.map(cell => '<th scope="col">' + escape(cell) + '</th>').join("");
    const body = rows.map(([key, ...values]) =>
      '<tr><th scope="row">' + escape(key) + '</th>' + values.map(v => '<td>' + escape(v) + '</td>').join("") + '</tr>');
    blocks.push('<div class="table-wrap" tabindex="0" role="region" aria-label="' + escape(header.join(" · ")) +
      '"><table><thead><tr>' + headings + '</tr></thead><tbody>' + body.join("") + '</tbody></table></div>');
    table = [];
  }
  let paragraph = [];
  let code = null;
  let summary = "";
  function flush() {
    if (!paragraph.length) return;
    const text = paragraph.join(" ");
    summary ||= text;
    blocks.push(`<p>${escape(text)}</p>`);
    paragraph = [];
  }
  for (const line of lines) {
    if (code === null && line.startsWith("|") && line.endsWith("|")) {
      flush();
      table.push(line.slice(1, -1).split("|").map(cell => cell.trim()));
      continue;
    }
    flushTable();
    if (code !== null) {
      if (line.trim() !== "```") {
        code.push(line);
        continue;
      }
      blocks.push(`<pre tabindex="0"><code>${escape(code.join("\n"))}</code></pre>`);
      code = null;
    } else if (line.startsWith("```")) {
      flush();
      code = [];
    } else if (line.startsWith("### ")) {
      flush();
      blocks.push("<h3>" + escape(line.slice(4)) + "</h3>");
    } else if (line.startsWith("[") && line.endsWith(")")) {
      flush();
      const link = /^\[([^\]]+)\]\((https:\/\/\S+)\)$/.exec(line);
      if (!link) throw Error("Invalid source in " + file);
      blocks.push(renderLink({ title: link[1], url: link[2] }));
    } else if (line.startsWith("## ")) {
      flush();
      blocks.push(`<h2>${escape(line.slice(3))}</h2>`);
    } else if (!line.trim()) {
      flush();
    } else {
      paragraph.push(line.trim());
    }
  }
  flush();
  flushTable();
  if (code !== null || !blocks.length) throw Error("Unclosed code block or missing body: " + file);
  const id = file.slice(0, -3);
  const title = heading.slice(2).trim();
  // An article without CJK characters in its title is published as English.
  const lang = /[\u4e00-\u9fff]/.test(title) ? "zh-Hant" : "en";
  return { id, date, title, lang, summary, body: blocks.join("\n"), href: "notes/" + id + ".html" };
}

const articles = readdirSync(path(".")).filter(name => /^\d{4}-\d{2}-\d{2}-[a-z0-9-]+\.md$/.test(name))
  .sort().reverse().map(parseArticle);

function preview({ id, date, title, href, summary, lang }, full = true) {
  return `<article class="story${full ? "" : " story-brief"}" lang="${lang}" id="${id}">
<time datetime="${date}">${date}</time>
<h3><a href="${href}">${escape(title)} <span aria-hidden="true">↗</span></a></h3>
${full ? `<p>${escape(summary)}</p>\n` : ""}</article>`;
}

function columns() {
  return `<div class="journal-grid">
<section id="articles">
<h2>AI articles</h2>
${articles.map(article => preview(article)).join("\n")}
</section>
<section id="daily">
<h2>Daily intelligence</h2>
${daily.join("\n")}
</section>
</div>`;
}

const author = {
  "@type": "Person", "@id": base + "#person", name: "黃樺裕",
  alternateName: ["Huang Hua Yu", "TerryH Huang", "TerryH"], url: base,
};

function page(article) {
  const prefix = article ? "../" : "";
  const url = base + (article?.href || "notes.html");
  const lang = article?.lang || "en";
  const en = lang === "en";
  const name = article?.title || "AI engineering notes and daily intelligence";
  const title = escape(name) + " | 黃樺裕 (TerryH Huang)";
  const description = article?.summary || "AI engineering notes by TerryH Huang (黃樺裕) on LLM agents, testing and the software industry, plus daily intelligence picked with Agora.";
  const schema = {
    "@context": "https://schema.org",
    "@type": article ? "BlogPosting" : "CollectionPage",
    url, name, description, author, inLanguage: article ? lang : ["en", "zh-Hant"],
    isPartOf: { "@id": base + "#website" },
    ...(article ? {
      headline: name, datePublished: article.date, mainEntityOfPage: url,
    } : {
      hasPart: articles.map(post => ({ "@type": "BlogPosting", headline: post.title, url: base + post.href })),
    }),
  };
  // Prevent article text containing </script> from terminating the JSON-LD block.
  const json = JSON.stringify(schema, null, 2).replaceAll("<", "\\u003c");
  const byline = `<a rel="author" href="${prefix}index.html#about">${en ? "TerryH Huang (黃樺裕)" : "黃樺裕（TerryH Huang）"}</a>`;
  const content = article ? `<article class="reader">
<a class="back" href="../notes.html#${article.id}">${en ? "← AI articles" : "← AI 技術文章"}</a>
<h1>${escape(name)}</h1>
<div class="byline">${byline}<time datetime="${article.date}">${article.date}</time></div>
${article.body}
</article>` : `<h1>AI engineering notes<span>.</span></h1>
<p>${byline} writes about LLM agents, testing and the software industry, with daily intelligence picked with Agora. Some articles and the daily digest are in Traditional Chinese.</p>
${columns()}`;
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<meta name="author" content="黃樺裕 (TerryH Huang)">
<meta name="description" content="${escape(description)}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="${article ? "article" : "website"}">
<meta property="og:locale" content="${en ? "en_US" : "zh_TW"}">
<meta property="og:url" content="${url}">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${escape(description)}">
<meta property="og:image" content="${base}assets/covers/agora.webp">
<meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">${json}</script>
<link rel="stylesheet" href="${prefix}notes/style.css?v=6">
</head>
<body class="notes-page">
<header><a href="${prefix}index.html" lang="en">← Terry H.</a><nav aria-label="${en ? "Notes" : "筆記導覽"}"><a href="${prefix}notes.html#articles">${en ? "Articles" : "技術文章"}</a><a href="${prefix}notes.html#daily">${en ? "Daily intelligence" : "每日情報"}</a></nav></header>
<main>${content}</main>
<footer><a href="${prefix}index.html#work">${en ? "See my projects ↗" : "看專案 ↗"}</a><a href="#">${en ? "Back to top ↑" : "回到頁首 ↑"}</a></footer>
</body></html>
`;
}

// Only update explicitly marked regions in hand-maintained pages.
function insert(file, body) {
  const source = read(file);
  const region = /<!-- notes:begin -->[\s\S]*?<!-- notes:end -->/g;
  if (source.match(region)?.length !== 1) throw Error("Check notes markers in " + file);
  return source.replace(region, () => "<!-- notes:begin -->\n" + body + "\n      <!-- notes:end -->");
}

// The homepage shows the newest articles in the language the visitor is reading.
const written = { en: articles.filter(({ lang }) => lang === "en"), zh: articles.filter(({ lang }) => lang !== "en") };
const newest = lang => `<div data-only="${lang}">
${written[lang].slice(0, 5).map((article, index) => preview(article, !index)).join("\n")}
</div>`;
const excerpt = `<div class="journal-grid">
<section id="articles">
<h2><a href="notes.html#articles" data-zh="AI 技術文章 →">AI articles →</a></h2>
${newest("en")}
${newest("zh")}
<a class="text-link" href="notes.html#articles" data-zh="全部 ${articles.length} 篇，其中 ${written.en.length} 篇是英文 →">All ${articles.length} articles, ${written.zh.length} in Chinese →</a>
</section>
<section id="daily">
<h2><a href="notes.html#daily" data-zh="每日情報 →">Daily intelligence →</a></h2>
<section class="digest"><time datetime="${days[0].date}">${days[0].date}</time>
${days[0].items.map(item => renderLink(item, homeLabel)).join("\n")}</section>
</section>
</div>`;
const home = `      <section class="section journal" id="notes" aria-labelledby="notes-title">
        <div class="container">
          <div class="section-heading">
            <h2 id="notes-title" data-zh="AI 工程筆記">AI engineering notes</h2>
            <span aria-hidden="true"></span>
          </div>
${excerpt.replace(/^/gm, "          ")}
        </div>
      </section>`;

// Keep the release date stable across rebuilds. New articles also update both lists.
const releaseDate = "2026-12-30";
const listDate = [releaseDate, articles[0]?.date ?? "", days[0].date].sort().at(-1);
const routes = new Map([["", listDate], ["notes.html", listDate]]);
const pages = globSync("**/*.html", { cwd: path("../"), exclude: ["**/node_modules/**", "notes/????-??-??-*.html"] });
for (const file of pages.sort()) {
  const name = file.replaceAll("\\", "/");
  if (routes.has(name) || /^(index|404|google[0-9a-f]+)\.html$/.test(name)) continue;
  const encoded = name.split("/").map(encodeURIComponent).join("/");
  const source = read("../" + encoded);
  if (/<meta\b[^>]*\bnoindex\b/i.test(source)) continue;
  const href = encoded.replace(/\/index\.html$/, "/");
  routes.set(href, releaseDate);
}
// Source articles include new posts on the first build and exclude retired HTML files.
for (const { href, date } of articles) routes.set(href, date > releaseDate ? date : releaseDate);
const urls = [...routes].map(([href, date]) =>
  `  <url>
    <loc>${escape(base + href)}</loc>
    <lastmod>${date}</lastmod>
  </url>`).join("\n");
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;
const outputs = new Map([
  ["../index.html", insert("../index.html", home)],
  ["../sitemap.xml", sitemap],
  ["../notes.html", page()],
  ...articles.map(article => [article.id + ".html", page(article)]),
]);

for (const [file, html] of outputs) {
  if (process.argv.includes("--check")) {
    if (read(file) !== html) throw Error("Run node notes/build.mjs to update " + file);
  } else {
    writeFileSync(path(file), html);
  }
}
console.log(`OK: ${articles.length} articles, ${days.length} digests, ${outputs.size} pages/files`);
