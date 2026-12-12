import { readFileSync, readdirSync, writeFileSync } from "node:fs";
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
function renderLink({ title, url }) {
  const source = new URL(url);
  const host = source.hostname;
  if (!title?.trim() || source.protocol !== "https:" || source.username || source.password ||
      source.search || source.hash || !host.includes(".") || isIP(host) ||
      /\.(local|internal|localhost)$/.test(host.replace(/\.$/, ""))) {
    throw Error("Use a title and a public HTTPS source without credentials, query or fragment");
  }
  return `<a class="source" href="${escape(source.href)}" rel="noreferrer"><span>${escape(title)}</span><span aria-hidden="true">↗</span></a>`;
}

const days = JSON.parse(read("daily.json")).sort((a, b) => b.date.localeCompare(a.date));
const daily = days.map(({ date, items }, index) => {
  validateDate(date);
  if (!Array.isArray(items) || !items.length || date === days[index - 1]?.date) throw Error("Empty or duplicate digest: " + date);
  return `<section class="digest" lang="zh-Hant"><time datetime="${date}">${date}</time>
${items.map(renderLink).join("\n")}</section>`;
});

// A deliberately small Markdown subset. Escape all author text, including code.
function parseArticle(file) {
  const date = file.slice(0, 10);
  validateDate(date);
  const [heading, ...lines] = read(file).trim().split("\n");
  if (!heading.startsWith("# ") || !heading.slice(2).trim()) throw Error("Missing title: " + file);
  const blocks = [];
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
  if (code !== null || !blocks.length) throw Error("Unclosed code block or missing body: " + file);
  const id = file.slice(0, -3);
  return { id, date, title: heading.slice(2).trim(), summary, body: blocks.join("\n"), href: "notes/" + id + ".html" };
}

const articles = readdirSync(path(".")).filter(name => /^\d{4}-\d{2}-\d{2}-[a-z0-9-]+\.md$/.test(name))
  .sort().reverse().map(parseArticle);

function preview({ id, date, title, href, summary }) {
  return `<article class="story" lang="zh-Hant" id="${id}">
<time datetime="${date}">${date}</time>
<h3><a href="${href}">${escape(title)} <span aria-hidden="true">↗</span></a></h3>
<p>${escape(summary)}</p>
</article>`;
}

function columns(home) {
  const articleHeading = home ? '<a href="notes.html#articles" data-zh="AI 技術文章 →">AI articles →</a>' : 'AI 技術文章';
  const dailyHeading = home ? '<a href="notes.html#daily" data-zh="每日情報 →">Daily intelligence →</a>' : '每日情報';
  return `<div class="journal-grid">
<section id="articles">
<h2>${articleHeading}</h2>
${(home ? articles.slice(0, 1) : articles).map(preview).join("\n")}
</section>
<section id="daily">
<h2>${dailyHeading}</h2>
${(home ? daily.slice(0, 1) : daily).join("\n")}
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
  const name = article?.title || "AI 工程筆記與每日情報";
  const title = escape(name) + " | 黃樺裕 (TerryH Huang)";
  const description = article?.summary || "黃樺裕的 AI 工程筆記，記錄 LLM Agent 的工具調用、工作流與驗收方法，並整理從 Agora 挑選的每日情報。";
  const schema = {
    "@context": "https://schema.org",
    "@type": article ? "BlogPosting" : "CollectionPage",
    url, name, description, author, inLanguage: "zh-Hant",
    isPartOf: { "@id": base + "#website" },
    ...(article ? {
      headline: name, datePublished: article.date, mainEntityOfPage: url,
    } : {
      hasPart: articles.map(post => ({ "@type": "BlogPosting", headline: post.title, url: base + post.href })),
    }),
  };
  // Prevent article text containing </script> from terminating the JSON-LD block.
  const json = JSON.stringify(schema, null, 2).replaceAll("<", "\\u003c");
  const byline = `<a rel="author" href="${prefix}index.html#about">黃樺裕（TerryH Huang）</a>`;
  const content = article ? `<article class="reader">
<a class="back" href="../notes.html#${article.id}">← AI 技術文章</a>
<h1>${escape(name)}</h1>
<div class="byline">${byline}<time datetime="${article.date}">${article.date}</time></div>
${article.body}
</article>` : `<h1>AI 工程筆記<span>.</span></h1>
<p>${byline}記錄 LLM Agent 的工具調用、工作流與驗收方法，並整理從 Agora 挑選的每日情報。</p>
${columns(false)}`;
  return `<!doctype html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<meta name="author" content="黃樺裕 (TerryH Huang)">
<meta name="description" content="${escape(description)}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="${article ? "article" : "website"}">
<meta property="og:locale" content="zh_TW">
<meta property="og:url" content="${url}">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${escape(description)}">
<meta property="og:image" content="${base}assets/covers/agora.webp">
<meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">${json}</script>
<link rel="stylesheet" href="${prefix}notes/style.css?v=3">
</head>
<body class="notes-page">
<header><a href="${prefix}index.html" lang="en">← Terry H.</a><nav aria-label="筆記導覽"><a href="${prefix}notes.html#articles">技術文章</a><a href="${prefix}notes.html#daily">每日情報</a></nav></header>
<main>${content}</main>
<footer><a href="${prefix}index.html#work">查看作品 ↗</a><a href="#">回到頁首 ↑</a></footer>
</body></html>
`;
}

// Only update explicitly marked regions in hand-maintained pages.
function insert(file, body) {
  const source = read(file);
  const region = /<!-- notes:begin -->[\s\S]*?<!-- notes:end -->/g;
  if (source.match(region)?.length !== 1) throw Error("Check notes markers in " + file);
  return source.replace(region, () => "<!-- notes:begin -->\n" + body + "\n" + (file.endsWith(".xml") ? "  " : "      ") + "<!-- notes:end -->");
}

const home = `      <section class="section journal" id="notes" aria-labelledby="notes-title">
        <div class="container">
          <div class="section-heading">
            <h2 id="notes-title" data-zh="AI 工程筆記">AI engineering notes</h2>
            <span aria-hidden="true"></span>
          </div>
${columns(true).replace(/^/gm, "          ")}
        </div>
      </section>`;
const urls = ["notes.html", ...articles.map(a => a.href)].map(href =>
  `  <url><loc>${base}${href}</loc></url>`).join("\n");
const outputs = new Map([
  ["../index.html", insert("../index.html", home)],
  ["../sitemap.xml", insert("../sitemap.xml", urls)],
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
