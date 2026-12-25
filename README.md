# TerryH Huang — Portfolio

Personal portfolio published with GitHub Pages.

## 機器學習工程師個人網站

首頁依序是職稱、畢業專題「智慧視界」、其他作品與課程練習、關於我與技能、五個互動圖。用 AI 協作的作品和互動圖都有標明。作品的名稱、類別和連結寫在 `index.html` 的 `data-project` 元素，指令選單和終端機都讀同一份。

[智慧視界技術選型](wisdom-vision.html) 說明每個零件和模型為什麼這樣選、2026 年 12 月的重測結果，以及今天會怎麼重做。頁上的分數和角度結果要重跑測試才能改。標記影像來自公開資料集 graph_detection（CC BY 4.0），出處寫在頁尾。

網站不列各科成績，只在履歷的學歷寫 GPA 和系排。技能以首頁和 `resume.html` 為準，改一處就兩處一起改。LinkedIn 只用一個網址，`node tests/portfolio.mjs` 會核對。

第一次來的人依瀏覽器語言顯示中文或英文，按過語言鈕之後記住選擇。HTML 內文是英文，中文放在 `data-zh`。

## AI 技術文章與每日情報

[AI 工程筆記](notes.html) 依日期倒序收錄文章與情報，入口在 [連結頁](links.html)，首頁不顯示。每篇文章有獨立網址。網站使用靜態 HTML，無需登入或執行後端。

### 寫文章

在 `notes/` 新建 `YYYY-MM-DD-英文短名.md`，短名可用小寫英文字母、數字和連字號。第一行放 `# 標題`，第一段會作為列表摘要。空行分段，支援 `## 小標題` 和三個反引號包住的多行程式碼。另支援 `###`、獨立成行的 `[來源名稱](https://example.com/path)` 與含標題和分隔列的 Markdown 表格。來源沿用每日情報的網址檢查。其他語法按純文字顯示。範例見 [現有文章](notes/2026-12-12-order-timeout.md)。

### 從 Agora 挑選每日情報

Agora 產生的原始 JSON 留在本機。使用其 `scripts/export-digest.mjs` 先預覽，再指定網站目錄匯入。只公開已確認的日期、標題和 HTTPS 來源。第一期是手選連結，沒有設定自動推送或排程。以下範例假設兩個專案在相鄰目錄，請依當日檔案、項目編號和網站路徑調整。

```sh
# Windows PowerShell / Linux / WSL，從 Agora 根目錄執行
node scripts/export-digest.mjs .agora-data/digests/2026-12-13.json 1,3
# 看過預覽並核對發布權限後才能匯入
node scripts/export-digest.mjs .agora-data/digests/2026-12-13.json 1,3 ../github.io
```

也可以直接編輯 [notes/daily.json](notes/daily.json)。同日條目放在同一個 `items` 陣列。含帳密、查詢參數、片段或內網位址的連結應先排除。產生器有基本格式檢查，公開權限仍需人工核對。

### 建置與驗證

```sh
# Windows PowerShell / Linux / WSL，從網站根目錄執行
node notes/build.mjs
node notes/build.mjs --check
node --check script.js
node tests/portfolio.mjs
python -m http.server 8765 --bind 127.0.0.1
```

使用 Node.js 24 驗證。建置會產生 `notes.html`、`notes/*.html`，並更新 `sitemap.xml` 的 `notes:begin` 至 `notes:end` 區段。只編輯來源檔，發布時一併納入生成頁。若 `--check` 報告內容過期，重新建置後檢查差異。文章改名或停用時需另行檢查舊網址與頁面，產生器不刪檔。

開啟 [本機首頁](http://127.0.0.1:8765/) 核對內容。在另一個終端機執行 `node tests/motion.cjs`，需讓 Node 能載入 Playwright 且本機已安裝 Chrome。測試檢查第一屏、瀏覽器語言、作品區、技術選型頁、指令選單、終端機、動效、手機導覽與文章往返。成功時輸出 `PASS`。連線錯誤時先檢查本機伺服器和 `PORTFOLIO_URL`。測試不會發布網站，也不會驗證外站內容。

## 搜尋曝光與 AI 引用

首屏沿用並預載咖啡照片 `assets/cappuccino.webp`。「關於我」的小幅個人照片使用 LinkedIn 無框原圖 `assets/huang-hua-yu-terryh.jpg`（720 × 900）。更新時保留原始比例，確認照片可公開且不含位置資訊。同步更新「關於我」圖片、分享預覽、ProfilePage.primaryImageOfPage 及首頁、履歷和連結頁的 Person.image。只使用網站上的固定網址。

主要職稱為 Machine Learning Engineer（機器學習工程師）。修改定位時同步檢查 `llms.txt`、中英文簡介、終端機自介與結構化資料。執行 `node tests/portfolio.mjs`，再查看桌機和手機的照片裁切。

- **SEO**　首頁、履歷、連結頁與文章共用 `https://cdexswzaq0110.github.io/#person`。首頁的 `ProfilePage.mainEntity` 指向作者。網站地圖只收錄各頁主要網址。用 [Google 個人資料頁指南](https://developers.google.com/search/docs/appearance/structured-data/profile-page) 核對人物標記。
- **GEO**　案例保留可追查的專案連結、實驗條件與限制。更新數據時同步修改中英文和引用來源。搜尋爬蟲沿用公開讀取設定，參考 [Google 的 AI 搜尋指南](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide) 與 [OpenAI 爬蟲說明](https://developers.openai.com/api/docs/bots)。
- **AEO**　文章標題提出具體問題，第一段直接回答，再補例子和驗證方法。第一段同時是預覽與搜尋描述，檔名日期用作發布日期。產生器將作者、標題、日期與主要網址寫入 [BlogPosting](https://developers.google.com/search/docs/appearance/structured-data/article)。不要在公開資料夾放草稿或私人對話。

發布後，用 [Google Search Console](https://search.google.com/search-console) 核對 `sitemap.xml` 和單篇網址索引狀態。若有歷史資料，按相同頁面比較更新前後各 28 天的曝光、點擊與點閱率，分開看姓名與技術問題查詢。另用 [Bing Webmaster Tools 的 AI Performance](https://blogs.bing.com/webmaster/2026/2/Introducing-AI-Performance-in-Bing-Webmaster-Tools-Public-Preview/) 查看被引用網址和引用次數。缺少基準時先記錄第一個完整週期。頁面上線、收錄、曝光、引用是不同指標。

## k-NN 互動驗證

開啟首頁的 `#lab`。先選 B 在白點深處點一下，點數從 22 增為 23，邊界可能不動。再選 A，在同一區連加三個相近的點，觀察改變分類的格數。按重設回到 22 點。背景依最近五點的多數決更新，格子濃淡也受票差影響。留一驗證會先排除受測點，四捨五入的百分比不一定隨每次點擊改變。瀏覽器測試涵蓋滑鼠、觸控、語言切換與重設。

## Historical notes for v3 (superseded by the instructions above)

### Preview and check

Serve this directory with `python -m http.server 8765 --bind 127.0.0.1`, then open
`http://127.0.0.1:8765/`. There is no build step or package install.

Run `node --check script.js` and `node tests/portfolio.mjs` before publishing.
The collection check covers project order, display names, repository destinations,
unique cover files, index anchors, filter totals, and retained SEO files.
For interface changes, also check filtering, index navigation, mobile menu,
keyboard focus, reduced motion, and a JavaScript-disabled page in a browser.

With Playwright available to Node and Google Chrome installed, run
`node tests/motion.cjs` against the preview. Set `PORTFOLIO_URL` to test another
deployment. This browser check samples actual frames for image parallax, card
tilt, inertial scrolling, grid skew, and the hero dot field; it also checks
filter transitions, the project counter, mobile, and reduced-motion behavior.
No browser-test dependency is shipped to the website.

Motion is enabled by default in the current owner-selected design, including
on a reduced-motion device. The footer's **Motion Off/On** control remembers the
visitor's explicit choice. The v3 content update does not change that behavior.

### Engineering cases (v3)

In v3 the homepage gained three bilingual, native `<details>` cases before the
project collection. They now cover House Prices, overfitting and C++ algorithms.
Each separates the problem, decision, evidence, and limitation, with direct
repository sources. The results are project records, not production claims;
the Agent Kernel default is explicitly a mock-backed demonstration.
The hero links directly to the cases and the existing résumé PDF. LinkedIn
uses one address across all pages, structured data, the command menu, and the
terminal.

The browser check also covers keyboard expansion, language switching, case
deep links, Grid/Map, command navigation, and the PDF response.
No new dependencies or image assets are required.

### Preserved version and rollback

Before this update, the complete site was tagged **`before-v3`** at
`cfc29b744160f051265620482671c0d00e9e2227`; the tag is also on GitHub.
The update is developed on `v3`. Existing image files, the PDF, gallery order,
color tokens, and motion-effect implementations are preserved. CSS additions
are scoped to the engineering cases and their links.

To inspect the exact changes, run `git diff before-v3 v3`.
If a rollback is requested after deployment, first check `git status`, then
revert the v3 content-update commit on `main` and run the checks before pushing.
Use `git revert`, not a force push or hard reset, so the history remains intact.
Do not revert subsequent unrelated commits. This documents a recovery path;
no rollback is performed by the update.

### Project collection (v3)

The homepage contains 14 entries in the curated order defined in `index.html`.
The project index and category controls navigate the same collection.
GitHub repository names appear beneath the shorter display titles.
Megumi's existing cover is retained; it is outside this homepage selection.

The September 2026 covers and generation prompts are documented in
[`docs/project-covers.md`](docs/project-covers.md).
The original SignalWeave cover remains at `assets/signalweave.webp`;
the new homepage cover is `assets/signalweave-v2.webp`.

The project gallery follows TasteSkill's
[existing-project redesign guidance](https://github.com/Leonxlnx/taste-skill/tree/main/skills/redesign-skill):
warm surfaces, clearer typography, a navigable index, and architectural project images.
It reuses the existing vanilla HTML, CSS, and JavaScript interaction layer.
Keep the project image transforms and the grid's velocity-driven skew when
adjusting gallery styles. Use `background-image`, not the `background` shorthand,
for filter color changes so the original sweeping fill animation is preserved.
