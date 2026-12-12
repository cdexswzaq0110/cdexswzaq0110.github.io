import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
const root = fileURLToPath(new URL(".", import.meta.url));
const read = file => readFileSync(join(root, file), "utf8");
const escape = s => s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
const daily = JSON.parse(read("daily.json")).sort((a,b)=>b.date.localeCompare(a.date));
const links = daily.map(({date,items})=>{
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw Error("Invalid digest date");
  return `<section><time>${date}</time>${items.map(({title,url})=>{
    const source = new URL(url);
    if(source.protocol!=="https:" || source.username || source.password || source.search) throw Error("Use a public HTTPS link without credentials or query parameters");
    return `<a href="${escape(source.href)}" rel="noreferrer">${escape(title)} <span>↗</span></a>`;
  }).join("\n")}</section>`;
}).join("\n");
const articles = readdirSync(root).filter(f=>/^\d{4}-\d{2}-\d{2}-[a-z0-9-]+\.md$/.test(f)).sort().reverse().map(file=>{
  const [title,...body]=read(file).trim().split(/\r?\n\s*\r?\n/);
  if(!title.startsWith("# ")||!body.length) throw Error("Missing title or body in "+file);
  const id=file.slice(0,-3);
  const content=body.map(p=>p.startsWith("## ")?`<h3>${escape(p.slice(3))}</h3>`:`<p>${escape(p)}</p>`).join("\n");
  return `<article id="${id}"><time>${file.slice(0,10)}</time><h2><a href="#${id}">${escape(title.slice(2))}</a></h2>${content}</article>`;
}).join("\n");
const html=`<!doctype html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>AI 工程筆記與每日情報 · Terry H.</title>
<meta name="description" content="從需求設計到測試與維運，記錄 AI 工程決策和開源工具。">
<link rel="stylesheet" href="notes/style.css">
</head>
<body>
<header><a href="index.html" lang="en">← Terry H.</a><nav><a href="#articles">技術文章</a><a href="#daily">每日情報</a></nav></header>
<main><h1>AI 工程筆記<span>.</span></h1>
<div class="columns"><section id="articles" aria-label="技術文章"><div class="label">01　技術文章</div>${articles}</section>
<aside id="daily"><div class="label">02　每日情報</div>${links}</aside></div></main>
<footer><a href="index.html#work">查看作品 ↗</a><a href="#">回到頁首 ↑</a></footer>
</body></html>
`;
if(process.argv.includes("--check")) {
  if(read("../notes.html").replaceAll("\r\n","\n")!==html) throw Error("Run node notes/build.mjs");
} else writeFileSync(join(root,"../notes.html"),html);
