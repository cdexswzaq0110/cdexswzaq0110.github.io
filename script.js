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
const workSection = document.querySelector("#work");
const projectGrid = document.querySelector("[data-project-grid]");
const projectCards = [...document.querySelectorAll(".project-card")];
const projectVisuals = [...document.querySelectorAll(".project-visual")];
const projectCounter = document.querySelector("[data-project-count]");
const projectTotal = document.querySelector("[data-project-total]");
const projectJumps = [...document.querySelectorAll("[data-project-jump]")];

let activeProjects = "";

function visibleCards() {
  return projectCards.filter((card) => !card.classList.contains("is-filtered"));
}

function updateActiveProjects(cards) {
  const shown = visibleCards();
  const label = cards
    .map((card) => String(shown.indexOf(card) + 1).padStart(2, "0"))
    .join("–");

  if (!label || label === activeProjects) return;

  activeProjects = label;
  projectCards.forEach((card) => card.classList.toggle("is-active", cards.includes(card)));
  projectJumps.forEach((link) => {
    if (cards.some((card) => card.id === `project-${link.dataset.projectJump}`)) {
      link.setAttribute("aria-current", "location");
    } else {
      link.removeAttribute("aria-current");
    }
  });

  if (!projectCounter) return;

  projectCounter.textContent = label;
  if (!motion) return;

  projectCounter.animate?.(
    [
      { opacity: 0, transform: "translateY(35%)" },
      { opacity: 1, transform: "translateY(0)" },
    ],
    { duration: 320, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
  );
}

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

  const viewportCenter = window.innerHeight / 2;
  const cards = visibleCards();
  const cardMetrics = cards.map((card) => {
    const bounds = card.getBoundingClientRect();
    return Math.abs(bounds.top + bounds.height / 2 - viewportCenter);
  });

  projectVisuals.forEach((visual) => {
    const bounds = visual.getBoundingClientRect();

    if (bounds.bottom < 0 || bounds.top > window.innerHeight) return;

    const distanceFromCenter = (bounds.top + bounds.height / 2 - viewportCenter) / window.innerHeight;
    visual.style.setProperty("--scroll-media-y", `${clamp(distanceFromCenter, -1, 1) * -22}px`);
  });

  const work = workSection?.getBoundingClientRect();

  if (
    cardMetrics.length && work && !workSection.classList.contains("is-map") &&
    work.top < window.innerHeight * 0.75 && work.bottom > window.innerHeight * 0.25
  ) {
    const closestDistance = Math.min(...cardMetrics);
    updateActiveProjects(cards.filter((_, index) => cardMetrics[index] - closestDistance < 12));
  }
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

/* Velocity + direction feed the marquee, the grid skew and the header. */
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

    if (projectGrid && !coarsePointer) {
      root.style.setProperty("--skew", `${clamp(smoothedVelocity * 0.025, -1.6, 1.6)}deg`);
    }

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

  if (anchor.matches(".engineering-case")) anchor.open = true;

  const toolbar = document.querySelector(".work-toolbar");
  const offset = anchor.matches(".project-card") && toolbar
    ? parseFloat(getComputedStyle(toolbar).top) + toolbar.offsetHeight + 24
    : headerOffset();
  // Use layout coordinates: an in-flight reveal transform must not shift the destination.
  let top = 0;
  for (let node = anchor; node; node = node.offsetParent) top += node.offsetTop;
  top -= anchor === hero ? 0 : offset;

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

function openLinkedCase() {
  const entry = document.getElementById(window.location.hash.slice(1));
  if (entry?.matches(".engineering-case")) entry.open = true;
}

openLinkedCase();
window.addEventListener("hashchange", openLinkedCase);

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
  [".hero .eyebrow", 60],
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
    ".section-heading, .section-intro, .filter-bar, .project-card, .about-copy, " +
      ".skill-column, #faq article, .principles-grid article, .resume-block, " +
      ".publication-list > a, .link-groups > section, .lab-card, .lab-controls, .page-hero .eyebrow, " +
      ".page-hero h1, .page-lead, .contact-grid > *, .footer-inner",
  );
  const aboutStatement = document.querySelector(".about-statement");
  const charTargets = [...document.querySelectorAll("[data-split='chars']")];

  revealItems.forEach((item) => item.classList.add("reveal"));
  aboutStatement?.classList.add("about-reveal");

  document.querySelectorAll(".skill-column").forEach((column, index) => {
    column.style.setProperty("--reveal-delay", `${index * 110}ms`);
  });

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
   9. Project filter with FLIP transitions
   --------------------------------------------------------------- */

function initFilter() {
  const chips = [...document.querySelectorAll("[data-filter]")];
  const status = document.querySelector("[data-filter-status]");

  if (!projectGrid || !chips.length) return;

  chips.forEach((chip) => {
    const count = projectCards.filter((card) => chip.dataset.filter === "all" ||
      (card.dataset.tags || "").split(/\s+/).includes(chip.dataset.filter)).length;
    chip.querySelector("sup").textContent = String(count).padStart(2, "0");
  });

  function apply(filter) {
    const before = new Map(projectCards.map((card) => [card, card.getBoundingClientRect()]));

    projectCards.forEach((card) => {
      const tags = (card.dataset.tags || "").split(/\s+/);
      const visible = filter === "all" || tags.includes(filter);

      card.classList.toggle("is-filtered", !visible);
    });

    chips.forEach((chip) => {
      const active = chip.dataset.filter === filter;

      chip.classList.toggle("is-active", active);
      chip.setAttribute("aria-pressed", String(active));
    });

    const shown = visibleCards();

    projectJumps.forEach((link) => {
      link.closest("li").hidden = !shown.some((card) => card.id === `project-${link.dataset.projectJump}`);
    });
    if (status) {
      const selected = chips.find((chip) => chip.dataset.filter === filter);
      status.textContent = `${shown.length} projects · ${selected.firstChild.textContent.trim()}`;
    }

    if (projectTotal) projectTotal.textContent = String(shown.length).padStart(2, "0");
    activeProjects = "";
    updateActiveProjects(shown.slice(0, 1));

    if (!motion || typeof projectGrid.animate !== "function") {
      updatePageState();
      return;
    }

    shown.forEach((card, index) => {
      const previous = before.get(card);
      const next = card.getBoundingClientRect();

      card.classList.add("is-visible");

      if (!previous || previous.width === 0) {
        card.animate(
          [
            { opacity: 0, transform: "translate3d(0, 1.6rem, 0) scale(0.97)" },
            { opacity: 1, transform: "none" },
          ],
          { duration: 560, delay: index * 45, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "backwards" },
        );
        return;
      }

      const dx = previous.left - next.left;
      const dy = previous.top - next.top;

      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;

      card.animate(
        [{ transform: `translate3d(${dx}px, ${dy}px, 0)` }, { transform: "none" }],
        { duration: 640, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
      );
    });

    updatePageState();
  }

  chips.forEach((chip) => chip.addEventListener("click", () => apply(chip.dataset.filter)));
}

function initProjectDirectory() {
  const directory = document.querySelector("[data-work-directory]");
  if (!directory) return;

  const wide = window.matchMedia("(min-width: 1100px)");
  const syncDirectory = () => { directory.open = wide.matches; };
  const syncToolbar = () => {
    root.style.setProperty("--work-toolbar-top", `${document.querySelector(".site-header").offsetHeight}px`);
  };
  syncDirectory();
  syncToolbar();
  wide.addEventListener("change", syncDirectory);
  window.addEventListener("resize", syncToolbar);

  projectJumps.forEach((link) => link.addEventListener("click", (event) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (!wide.matches) directory.open = false;
    const card = document.getElementById(`project-${link.dataset.projectJump}`);
    card?.focus({ preventScroll: true });
  }));
}

/* ---------------------------------------------------------------
   10. Pointer flourishes — cursor, magnets, tilt, scramble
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

function initTilt() {
  document.querySelectorAll("[data-tilt]").forEach((element) => {
    const surface = element.closest("a") || element;

    surface.addEventListener("pointermove", (event) => {
      const bounds = element.getBoundingClientRect();
      const x = (event.clientX - bounds.left) / bounds.width - 0.5;
      const y = (event.clientY - bounds.top) / bounds.height - 0.5;

      element.style.setProperty("--tilt-x", `${clamp(-y * 9, -6, 6)}deg`);
      element.style.setProperty("--tilt-y", `${clamp(x * 9, -6, 6)}deg`);
      element.style.setProperty("--media-x", `${x * -10}px`);
      element.style.setProperty("--media-y", `${y * -10}px`);
    });

    surface.addEventListener("pointerleave", () => {
      element.style.removeProperty("--tilt-x");
      element.style.removeProperty("--tilt-y");
      element.style.removeProperty("--media-x");
      element.style.removeProperty("--media-y");
    });
  });
}

const scrambleGlyphs = "ABCDEFGHIJKLMNOPQRSTUVWXYZ#%&*+/";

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
  const darkBands = [...document.querySelectorAll(".about-section, .marquee-band, .site-footer")];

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

    /* Capture keeps the drag alive once the finger leaves the panel bounds.
       It throws if the pointer is already gone, which must not kill the drag. */
    try {
      panel.setPointerCapture(activePointer);
    } catch (error) {
      /* tracking still works without capture */
    }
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

  panel.addEventListener("pointerup", endDrag);
  panel.addEventListener("pointercancel", endDrag);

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
   14. In the Model — k-NN boundary, training curve, forward pass
   --------------------------------------------------------------- */

/* A k-nearest-neighbours classifier drawn straight onto a canvas. The field is
   evaluated on a coarse grid and only when the data changes, so adding a point
   costs one pass, not one per frame. */
function initBoundaryLab() {
  const canvas = document.querySelector("[data-knn-canvas]");
  const context = canvas?.getContext?.("2d");

  if (!canvas || !context) return;

  const hint = document.querySelector("[data-knn-hint]");
  const countOut = document.querySelector("[data-knn-count]");
  const accuracyOut = document.querySelector("[data-knn-acc]");
  const classButtons = [...document.querySelectorAll("[data-knn-class]")];
  const reset = document.querySelector("[data-knn-reset]");

  const K = 5;
  const CELL = 16;
  const width = canvas.width;
  const height = canvas.height;
  const feedback = document.querySelector("[data-knn-feedback]");
  const field = new Uint8Array(Math.ceil(width / CELL) * Math.ceil(height / CELL));
  let lastChange = null;
  const palette = [
    { fill: "#111111", ring: "#111111", field: "17, 17, 17" },
    { fill: "#f5f5f5", ring: "#111111", field: "163, 130, 96" },
  ];

  let points = [];
  let active = 0;

  /* Two interleaving arcs — separable, but not by a straight line. */
  function seed() {
    points = [];

    for (let i = 0; i < 11; i += 1) {
      const angle = Math.PI * (i / 10);

      points.push({
        x: 0.28 + Math.cos(angle) * 0.2 + (Math.random() - 0.5) * 0.05,
        y: 0.34 + Math.sin(angle) * 0.22 + (Math.random() - 0.5) * 0.05,
        label: 0,
      });
      points.push({
        x: 0.72 - Math.cos(angle) * 0.2 + (Math.random() - 0.5) * 0.05,
        y: 0.68 - Math.sin(angle) * 0.22 + (Math.random() - 0.5) * 0.05,
        label: 1,
      });
    }
  }

  function classify(x, y, skip) {
    const near = [];

    for (let i = 0; i < points.length; i += 1) {
      if (i === skip) continue;

      const point = points[i];
      const dx = point.x - x;
      const dy = point.y - y;

      near.push({ d: dx * dx + dy * dy, label: point.label });
    }

    near.sort((a, b) => a.d - b.d);

    const used = Math.min(K, near.length);
    let votes = 0;

    for (let i = 0; i < used; i += 1) votes += near[i].label;

    return { label: votes * 2 > used ? 1 : 0, confidence: Math.abs(votes / used - 0.5) * 2 };
  }

  function draw() {
    let changed = 0;
    let cell = 0;
    context.clearRect(0, 0, width, height);

    for (let x = 0; x < width; x += CELL) {
      for (let y = 0; y < height; y += CELL) {
        const { label, confidence } = classify((x + CELL / 2) / width, (y + CELL / 2) / height);
        if (field[cell] !== label) changed += 1;
        field[cell++] = label;
        const alpha = (0.06 + confidence * 0.13).toFixed(3);

        context.fillStyle = `rgba(${palette[label].field}, ${alpha})`;
        context.fillRect(x, y, CELL, CELL);
      }
    }

    context.lineWidth = 2;

    points.forEach((point) => {
      const style = palette[point.label];

      context.beginPath();
      context.fillStyle = style.fill;
      context.strokeStyle = style.ring;
      context.arc(point.x * width, point.y * height, 6, 0, Math.PI * 2);
      context.fill();
      context.stroke();
    });
    return changed;
  }

  /* Leave-one-out: scoring a point against itself would be free marks. */
  function report() {
    if (countOut) countOut.textContent = String(points.length);

    if (!accuracyOut) return;

    if (points.length <= K) {
      accuracyOut.textContent = "—";
      return;
    }

    let correct = 0;

    points.forEach((point, index) => {
      if (classify(point.x, point.y, index).label === point.label) correct += 1;
    });

    accuracyOut.textContent = `${Math.round((correct / points.length) * 100)}%`;
  }

  function showFeedback() {
    if (!feedback) return;
    const zh = root.lang === "zh-Hant";
    if (lastChange === null) {
      feedback.textContent = zh ? "驗證時，每個點都不投給自己。" : "Each point is scored without its own vote.";
      return;
    }

    const label = points.at(-1).label === 0 ? "A" : "B";
    const result = zh
      ? (lastChange ? "邊界移動，" + lastChange + " 格改變分類" : "邊界未移動，各格多數票不變")
      : (lastChange ? "Boundary moved · cells changed: " + lastChange : "Boundary unchanged · same majority in every cell");
    feedback.textContent = zh
      ? "第 " + points.length + " 點 · " + label + " 類 · " + result
      : "Point " + points.length + " · Class " + label + " · " + result;
  }

  function refresh(added = false) {
    const changed = draw();
    lastChange = added ? changed : null;
    report();
    showFeedback();
  }

  document.addEventListener("langchange", showFeedback);

  function addPoint(event) {
    const bounds = canvas.getBoundingClientRect();
    const x = clamp((event.clientX - bounds.left) / bounds.width, 0, 1);
    const y = clamp((event.clientY - bounds.top) / bounds.height, 0, 1);

    points.push({ x, y, label: active });
    hint?.setAttribute("data-spent", "");
    refresh(true);
  }

  canvas.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    addPoint(event);
  });

  /* Painting a stroke of points beats clicking twenty times. */
  canvas.addEventListener("pointermove", (event) => {
    if (event.buttons !== 1) return;

    const bounds = canvas.getBoundingClientRect();
    const x = (event.clientX - bounds.left) / bounds.width;
    const y = (event.clientY - bounds.top) / bounds.height;
    const last = points[points.length - 1];

    if (last && Math.hypot(last.x - x, last.y - y) < 0.045) return;

    addPoint(event);
  });

  classButtons.forEach((button) => {
    button.addEventListener("click", () => {
      active = Number(button.dataset.knnClass);
      classButtons.forEach((other) => {
        const on = other === button;

        other.classList.toggle("is-active", on);
        other.setAttribute("aria-pressed", String(on));
      });
    });
  });

  reset?.addEventListener("click", () => {
    seed();
    hint?.removeAttribute("data-spent");
    refresh();
  });

  seed();
  refresh();
}

/* Scroll-scrubbed loss curves, drawn with stroke-dashoffset so the drawing
   itself stays on the compositor. */
function initCurveLab() {
  const svg = document.querySelector("[data-curve]");

  if (!svg) return;

  const paths = [...svg.querySelectorAll("[data-curve-path]")];
  const marker = svg.querySelector("[data-curve-marker]");
  const epochOut = document.querySelector("[data-curve-epoch]");
  const trainOut = document.querySelector("[data-curve-train]");
  const valOut = document.querySelector("[data-curve-val]");
  const train = paths[0];
  const val = paths[1];

  paths.forEach((path) => {
    path.style.setProperty("--curve-length", path.getTotalLength().toFixed(1));
  });

  /* y grows downward in SVG: y=140 sits on the axis (loss 0), y=20 is the top. */
  const lossAt = (path, progress) =>
    (((140 - path.getPointAtLength(path.getTotalLength() * progress).y) / 120) * 1.6).toFixed(2);

  if (!motion) {
    svg.style.setProperty("--curve-progress", "1");
    if (epochOut) epochOut.textContent = "60";
    if (trainOut && train) trainOut.textContent = lossAt(train, 1);
    if (valOut && val) valOut.textContent = lossAt(val, 1);
    return;
  }

  const card = svg.closest(".lab-card") || svg;

  addFrameTask(() => {
    const bounds = card.getBoundingClientRect();

    if (bounds.bottom < 0 || bounds.top > window.innerHeight) return;

    /* 0 as the card enters, 1 once it has cleared the middle of the screen. */
    const span = window.innerHeight * 0.75;
    const progress = clamp((window.innerHeight - bounds.top - span * 0.25) / span, 0, 1);

    svg.style.setProperty("--curve-progress", progress.toFixed(3));

    if (marker && val) {
      const point = val.getPointAtLength(val.getTotalLength() * progress);

      marker.setAttribute("cx", point.x.toFixed(1));
      marker.setAttribute("cy", point.y.toFixed(1));
    }

    if (epochOut) epochOut.textContent = String(Math.round(progress * 60)).padStart(2, "0");
    if (trainOut && train) trainOut.textContent = lossAt(train, progress);
    if (valOut && val) valOut.textContent = lossAt(val, progress);
  });
}

/* A small dense net built in SVG, so the activation pulses can run as CSS
   animations rather than another rAF loop. */
function initNetworkLab() {
  const svg = document.querySelector("[data-net]");

  if (!svg) return;

  const layers = [4, 6, 6, 3];
  const names = ["input", "dense", "dense", "output"];
  const height = 150;
  const left = 34;
  const right = 286;
  const ns = "http://www.w3.org/2000/svg";
  const nodes = [];

  layers.forEach((count, layer) => {
    const x = left + ((right - left) / (layers.length - 1)) * layer;
    const column = [];

    for (let i = 0; i < count; i += 1) {
      column.push({
        x,
        y: height / 2 - 22 + ((i - (count - 1) / 2) * 86) / Math.max(count - 1, 1),
      });
    }

    nodes.push(column);
  });

  const edgeGroup = document.createElementNS(ns, "g");
  const nodeGroup = document.createElementNS(ns, "g");
  const edges = [];

  nodes.slice(0, -1).forEach((column, layer) => {
    column.forEach((from, i) => {
      nodes[layer + 1].forEach((to, j) => {
        const edge = document.createElementNS(ns, "line");

        edge.setAttribute("class", "net-edge");
        edge.setAttribute("x1", from.x);
        edge.setAttribute("y1", from.y);
        edge.setAttribute("x2", to.x);
        edge.setAttribute("y2", to.y);
        edge.dataset.from = `${layer}-${i}`;
        edge.dataset.to = `${layer + 1}-${j}`;
        edgeGroup.append(edge);
        edges.push(edge);

        const pulse = edge.cloneNode(false);

        pulse.setAttribute("class", "net-pulse");
        pulse.style.setProperty("--edge-delay", `${(layer * 0.55 + (i + j) * 0.03).toFixed(2)}s`);
        edgeGroup.append(pulse);
      });
    });
  });

  nodes.forEach((column, layer) => {
    column.forEach((node, i) => {
      const circle = document.createElementNS(ns, "circle");

      circle.setAttribute("class", "net-node");
      circle.setAttribute("cx", node.x);
      circle.setAttribute("cy", node.y);
      circle.setAttribute("r", 5);
      circle.dataset.node = `${layer}-${i}`;
      nodeGroup.append(circle);

      /* A 5px circle is a poor hover target, so give it an invisible one. */
      const hit = document.createElementNS(ns, "circle");

      hit.setAttribute("class", "net-node-hit");
      hit.setAttribute("cx", node.x);
      hit.setAttribute("cy", node.y);
      hit.setAttribute("r", 13);
      hit.dataset.hit = `${layer}-${i}`;
      nodeGroup.append(hit);
    });

    const label = document.createElementNS(ns, "text");

    label.setAttribute("class", "net-layer-label");
    label.setAttribute("x", column[0].x);
    label.setAttribute("y", height - 8);
    label.textContent = names[layer];
    nodeGroup.append(label);
  });

  svg.append(edgeGroup, nodeGroup);

  if (!finePointer.matches) return;

  svg.addEventListener("pointerover", (event) => {
    const id = event.target instanceof Element ? event.target.dataset.hit : null;

    if (!id) return;

    svg.classList.add("is-focused");
    edges.forEach((edge) => edge.classList.toggle("is-lit", edge.dataset.to === id));
    nodeGroup.querySelectorAll(".net-node").forEach((node) => {
      const lit =
        node.dataset.node === id ||
        edges.some((edge) => edge.dataset.to === id && edge.dataset.from === node.dataset.node);

      node.classList.toggle("is-lit", lit);
    });
  });

  svg.addEventListener("pointerleave", () => {
    svg.classList.remove("is-focused");
    edges.forEach((edge) => edge.classList.remove("is-lit"));
    nodeGroup.querySelectorAll(".net-node").forEach((node) => node.classList.remove("is-lit"));
  });
}

/* Real scaled dot-product attention, softmax(QK^T / sqrt(d)), over toy
   four-dimensional vectors. The arithmetic is a transformer's; only the
   vectors are hand-picked so the pattern reads clearly. */
function initAttentionLab() {
  const host = document.querySelector("[data-attn-tokens]");
  const bars = document.querySelector("[data-attn-bars]");

  if (!host || !bars) return;

  const queryOut = document.querySelector("[data-attn-query]");
  const topOut = document.querySelector("[data-attn-top]");

  /* Four crude dimensions — subject, verb, object, function word — with enough
     magnitude that the softmax actually separates. Values this small produce a
     near-uniform distribution, which shows nothing. */
  const tokens = [
    { text: "the", v: [0.2, 0.1, 0.1, 3.0] },
    { text: "model", v: [3.0, 0.3, 0.6, 0.2] },
    { text: "learns", v: [0.6, 3.0, 0.4, 0.2] },
    { text: "which", v: [0.3, 0.4, 1.6, 1.8] },
    { text: "words", v: [1.0, 0.3, 3.0, 0.2] },
    { text: "to", v: [0.2, 0.2, 0.2, 2.6] },
    { text: "attend", v: [0.4, 2.6, 1.8, 0.4] },
    { text: "to", v: [0.2, 0.2, 0.2, 2.6] },
  ];

  const d = 4;
  const scale = Math.sqrt(d);

  function attention(from) {
    const logits = tokens.map((token) => {
      let dot = 0;

      for (let i = 0; i < d; i += 1) dot += tokens[from].v[i] * token.v[i];

      return dot / scale;
    });

    const max = Math.max(...logits);
    const exps = logits.map((value) => Math.exp(value - max));
    const sum = exps.reduce((total, value) => total + value, 0);

    return exps.map((value) => value / sum);
  }

  const chips = tokens.map((token, index) => {
    const chip = document.createElement("button");

    chip.type = "button";
    chip.className = "attn-token";
    chip.textContent = token.text;
    chip.dataset.index = String(index);
    host.append(chip);

    return chip;
  });

  const rows = tokens.map(() => {
    const bar = document.createElement("i");

    bars.append(bar);

    return bar;
  });

  function show(from) {
    const weights = attention(from);
    let best = 0;

    weights.forEach((weight, index) => {
      if (weight > weights[best]) best = index;
    });

    chips.forEach((chip, index) => {
      chip.style.setProperty("--attn", weights[index].toFixed(3));
      chip.classList.toggle("is-query", index === from);
      chip.classList.toggle("is-strong", weights[index] > 0.3);
    });

    rows.forEach((bar, index) => {
      bar.style.setProperty("--attn", weights[index].toFixed(3));
    });

    if (queryOut) queryOut.textContent = tokens[from].text;
    if (topOut) topOut.textContent = `${tokens[best].text} ${(weights[best] * 100).toFixed(0)}%`;
  }

  function clear() {
    chips.forEach((chip) => {
      chip.style.removeProperty("--attn");
      chip.classList.remove("is-query", "is-strong");
    });
    rows.forEach((bar) => bar.style.removeProperty("--attn"));
    if (queryOut) queryOut.textContent = "—";
    if (topOut) topOut.textContent = "—";
  }

  chips.forEach((chip, index) => {
    chip.addEventListener("pointerenter", () => show(index));
    chip.addEventListener("focus", () => show(index));
    chip.addEventListener("click", () => show(index));
  });

  host.addEventListener("pointerleave", clear);

  /* Show something meaningful before anyone touches it. */
  show(6);
}

/* Gradient descent on an ill-conditioned quadratic. The point of the piece is
   that one number decides between crawling, zig-zagging and diverging. */
function initDescentLab() {
  const canvas = document.querySelector("[data-gd-canvas]");
  const context = canvas?.getContext?.("2d");

  if (!canvas || !context) return;

  const slider = document.querySelector("[data-gd-lr]");
  const lrOut = document.querySelector("[data-gd-lr-out]");
  const stepsOut = document.querySelector("[data-gd-steps]");
  const stateOut = document.querySelector("[data-gd-state]");

  const width = canvas.width;
  const height = canvas.height;
  /* f = (a x^2 + b y^2) / 2 — a is the stiff direction, so 2/a is the limit. */
  const a = 1;
  const b = 0.08;
  const start = { x: -2.4, y: 2.5 };
  const spanX = 3.2;
  const spanY = 3.4;

  const toCanvas = (x, y) => [
    ((x + spanX) / (spanX * 2)) * width,
    ((spanY - y) / (spanY * 2)) * height,
  ];

  function run(lr) {
    const path = [{ ...start }];
    let point = { ...start };
    let diverged = false;

    for (let step = 0; step < 60; step += 1) {
      point = { x: point.x - lr * a * point.x, y: point.y - lr * b * point.y };

      if (!Number.isFinite(point.x) || Math.abs(point.x) > 40 || Math.abs(point.y) > 40) {
        diverged = true;
        break;
      }

      path.push({ ...point });

      if (Math.hypot(point.x, point.y) < 0.02) break;
    }

    return { path, diverged };
  }

  function draw(lr) {
    context.clearRect(0, 0, width, height);

    /* Contours of the bowl: ellipses of constant loss. */
    context.lineWidth = 1;

    for (let i = 1; i <= 7; i += 1) {
      const level = (i / 7) * 3.4;

      context.beginPath();
      context.strokeStyle = `rgba(17, 17, 17, ${(0.05 + (7 - i) * 0.016).toFixed(3)})`;
      context.ellipse(
        ...toCanvas(0, 0),
        (level / Math.sqrt(a) / (spanX * 2)) * width,
        (level / Math.sqrt(b) / (spanY * 2)) * height,
        0,
        0,
        Math.PI * 2,
      );
      context.stroke();
    }

    /* The valley floor, so the zig-zag has something to cross. */
    context.beginPath();
    context.strokeStyle = "rgba(17, 17, 17, 0.16)";
    context.setLineDash([3, 5]);
    context.moveTo(...toCanvas(0, -spanY));
    context.lineTo(...toCanvas(0, spanY));
    context.stroke();
    context.setLineDash([]);

    const { path, diverged } = run(lr);

    context.beginPath();
    context.strokeStyle = diverged ? "#a39e9a" : "#111111";
    context.lineWidth = 1.6;
    path.forEach((point, index) => {
      const [x, y] = toCanvas(point.x, point.y);

      if (index === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    });
    context.stroke();

    path.forEach((point, index) => {
      const [x, y] = toCanvas(point.x, point.y);

      context.beginPath();
      context.fillStyle = index === 0 ? "#111111" : "rgba(17, 17, 17, 0.45)";
      context.arc(x, y, index === 0 ? 5 : 2.6, 0, Math.PI * 2);
      context.fill();
    });

    if (stepsOut) stepsOut.textContent = diverged ? "—" : String(path.length - 1);

    if (stateOut) {
      const key = diverged ? "diverged" : lr > 1 ? "zig-zagging" : lr < 0.15 ? "crawling" : "converged";

      stateOut.textContent = key;
      stateOut.dataset.gdState = key;
    }
  }

  function update() {
    const lr = Number(slider?.value ?? 60) / 100;

    if (lrOut) lrOut.textContent = lr.toFixed(2);

    draw(lr);
  }

  slider?.addEventListener("input", update);
  update();
}

/* ---------------------------------------------------------------
   Language — English is the document, Chinese is an overlay
   --------------------------------------------------------------- */

/* English stays in the markup so a crawler sees exactly what it saw before;
   the Chinese lives in data-zh and is swapped in on request. */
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
    /* storage blocked — the page simply stays in English */
  }

  /* Apply on load either way: the About block's Chinese paragraph is the
     markup's default, so English mode has to be asked for explicitly too. */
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

/* The dark About section hides a field of weights. A soft light follows the
   pointer and uncovers it, as if the section were the inside of a model. */
function initSpotlight() {
  const layer = document.querySelector("[data-spotlight]");
  const section = layer?.closest("section");

  if (!layer || !section || !motion || !finePointer.matches) return;

  const weights = [];

  for (let i = 0; i < 4200; i += 1) {
    const value = Math.random() * 2 - 1;

    weights.push((value < 0 ? "−" : "+") + Math.abs(value).toFixed(3));
  }

  layer.textContent = weights.join(" ");

  const target = { x: 0, y: 0 };
  const light = { x: 0, y: 0 };
  const client = { x: 0, y: 0 };
  let inside = false;
  let stop = null;

  const aim = () => {
    const bounds = section.getBoundingClientRect();

    target.x = client.x - bounds.left;
    target.y = client.y - bounds.top;
  };

  const frame = (delta) => {
    const ease = clamp(0.16 * delta, 0, 1);

    light.x = lerp(light.x, target.x, ease);
    light.y = lerp(light.y, target.y, ease);
    layer.style.setProperty("--spot-x", `${light.x.toFixed(1)}px`);
    layer.style.setProperty("--spot-y", `${light.y.toFixed(1)}px`);

    if (!inside && Math.abs(light.x - target.x) < 0.5 && Math.abs(light.y - target.y) < 0.5) {
      stop?.();
      stop = null;
    }
  };

  section.addEventListener("pointerenter", (event) => {
    client.x = event.clientX;
    client.y = event.clientY;
    aim();
    light.x = target.x;
    light.y = target.y;
    inside = true;
    section.classList.add("is-lit");

    if (!stop) stop = addFrameTask(frame);
  });

  section.addEventListener("pointermove", (event) => {
    client.x = event.clientX;
    client.y = event.clientY;
    aim();
  });

  /* Scrolling moves the section under a still pointer. */
  window.addEventListener("scroll", () => inside && aim(), { passive: true });

  section.addEventListener("pointerleave", () => {
    inside = false;
    section.classList.remove("is-lit");
  });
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

/* Keyboard-first, so it opens and closes instantly: an entrance animation
   on something you summon dozens of times only reads as lag. */
function initCommandMenu() {
  const headerEnd = document.querySelector(".header-end");
  const onHome = Boolean(document.querySelector("[data-project-grid]"));
  const mac = /Mac|iPhone|iPad/.test(window.navigator.platform || window.navigator.userAgent);
  const zh = () => root.classList.contains("lang-zh");
  const t = (en, zhText) => (zh() ? zhText : en);
  const email = "cdexswzaq0110@gmail.com";
  let trigger = null;

  /* Read headings now, while the markup is still in its original English;
     the language switch rewrites them later. */
  const labs = [...document.querySelectorAll(".lab-card h3[id]")].map((heading) => ({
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
      ["#engineering", "Engineering cases", "工程案例", "evidence decisions experiments 案例 證據"],
      ["#work", "Work", "作品", "projects portfolio"],
      ["#notes", "AI Notes", "AI 筆記", "articles daily digest 技術文章 每日情報"],
      ["#lab", "In the Model", "模型內部", "lab interactive demos"],
      ["#about", "About", "關於我", "bio profile"],
      ["#faq", "FAQ", "常見問題", "questions"],
      ["#principles", "How I Work", "我的工作方式", "principles"],
      ["#contact", "Contact", "聯絡", "email hire"],
    ].forEach(([hash, en, zhText, keys]) => {
      add("navigate", en, zhText, () => go(hash), { keys, icon: "#" });
    });

    const here = window.location.pathname.split("/").pop() || "index.html";

    [
      ["index.html", "Home", "首頁"],
      ["notes.html#daily", "Daily intelligence", "每日情報"],
      ["notes.html#articles", "AI articles", "AI 技術文章"],
      ["resume.html", "Resume", "履歷"],
      ["links.html", "Links", "連結"],
    ].forEach(([href, en, zhText]) => {
      add("pages", en, zhText, () => { window.location.href = href; }, {
        icon: "→",
        hint: href === here ? ["Current page", "目前頁面"] : null,
      });
    });

    document.querySelectorAll(".project-card").forEach((card) => {
      const title = card.querySelector("h3")?.textContent.trim();
      const index = card.querySelector(".project-index");
      const kind = (index?.textContent || "").split("/").pop().trim();
      const tags = [...card.querySelectorAll(".tag-list li")].map((tag) => tag.textContent).join(" ");

      if (!title) return;

      add("projects", title, title, () => {
        document.querySelector('.view-chip[data-view="grid"]:not(.is-active)')?.click();

        /* A filtered-out card has nowhere to scroll to — show everything first. */
        if (card.classList.contains("is-filtered")) {
          document.querySelector('.filter-chip[data-filter="all"]')?.click();
        }

        go(`#${card.id}`);
        card.focus({ preventScroll: true });
        card.classList.remove("is-pinged");
        void card.offsetWidth;
        card.classList.add("is-pinged");
      }, { keys: `${tags} ${card.dataset.tags || ""}`, icon: "◆", hint: kind ? [kind, kind] : null });
    });

    labs.forEach((lab) => {
      add("lab", lab.en, lab.zh, () => go(`#${lab.id}`), {
        keys: "lab demo interactive machine learning",
        icon: "∿",
        hint: ["Interactive", "互動"],
      });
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

    add("actions", "Open résumé PDF", "開啟履歷 PDF", () => openUrl("assets/Huang_Hua_Yu_Resume.pdf"), {
      keys: "resume cv pdf download", icon: "↓",
    });

    add("elsewhere", "GitHub", "GitHub", () => openUrl("https://github.com/cdexswzaq0110"), {
      keys: "code repositories", icon: "↗", hint: ["cdexswzaq0110", "cdexswzaq0110"],
    });

    add("elsewhere", "LinkedIn", "LinkedIn", () => openUrl("https://www.linkedin.com/in/huayu-huang/"), {
      keys: "profile network", icon: "↗",
    });

    return list;
  }

  const groups = {
    navigate: ["Jump to", "前往"],
    pages: ["Pages", "頁面"],
    projects: ["Projects", "專案"],
    lab: ["In the Model", "模型內部"],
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
  const linkedin = "https://www.linkedin.com/in/huayu-huang/";

  const projects = [...document.querySelectorAll(".project-card")].map((card, index) => ({
    n: index + 1,
    title: card.querySelector("h3")?.textContent.trim() || "",
    kind: (card.querySelector(".project-index")?.textContent || "").split("/").pop().trim(),
    repo: card.querySelector(".project-source span")?.textContent.trim() || "",
    href: card.querySelector("a")?.href || "",
    tags: (card.dataset.tags || "").split(/\s+/),
  }));

  const sections = {
    top: "", work: "#work", notes: "#notes", lab: "#lab", about: "#about",
    faq: "#faq", principles: "#principles", contact: "#contact",
  };

  const skills = [
    ["Machine Learning", "機器學習", ["Data preprocessing", "Feature engineering", "Model validation", "Ensemble methods"],
      ["資料前處理", "特徵工程", "模型驗證", "集成方法"]],
    ["Computer Science", "資訊科學", ["Data structures", "Algorithms", "Operating systems", "Problem solving"],
      ["資料結構", "演算法", "作業系統", "解題能力"]],
    ["Engineering", "工程實務", ["Python & C++", "Git & Linux", "Docker basics", "Backend systems"],
      ["Python 與 C++", "Git 與 Linux", "Docker 基礎", "後端系統"]],
  ];

  const help = [
    ["help", "list commands", "列出所有指令"],
    ["whoami", "who is behind this site", "這個網站的主人"],
    ["about", "the short version", "簡短的自我介紹"],
    ["projects [agents|backend|foundations]", "list projects, optionally filtered", "列出專案，可加分類篩選"],
    ["open <name|number>", "open a project on GitHub", "在 GitHub 開啟專案"],
    ["skills", "what I work with", "技能與工具"],
    ["train", "train a tiny model, live", "現場訓練一個小模型"],
    ["contact", "ways to reach me", "聯絡方式"],
    ["copy email", "copy my email address", "複製我的 Email"],
    ["cd <section>", "jump to a section (ls to list)", "跳到某個區塊（ls 可列出）"],
    ["lang [en|zh]", "switch language", "切換語言"],
    ["time", "local time in Taipei", "台北現在幾點"],
    ["clear", "clear the screen", "清除畫面"],
  ];

  const names = ["help", "whoami", "about", "projects", "open", "skills", "train", "contact", "copy",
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
  const pad = (text, width) => text + " ".repeat(Math.max(width - [...text].length, 1));

  function relabel() {
    label.textContent = t("Or explore from the command line", "或者，用終端機逛逛");
    shell.setAttribute("aria-label", t("Terminal", "終端機"));
    input.setAttribute("aria-label", t("Type a command, for example help", "輸入指令，例如 help"));
    size.textContent = t("type help", "輸入 help");
  }

  function greet() {
    print(["TerryH Huang — portfolio shell", "strong"]);
    print(t(
      "Try help, projects agents, open agora or train.",
      "試試 help、projects agents、open agora 或 train。",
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

    const exact = projects.filter((project) =>
      project.title.toLowerCase() === q || project.repo.toLowerCase() === q);

    if (exact.length) return exact;

    return projects.filter((project) =>
      project.title.toLowerCase().includes(q) || project.repo.toLowerCase().includes(q));
  }

  function listProjects(filter) {
    const chosen = filter ? projects.filter((project) => project.tags.includes(filter)) : projects;

    if (filter && !["agents", "backend", "foundations"].includes(filter)) {
      print([t(`unknown filter: ${filter}`, `沒有這個分類：${filter}`), "err"]);
      print(["  agents · backend · foundations", "dim"]);
      return;
    }

    chosen.forEach((project) => {
      print([`${String(project.n).padStart(2, "0")}  `, "dim"], [pad(project.title, 26), "strong"], [project.kind, "dim"]);
    });
    print([t(
      `${chosen.length} entries · open <number> to view one`,
      `共 ${chosen.length} 個項目 · 輸入 open <編號> 開啟`,
    ), "accent"]);
  }

  /* A real, if small, training run: logistic regression by full-batch
     gradient descent on two seeded Gaussian blobs. */
  function train() {
    let seed = 7;
    const random = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let value = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
      return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
    const gauss = () => Math.sqrt(-2 * Math.log(random() || 1e-9)) * Math.cos(2 * Math.PI * random());
    const data = [];

    for (let i = 0; i < 200; i += 1) {
      const label = i % 2;
      const centre = label ? 1 : -1;

      data.push([centre + gauss() * 1.1, centre + gauss() * 1.1, label]);
    }

    const w = [0, 0];
    let b = 0;
    const rate = 0.35;
    const lines = [];

    for (let epoch = 1; epoch <= 12; epoch += 1) {
      let loss = 0;
      let correct = 0;
      const grad = [0, 0, 0];

      data.forEach(([x, y, label]) => {
        const p = 1 / (1 + Math.exp(-(w[0] * x + w[1] * y + b)));

        loss -= label ? Math.log(p + 1e-12) : Math.log(1 - p + 1e-12);
        if ((p >= 0.5 ? 1 : 0) === label) correct += 1;
        grad[0] += (p - label) * x;
        grad[1] += (p - label) * y;
        grad[2] += p - label;
      });

      loss /= data.length;
      w[0] -= (rate * grad[0]) / data.length;
      w[1] -= (rate * grad[1]) / data.length;
      b -= (rate * grad[2]) / data.length;
      lines.push([epoch, loss, correct / data.length]);
    }

    print([t(
      "Training logistic regression on 200 synthetic points…",
      "用 200 個合成資料點訓練邏輯斯迴歸……",
    ), "accent"]);

    const finish = () => {
      print([t(
        `done · w = [${w[0].toFixed(2)}, ${w[1].toFixed(2)}], b = ${b.toFixed(2)}`,
        `完成 · w = [${w[0].toFixed(2)}, ${w[1].toFixed(2)}]，b = ${b.toFixed(2)}`,
      ), "strong"]);
      busy = false;
    };

    const row = ([epoch, loss, accuracy]) => {
      /* Drawn with a background, not block glyphs, which many monospace fonts lack. */
      const bar = " ".repeat(Math.max(1, Math.round(loss * 28)));

      print(
        [`epoch ${String(epoch).padStart(2, "0")}  `, "dim"],
        [`loss ${loss.toFixed(4)}  `, "strong"],
        [`acc ${(accuracy * 100).toFixed(1).padStart(5)}%  `, ""],
        [bar, "fill"],
      );
    };

    if (!motion) {
      lines.forEach(row);
      finish();
      return;
    }

    busy = true;
    lines.forEach((line, index) => window.setTimeout(() => {
      row(line);
      if (index === lines.length - 1) finish();
    }, 90 * (index + 1)));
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
          "TerryH Huang (黃樺裕) — LLM Application Engineer, Taipei.",
          "黃樺裕（TerryH Huang）——在台北的 LLM 應用工程師。",
        ));
        break;

      case "about":
        print(t(
          "Works across machine learning, algorithms and software systems,",
          "專注於機器學習、演算法與軟體系統，",
        ));
        print(t(
          "building projects with Python, Scikit-learn, FastAPI, Docker and Git.",
          "主要用 Python、Scikit-learn、FastAPI、Docker 與 Git 做專案。",
        ));
        print([t(
          "Right now: making the path from data preparation to deployment more solid.",
          "最近在把資料準備到部署這條路走得更紮實。",
        ), "dim"]);
        break;

      case "projects":
        listProjects(arg.toLowerCase());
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
          print([t(`no project matches “${arg}”`, `沒有符合「${arg}」的專案`), "err"]);
        }
        break;
      }

      case "skills":
        skills.forEach(([en, zhText, listEn, listZh]) => {
          print([pad(t(en, zhText), zh() ? 14 : 20), "strong"], [(zh() ? listZh : listEn).join(" · "), "dim"]);
        });
        break;

      case "contact":
        print([pad("email", 10), "dim"], email);
        print([pad("linkedin", 10), "dim"], "linkedin.com/in/huayu-huang/");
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
        } else if (where === "resume" || where === "links") {
          window.location.href = `${where}.html`;
        } else {
          print([t(`no such section: ${arg}`, `沒有這個區塊：${arg}`), "err"]);
          print(["  " + Object.keys(sections).join("  "), "dim"]);
        }
        break;
      }

      case "ls":
        print(...Object.keys(sections).filter((key) => key !== "top").map((key) => [`${key}/  `, "accent"]),
          ["resume  links", "strong"]);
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
        train();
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
    } else if (/^projects$/i.test(parts[0])) {
      pool = ["agents", "backend", "foundations"];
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

/* ---------------------------------------------------------------
   Project map — the work, laid out by what it is about
   --------------------------------------------------------------- */

/* Each project becomes a TF-IDF vector over its description and tags.
   Classical MDS gives a first 2D layout of the cosine distances; t-SNE then
   refines it so neighbourhoods open up instead of lining up along one axis.
   Nothing is placed by hand, and with a fixed start the result is stable. */
function projectEmbedding(projects) {
  const stop = new Set(("a an and are as at be by for from in into is it its of on or that the this to " +
    "with without using used use through over across each per one two three five more most than then " +
    "their them they which while who will can built build builds building").split(" "));

  const docs = projects.map((project) => {
    const counts = new Map();
    const bump = (token, weight) => counts.set(token, (counts.get(token) || 0) + weight);

    `${project.title} ${project.text}`
      .toLowerCase()
      .replace(/c\+\+/g, "cpp")
      .split(/[^a-z0-9]+/)
      .filter((token) => token.length > 2 && !stop.has(token))
      .forEach((token) => bump(token.replace(/(ing|es|s)$/, ""), 1));

    project.tech.forEach((tag) => bump(`tech:${tag.toLowerCase()}`, 2));
    project.tags.forEach((tag) => bump(`area:${tag}`, 2.5));

    return counts;
  });

  const df = new Map();
  docs.forEach((doc) => doc.forEach((_, token) => df.set(token, (df.get(token) || 0) + 1)));

  const vectors = docs.map((doc) => {
    const vector = new Map();
    let norm = 0;

    doc.forEach((tf, token) => {
      const weight = tf * (Math.log((docs.length + 1) / (df.get(token) + 1)) + 1);

      vector.set(token, weight);
      norm += weight * weight;
    });

    norm = Math.sqrt(norm) || 1;
    vector.forEach((weight, token) => vector.set(token, weight / norm));
    return vector;
  });

  const n = vectors.length;
  const similarity = vectors.map((a) => vectors.map((b) => {
    let dot = 0;

    a.forEach((weight, token) => {
      dot += weight * (b.get(token) || 0);
    });

    return dot;
  }));

  /* Double-centre the squared distances: B = -½ J D² J. */
  const squared = similarity.map((row) => row.map((value) => (1 - value) ** 2));
  const rowMean = squared.map((row) => row.reduce((sum, value) => sum + value, 0) / n);
  const allMean = rowMean.reduce((sum, value) => sum + value, 0) / n;
  const centred = squared.map((row, i) => row.map((value, j) => -0.5 * (value - rowMean[i] - rowMean[j] + allMean)));

  /* Top two eigenvectors by power iteration with deflation. */
  const axes = [];

  for (let axis = 0; axis < 2; axis += 1) {
    let vector = Array.from({ length: n }, (_, i) => Math.sin(i * 1.7 + axis + 1));
    let value = 0;

    for (let step = 0; step < 300; step += 1) {
      const next = centred.map((row) => row.reduce((sum, entry, j) => sum + entry * vector[j], 0));

      axes.forEach(({ vector: done, value: doneValue }) => {
        const overlap = done.reduce((sum, entry, j) => sum + entry * vector[j], 0);

        next.forEach((_, i) => { next[i] -= doneValue * overlap * done[i]; });
      });

      const length = Math.hypot(...next) || 1;

      value = length;
      vector = next.map((entry) => entry / length);
    }

    axes.push({ vector, value });
  }

  const start = Array.from({ length: n }, (_, i) =>
    axes.map(({ vector, value }) => vector[i] * Math.sqrt(Math.max(value, 0))));
  const points = tsne(similarity.map((row) => row.map((value) => Math.max(1 - value, 0))), start);

  /* Fill the frame: each axis to [-1, 1]. */
  [0, 1].forEach((k) => {
    const values = points.map((point) => point[k]);
    const min = Math.min(...values);
    const span = Math.max(...values) - min || 1;

    points.forEach((point) => { point[k] = ((point[k] - min) / span) * 2 - 1; });
  });

  return { points, similarity };
}

/* Exact t-SNE — fine at this size: a dozen points, a few hundred steps. */
function tsne(distance, start, perplexity = 5, iterations = 700, rate = 30) {
  const n = distance.length;
  const target = Math.log(perplexity);

  /* Find each point's bandwidth so its neighbourhood has the set perplexity. */
  const conditional = distance.map((row, i) => {
    let beta = 1;
    let low = 0;
    let high = Infinity;
    let probabilities = row;

    for (let step = 0; step < 100; step += 1) {
      const weights = row.map((d, j) => (j === i ? 0 : Math.exp(-d * d * beta)));
      const sum = weights.reduce((total, w) => total + w, 0) || 1e-12;
      const spread = weights.reduce((total, w, j) => total + w * row[j] * row[j], 0) / sum;
      const entropy = Math.log(sum) + beta * spread;

      probabilities = weights.map((w) => w / sum);
      if (Math.abs(entropy - target) < 1e-6) break;

      if (entropy > target) {
        low = beta;
        beta = high === Infinity ? beta * 2 : (beta + high) / 2;
      } else {
        high = beta;
        beta = (beta + low) / 2;
      }
    }

    return probabilities;
  });

  const p = conditional.map((row, i) => row.map((value, j) => Math.max((value + conditional[j][i]) / (2 * n), 1e-12)));
  const scale = Math.sqrt(start.reduce((total, [x, y]) => total + x * x + y * y, 0) / (2 * n)) || 1;
  const y = start.map(([a, b]) => [(a / scale) * 1e-2, (b / scale) * 1e-2]);
  const velocity = y.map(() => [0, 0]);
  const gains = y.map(() => [1, 1]);

  for (let iteration = 0; iteration < iterations; iteration += 1) {
    const exaggeration = iteration < 100 ? 4 : 1;
    const momentum = iteration < 120 ? 0.5 : 0.8;
    const q = y.map((a, i) => y.map((b, j) => (i === j ? 0 : 1 / (1 + (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2))));
    const z = q.reduce((total, row) => total + row.reduce((sum, value) => sum + value, 0), 0);

    y.forEach((a, i) => {
      const gradient = [0, 0];

      y.forEach((b, j) => {
        if (i === j) return;

        const force = (exaggeration * p[i][j] - q[i][j] / z) * q[i][j];

        gradient[0] += 4 * force * (a[0] - b[0]);
        gradient[1] += 4 * force * (a[1] - b[1]);
      });

      for (let k = 0; k < 2; k += 1) {
        gains[i][k] = Math.sign(gradient[k]) !== Math.sign(velocity[i][k])
          ? gains[i][k] + 0.2
          : Math.max(gains[i][k] * 0.8, 0.01);
        velocity[i][k] = momentum * velocity[i][k] - rate * gains[i][k] * gradient[k];
      }
    });

    y.forEach((a, i) => {
      a[0] += velocity[i][0];
      a[1] += velocity[i][1];
    });
  }

  return y;
}

function initProjectMap() {
  const section = workSection;
  const grid = projectGrid;
  const filterBar = section?.querySelector(".filter-bar");

  if (!section || !grid || !filterBar) return;

  const cards = projectCards.filter((card) => !(card.dataset.tags || "").includes("archive"));
  const projects = cards.map((card) => ({
    card,
    title: card.querySelector("h3")?.textContent.trim() || "",
    kind: (card.querySelector(".project-index")?.textContent || "").split("/").pop().trim(),
    text: card.querySelector(".project-description")?.textContent || "",
    tech: [...card.querySelectorAll(".tag-list li")].map((tag) => tag.textContent.trim()),
    tags: (card.dataset.tags || "").split(/\s+/).filter(Boolean),
    href: card.querySelector("a")?.href || "",
  }));

  if (projects.length < 3) return;

  const { points, similarity } = projectEmbedding(projects);
  const zh = () => root.classList.contains("lang-zh");

  /* Each project's two nearest neighbours become its edges. */
  const neighbours = projects.map((_, i) => similarity[i]
    .map((value, j) => ({ j, value }))
    .filter(({ j }) => j !== i)
    .sort((a, b) => b.value - a.value));
  const edges = new Map();

  neighbours.forEach((list, i) => list.slice(0, 2).forEach(({ j, value }) => {
    edges.set(i < j ? `${i}-${j}` : `${j}-${i}`, { a: Math.min(i, j), b: Math.max(i, j), value });
  }));

  /* Controls: the existing filters plus a Grid / Map switch. */
  const controls = document.createElement("div");
  controls.className = "work-controls";
  filterBar.before(controls);
  controls.append(filterBar);

  const switcher = document.createElement("div");
  switcher.className = "view-switch";
  switcher.setAttribute("role", "group");
  switcher.innerHTML = `
    <button type="button" class="view-chip is-active" data-view="grid" aria-pressed="true"><span data-zh="網格">Grid</span></button>
    <button type="button" class="view-chip" data-view="map" aria-pressed="false"><span data-zh="地圖">Map</span></button>`;
  controls.append(switcher);

  const map = document.createElement("div");
  map.className = "project-map";
  map.innerHTML = `
    <canvas aria-hidden="true"></canvas>
    <div class="map-tip" aria-hidden="true"><strong></strong><span></span><em></em></div>
    <ul class="map-list visually-hidden"></ul>
    <p class="map-legend">
      <span class="map-key"><i class="is-agents"></i><span data-zh="LLM 代理">LLM Agents</span></span>
      <span class="map-key"><i></i><span data-zh="系統與基礎">Systems &amp; foundations</span></span>
      <span class="map-note" data-zh="每個點是一個專案。位置由描述與標籤的 TF-IDF 算出，以古典 MDS 初始化，再用 t-SNE 降到二維——越近代表越相似。">Each dot is a project. Positions come from TF-IDF over its description and tags, started with classical MDS and embedded in 2D with t-SNE — closer means more alike.</span>
    </p>`;
  grid.after(map);

  const canvas = map.querySelector("canvas");
  const context = canvas.getContext("2d");
  const tip = map.querySelector(".map-tip");
  const list = map.querySelector(".map-list");

  const nodes = projects.map((project, i) => ({
    ...project,
    home: points[i],
    x: 0, y: 0, tx: 0, ty: 0, sx: 0, sy: 0,
    glow: 0,
    agents: project.tags.includes("agents"),
  }));

  /* Keyboard and screen reader path: real links, one per dot. */
  nodes.forEach((node, i) => {
    const item = document.createElement("li");
    const link = document.createElement("a");

    link.href = node.href;
    link.target = "_blank";
    link.rel = "noreferrer";
    link.textContent = node.title;
    link.addEventListener("focus", () => { focusIndex = i; wake(); });
    link.addEventListener("blur", () => { focusIndex = -1; wake(); });
    item.append(link);
    list.append(item);
  });

  let width = 0;
  let height = 0;
  let hoverIndex = -1;
  let focusIndex = -1;
  let morphStart = 0;
  let stop = null;
  let inView = false;

  function layout() {
    const bounds = canvas.getBoundingClientRect();
    const ratio = Math.min(window.devicePixelRatio || 1, 2);

    width = bounds.width;
    height = bounds.height;

    if (!width || !height) return;

    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);

    const padX = Math.min(150, width * 0.16);
    const padY = 46;

    nodes.forEach((node) => {
      node.tx = width / 2 + node.home[0] * (width / 2 - padX);
      node.ty = height / 2 + node.home[1] * (height / 2 - padY);
    });

    /* Each dot carries its label as a box; push overlapping boxes apart
       along whichever axis they overlap least. */
    context.font = labelFont();
    nodes.forEach((node) => { node.label = context.measureText(node.title.toUpperCase()).width; });

    const box = (node) => {
      const right = labelsRight(node.tx);

      return {
        left: right ? node.tx - 9 : node.tx - node.label - 21,
        right: right ? node.tx + node.label + 21 : node.tx + 9,
        top: node.ty - 13,
        bottom: node.ty + 13,
      };
    };

    for (let step = 0; step < 240; step += 1) {
      let moved = false;

      for (let i = 0; i < nodes.length; i += 1) {
        for (let j = i + 1; j < nodes.length; j += 1) {
          const a = nodes[i];
          const b = nodes[j];
          const p = box(a);
          const q = box(b);
          const overlapX = Math.min(p.right, q.right) - Math.max(p.left, q.left);
          const overlapY = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top);

          if (overlapX <= 0 || overlapY <= 0) continue;

          moved = true;

          if (overlapY < overlapX) {
            const push = (overlapY / 2 + 0.5) * (a.ty <= b.ty ? 1 : -1);

            a.ty -= push;
            b.ty += push;
          } else {
            const push = (overlapX / 2 + 0.5) * (a.tx <= b.tx ? 1 : -1);

            a.tx -= push;
            b.tx += push;
          }
        }
      }

      nodes.forEach((node) => {
        node.tx = clamp(node.tx, 18, width - 18);
        node.ty = clamp(node.ty, 24, height - 24);
      });

      if (!moved) break;
    }

    /* The morph starts from the grid's own two-column order. */
    const rows = Math.ceil(nodes.length / 2);

    nodes.forEach((node, i) => {
      node.sx = width * (i % 2 ? 0.66 : 0.34);
      node.sy = height * (0.1 + (0.8 * Math.floor(i / 2)) / Math.max(rows - 1, 1));
    });
  }

  const ease = (t) => 1 - (1 - t) ** 4;
  const labelFont = () => `600 ${width < 600 ? 10 : 11}px "Avenir Next", "Segoe UI", Arial, sans-serif`;
  const labelsRight = (x) => x < width - 170;

  function active() {
    return focusIndex >= 0 ? focusIndex : hoverIndex;
  }

  function draw(delta = 1) {
    if (!width) return;

    const now = performance.now();
    const current = active();
    const linked = new Set(current >= 0 ? neighbours[current].slice(0, 3).map(({ j }) => j) : []);

    edges.forEach(({ a, b }) => {
      if (a === current) linked.add(b);
      if (b === current) linked.add(a);
    });
    let settled = true;

    nodes.forEach((node, i) => {
      const t = motion && morphStart ? clamp((now - morphStart - i * 35) / 1100, 0, 1) : 1;
      const k = ease(t);

      if (t < 1) settled = false;
      node.x = node.sx + (node.tx - node.sx) * k;
      node.y = node.sy + (node.ty - node.sy) * k;

      const want = current < 0 ? 0.5 : i === current ? 1 : linked.has(i) ? 0.75 : 0.12;
      const next = motion ? lerp(node.glow, want, clamp(0.2 * delta, 0, 1)) : want;

      if (Math.abs(next - want) > 0.004) settled = false;
      node.glow = next;
    });

    context.clearRect(0, 0, width, height);

    /* Edges first, under the dots. */
    edges.forEach(({ a, b, value }) => {
      const from = nodes[a];
      const to = nodes[b];
      const lit = current >= 0 && (a === current || b === current);
      const filtered = from.card.classList.contains("is-filtered") || to.card.classList.contains("is-filtered");
      const alpha = filtered ? 0.04 : lit ? 0.55 : current >= 0 ? 0.05 : 0.08 + value * 0.18;

      context.strokeStyle = `rgba(17, 17, 17, ${alpha})`;
      context.lineWidth = lit ? 1.25 : 1;
      context.beginPath();
      context.moveTo(from.x, from.y);
      context.lineTo(to.x, to.y);
      context.stroke();
    });

    context.font = labelFont();
    context.textBaseline = "middle";

    nodes.forEach((node, i) => {
      const filtered = node.card.classList.contains("is-filtered");
      const strength = filtered ? 0.12 : 0.3 + node.glow * 0.7;
      const radius = i === current ? 7.5 : 5.5;

      context.globalAlpha = strength;
      context.beginPath();
      context.arc(node.x, node.y, radius, 0, Math.PI * 2);

      if (node.agents) {
        context.fillStyle = "#111111";
        context.fill();
      } else {
        context.fillStyle = "#f5f5f5";
        context.fill();
        context.lineWidth = 1.5;
        context.strokeStyle = "#111111";
        context.stroke();
      }

      const right = labelsRight(node.tx);

      context.textAlign = right ? "left" : "right";
      context.fillStyle = i === current ? "#111111" : "#6f6964";
      context.fillText(node.title.toUpperCase(), node.x + (right ? 12 : -12), node.y);
      context.globalAlpha = 1;
    });

    updateTip(current);

    return settled;
  }

  function updateTip(current) {
    if (current < 0) {
      tip.classList.remove("is-shown");
      return;
    }

    const node = nodes[current];
    const close = neighbours[current]
      .slice(0, 2)
      .map(({ j, value }) => `${nodes[j].title} ${Math.round(value * 100)}%`)
      .join(" · ");

    tip.querySelector("strong").textContent = node.title;
    tip.querySelector("span").textContent = node.kind;
    tip.querySelector("em").textContent = `${zh() ? "最相近：" : "Closest: "}${close}`;

    const flip = node.x > width - 260;

    tip.style.transform = `translate(${Math.round(flip ? node.x - 16 : node.x + 16)}px, ${Math.round(node.y + 14)}px)${flip ? " translateX(-100%)" : ""}`;
    tip.classList.add("is-shown");
  }

  function frame(delta) {
    if (draw(delta)) stopLoop();
  }

  function stopLoop() {
    stop?.();
    stop = null;
  }

  function wake() {
    if (!section.classList.contains("is-map")) return;

    if (!motion) {
      draw();
      return;
    }

    if (!stop && inView) stop = addFrameTask(frame);
  }

  function pick(event) {
    const bounds = canvas.getBoundingClientRect();
    const x = event.clientX - bounds.left;
    const y = event.clientY - bounds.top;
    let best = -1;
    let bestDistance = 22;

    nodes.forEach((node, i) => {
      if (node.card.classList.contains("is-filtered")) return;

      const distance = Math.hypot(node.x - x, node.y - y);

      if (distance < bestDistance) {
        best = i;
        bestDistance = distance;
      }
    });

    return best;
  }

  canvas.addEventListener("pointermove", (event) => {
    const next = pick(event);

    if (next === hoverIndex) return;

    hoverIndex = next;
    canvas.classList.toggle("is-pointing", next >= 0);
    wake();
  });

  canvas.addEventListener("pointerleave", () => {
    hoverIndex = -1;
    canvas.classList.remove("is-pointing");
    wake();
  });

  canvas.addEventListener("click", (event) => {
    const index = pick(event);

    if (index >= 0) window.open(nodes[index].href, "_blank", "noopener");
  });

  function setView(view) {
    const showMap = view === "map";

    if (showMap === section.classList.contains("is-map")) return;

    section.classList.toggle("is-map", showMap);
    switcher.querySelectorAll("[data-view]").forEach((button) => {
      const on = button.dataset.view === view;

      button.classList.toggle("is-active", on);
      button.setAttribute("aria-pressed", String(on));
    });

    if (!showMap) {
      stopLoop();
      tip.classList.remove("is-shown");
      updatePageState();
      return;
    }

    layout();
    morphStart = performance.now();
    if (!motion) draw();
    wake();
  }

  switcher.addEventListener("click", (event) => {
    const button = event.target instanceof Element ? event.target.closest("[data-view]") : null;

    if (button) setView(button.dataset.view);
  });

  /* The filters keep working in map view: they dim what they hide. */
  filterBar.addEventListener("click", () => window.setTimeout(wake, 0));

  if ("ResizeObserver" in window) {
    new ResizeObserver(() => {
      if (!section.classList.contains("is-map")) return;
      layout();
      wake();
      if (!motion || !stop) draw();
    }).observe(map);
  }

  if ("IntersectionObserver" in window) {
    new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      if (inView) wake();
      else stopLoop();
    }).observe(map);
  } else {
    inView = true;
  }

  document.addEventListener("langchange", () => {
    switcher.setAttribute("aria-label", zh() ? "專案檢視方式" : "Project view");
    if (section.classList.contains("is-map")) draw();
  });
  switcher.setAttribute("aria-label", "Project view");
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

/* Measured, not claimed — the readout beside the lab shows the real rate. */
function initFpsReadout() {
  const out = document.querySelector("[data-lab-fps]");

  if (!out || !motion) return;

  let frames = 0;
  let since = performance.now();

  addFrameTask((_, now) => {
    frames += 1;

    if (now - since < 1000) return;

    const rate = Math.round((frames * 1000) / (now - since));

    if (rate > 0) out.textContent = String(Math.min(rate, 120));
    frames = 0;
    since = now;
  });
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

initFilter();
initProjectDirectory();
initProjectMap();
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
initBoundaryLab();
initCurveLab();
initNetworkLab();
initAttentionLab();
initDescentLab();
initFpsReadout();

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
    initTilt();
    initScramble();
    initLinkPreview();
    initSpotlight();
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
