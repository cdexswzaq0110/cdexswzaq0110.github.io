const assert = require("node:assert/strict");
const { chromium } = require("playwright");

// Run against the local preview by default; the same checks can verify Pages.
const url = process.env.PORTFOLIO_URL || "http://127.0.0.1:8765/";

(async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const errors = [];
  const watch = (page) => {
    page.setDefaultTimeout(10000);
    page.on("pageerror", (error) => errors.push(error.message));
  };
  const ready = (page) => page.waitForFunction(() =>
    document.documentElement.classList.contains("motion-ready") &&
    document.querySelector(".hero").classList.contains("is-visible") &&
    !document.documentElement.classList.contains("is-loading"));
  const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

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

  async function checkBoundary(page, touch = false) {
    const canvas = page.locator("[data-knn-canvas]");
    const count = page.locator("[data-knn-count]");
    const status = page.locator("[data-knn-feedback]");
    const add = async (x, y) => {
      await canvas.scrollIntoViewIfNeeded();
      const box = await canvas.boundingBox();
      const position = { x: x * box.width, y: y * box.height };
      if (touch) await canvas.tap({ position });
      else await canvas.click({ position });
    };
    assert.equal(await count.textContent(), "22");
    await page.locator('[data-knn-class="1"]').click();
    await add(.92, .58);
    assert.equal(await count.textContent(), "23");
    assert.match(await status.textContent(), /Point 23 · Class B · Boundary unchanged/);
    await page.locator('[data-knn-class="0"]').click();
    await add(.82, .82);
    await add(.86, .78);
    await add(.88, .83);
    assert.equal(await count.textContent(), "26");
    assert.match(await status.textContent(), /Point 26 · Class A · Boundary moved/);
    if (!touch) {
      await page.locator("[data-lang-toggle]").click();
      assert.match(await status.textContent(), /第 26 點 · A 類 · 邊界移動/);
      assert.match(await page.locator(".lab-card-boundary .lab-readout").textContent(), /留一驗證準確率/);
      await page.locator("[data-lang-toggle]").click();
    }
    await page.locator("[data-knn-reset]").click();
    assert.equal(await count.textContent(), "22");
    assert.match(await status.textContent(), /without its own vote/);
    console.log("PASS: k-NN counts, unchanged and changed boundaries, reset", touch ? "touch" : "mouse");
  }

  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: "no-preference", locale: "en-US" });
    watch(page);
    await page.goto(url);
    await ready(page);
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

    const body = page.locator("#project-wisdom-vision .feature-body");
    await body.scrollIntoViewIfNeeded();
    await page.waitForFunction(() => document.querySelector(".feature-body").classList.contains("is-visible"));
    await page.locator(".feature-media img").evaluate(el => el.decode());
    assert.deepEqual(await page.locator(".feature-media img").evaluate(el => [el.naturalWidth, el.naturalHeight]), [768, 768]);
    console.log("PASS: desktop dot field, grain, inertial scroll and work reveal.");

    /* Language: an English browser starts in English, a Chinese one in
       Chinese, and a visitor's own choice survives a reload. */
    assert.equal(await page.locator("html").getAttribute("lang"), "en");
    assert.deepEqual(await page.locator("#hero-title .hero-line").allTextContents(), ["TerryH Huang", "Machine Learning Engineer"]);
    await page.locator("[data-lang-toggle]").click();
    assert.equal(await page.locator("html").getAttribute("lang"), "zh-Hant");
    assert.deepEqual(await page.locator("#hero-title .hero-line").allTextContents(), ["黃樺裕", "機器學習工程師"]);
    assert.match(await page.locator(".hero-lead").textContent(), /電腦視覺.*韌體.*視障者/);
    assert.match(await body.textContent(), /我負責.*今天重做/s);
    await page.reload();
    await ready(page);
    assert.equal(await page.locator("html").getAttribute("lang"), "zh-Hant", "The chosen language must persist.");
    await page.locator("[data-lang-toggle]").click();
    assert.match(await page.locator(".hero-lead").textContent(), /computer vision.*firmware/);
    for (const [locale, lang] of [["zh-TW", "zh-Hant"], ["zh-CN", "zh-Hant"], ["ja-JP", "en"]]) {
      const visitor = await browser.newContext({ locale });
      const first = await visitor.newPage();
      watch(first);
      await first.goto(url);
      assert.equal(await first.locator("html").getAttribute("lang"), lang, locale);
      await visitor.close();
    }
    console.log("PASS: browser language, language switch and remembered choice.");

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
    const line = page.locator(".term input");
    const log = page.locator(".term-log");
    for (const [command, expected] of [["capstone", /YOLOv8n[\s\S]*AprilTag/], ["projects", /Wisdom Vision[\s\S]*Coursework[\s\S]*Agora[\s\S]*AI-assisted/], ["whoami", /Machine Learning Engineer/], ["open nothing", /no project matches/]]) {
      await line.fill(command);
      await line.press("Enter");
      assert.match(await log.textContent(), expected, command);
    }
    assert.equal(await page.locator('.hero-actions a[download]').getAttribute("href"), "assets/Huang_Hua_Yu_Resume.pdf");
    const pdf = await page.request.get(new URL("assets/Huang_Hua_Yu_Resume.pdf", url).href);
    assert.equal(pdf.status(), 200);
    assert.equal((await pdf.body()).subarray(0, 5).toString(), "%PDF-");
    console.log("PASS: command menu, terminal capstone and projects, and real PDF download.");

    const reduced = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: "reduce" });
    watch(reduced);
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
    await Promise.all([reduced.waitForEvent("load"), reduced.locator("[data-motion-toggle]").click()]);
    await ready(reduced);
    assert.equal(await reduced.evaluate(() => localStorage.getItem("th-motion")), "on");
    assert.equal(await reduced.locator(".grain").evaluate(el => getComputedStyle(el).animationName), "grain-shift");
    console.log("PASS: explicit Motion Off/On with OS reduced-motion enabled.");

    const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "no-preference", locale: "en-US" });
    watch(mobile);
    await mobile.goto(url);
    await ready(mobile);
    await checkPortrait(mobile);
    assert.ok(await fits(mobile));
    await mobile.locator("#project-wisdom-vision .feature-body").scrollIntoViewIfNeeded();
    await mobile.waitForFunction(() => document.querySelector(".feature-body").classList.contains("is-visible"));
    assert.ok(await fits(mobile));
    await checkBoundary(mobile, true);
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

    const noJS = await browser.newPage({ javaScriptEnabled: false });
    await noJS.goto(url);
    await checkPortrait(noJS);
    assert.equal(await noJS.locator("[data-project]:visible").count(), 5);
    assert.ok(await noJS.locator(".hero-lead").isVisible());

    await page.goto(new URL("index.html#project-wisdom-vision", url).href);
    await ready(page);
    assert.ok(await page.locator("#project-wisdom-vision").evaluate(el => {
      const top = el.getBoundingClientRect().top;
      return top > 0 && top < innerHeight / 2;
    }), "The résumé's deep link must land on the capstone.");
    await page.goto(url);
    await ready(page);
    await checkBoundary(page);
    for (const file of ["resume.html", "links.html"]) {
      await page.goto(new URL(file, url).href);
      assert.ok(await page.locator('a[href="https://www.linkedin.com/in/%E6%A8%BA%E8%A3%95-%E9%BB%83-terryh/"]').count());
      assert.ok(await fits(page));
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
      }
    }
    console.log("PASS: technical choices page in two languages and two widths.");
    assert.deepEqual(errors, [], "No browser JavaScript errors.");
    console.log("PASS: no overflow, no-JS content, deep link, and profile links on all pages.");
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
