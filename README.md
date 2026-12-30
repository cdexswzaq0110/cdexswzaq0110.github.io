# TerryH Huang — Portfolio

Personal portfolio published with GitHub Pages.

## What is on the site

The homepage follows my résumé: job title, what I can work on and technical skills, four projects in full and six repositories, a machine learning system to play with, AI engineering notes, about me, and contact. Each project's name, category and link sit in a `data-project` element in `index.html`, and the command menu and the terminal read the same list.

[Wisdom Vision, technical choices](wisdom-vision.html) explains why each part and model was chosen, the December 2026 retest, and how I would rebuild it today. Scores and angle results on that page change only after the tests are run again. The marker images come from the public dataset graph_detection (CC BY 4.0), credited at the end of the page.

The site doesn't list grades by course. GPA appears once, under Education on the résumé page, worded as in the PDF. The homepage and `resume.html` hold the same skill list and the same project figures, so change both together. `resume.html` follows the PDF, so it has more detail per project. LinkedIn has one address, which `node tests/portfolio.mjs` checks.

Every first-time visitor sees English. The 「中」 button at the top right switches to Chinese, and the choice is remembered. The HTML holds the English text, with the Chinese in `data-zh`.

The résumé PDF is my own final version: English headings, Chinese text, a headshot, and a link on every project title. Its Word file isn't kept in this repository. The [résumé page](resume.html) shows the PDF on the page, followed by the same content as text. Phones can't show a PDF inside a page, so they get a link to it. Nothing on the site asks a visitor to download a file.

English is set in Consolas, which comes with Windows. Macs and phones use a similar fixed-width font of their own, and no font files are downloaded. Chinese keeps its own typefaces.

## System design

`#system-design` on the homepage lists the topics I studied and the choices made in the three prototypes of [build-moat-system-design-portfolio](https://github.com/cdexswzaq0110/build-moat-system-design-portfolio). The search figures (25, 24 and 17 of 32) come from its `eval/results/baseline/report.md`: Recall@1 of 0.781, 0.750 and 0.531.

## The machine learning system

`#lab` on the homepage is a small version of the movie review project that really trains in the browser. Six stages run in a loop: data, features, training, evaluation, serving and monitoring. Visitors can start from seven situations, such as too little data or users who change how they type, or move the sliders. Everything after the stage that changed is worked out again, and every number on screen comes from that run.

- [system.js](system.js) holds the model and the interface. The model is logistic regression on TF-IDF features, trained by stochastic gradient descent. One run takes about 50 milliseconds. The terminal's `train` and `predict` commands use the same code.
- [assets/movie-reviews.json](assets/movie-reviews.json) holds 2,000 training, 400 validation and 1,000 test reviews from the [Large Movie Review Dataset](https://ai.stanford.edu/~amaas/data/sentiment/) (Maas et al., 2011). It stores each review's label and which of 2,000 common words appear in it, not the text.
- `node tests/system.mjs` runs the same code outside the browser and checks each claim that the page makes, such as 85% on new reviews and 54% after users change.

## Articles and daily links

[AI engineering notes](notes.html) lists articles and daily links, newest first. The homepage shows the newest articles in the language that the visitor is reading, and the menu and the [links page](links.html) lead to the full list. Each article has its own address. The site is static HTML, with no login and no backend.

### Writing an article

Create `YYYY-MM-DD-short-name.md` in `notes/`, with lowercase letters, digits and hyphens in the short name. Put `# Title` on the first line. The first paragraph becomes the summary in the list. Separate paragraphs with blank lines. The generator supports `## Subheading`, `###`, blocks of code between triple backticks, `[Source name](https://example.com/path)` on a line of its own, and Markdown tables with a header and a separator row. Source links pass the same address check as the daily links. Any other syntax is shown as plain text. See [an existing article](notes/2026-12-12-what-to-ask-after-an-api-timeout.md) for an example.

### Choosing daily links from Agora

The raw JSON that Agora makes stays on the local machine. Preview it with Agora's `scripts/export-digest.mjs`, then name the site folder to import it. Publish only confirmed dates, titles and HTTPS sources. The links in the first issue were chosen by hand, and nothing is pushed or scheduled automatically. The example assumes that both projects sit in neighbouring folders. Adjust the file date, the item numbers and the site path.

```sh
# Windows PowerShell / Linux / WSL, from the Agora folder
node scripts/export-digest.mjs .agora-data/digests/2026-12-13.json 1,3
# Import only after reading the preview and checking that the links may be published
node scripts/export-digest.mjs .agora-data/digests/2026-12-13.json 1,3 ../github.io
```

You can also edit [notes/daily.json](notes/daily.json) directly. Entries for the same day share one `items` array. Write each title as `Name · description`, because the English homepage shows only the name. Leave out links with credentials, query strings, fragments or internal addresses. The generator checks the basic format, and a person still has to confirm that each link may be published.

### Build and check

```sh
# Windows PowerShell / Linux / WSL, from the site folder
node notes/build.mjs
node notes/build.mjs --check
node --check script.js
node --check system.js
node tests/portfolio.mjs
node tests/system.mjs
python -m http.server 8765 --bind 127.0.0.1
```

These were checked with Node.js 24. The build writes `notes.html`, `notes/*.html` and the full `sitemap.xml`. It updates only the section between `notes:begin` and `notes:end` in `index.html`. Edit the source files and publish the generated files with them. If `--check` reports outdated pages, build again and look at the difference. When an article is renamed or retired, check its old address and page by hand, because the generator never deletes files.

Run the build after adding a public HTML page or article. It scans static HTML, skips Google verification, 404 and noindex pages, and takes dated article URLs from the Markdown sources. Use a self-referencing canonical URL on each page. The 2026-12-30 release sets the initial sitemap dates for all 12 URLs. Newer articles use their publication date and update the homepage and notes list. Keep article publication dates intact. When a page changes significantly, update its sitemap date in `notes/build.mjs` without changing dates for unrelated pages.

Open the [local homepage](http://127.0.0.1:8765/) to check the content. In another terminal, run `node tests/motion.cjs`. Node must be able to load Playwright, and Chrome must be installed. The test covers the first screen, English by default and the language switch, the projects, the machine learning system, the résumé and technical choices pages, the command menu, the terminal, motion, mobile navigation and moving between articles. It prints `PASS` when everything works. To run some parts only, name them, for example `node tests/motion.cjs system mobile`. On a connection error, check the local server and `PORTFOLIO_URL` first. The test doesn't publish the site or check other sites.

## Search and AI citations

Keep `robots.txt` and `sitemap.xml` at the site root. After publishing, check that [robots.txt](https://cdexswzaq0110.github.io/robots.txt) returns HTTP 200 as plain text and [sitemap.xml](https://cdexswzaq0110.github.io/sitemap.xml) returns HTTP 200 as XML without redirects. If [Search Console](https://search.google.com/search-console/sitemaps?resource_id=https%3A%2F%2Fcdexswzaq0110.github.io%2F) reports a fetch failure, run URL Inspection's live test on the full sitemap URL. Check crawl permission and fetch status, then resubmit `sitemap.xml` under this site's HTTPS property. Check the last read date and discovered page count separately from the submission confirmation.

The first screen uses and preloads the coffee photo `assets/cappuccino.webp`. The small portrait in About is the unframed original from LinkedIn, `assets/huang-hua-yu-terryh.jpg` (720 × 900). When you replace it, keep the original proportions and make sure that the photo may be public and carries no location data. Update the About image, the share preview, ProfilePage.primaryImageOfPage, and Person.image on the homepage, résumé and links page together. Use only fixed addresses on this site.

The main job title is Machine Learning Engineer. When it changes, also check `llms.txt`, the introductions in both languages, the terminal's introduction and the structured data. Run `node tests/portfolio.mjs`, then check how the photo is cropped on desktop and mobile.

- **SEO**: the homepage, résumé, links page and articles share `https://cdexswzaq0110.github.io/#person`. The homepage's `ProfilePage.mainEntity` points to the author. The sitemap lists only the main address of each page. Check the person markup against [Google's profile page guide](https://developers.google.com/search/docs/appearance/structured-data/profile-page).
- **GEO**: each case keeps its project links, test conditions and limits, so that readers can trace them. When a figure changes, update both languages and the cited source. Search crawlers keep the public access settings. See [Google's AI search guide](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide) and [OpenAI's crawler notes](https://developers.openai.com/api/docs/bots).
- **AEO**: an article's title asks a concrete question, its first paragraph answers it, and examples and ways to check follow. The first paragraph is also the preview and the search description, and the date in the file name is the publication date. The generator writes the author, title, date and main address into [BlogPosting](https://developers.google.com/search/docs/appearance/structured-data/article). Don't keep drafts or private conversations in the public folder.

After publishing, use [Google Search Console](https://search.google.com/search-console) to check whether `sitemap.xml` and single pages are indexed. If there is earlier data, compare impressions, clicks and click-through rate for the same pages over the 28 days before and after, and look at name searches and technical questions separately. [AI Performance in Bing Webmaster Tools](https://blogs.bing.com/webmaster/2026/2/Introducing-AI-Performance-in-Bing-Webmaster-Tools-Public-Preview/) shows which addresses were cited and how often. Without a baseline, record the first full period. Being live, indexed, seen and cited are four separate measures.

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
[existing-project redesign guidance](https://github.com/Leonxlnx/taste-skill):
warm surfaces, clearer typography, a navigable index, and architectural project images.
It reuses the existing vanilla HTML, CSS, and JavaScript interaction layer.
Keep the project image transforms and the grid's velocity-driven skew when
adjusting gallery styles. Use `background-image`, not the `background` shorthand,
for filter color changes so the original sweeping fill animation is preserved.
