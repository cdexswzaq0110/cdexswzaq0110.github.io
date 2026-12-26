/* ===============================================================
   TerryH Huang — portfolio interaction layer
   Dependency-free. Every effect is additive: with JavaScript off,
   reduced motion on, or a coarse pointer, the page stays complete,
   readable and crawlable.
   =============================================================== */

const root = document.documentElement;
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
const coarsePointer = window.matchMedia("(pointer: coarse)").matches;

/* This is a motion-led portfolio, so the full layer is the default and the
   owner has asked for it explicitly, knowing this overrides the OS setting.
   The only way out is the footer toggle; the choice is remembered, and only
   ever in the visitor's own browser. */
function motionChoice() {
  try {
    return window.localStorage.getItem("th-motion");
  } catch (error) {
    return null;
  }
}

const motion = motionChoice() !== "off";

const clamp = (value, minimum, maximum) => Math.min(Math.max(value, minimum), maximum);
const lerp = (from, to, amount) => from + (to - from) * amount;

/* ---------------------------------------------------------------
   1. One shared animation loop
   --------------------------------------------------------------- */

const frameTasks = new Set();
let frameId = null;
let lastFrame = 0;

function runFrame(now) {
  const delta = lastFrame ? clamp((now - lastFrame) / 16.667, 0.1, 4) : 1;
  lastFrame = now;

  frameTasks.forEach((task) => task(delta, now));

  frameId = frameTasks.size ? window.requestAnimationFrame(runFrame) : null;
}

function addFrameTask(task) {
  frameTasks.add(task);

  if (frameId === null) {
    lastFrame = 0;
    frameId = window.requestAnimationFrame(runFrame);
  }

  return () => frameTasks.delete(task);
}

/* ---------------------------------------------------------------
   2. Scroll state — position, progress, velocity
   --------------------------------------------------------------- */

const scrollState = { y: window.scrollY, velocity: 0, direction: 1, progress: 0 };

const hero = document.querySelector(".hero");
const heroVisual = document.querySelector(".hero-visual");

function updateScrollProgress() {
  const scrollRange = root.scrollHeight - window.innerHeight;
  const progress = scrollRange > 0 ? window.scrollY / scrollRange : 0;

  scrollState.progress = clamp(progress, 0, 1);
  root.style.setProperty("--scroll-progress", scrollState.progress);
  document.body.classList.toggle("has-scrolled", window.scrollY > 16);
}

function updateMotionEffects() {
  if (!hero || !motion) return;

  const heroRange = Math.max(hero.offsetHeight - window.innerHeight * 0.25, 1);
  const heroProgress = clamp(window.scrollY / heroRange, 0, 1);
  const heroTravel = window.innerWidth > 700 ? 46 : 24;

  root.style.setProperty("--hero-copy-y", `${heroProgress * -heroTravel}px`);
  root.style.setProperty("--hero-image-y", `${heroProgress * 24}px`);
  root.style.setProperty("--hero-opacity", 1 - heroProgress * 0.38);
}

function updatePageState() {
  updateScrollProgress();
  updateMotionEffects();
}

let scrollFrame;
window.addEventListener(
  "scroll",
  () => {
    if (scrollFrame) return;

    scrollFrame = window.requestAnimationFrame(() => {
      updatePageState();
      scrollFrame = undefined;
    });
  },
  { passive: true },
);
window.addEventListener("resize", updatePageState);

updatePageState();

/* Velocity + direction feed the marquee and the header. */
if (motion) {
  let smoothedVelocity = 0;
  let headerHidden = false;

  addFrameTask((delta) => {
    const y = window.scrollY;
    const raw = (y - scrollState.y) / delta;

    scrollState.y = y;
    smoothedVelocity = lerp(smoothedVelocity, raw, 0.18);
    scrollState.velocity = smoothedVelocity;

    if (Math.abs(raw) > 0.4) scrollState.direction = raw > 0 ? 1 : -1;

    const shouldHide = y > 420 && raw > 1.2;
    const shouldShow = raw < -1.2 || y < 120;

    if (shouldHide !== headerHidden && (shouldHide || shouldShow)) {
      headerHidden = shouldHide;
      document.body.classList.toggle("header-hidden", headerHidden);
    }
  });
}

/* ---------------------------------------------------------------
   3. Inertial scrolling (desktop pointers only)
   --------------------------------------------------------------- */

const smoothScroll = (() => {
  if (!motion || !finePointer.matches || coarsePointer) {
    return null;
  }

  let target = window.scrollY;
  let current = window.scrollY;
  let running = false;
  let programmatic = false;
  let stop = null;

  const limit = () => Math.max(root.scrollHeight - window.innerHeight, 0);

  function scrollsInternally(node) {
    while (node && node !== document.body && node !== root) {
      if (node instanceof Element) {
        const tag = node.tagName;

        if (tag === "IFRAME" || tag === "OBJECT" || tag === "EMBED" || tag === "TEXTAREA") return true;

        const overflow = window.getComputedStyle(node).overflowY;

        if ((overflow === "auto" || overflow === "scroll") && node.scrollHeight > node.clientHeight + 2) {
          return true;
        }
      }

      node = node.parentNode;
    }

    return false;
  }

  function frame(delta) {
    target = clamp(target, 0, limit());
    current = lerp(current, target, clamp(0.12 * delta, 0, 1));

    if (Math.abs(target - current) < 0.35) {
      current = target;
      stop?.();
      stop = null;
      running = false;
    }

    programmatic = true;
    window.scrollTo(0, current);
    programmatic = false;
  }

  function start() {
    if (running) return;

    running = true;
    stop = addFrameTask(frame);
  }

  function scrollTo(position) {
    target = clamp(position, 0, limit());
    start();
  }

  root.classList.add("lenis-active");

  window.addEventListener(
    "wheel",
    (event) => {
      if (event.ctrlKey || event.defaultPrevented || scrollsInternally(event.target)) return;

      const scale = event.deltaMode === 1 ? 18 : event.deltaMode === 2 ? window.innerHeight : 1;

      event.preventDefault();
      target = clamp(target + event.deltaY * scale, 0, limit());
      start();
    },
    { passive: false },
  );

  window.addEventListener(
    "scroll",
    () => {
      if (programmatic || running) return;

      target = window.scrollY;
      current = window.scrollY;
    },
    { passive: true },
  );

  window.addEventListener("resize", () => {
    target = clamp(target, 0, limit());
  });

  return { scrollTo, sync: () => { target = window.scrollY; current = window.scrollY; } };
})();

function headerOffset() {
  const header = document.querySelector(".site-header");
  return header ? header.offsetHeight + 24 : 24;
}

function goToAnchor(hash) {
  const id = hash.slice(1);
  const anchor = id ? document.getElementById(id) : null;

  if (!id) {
    if (smoothScroll) smoothScroll.scrollTo(0);
    else window.scrollTo({ top: 0, behavior: motion ? "smooth" : "auto" });
    return true;
  }

  if (!anchor) return false;

  // Use layout coordinates: an in-flight reveal transform must not shift the destination.
  let top = 0;
  for (let node = anchor; node; node = node.offsetParent) top += node.offsetTop;
  top -= anchor === hero ? 0 : headerOffset();

  if (smoothScroll) smoothScroll.scrollTo(top);
  else window.scrollTo({ top, behavior: motion ? "smooth" : "auto" });

  return true;
}

document.addEventListener("click", (event) => {
  const link = event.target instanceof Element ? event.target.closest('a[href*="#"]') : null;

  if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey) return;

  const destination = new URL(link.href, window.location.href);

  if (
    destination.origin !== window.location.origin ||
    destination.pathname !== window.location.pathname ||
    !destination.hash
  ) {
    return;
  }

  if (!goToAnchor(destination.hash)) return;

  event.preventDefault();
  window.history.pushState(null, "", destination.hash);
});

/* ---------------------------------------------------------------
   4. Intro curtain
   --------------------------------------------------------------- */

function playIntro() {
  const preloader = document.querySelector("[data-preloader]");

  if (!preloader || !root.classList.contains("is-loading")) {
    root.classList.remove("is-loading");
    preloader?.remove();
    return Promise.resolve();
  }

  const counter = preloader.querySelector("[data-preloader-count]");
  const bar = preloader.querySelector("[data-preloader-bar]");
  const panels = [...preloader.querySelectorAll(".preloader-panels i")];

  const stagger = coarsePointer ? 40 : 65;

  panels.forEach((panel, index) => panel.style.setProperty("--panel-delay", `${index * stagger}ms`));

  return new Promise((resolve) => {
    const started = performance.now();
    const duration = coarsePointer ? 620 : 1050;
    let finished = false;

    const finish = () => {
      if (finished) return;

      finished = true;
      remove();
      preloader.classList.add("is-done");
      root.classList.remove("is-loading");

      try {
        window.sessionStorage.setItem("th-intro", "1");
      } catch (error) {
        /* ignore — the intro simply replays next visit */
      }

      resolve();
      window.setTimeout(() => preloader.remove(), 1600);
    };

    const remove = addFrameTask((_, now) => {
      const progress = clamp((now - started) / duration, 0, 1);
      const eased = 1 - Math.pow(1 - progress, 3);

      if (counter) counter.textContent = String(Math.round(eased * 100)).padStart(2, "0");
      if (bar) bar.style.setProperty("--load", eased);

      if (progress >= 1) finish();
    });

    /* Never let the curtain outstay its welcome. */
    window.setTimeout(finish, coarsePointer ? 1600 : 2400);
  });
}

/* ---------------------------------------------------------------
   5. Split text
   --------------------------------------------------------------- */

function splitTextNodes(container, build) {
  [...container.childNodes].forEach((node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const parts = node.textContent.split(/(\s+)/).filter((part) => part.length);

      if (!parts.length) return;

      const fragment = document.createDocumentFragment();

      parts.forEach((part) => {
        if (/^\s+$/.test(part)) fragment.append(part);
        else fragment.append(build(part));
      });

      node.replaceWith(fragment);
      return;
    }

    if (node.nodeType === Node.ELEMENT_NODE) splitTextNodes(node, build);
  });
}

function maskWord(word) {
  const outer = document.createElement("span");
  const inner = document.createElement("span");

  outer.className = "split-word";
  inner.className = "split-inner";
  inner.textContent = word;
  outer.append(inner);

  return outer;
}

function charWord(word) {
  const outer = document.createElement("span");

  outer.className = "split-word";

  [...word].forEach((character) => {
    const span = document.createElement("span");

    span.className = "split-char";
    span.textContent = character;
    outer.append(span);
  });

  return outer;
}

function applySplit(element) {
  const mode = element.dataset.split;

  if (mode === "lines") {
    const lines = [...element.children].filter((child) => child.classList.contains("hero-line"));

    lines.forEach((line, index) => {
      const inner = document.createElement("span");

      inner.className = "split-inner";
      inner.append(...line.childNodes);
      line.append(inner);
      line.classList.add("split-line");
      line.style.setProperty("--split-delay", `${120 + index * 110}ms`);
    });

    return;
  }

  if (mode === "words") {
    splitTextNodes(element, maskWord);
    element.querySelectorAll(".split-word").forEach((word, index) => {
      word.style.setProperty("--split-delay", `${index * 28}ms`);
    });

    return;
  }

  if (mode === "chars") {
    element.setAttribute("aria-label", element.textContent.replace(/\s+/g, " ").trim());
    splitTextNodes(element, charWord);
    element.classList.add("split-chars");
    element.querySelectorAll(".split-char").forEach((character, index) => {
      character.style.setProperty("--split-delay", `${index * 18}ms`);
    });
  }
}

/* ---------------------------------------------------------------
   6. Reveal on scroll
   --------------------------------------------------------------- */

const heroDelays = new Map([
  [".hero-lead", 420],
  [".hero-actions", 510],
  [".status-pill", 590],
  [".hero-visual", 180],
]);

function initReveals() {
  document.querySelectorAll("[data-split]").forEach(applySplit);

  heroDelays.forEach((delay, selector) => {
    const item = document.querySelector(selector);

    if (!item) return;

    item.classList.add("hero-reveal");
    item.style.setProperty("--reveal-delay", `${delay}ms`);
  });

  const revealItems = document.querySelectorAll(
    ".section-heading, .section-intro, .skills-work ul, .skill-table, .feature-media, .feature-body > *, " +
      ".work-more, .design-topics, .design-choices, .sys-bar, .sys-card, .sys-foot, .about-intro, .about-copy, .record-column, .principles-grid article, " +
      ".resume-block, .publication-list > a, .link-groups > section, .page-hero .eyebrow, " +
      ".page-hero h1, .page-lead, .contact-grid > *, .footer-inner",
  );
  const aboutStatement = document.querySelector(".about-statement");
  const charTargets = [...document.querySelectorAll("[data-split='chars']")];

  revealItems.forEach((item) => item.classList.add("reveal"));
  aboutStatement?.classList.add("about-reveal");

  const observed = [...revealItems, ...charTargets, ...(aboutStatement ? [aboutStatement] : [])];

  root.classList.add("motion-ready");

  if (!("IntersectionObserver" in window)) {
    observed.forEach((item) => item.classList.add("is-visible"));
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;

        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      });
    },
    { rootMargin: "0px 0px -8%", threshold: 0.12 },
  );

  observed.forEach((item) => observer.observe(item));
}

/* ---------------------------------------------------------------
   7. Hero dot field
   --------------------------------------------------------------- */

function initHeroCanvas() {
  const canvas = document.querySelector("[data-hero-canvas]");
  const context = canvas?.getContext?.("2d");

  if (!canvas || !context || !hero) return;

  const spacing = 30;
  const pointer = { x: -999, y: -999, strength: 0 };
  let width = 0;
  let height = 0;
  let stop = null;

  function resize() {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const bounds = hero.getBoundingClientRect();

    width = bounds.width;
    height = bounds.height;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  function draw(_, now) {
    context.clearRect(0, 0, width, height);
    pointer.strength = lerp(pointer.strength, pointer.x < -500 ? 0 : 1, 0.08);

    const time = now * 0.00075;
    const columns = Math.ceil(width / spacing);
    const rows = Math.ceil(height / spacing);
    const radius = 170;

    for (let column = 0; column <= columns; column += 1) {
      for (let row = 0; row <= rows; row += 1) {
        const x = column * spacing;
        const y = row * spacing;
        const wave = Math.sin(x * 0.011 + y * 0.016 + time) * 0.5 + 0.5;

        let offsetX = 0;
        let offsetY = 0;
        let boost = 0;

        if (pointer.strength > 0.01) {
          const dx = x - pointer.x;
          const dy = y - pointer.y;
          const distance = Math.hypot(dx, dy);

          if (distance < radius) {
            const force = (1 - distance / radius) * pointer.strength;

            offsetX = (dx / (distance || 1)) * force * 16;
            offsetY = (dy / (distance || 1)) * force * 16;
            boost = force;
          }
        }

        const alpha = 0.05 + wave * 0.05 + boost * 0.35;
        const size = 0.9 + wave * 0.5 + boost * 1.5;

        context.beginPath();
        context.fillStyle = `rgba(17, 17, 17, ${alpha.toFixed(3)})`;
        context.arc(x + offsetX, y + offsetY, size, 0, Math.PI * 2);
        context.fill();
      }
    }
  }

  resize();
  /* Paint immediately so the field is never blank while we wait for the
     observer below to start the loop. */
  draw(1, performance.now());

  hero.addEventListener("pointermove", (event) => {
    const bounds = hero.getBoundingClientRect();

    pointer.x = event.clientX - bounds.left;
    pointer.y = event.clientY - bounds.top;
  });

  hero.addEventListener("pointerleave", () => {
    pointer.x = -999;
    pointer.y = -999;
  });

  window.addEventListener("resize", () => {
    resize();
    if (!motion) draw(1, performance.now());
  });

  /* Reduced motion keeps the field, loses the drift: one painted frame. */
  if (!motion) {
    draw(1, performance.now());
    return;
  }

  /* The field drifts on touch too — a static grid reads as a texture, not as
     motion. The observer below is what keeps the cost down: the loop only runs
     while the hero is actually on screen, which on a phone is one screenful. */
  /* Start drifting straight away rather than waiting on the observer — if that
     callback is delayed or never arrives, the field must not sit frozen. The
     observer's job is only to pause it once the hero leaves the viewport. */
  stop = addFrameTask(draw);

  if ("IntersectionObserver" in window) {
    new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !stop) stop = addFrameTask(draw);
        else if (!entry.isIntersecting && stop) {
          stop();
          stop = null;
        }
      },
      { threshold: 0 },
    ).observe(hero);
  }
}

/* ---------------------------------------------------------------
   8. Velocity-driven marquee
   --------------------------------------------------------------- */

function initMarquee() {
  const marquee = document.querySelector("[data-marquee]");
  const track = marquee?.querySelector("[data-marquee-track]");

  if (!marquee || !track) return;

  let trackWidth = 0;
  let offset = 0;

  function build() {
    marquee.querySelectorAll("[data-marquee-clone]").forEach((clone) => clone.remove());
    trackWidth = track.getBoundingClientRect().width;

    if (!trackWidth) return;

    const copies = Math.ceil((window.innerWidth * 2) / trackWidth) + 1;

    for (let index = 0; index < copies; index += 1) {
      const clone = track.cloneNode(true);

      clone.setAttribute("aria-hidden", "true");
      clone.setAttribute("data-marquee-clone", "");
      marquee.append(clone);
    }

    if (coarsePointer) {
      marquee.style.setProperty("--marquee-distance", `${trackWidth}px`);
      marquee.style.setProperty("--marquee-duration", `${Math.max(trackWidth / 45, 8).toFixed(2)}s`);
      marquee.classList.add("is-auto");
    }
  }

  build();

  let resizeTimer;
  window.addEventListener("resize", () => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(build, 200);
  });

  /* Constant motion with no velocity to couple to: a linear CSS animation
     keeps running off the main thread while the page is still loading. */
  if (coarsePointer) return;

  function run(delta) {
    if (!trackWidth) return;

    const speed = (0.55 + clamp(Math.abs(scrollState.velocity) * 0.05, 0, 5)) * scrollState.direction;

    offset -= speed * delta;
    offset = ((offset % trackWidth) + trackWidth) % trackWidth - trackWidth;
    marquee.style.setProperty("--marquee-x", `${offset}px`);
  }

  /* Translating a 7,000px strip is the most expensive loop on the page —
     only pay for it while the band is actually on screen. */
  if ("IntersectionObserver" in window) {
    let stop = null;

    new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !stop) {
          stop = addFrameTask(run);
        } else if (!entry.isIntersecting && stop) {
          stop();
          stop = null;
        }
      },
      { threshold: 0 },
    ).observe(marquee.closest(".marquee-band") || marquee);

    return;
  }

  addFrameTask(run);
}

/* ---------------------------------------------------------------
   10. Pointer flourishes — cursor, magnets, scramble
   --------------------------------------------------------------- */

function initCursor() {
  const cursor = document.querySelector("[data-cursor]");

  if (!cursor || !window.CSS?.supports?.("mix-blend-mode", "difference")) return;

  root.classList.add("has-cursor");
  cursor.classList.add("is-hidden");

  const pointer = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
  const ring = { x: pointer.x, y: pointer.y };
  const label = cursor.querySelector(".cursor-text");

  document.addEventListener(
    "pointermove",
    (event) => {
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      cursor.classList.remove("is-hidden");
      cursor.style.setProperty("--cursor-x", `${pointer.x}px`);
      cursor.style.setProperty("--cursor-y", `${pointer.y}px`);
    },
    { passive: true },
  );

  document.addEventListener("pointerdown", () => cursor.classList.add("is-down"));
  document.addEventListener("pointerup", () => cursor.classList.remove("is-down"));
  document.addEventListener("pointerleave", () => cursor.classList.add("is-hidden"));

  document.addEventListener("pointerover", (event) => {
    if (!(event.target instanceof Element)) return;

    const labelled = event.target.closest("[data-cursor-label]");
    const interactive = event.target.closest("a, button, input, summary");

    if (labelled) {
      if (label) label.textContent = labelled.dataset.cursorLabel;
      cursor.classList.add("is-labelled");
      cursor.classList.remove("is-hover");
      return;
    }

    cursor.classList.remove("is-labelled");
    cursor.classList.toggle("is-hover", Boolean(interactive));
  });

  addFrameTask((delta) => {
    ring.x = lerp(ring.x, pointer.x, clamp(0.16 * delta, 0, 1));
    ring.y = lerp(ring.y, pointer.y, clamp(0.16 * delta, 0, 1));
    cursor.style.setProperty("--ring-x", `${ring.x.toFixed(2)}px`);
    cursor.style.setProperty("--ring-y", `${ring.y.toFixed(2)}px`);
  });
}

function initMagnets() {
  document.querySelectorAll("[data-magnetic]").forEach((element) => {
    const reset = () => {
      element.style.removeProperty("--mx");
      element.style.removeProperty("--my");
    };

    element.addEventListener("pointermove", (event) => {
      const bounds = element.getBoundingClientRect();
      const x = event.clientX - bounds.left - bounds.width / 2;
      const y = event.clientY - bounds.top - bounds.height / 2;

      element.style.setProperty("--mx", `${clamp(x * 0.32, -18, 18)}px`);
      element.style.setProperty("--my", `${clamp(y * 0.42, -12, 12)}px`);
    });

    element.addEventListener("pointerleave", reset);
    element.addEventListener("blur", reset);
  });
}

function initHeroParallax() {
  if (!heroVisual) return;

  heroVisual.addEventListener("pointermove", (event) => {
    const bounds = heroVisual.getBoundingClientRect();
    const x = (event.clientX - bounds.left) / bounds.width - 0.5;
    const y = (event.clientY - bounds.top) / bounds.height - 0.5;

    heroVisual.style.setProperty("--portrait-x", `${x * 14}px`);
    heroVisual.style.setProperty("--portrait-y", `${y * 14}px`);
    heroVisual.style.setProperty("--frame-x", `${x * -9}px`);
    heroVisual.style.setProperty("--frame-y", `${y * -9}px`);
  });

  heroVisual.addEventListener("pointerleave", () => {
    ["--portrait-x", "--portrait-y", "--frame-x", "--frame-y"].forEach((name) =>
      heroVisual.style.removeProperty(name),
    );
  });
}

const scrambleGlyphs = "abcdefghijklmnopqrstuvwxyz#%&*+/";

function initScramble() {
  document.querySelectorAll("[data-scramble]").forEach((element) => {
    const node = [...element.childNodes].find(
      (child) => child.nodeType === Node.TEXT_NODE && child.textContent.trim(),
    );

    if (!node) return;

    const original = node.textContent;
    const trimmed = original.trim();
    const start = original.indexOf(trimmed);
    const lead = original.slice(0, start);
    const tail = original.slice(start + trimmed.length);
    let stop = null;

    element.addEventListener("pointerenter", () => {
      if (stop) return;

      const bounds = element.getBoundingClientRect();

      element.style.display = "inline-block";
      element.style.minWidth = `${Math.ceil(bounds.width)}px`;

      const began = performance.now();

      stop = addFrameTask((_, now) => {
        const progress = clamp((now - began) / 420, 0, 1);
        const settled = Math.floor(progress * trimmed.length);

        node.textContent =
          lead +
          [...trimmed]
            .map((character, index) => {
              if (index < settled || character === " ") return character;
              return scrambleGlyphs[Math.floor(Math.random() * scrambleGlyphs.length)];
            })
            .join("") +
          tail;

        if (progress >= 1) {
          node.textContent = original;
          stop?.();
          stop = null;
        }
      });
    });
  });
}

/* ---------------------------------------------------------------
   11. Section rail
   --------------------------------------------------------------- */

function initRail() {
  const rail = document.querySelector("[data-rail]");

  if (!rail) return;

  const links = [...rail.querySelectorAll("a")];
  const targets = links
    .map((link) => ({ link, section: document.querySelector(link.getAttribute("href")) }))
    .filter((entry) => entry.section);

  if (!targets.length) return;

  /* Every ink-backed band the rail can float over, so it flips to light. */
  const darkBands = [...document.querySelectorAll(".system-section, .about-section, .marquee-band, .site-footer")];

  addFrameTask(() => {
    const line = window.innerHeight * 0.42;
    let active = targets[0];

    targets.forEach((entry) => {
      if (entry.section.getBoundingClientRect().top <= line) active = entry;
    });

    targets.forEach(({ link }) => link.classList.toggle("is-active", link === active.link));

    const middle = window.innerHeight / 2;

    rail.classList.toggle(
      "is-inverted",
      darkBands.some((band) => {
        const bounds = band.getBoundingClientRect();
        return bounds.top < middle && bounds.bottom > middle;
      }),
    );
  });
}

/* ---------------------------------------------------------------
   12. Floating link preview (links page)
   --------------------------------------------------------------- */

function initLinkPreview() {
  const sources = [...document.querySelectorAll("[data-preview]")];

  if (!sources.length) return;

  const preview = document.createElement("div");

  preview.className = "link-preview";
  preview.setAttribute("aria-hidden", "true");

  const images = new Map();

  sources.forEach((source) => {
    const image = document.createElement("img");

    image.src = source.dataset.preview;
    image.alt = "";
    image.loading = "lazy";
    image.decoding = "async";
    preview.append(image);
    images.set(source, image);
  });

  document.body.append(preview);

  const pointer = { x: 0, y: 0 };
  const position = { x: 0, y: 0 };
  let visible = false;

  sources.forEach((source) => {
    source.addEventListener("pointerenter", (event) => {
      pointer.x = event.clientX;
      pointer.y = event.clientY;

      if (!visible) {
        position.x = pointer.x;
        position.y = pointer.y;
      }

      images.forEach((image, key) => image.classList.toggle("is-current", key === source));
      preview.style.setProperty("--preview-rotate", `${(Math.random() * 8 - 4).toFixed(2)}deg`);
      preview.classList.add("is-visible");
      visible = true;
    });

    source.addEventListener("pointerleave", () => {
      preview.classList.remove("is-visible");
      visible = false;
    });
  });

  document.addEventListener(
    "pointermove",
    (event) => {
      pointer.x = event.clientX;
      pointer.y = event.clientY;
    },
    { passive: true },
  );

  addFrameTask((delta) => {
    if (!visible) return;

    position.x = lerp(position.x, pointer.x, clamp(0.12 * delta, 0, 1));
    position.y = lerp(position.y, pointer.y, clamp(0.12 * delta, 0, 1));
    preview.style.setProperty("--preview-x", `${position.x.toFixed(1)}px`);
    preview.style.setProperty("--preview-y", `${position.y.toFixed(1)}px`);
  });
}

/* ---------------------------------------------------------------
   13. Navigation sheet (touch)
   --------------------------------------------------------------- */

/* Apple frames springs as damping ratio + response rather than the physics
   triplet. Response is how fast it reaches the target, not a duration —
   a spring has none. Damping 1.0 settles flat; below that it overshoots. */
function spring(from, to, velocity, apply, { dampingRatio = 0.86, response = 0.32 } = {}) {
  const stiffness = ((2 * Math.PI) / response) ** 2;
  const damping = (4 * Math.PI * dampingRatio) / response;

  let value = from;
  let speed = velocity;
  let stop = null;

  stop = addFrameTask((delta) => {
    const step = Math.min(delta, 2) / 60;

    speed += (-stiffness * (value - to) - damping * speed) * step;
    value += speed * step;

    const settled = Math.abs(value - to) < 0.5 && Math.abs(speed) < 20;

    apply(settled ? to : value);

    if (settled) stop();
  });

  return stop;
}

/* Scroll-style deceleration: animate to where the flick is going, not to the
   nearest edge from where the finger happened to leave the glass. */
const projectEndpoint = (velocity, rate = 0.998) => ((velocity / 1000) * rate) / (1 - rate);

/* Past a boundary, resist progressively — real things slow before they stop. */
const rubberband = (overshoot, dimension, constant = 0.55) =>
  (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot));

function initNavSheet() {
  const sheet = document.querySelector("[data-nav-sheet]");
  const panel = sheet?.querySelector("[data-nav-panel]");
  const scrim = sheet?.querySelector("[data-nav-scrim]");
  const toggle = document.querySelector("[data-nav-toggle]");

  if (!sheet || !panel || !scrim || !toggle) return;

  let isOpen = false;
  let height = 1;
  let position = 0;
  let cancelSpring = null;
  let dragging = false;
  let committed = false;
  let activePointer = null;
  let startPointer = 0;
  let startPosition = 0;
  let samples = [];
  let lastFocused = null;
  let suppressClickUntil = 0;

  const measure = () => {
    height = panel.offsetHeight || 1;
  };

  function render(value) {
    position = value;
    panel.style.translate = `0 ${value.toFixed(2)}px`;
    scrim.style.opacity = clamp(1 - value / height, 0, 1);
  }

  function settle(to, velocity = 0, after) {
    cancelSpring?.();
    cancelSpring = null;

    if (!motion) {
      render(to);
      after?.();
      return;
    }

    cancelSpring = spring(position, to, velocity, (value) => {
      render(value);

      if (value === to) {
        cancelSpring = null;
        after?.();
      }
    });
  }

  function openSheet() {
    if (isOpen) return;

    isOpen = true;
    lastFocused = document.activeElement;
    sheet.hidden = false;
    measure();
    render(height);
    root.classList.add("sheet-open");
    toggle.setAttribute("aria-expanded", "true");
    panel.focus({ preventScroll: true });
    settle(0);
  }

  function closeSheet(velocity = 0) {
    if (!isOpen) return;

    isOpen = false;
    toggle.setAttribute("aria-expanded", "false");
    root.classList.remove("sheet-open");

    /* Move focus out before the panel is hidden, not after. */
    if (panel.contains(document.activeElement)) {
      lastFocused?.focus?.({ preventScroll: true });
    }

    settle(height, velocity, () => {
      sheet.hidden = true;
    });
  }

  function forceClose() {
    cancelSpring?.();
    cancelSpring = null;
    dragging = false;
    isOpen = false;
    toggle.setAttribute("aria-expanded", "false");
    root.classList.remove("sheet-open");
    measure();
    render(height);
    sheet.hidden = true;
  }

  toggle.addEventListener("click", () => (isOpen ? closeSheet(400) : openSheet()));
  scrim.addEventListener("click", () => closeSheet(500));

  panel.addEventListener("pointerdown", (event) => {
    /* Multi-touch protection: a second finger mid-drag makes the sheet jump. */
    if (!isOpen || dragging) return;

    dragging = true;
    committed = false;
    activePointer = event.pointerId;
    cancelSpring?.();
    cancelSpring = null;
    measure();
    startPointer = event.clientY;
    startPosition = position;
    samples = [{ y: event.clientY, t: event.timeStamp }];
  });

  panel.addEventListener("pointermove", (event) => {
    if (!dragging || event.pointerId !== activePointer) return;

    const travel = event.clientY - startPointer;

    /* ~10px of hysteresis before committing to the gesture. */
    if (!committed) {
      if (Math.abs(travel) < 8) return;

      committed = true;

      /* Capture keeps the drag alive once the pointer leaves the panel. Take it
         only now: on pointerdown it would retarget a mouse click from the link
         to the panel. It throws if the pointer is already gone. */
      try {
        panel.setPointerCapture(activePointer);
      } catch (error) {
        /* tracking still works without capture */
      }
    }

    const next = startPosition + travel;

    render(next < 0 ? -rubberband(-next, height) : next);

    samples.push({ y: event.clientY, t: event.timeStamp });

    if (samples.length > 5) samples.shift();
  });

  function endDrag(event) {
    if (!dragging || event.pointerId !== activePointer) return;

    dragging = false;

    try {
      panel.releasePointerCapture?.(activePointer);
    } catch (error) {
      /* capture was never taken */
    }

    activePointer = null;

    if (!committed) return;

    /* Suppress the click a committed drag would otherwise fire on a link. */
    suppressClickUntil = performance.now() + 320;

    const last = samples[samples.length - 1];
    const first = samples[0];
    const elapsed = Math.max(last.t - first.t, 1);
    const velocity = ((last.y - first.y) / elapsed) * 1000;

    /* A flick dismisses on velocity alone; otherwise use where it is heading. */
    const shouldClose =
      Math.abs(velocity) > 110
        ? velocity > 0
        : position + projectEndpoint(velocity) > height * 0.4;

    if (shouldClose) closeSheet(velocity);
    else settle(0, velocity);
  }

  /* On the window, because an uncommitted press can end outside the panel. */
  window.addEventListener("pointerup", endDrag);
  window.addEventListener("pointercancel", endDrag);

  panel.addEventListener(
    "click",
    (event) => {
      if (performance.now() < suppressClickUntil) {
        event.preventDefault();
        event.stopPropagation();
      }
    },
    true,
  );

  /* Close before the anchor handler runs so the scroll lock is already off. */
  panel.addEventListener("click", (event) => {
    if (event.target instanceof Element && event.target.closest("a[href]")) closeSheet(500);
  });

  document.addEventListener("keydown", (event) => {
    if (!isOpen) return;

    if (event.key === "Escape") {
      closeSheet(400);
      return;
    }

    if (event.key !== "Tab") return;

    const focusable = [...panel.querySelectorAll("a[href], button:not([disabled])")];

    if (!focusable.length) return;

    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });

  window.addEventListener("resize", () => {
    if (!isOpen) return;

    /* Resized past the breakpoint — the toggle is gone, so is the sheet. */
    if (toggle.offsetParent === null) {
      forceClose();
      return;
    }

    measure();

    if (!dragging && !cancelSpring) render(0);
  });
}

/* ---------------------------------------------------------------
   Language — English is the default, Chinese is one click away
   --------------------------------------------------------------- */

/* English stays in the markup, so crawlers and first-time visitors see the
   same page. The Chinese lives in data-zh and is swapped in on request. */
function initLanguage() {
  const toggle = document.querySelector("[data-lang-toggle]");
  /* Never rewrite executable or structured content — a stray data-zh on a
     JSON-LD block would otherwise destroy the structured data on switch. */
  const nodes = [...document.querySelectorAll("[data-zh], [data-en]")].filter(
    (node) => !node.closest("script, style, template"),
  );

  if (!toggle || !nodes.length) return;

  /* Most of the page is written in English and carries data-zh. The About
     block is the other way round: its Chinese paragraph stays in the markup
     for search and carries data-en instead. */
  const original = new Map(nodes.map((node) => [node, node.innerHTML]));

  function apply(lang) {
    const zh = lang === "zh";

    nodes.forEach((node) => {
      const wanted = zh ? node.dataset.zh : node.dataset.en;

      node.innerHTML = wanted ?? original.get(node);
    });

    root.lang = zh ? "zh-Hant" : "en";
    root.classList.toggle("lang-zh", zh);
    toggle.setAttribute("aria-pressed", String(zh));
    document.dispatchEvent(new CustomEvent("langchange", { detail: { lang: zh ? "zh" : "en" } }));

    /* Split text caches its own markup, so re-run it on the new strings. */
    if (root.classList.contains("motion-ready")) {
      document.querySelectorAll("[data-split]").forEach((element) => {
        if (element.querySelector(".split-word, .split-char, .split-inner")) return;

        applySplit(element);
        element.closest(".reveal, .section-intro")?.classList.add("is-visible");
      });
    }
  }

  let stored = null;

  try {
    stored = window.localStorage.getItem("th-lang");
  } catch (error) {
    /* storage blocked — stay in English */
  }

  /* Everyone starts in English, whatever language the browser prefers. Only a
     visitor's own choice brings back Chinese. Applying English on load also
     covers nodes that carry data-en. */
  apply(stored === "zh" ? "zh" : "en");

  toggle.addEventListener("click", () => {
    const next = root.classList.contains("lang-zh") ? "en" : "zh";

    apply(next);

    try {
      window.localStorage.setItem("th-lang", next);
    } catch (error) {
      /* the choice just will not persist */
    }
  });
}

/* ---------------------------------------------------------------
   Copy to clipboard
   --------------------------------------------------------------- */

async function copyText(text) {
  /* The async API needs a secure context; the textarea path covers the rest. */
  try {
    if (window.navigator.clipboard?.writeText) {
      await window.navigator.clipboard.writeText(text);
      return true;
    }
  } catch (error) {
    /* fall through to the legacy path */
  }

  try {
    const field = document.createElement("textarea");

    field.value = text;
    field.setAttribute("readonly", "");
    field.style.cssText = "position:fixed;top:-200px;left:0;opacity:0";
    document.body.append(field);
    field.select();

    const copied = document.execCommand("copy");

    field.remove();

    return copied;
  } catch (error) {
    return false;
  }
}

function initCopyEmail() {
  const link = document.querySelector("[data-copy-email]");

  if (!link) return;

  const status = document.querySelector("[data-copy-status]");
  const address = link.getAttribute("href").replace(/^mailto:/, "");
  let revert = null;

  link.addEventListener("click", async (event) => {
    /* Leave modified clicks alone — they are how people open a link. */
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;

    event.preventDefault();

    if (await copyText(address)) {
      const zh = root.classList.contains("lang-zh");
      const restore = link.innerHTML;

      link.innerHTML = zh ? link.dataset.copiedZh : link.dataset.copiedEn;
      link.classList.add("is-copied");
      if (status) status.textContent = `${address} ${zh ? "已複製" : "copied to clipboard"}`;

      window.clearTimeout(revert);
      revert = window.setTimeout(() => {
        /* Restore whatever the label was, so a language switch mid-flash wins. */
        link.innerHTML = root.classList.contains("lang-zh") ? link.dataset.zh : restore;
        link.classList.remove("is-copied");
        if (status) status.textContent = "";
      }, 2200);

      return;
    }

    /* Nothing could reach the clipboard — do what the link says instead. */
    window.location.href = link.href;
  });
}

/* Local time where the work happens — useful context for anyone about to get
   in touch, and a reminder there is a person on the other end. */
function initLocalTime() {
  const out = document.querySelector("[data-taipei-time]");

  if (!out) return;

  const clock = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Taipei",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  const tick = () => {
    const now = new Date();

    out.textContent = clock.format(now);
    out.dateTime = now.toISOString();
  };

  tick();
  window.setInterval(tick, 20000);
}

/* Outline type drifts behind How I Work, against the marquee's direction,
   and picks up speed while the page is scrolling. */
function initGhostType() {
  const band = document.querySelector("[data-ghost]");
  const strip = band?.querySelector("span");

  if (!band || !strip) return;

  let period = 0;
  let offset = 0;

  /* Two identical halves, each wider than the screen, so wrapping by one
     half is invisible. */
  function build() {
    const phrase = root.classList.contains("lang-zh") ? "資料 · 模型 · 系統 · " : "Data · Model · System · ";

    strip.textContent = phrase;

    const width = strip.getBoundingClientRect().width;

    if (!width) return;

    strip.textContent = phrase.repeat((Math.ceil(window.innerWidth / width) + 1) * 2);
    period = strip.getBoundingClientRect().width / 2;
  }

  build();
  document.fonts?.ready.then(build);
  document.addEventListener("langchange", build);

  let resizeTimer;
  window.addEventListener("resize", () => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(build, 200);
  });

  if (!motion) return;

  function run(delta) {
    if (!period) return;

    const speed = (0.25 + clamp(Math.abs(scrollState.velocity) * 0.06, 0, 6)) * scrollState.direction;

    offset += speed * delta;
    offset = ((offset % period) + period) % period - period;
    strip.style.transform = `translate3d(${offset.toFixed(2)}px, 0, 0)`;
  }

  if ("IntersectionObserver" in window) {
    let stop = null;

    new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && !stop) {
        stop = addFrameTask(run);
      } else if (!entry.isIntersecting && stop) {
        stop();
        stop = null;
      }
    }).observe(band.parentElement);

    return;
  }

  addFrameTask(run);
}

/* ---------------------------------------------------------------
   Command menu — ⌘K / Ctrl K / "/" from anywhere on the site
   --------------------------------------------------------------- */

/* The home page marks each project with data-project; the command menu and
   the terminal both read that list, so the page stays the only source. */
function readProjects() {
  return [...document.querySelectorAll("[data-project]")].map((element, index) => ({
    n: index + 1,
    element,
    title: element.dataset.title,
    titleZh: element.dataset.titleZh || element.dataset.title,
    kind: element.dataset.kind || "",
    kindZh: element.dataset.kindZh || element.dataset.kind || "",
    href: element.dataset.href || "",
  }));
}

/* Keyboard-first, so it opens and closes instantly: an entrance animation
   on something you summon dozens of times only reads as lag. */
function initCommandMenu() {
  const headerEnd = document.querySelector(".header-end");
  const onHome = Boolean(document.querySelector("[data-hero-canvas]"));
  const mac = /Mac|iPhone|iPad/.test(window.navigator.platform || window.navigator.userAgent);
  const zh = () => root.classList.contains("lang-zh");
  const t = (en, zhText) => (zh() ? zhText : en);
  const email = "cdexswzaq0110@gmail.com";
  let trigger = null;

  /* Read headings now, while the markup is still in its original English;
     the language switch rewrites them later. */
  const stages = [...document.querySelectorAll(".sys-card h3[id]")].map((heading) => ({
    id: heading.id,
    en: heading.textContent.trim(),
    zh: heading.dataset.zh || heading.textContent.trim(),
  }));

  /* Hash targets live on the home page; elsewhere the menu navigates there. */
  function go(hash) {
    if (!onHome) {
      window.location.href = `index.html${hash}`;
      return;
    }

    goToAnchor(hash);
    window.history.pushState(null, "", hash || window.location.pathname);
  }

  function openUrl(url) {
    window.open(url, "_blank", "noopener");
  }

  const toast = document.createElement("p");
  toast.className = "cmdk-toast";
  toast.setAttribute("role", "status");
  document.body.append(toast);
  let toastTimer;

  function notify(message) {
    toast.textContent = message;
    toast.classList.add("is-shown");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove("is-shown"), 1800);
  }

  function commands() {
    const list = [];
    const add = (group, en, zhText, run, extra = {}) => list.push({ group, en, zh: zhText, run, ...extra });

    [
      ["", "Top", "頁首", "top start home"],
      ["#skills", "Skills", "技術能力", "tools stack what i can work on 可參與的工作"],
      ["#work", "Projects", "專案", "work portfolio 作品"],
      ["#system-design", "System design", "系統設計", "scaling cache queue sharding rag architecture 架構"],
      ["#lab", "Machine learning system", "機器學習系統", "interactive demo train model lab 互動"],
      ["#notes", "AI Notes", "AI 筆記", "articles daily digest 技術文章 每日情報"],
      ["#about", "About", "關於我", "bio profile education certificates contests 學歷 證書 競賽"],
      ["#contact", "Contact", "聯絡", "email"],
    ].forEach(([hash, en, zhText, keys]) => {
      add("navigate", en, zhText, () => go(hash), { keys, icon: "#" });
    });

    const here = window.location.pathname.split("/").pop() || "index.html";

    [
      ["index.html", "Home", "首頁"],
      ["wisdom-vision.html", "Wisdom Vision: technical choices", "智慧視界：技術選型"],
      ["resume.html", "Resume", "履歷"],
      ["links.html", "Links", "連結"],
      ["notes.html#articles", "AI articles", "AI 技術文章"],
      ["notes.html#daily", "Daily intelligence", "每日情報"],
    ].forEach(([href, en, zhText]) => {
      add("pages", en, zhText, () => { window.location.href = href; }, {
        icon: "→",
        hint: href === here ? ["Current page", "目前頁面"] : null,
      });
    });

    readProjects().forEach(({ element, title, titleZh, kind, kindZh }) => {
      add("projects", title, titleZh, () => {
        go(`#${element.id}`);
        element.focus({ preventScroll: true });
      }, { icon: "◆", hint: [kind, kindZh] });
    });

    stages.forEach((stage) => {
      add("system", stage.en, stage.zh, () => go(`#${stage.id}`), { keys: "interactive demo stage", icon: "∿" });
    });

    add("actions", "Copy email address", "複製 Email", async () => {
      notify((await copyText(email)) ? t("Email copied", "已複製 Email") : email);
    }, { keys: "mail contact clipboard", icon: "@", hint: [email, email] });

    add("actions", "Open the terminal", "開啟終端機", () => {
      go("#terminal");
      window.setTimeout(() => document.querySelector(".term input")?.focus({ preventScroll: true }), 600);
    }, { keys: "shell command line cli console 終端", icon: ">" });

    add("actions", zh() ? "Switch to English" : "切換成中文", zh() ? "Switch to English" : "切換成中文", () => {
      document.querySelector("[data-lang-toggle]")?.click();
    }, { keys: "language lang chinese english 中文 英文 語言", icon: "文", stay: true });

    add("actions", motion ? "Turn motion off" : "Turn motion on", motion ? "關閉動態效果" : "開啟動態效果", () => {
      document.querySelector("[data-motion-toggle]")?.click();
    }, { keys: "animation reduce motion 動畫", icon: "◐" });

    add("elsewhere", "GitHub", "GitHub", () => openUrl("https://github.com/cdexswzaq0110"), {
      keys: "code repositories", icon: "↗", hint: ["cdexswzaq0110", "cdexswzaq0110"],
    });

    add("elsewhere", "LinkedIn", "LinkedIn", () => openUrl("https://www.linkedin.com/in/%E6%A8%BA%E8%A3%95-%E9%BB%83-terryh/"), {
      keys: "profile network", icon: "↗",
    });

    return list;
  }

  const groups = {
    navigate: ["Jump to", "前往"],
    pages: ["Pages", "頁面"],
    projects: ["Projects", "專案"],
    system: ["Machine learning system", "機器學習系統"],
    actions: ["Actions", "動作"],
    elsewhere: ["Elsewhere", "外部連結"],
  };

  /* Build the menu itself. */
  const menu = document.createElement("div");
  menu.className = "cmdk";
  menu.innerHTML = `
    <div class="cmdk-scrim"></div>
    <div class="cmdk-panel" role="dialog" aria-modal="true">
      <label class="cmdk-search">
        <span class="cmdk-caret" aria-hidden="true">›</span>
        <input type="text" role="combobox" aria-expanded="true" aria-controls="cmdk-list"
          aria-autocomplete="list" autocomplete="off" spellcheck="false" />
        <kbd>Esc</kbd>
      </label>
      <div class="cmdk-list" id="cmdk-list" role="listbox"></div>
      <p class="cmdk-foot" aria-hidden="true"></p>
    </div>`;
  document.body.append(menu);

  const panel = menu.querySelector(".cmdk-panel");
  const input = menu.querySelector("input");
  const listbox = menu.querySelector(".cmdk-list");
  const foot = menu.querySelector(".cmdk-foot");

  let items = [];
  let shown = [];
  let active = 0;
  let returnFocus = null;

  function score(item, terms) {
    const label = `${item.en} ${item.zh}`.toLowerCase();
    const hay = `${label} ${item.keys || ""} ${groups[item.group].join(" ")}`.toLowerCase();
    let total = 0;

    for (const term of terms) {
      if (!hay.includes(term)) return -1;
      if (item.en.toLowerCase().startsWith(term) || item.zh.toLowerCase().startsWith(term)) total += 3;
      else if (label.includes(term)) total += 2;
      else total += 1;
    }

    return total;
  }

  function render() {
    const query = input.value.trim().toLowerCase();
    const terms = query.split(/\s+/).filter(Boolean);

    shown = [];
    listbox.replaceChildren();

    Object.keys(groups).forEach((group) => {
      const matches = items
        .filter((item) => item.group === group)
        .map((item) => ({ item, score: terms.length ? score(item, terms) : 0 }))
        .filter((entry) => entry.score >= 0)
        .sort((a, b) => b.score - a.score);

      if (!matches.length) return;

      const heading = document.createElement("p");
      heading.className = "cmdk-group";
      heading.setAttribute("role", "presentation");
      heading.textContent = t(...groups[group]);
      listbox.append(heading);

      matches.forEach(({ item }) => {
        const option = document.createElement("div");
        const index = shown.length;
        const icon = document.createElement("span");
        const label = document.createElement("span");

        option.className = "cmdk-item";
        option.id = `cmdk-option-${index}`;
        option.setAttribute("role", "option");
        icon.className = "cmdk-icon";
        icon.setAttribute("aria-hidden", "true");
        icon.textContent = item.icon || "·";
        label.className = "cmdk-label";
        label.textContent = zh() ? item.zh : item.en;
        option.append(icon, label);

        if (item.hint) {
          const hint = document.createElement("span");

          hint.className = "cmdk-hint";
          hint.textContent = zh() ? item.hint[1] : item.hint[0];
          option.append(hint);
        }

        option.addEventListener("pointermove", () => {
          if (active !== index) select(index, false);
        });
        option.addEventListener("click", () => run(index));
        listbox.append(option);
        shown.push(item);
      });
    });

    if (!shown.length) {
      const empty = document.createElement("p");

      empty.className = "cmdk-empty";
      empty.textContent = zh() ? `找不到「${input.value.trim()}」相關的結果` : `No results for “${input.value.trim()}”`;
      listbox.append(empty);
    }

    select(0, true);
  }

  function select(index, reveal) {
    const options = listbox.querySelectorAll(".cmdk-item");

    if (!options.length) {
      input.removeAttribute("aria-activedescendant");
      return;
    }

    active = (index + options.length) % options.length;
    options.forEach((option, i) => option.setAttribute("aria-selected", String(i === active)));
    input.setAttribute("aria-activedescendant", options[active].id);

    if (reveal) options[active].scrollIntoView({ block: "nearest" });
  }

  function label() {
    panel.setAttribute("aria-label", t("Command menu", "指令面板"));
    input.placeholder = t("Search pages, projects, actions…", "搜尋頁面、專案或動作…");
    listbox.setAttribute("aria-label", t("Commands", "指令"));
    foot.textContent = t("↑ ↓ to move · ↵ to open · Esc to close", "↑ ↓ 移動 · ↵ 開啟 · Esc 關閉");
    trigger?.setAttribute("aria-label", t("Open command menu", "開啟指令面板"));
  }

  function open() {
    if (root.classList.contains("cmdk-open")) return;

    returnFocus = document.activeElement;
    items = commands();
    label();
    input.value = "";
    root.classList.add("cmdk-open");
    render();
    input.focus({ preventScroll: true });
  }

  function close() {
    if (!root.classList.contains("cmdk-open")) return;

    root.classList.remove("cmdk-open");

    if (returnFocus instanceof HTMLElement && document.contains(returnFocus)) {
      returnFocus.focus({ preventScroll: true });
    }
  }

  function run(index) {
    const item = shown[index];

    if (!item) return;

    if (item.stay) {
      item.run();
      return;
    }

    close();
    item.run();
  }

  input.addEventListener("input", render);

  input.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown" || (event.ctrlKey && event.key === "n")) {
      event.preventDefault();
      select(active + 1, true);
    } else if (event.key === "ArrowUp" || (event.ctrlKey && event.key === "p")) {
      event.preventDefault();
      select(active - 1, true);
    } else if (event.key === "Home" && !input.value) {
      event.preventDefault();
      select(0, true);
    } else if (event.key === "End" && !input.value) {
      event.preventDefault();
      select(-1, true);
    } else if (event.key === "Enter") {
      event.preventDefault();
      run(active);
    } else if (event.key === "Escape") {
      event.preventDefault();
      if (input.value) {
        input.value = "";
        render();
      } else {
        close();
      }
    } else if (event.key === "Tab") {
      /* The input is the only stop in the dialog; options are reached by arrows. */
      event.preventDefault();
    }
  });

  menu.querySelector(".cmdk-scrim").addEventListener("click", close);

  /* Keep the wheel off the page underneath, unless the list itself can scroll. */
  menu.addEventListener(
    "wheel",
    (event) => {
      if (!(listbox.contains(event.target) && listbox.scrollHeight > listbox.clientHeight)) {
        event.preventDefault();
      }
    },
    { passive: false },
  );

  /* Language changes re-word the open menu in place. */
  document.addEventListener("langchange", () => {
    label();

    if (root.classList.contains("cmdk-open")) {
      items = commands();
      render();
    }
  });

  document.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();

    if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey && key === "k") {
      event.preventDefault();
      if (root.classList.contains("cmdk-open")) close();
      else open();
      return;
    }

    if (key !== "/" || event.metaKey || event.ctrlKey || event.altKey) return;

    const target = event.target;
    const typing =
      target instanceof HTMLElement &&
      (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));

    if (typing || root.classList.contains("cmdk-open")) return;

    event.preventDefault();
    open();
  });

  /* A visible way in for people who do not know the shortcut. */
  if (headerEnd) {
    trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className = "cmdk-trigger";
    trigger.setAttribute("aria-keyshortcuts", mac ? "Meta+K" : "Control+K");
    trigger.innerHTML = `<kbd>${mac ? "⌘" : "Ctrl"}</kbd><kbd>K</kbd>`;
    trigger.addEventListener("click", open);
    headerEnd.prepend(trigger);
  }

  label();
}

/* ---------------------------------------------------------------
   Terminal — a small shell for exploring the site
   --------------------------------------------------------------- */

/* Everything printed goes through textContent: whatever a visitor types is
   echoed back as text, never parsed as markup. */
function initTerminal() {
  const mount = document.querySelector("[data-term-mount]");

  if (!mount) return;

  const zh = () => root.classList.contains("lang-zh");
  const t = (en, zhText) => (zh() ? zhText : en);
  const email = "cdexswzaq0110@gmail.com";
  const linkedin = "https://www.linkedin.com/in/%E6%A8%BA%E8%A3%95-%E9%BB%83-terryh/";

  const projects = readProjects();

  const sections = { top: "", skills: "#skills", projects: "#work", design: "#system-design", system: "#lab", notes: "#notes", about: "#about", contact: "#contact" };

  const capstone = [
    ["Positioning", "室內定位", "29 markers → YOLOv8n → coordinates"],
    ["Obstacles", "避障裝置", "HC-SR04 → ESP8266 → Wi-Fi → Android"],
    ["Next version", "下一版", "AprilTag + FastAPI + WebSocket"],
  ];

  /* The same six rows as the page, so the two lists cannot drift apart. */
  const skills = [...document.querySelectorAll(".skill-table > div")].map((row) =>
    [row.querySelector("dt").textContent, row.querySelector("dd").textContent.trim()]);

  const help = [
    ["help", "list commands", "列出所有指令"],
    ["whoami", "who is behind this site", "這個網站的主人"],
    ["about", "the short version", "簡短的自我介紹"],
    ["capstone", "what the capstone is built with", "畢業專題用了什麼技術"],
    ["projects", "list projects", "列出作品"],
    ["open <name|number>", "open a project", "開啟作品"],
    ["skills", "what I work with", "技能與工具"],
    ["train", "train the movie review model, live", "現場訓練影評模型"],
    ["predict <review>", "ask that model about a sentence", "讓模型判斷一句英文影評"],
    ["contact", "ways to reach me", "聯絡方式"],
    ["copy email", "copy my email address", "複製我的 Email"],
    ["cd <section>", "jump to a section (ls to list)", "跳到某個區塊（ls 可列出）"],
    ["lang [en|zh]", "switch language", "切換語言"],
    ["time", "local time in Taipei", "台北現在幾點"],
    ["clear", "clear the screen", "清除畫面"],
  ];

  const names = ["help", "whoami", "about", "capstone", "projects", "open", "skills", "train", "predict", "contact", "copy",
    "cd", "goto", "ls", "lang", "time", "date", "clear", "echo", "history", "sudo"];

  /* Build the shell. */
  const label = document.createElement("p");
  label.className = "eyebrow term-eyebrow";

  const shell = document.createElement("div");
  shell.className = "term";
  shell.innerHTML = `
    <div class="term-bar" aria-hidden="true">
      <span class="term-dots"><i></i><i></i><i></i></span>
      <span class="term-title">terry@portfolio — zsh</span>
      <span class="term-size"></span>
    </div>
    <div class="term-body">
      <div class="term-log" role="log" aria-live="polite"></div>
      <label class="term-line">
        <span class="term-prompt" aria-hidden="true">terry@portfolio:~$</span>
        <input type="text" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="send" />
      </label>
    </div>`;
  mount.append(label, shell);

  const body = shell.querySelector(".term-body");
  const log = shell.querySelector(".term-log");
  const input = shell.querySelector("input");
  const size = shell.querySelector(".term-size");
  const past = [];
  let cursor = 0;
  let busy = false;

  /* A line is a list of [text, tone] parts; plain strings are fine too. */
  function print(...parts) {
    const line = document.createElement("p");

    parts.forEach((part) => {
      const [text, tone] = Array.isArray(part) ? part : [part, ""];
      const span = document.createElement("span");

      span.textContent = text;
      if (tone) span.className = `term-${tone}`;
      line.append(span);
    });

    log.append(line);
    body.scrollTop = body.scrollHeight;
  }

  const blank = () => print(" ");
  /* CJK glyphs take two cells, so count them twice when lining up columns. */
  const cells = (text) => [...text].reduce((sum, char) => sum + (/[\u2e80-\uffe6]/.test(char) ? 2 : 1), 0);
  const pad = (text, width) => text + " ".repeat(Math.max(width - cells(text), 1));

  function relabel() {
    label.textContent = t("Or explore from the command line", "或者，用終端機逛逛");
    shell.setAttribute("aria-label", t("Terminal", "終端機"));
    input.setAttribute("aria-label", t("Type a command, for example help", "輸入指令，例如 help"));
    size.textContent = t("type help", "輸入 help");
  }

  function greet() {
    print(["TerryH Huang — portfolio shell", "strong"]);
    print(t(
      "Try help, projects, train or predict a great film.",
      "試試 help、projects、train 或 predict a great film。",
    ));
    blank();
  }

  function goTo(hash) {
    goToAnchor(hash);
    window.history.pushState(null, "", hash || window.location.pathname);
  }

  function findProject(query) {
    const q = query.toLowerCase();
    const number = Number.parseInt(q, 10);

    if (String(number) === q) return projects.filter((project) => project.n === number);

    return projects.filter((project) =>
      [project.title, project.titleZh, project.href].some((text) => text.toLowerCase().includes(q)));
  }

  function listProjects() {
    projects.forEach((project) => {
      print([`${String(project.n).padStart(2, "0")}  `, "dim"], [pad(t(project.title, project.titleZh), 30), "strong"],
        [t(project.kind, project.kindZh), "dim"]);
    });
    print([t("open <number> to view one", "輸入 open <編號> 開啟"), "accent"]);
  }

  /* Both commands use the model from the machine learning system above. */
  function askModel(work) {
    if (!window.movieSystem) return;

    busy = true;
    work(window.movieSystem)
      .catch(() => print([t("The reviews could not be loaded.", "影評資料載入失敗。"), "err"]))
      .finally(() => { busy = false; });
  }

  async function train(system) {
    const { model, reviews, took, accuracy } = await system.train();
    const rows = model.history
      .map(([seen, fresh], epoch) => [epoch, seen, fresh])
      .filter(([epoch]) => epoch <= 3 || epoch % 5 === 0);

    print([t(
      `Logistic regression on ${reviews.toLocaleString("en-US")} movie reviews, trained in ${Math.max(Math.round(took), 1)} ms`,
      `用 ${reviews.toLocaleString("en-US")} 則影評訓練邏輯斯回歸，花了 ${Math.max(Math.round(took), 1)} 毫秒`,
    ), "accent"]);

    for (const [epoch, seen, fresh] of rows) {
      if (motion) await new Promise((resolve) => { window.setTimeout(resolve, 90); });

      /* Drawn with a background, not block glyphs, which many fixed-width fonts lack. */
      print(
        [`epoch ${String(epoch).padStart(2, "0")}  `, "dim"],
        [`train ${seen.toFixed(3)}  `, "strong"],
        [`new ${fresh.toFixed(3)}  `, ""],
        [" ".repeat(Math.max(1, Math.round(fresh * 40))), "fill"],
      );
    }

    print([t(
      `${(accuracy * 100).toFixed(1)}% right on 1,000 new reviews`,
      `1,000 則沒看過的影評答對 ${(accuracy * 100).toFixed(1)}%`,
    ), "strong"]);
    print([t("next: predict a great film with a slow start", "接著試試：predict a great film with a slow start"), "dim"]);
  }

  async function predict(system, text) {
    const { score, cut, known, words } = await system.predict(text);
    const seen = new Set();
    const reasons = words
      .filter((word) => word.state === "known" && !seen.has(word.id) && seen.add(word.id))
      .sort((a, b) => Math.abs(b.push) - Math.abs(a.push))
      .slice(0, 4)
      .map((word) => `${word.shown.toLowerCase()} ${word.push >= 0 ? "+" : "−"}${Math.abs(word.push).toFixed(2)}`);

    if (!known) {
      print([t("the model knows none of these words", "這些字模型一個都不認得"), "err"]);
      return;
    }

    print([score >= cut ? t("positive", "正面") : t("negative", "負面"), "strong"],
      [t(`  score ${score.toFixed(2)}`, `  分數 ${score.toFixed(2)}`), "accent"]);
    print([reasons.join("  "), "dim"]);
  }

  function run(raw) {
    const line = raw.trim();
    const [command = "", ...rest] = line.split(/\s+/);
    const arg = rest.join(" ");
    const name = command.toLowerCase();

    print(["terry@portfolio:~$ ", "accent"], line);

    if (!line) return;

    past.push(line);
    cursor = past.length;

    switch (name) {
      case "help":
        help.forEach(([usage, en, zhText]) => print([pad(usage, 36), "strong"], [t(en, zhText), "dim"]));
        break;

      case "whoami":
        print(t(
          "TerryH Huang (黃樺裕) — Machine Learning Engineer, Taipei.",
          "黃樺裕（TerryH Huang），在台北的機器學習工程師。",
        ));
        break;

      case "about":
        print(t(
          "A foundation in data structures and algorithms, hands-on in machine learning and deep learning.",
          "具備資料結構與演算法基礎，也有機器學習與深度學習的實作經驗。",
        ));
        print(t(
          "Covers model development, data processing and system integration.",
          "能完成模型開發、資料處理與系統整合。",
        ));
        print([t("Studied Information Management at Tamkang University.", "淡江大學資訊管理學系畢業。"), "dim"]);
        break;

      case "capstone":
        capstone.forEach(([en, zhText, list]) => print([pad(t(en, zhText), 14), "strong"], [list, "dim"]));
        print([t("full story: open 1", "完整說明：open 1"), "accent"]);
        break;

      case "projects":
        listProjects();
        break;

      case "open": {
        if (!arg) {
          print([t("usage: open <name|number>", "用法：open <名稱|編號>"), "err"]);
          break;
        }

        const found = findProject(arg);

        if (found.length === 1) {
          print([t("opening ", "開啟 "), "dim"], [`${found[0].href.replace(/^https?:\/\//, "")} ↗`, "accent"]);
          window.open(found[0].href, "_blank", "noopener");
        } else if (found.length > 1) {
          print(t(`${found.length} matches — be more specific:`, `找到 ${found.length} 個，再具體一點：`));
          found.forEach((project) => print([`  ${String(project.n).padStart(2, "0")}  `, "dim"], project.title));
        } else {
          print([t(`no project matches “${arg}”`, `沒有符合「${arg}」的作品`), "err"]);
        }
        break;
      }

      case "skills":
        skills.forEach(([name, list]) => print([pad(name, 21), "strong"], [list, "dim"]));
        break;

      case "contact":
        print([pad("email", 10), "dim"], email);
        print([pad("linkedin", 10), "dim"], "linkedin.com/in/樺裕-黃-terryh");
        print([pad("github", 10), "dim"], "github.com/cdexswzaq0110");
        print([t("tip: copy email", "小提示：copy email"), "accent"]);
        break;

      case "copy":
      case "email":
        copyText(email).then((ok) => {
          print(ok ? [t(`${email} copied to clipboard`, `已複製 ${email}`), "accent"] : email);
        });
        break;

      case "cd":
      case "goto": {
        const where = arg.toLowerCase().replace(/^[~./]+|\/$/g, "");

        if (!where || where === ".." || where === "home") {
          goTo("");
          print([t("→ top", "→ 頁首"), "dim"]);
        } else if (where in sections) {
          goTo(sections[where]);
          print([`→ ${where}`, "dim"]);
        } else if (["resume", "links", "wisdom-vision"].includes(where)) {
          window.location.href = `${where}.html`;
        } else {
          print([t(`no such section: ${arg}`, `沒有這個區塊：${arg}`), "err"]);
          print(["  " + Object.keys(sections).join("  "), "dim"]);
        }
        break;
      }

      case "ls":
        print(...Object.keys(sections).filter((key) => key !== "top").map((key) => [`${key}/  `, "accent"]),
          ["resume  links  wisdom-vision", "strong"]);
        break;

      case "lang": {
        const want = arg.toLowerCase().startsWith("z") || arg === "中文" ? "zh"
          : arg.toLowerCase().startsWith("e") ? "en"
          : zh() ? "en" : "zh";

        if ((want === "zh") !== zh()) document.querySelector("[data-lang-toggle]")?.click();
        print([t("language: English", "語言：繁體中文"), "accent"]);
        break;
      }

      case "time":
      case "date": {
        const now = new Intl.DateTimeFormat(zh() ? "zh-TW" : "en-GB", {
          timeZone: "Asia/Taipei", dateStyle: "full", timeStyle: "short",
        }).format(new Date());

        print(t(`Taipei · ${now}`, `台北 · ${now}`));
        break;
      }

      case "train":
        askModel(train);
        break;

      case "predict":
        if (arg) askModel((system) => predict(system, arg));
        else print([t("usage: predict <an English review>", "用法：predict <一句英文影評>"), "err"]);
        break;

      case "clear":
        log.replaceChildren();
        break;

      case "echo":
        print(arg);
        break;

      case "history":
        past.forEach((entry, index) => print([`${String(index + 1).padStart(3)}  `, "dim"], entry));
        break;

      case "sudo":
        print([t("Nice try. Permission denied.", "想得美，權限不足。"), "err"]);
        print([t(`The inbox is always open, though: ${email}`, `不過信箱隨時開著：${email}`), "dim"]);
        break;

      default:
        print([t(`command not found: ${command}`, `找不到指令：${command}`), "err"], [t(" · type help", " · 輸入 help 看看"), "dim"]);
    }
  }

  /* Tab completes the word under the caret; it only traps Tab when there is
     something to complete, so keyboard users can still move on. */
  function complete() {
    const value = input.value;
    const parts = value.split(/\s+/);
    let pool;

    if (parts.length <= 1) {
      pool = names;
    } else if (/^(cd|goto)$/i.test(parts[0])) {
      pool = [...Object.keys(sections), "resume", "links"];
    } else if (/^lang$/i.test(parts[0])) {
      pool = ["en", "zh"];
    } else if (/^copy$/i.test(parts[0])) {
      pool = ["email"];
    } else if (/^open$/i.test(parts[0])) {
      pool = projects.map((project) => project.title.toLowerCase().split(/\s+/)[0]);
    } else {
      return;
    }

    const word = parts[parts.length - 1].toLowerCase();
    const hits = [...new Set(pool.filter((entry) => entry.startsWith(word)))];

    if (hits.length === 1) {
      parts[parts.length - 1] = hits[0];
      input.value = `${parts.join(" ")} `;
    } else if (hits.length > 1) {
      print(["terry@portfolio:~$ ", "accent"], value);
      print([hits.join("  "), "dim"]);
    }
  }

  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      if (busy) return;
      run(input.value);
      input.value = "";
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!past.length) return;
      cursor = Math.max(cursor - 1, 0);
      input.value = past[cursor];
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      cursor = Math.min(cursor + 1, past.length);
      input.value = past[cursor] || "";
    } else if (event.key === "Tab" && input.value.trim()) {
      event.preventDefault();
      complete();
    } else if (event.key.toLowerCase() === "l" && event.ctrlKey) {
      event.preventDefault();
      log.replaceChildren();
    }
  });

  /* Clicking anywhere in the window puts the caret back in the prompt,
     unless the visitor is selecting text to copy. */
  body.addEventListener("click", () => {
    if (!window.getSelection()?.toString()) input.focus({ preventScroll: true });
  });

  document.addEventListener("langchange", relabel);
  relabel();
  greet();
}

/* The résumé is shown on its page. Phones, and browsers set to save PDFs, would
   download a framed one instead of showing it, so they keep the plain link. */
function initResumePdf() {
  const frame = document.querySelector("[data-pdf-frame]");

  if (!frame || window.navigator.pdfViewerEnabled === false || window.innerWidth <= 700) return;

  frame.src = frame.dataset.pdfFrame;
  frame.parentElement.hidden = false;
}

/* The résumé timeline draws itself down to wherever the reader has got to. */
function initTimeline() {
  const timeline = document.querySelector("[data-timeline]");

  if (!timeline) return;

  const items = [...timeline.querySelectorAll("li")];

  if (!motion) {
    items.forEach((item) => item.classList.add("is-reached"));
    return;
  }

  const rail = document.createElement("span");

  rail.className = "timeline-progress";
  rail.setAttribute("aria-hidden", "true");
  timeline.append(rail);
  timeline.classList.add("is-live");

  let drawn = 0;

  function frame(delta) {
    const box = timeline.getBoundingClientRect();
    const target = clamp((window.innerHeight * 0.62 - box.top) / box.height, 0, 1);

    drawn = lerp(drawn, target, clamp(0.14 * delta, 0, 1));
    rail.style.transform = `scaleY(${drawn.toFixed(4)})`;

    const reach = box.top + drawn * box.height;

    items.forEach((item) => {
      item.classList.toggle("is-reached", item.getBoundingClientRect().top + 8 <= reach);
    });
  }

  if (!("IntersectionObserver" in window)) {
    addFrameTask(frame);
    return;
  }

  let stop = null;

  new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting && !stop) {
      stop = addFrameTask(frame);
    } else if (!entry.isIntersecting && stop) {
      stop();
      stop = null;
    }
  }, { rootMargin: "20% 0px" }).observe(timeline);
}

/* ---------------------------------------------------------------
   15. Motion opt-in
   --------------------------------------------------------------- */

function setMotion(value) {
  try {
    window.localStorage.setItem("th-motion", value);
  } catch (error) {
    /* private mode — the choice simply will not persist */
  }

  /* Half the motion layer is decided at boot, so re-run it cleanly. */
  window.location.reload();
}

function initMotionToggle() {
  const toggle = document.querySelector("[data-motion-toggle]");

  if (!toggle) return;

  const state = toggle.querySelector("[data-motion-state]");

  toggle.setAttribute("aria-pressed", String(motion));
  if (state) state.textContent = motion ? "On" : "Off";
  toggle.addEventListener("click", () => setMotion(motion ? "off" : "on"));
}

/* ---------------------------------------------------------------
   16. Page transitions
   --------------------------------------------------------------- */

function initPageTransition() {
  root.classList.add("manual-page-transition");

  document.addEventListener("click", (event) => {
    const link = event.target instanceof Element ? event.target.closest("a[href]") : null;

    if (
      !link ||
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      link.target ||
      link.hasAttribute("download")
    ) {
      return;
    }

    const destination = new URL(link.href, window.location.href);
    const sameDocument =
      destination.pathname === window.location.pathname &&
      destination.search === window.location.search;

    if (destination.origin !== window.location.origin || sameDocument) return;

    event.preventDefault();
    document.body.classList.add("page-leaving");
    window.setTimeout(() => window.location.assign(destination.href), 220);
  });
}

/* ---------------------------------------------------------------
   17. Boot
   --------------------------------------------------------------- */

initNavSheet();
initHeroCanvas();
initMotionToggle();
initGhostType();
initCommandMenu();
initLanguage();
initTerminal();
initCopyEmail();
initLocalTime();
initTimeline();
initResumePdf();

if (!motion) {
  root.classList.remove("is-loading");
  document.querySelector("[data-preloader]")?.remove();
} else {
  initReveals();
  initMarquee();
  initRail();
  initPageTransition();

  if (finePointer.matches) {
    initCursor();
    initMagnets();
    initHeroParallax();
    initScramble();
    initLinkPreview();
  }

  playIntro().then(() => {
    hero?.classList.add("is-visible");
    smoothScroll?.sync();
    updatePageState();
  });

  window.addEventListener("load", () => {
    smoothScroll?.sync();
    updatePageState();
  });
}
