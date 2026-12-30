let scrollLockOffset = 0;
let scrollLockCount = 0;
let scrollLockStyles = null;

function lockScroll() {
  if (scrollLockCount++ > 0) return;

  scrollLockOffset = window.scrollY || window.pageYOffset || 0;

  scrollLockStyles = {
    position: document.body.style.position,
    top: document.body.style.top,
    left: document.body.style.left,
    right: document.body.style.right,
    width: document.body.style.width,
  };

  document.body.style.position = 'fixed';
  document.body.style.top = `-${scrollLockOffset}px`;
  document.body.style.left = '0';
  document.body.style.right = '0';
  document.body.style.width = '100%';
}

function unlockScroll() {
  scrollLockCount = Math.max(0, scrollLockCount - 1);
  if (scrollLockCount > 0) return;

  const previous = scrollLockStyles || {
    position: '',
    top: '',
    left: '',
    right: '',
    width: '',
  };

  document.body.style.position = previous.position;
  document.body.style.top = previous.top;
  document.body.style.left = previous.left;
  document.body.style.right = previous.right;
  document.body.style.width = previous.width;
  scrollLockStyles = null;

  const root = document.documentElement;
  const previousBehavior = root.style.scrollBehavior;
  root.style.scrollBehavior = 'auto';

  requestAnimationFrame(() => {
    window.scrollTo(0, scrollLockOffset);
    requestAnimationFrame(() => {
      root.style.scrollBehavior = previousBehavior;
    });
  });
}

/* ==========================================================================
   SMOOTH SCROLL — accounts for CSS `zoom` on <main>

   The `main` element uses `zoom: 1.02` (base) / `1.04` (≥1000px).
   `zoom` is a *nested* zoom, so getBoundingClientRect() on elements inside
   <main> returns ZOOMED px, while window.scrollY / window.scrollTo() work
   in UNZOOMED layout px. scrollIntoView() uses the broken space, so
   sections land ~4% off (≈200px drift on a tall page). We convert the
   offset-inside-main back to layout px before scrolling.
   ========================================================================== */
/* ==========================================================================
   SMOOTH SCROLL — zoom-aware, with a tunable duration

   The `main` element uses `zoom: 1.02` / `1.04`. Nested zoom means
   getBoundingClientRect() on descendants returns ZOOMED px, while
   window.scrollY / window.scrollTo() work in UNZOOMED layout px. We
   convert the offset-inside-main back to layout px before scrolling.

   The browser's `behavior: 'smooth'` has a fixed duration we can't change,
   so we animate scrollY ourselves with requestAnimationFrame.
   ========================================================================== */
const SCROLL_DURATION_MS = 1000;   // ← tune this. 1000 is ~2–3× the browser default
const SCROLL_EASING = (t) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;  // ease-in-out cubic

let smoothScrollRAF = null;

function cancelSmoothScroll() {
  if (smoothScrollRAF) {
    cancelAnimationFrame(smoothScrollRAF);
    smoothScrollRAF = null;
  }
}

// If the user starts scrolling manually mid-animation, let them win.
window.addEventListener('wheel', cancelSmoothScroll, { passive: true });
window.addEventListener('touchstart', cancelSmoothScroll, { passive: true });

function animateScrollTo(targetY, duration = SCROLL_DURATION_MS) {
  cancelSmoothScroll();

  const startY = window.scrollY || window.pageYOffset || 0;
  const distance = targetY - startY;
  if (Math.abs(distance) < 1) return;

  const prefersReduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (prefersReduced) {
    window.scrollTo({ top: targetY, behavior: 'instant' });
    return;
  }

  const startTime = performance.now();

  function step(now) {
    const progress = Math.min((now - startTime) / duration, 1);
    const eased = SCROLL_EASING(progress);
    // `behavior: 'instant'` so html { scroll-behavior: smooth } doesn't
    // fight our per-frame writes.
    window.scrollTo({ top: startY + distance * eased, behavior: 'instant' });

    if (progress < 1) {
      smoothScrollRAF = requestAnimationFrame(step);
    } else {
      smoothScrollRAF = null;
    }
  }

  smoothScrollRAF = requestAnimationFrame(step);
}

window.scrollToSection = function (el) {
  if (!el) return;

  const scrollY = window.scrollY || window.pageYOffset || document.documentElement.scrollTop;
  const main = document.querySelector('main');

  const zoomRaw = main ? parseFloat(getComputedStyle(main).zoom) : 1;
  const zoom = Number.isFinite(zoomRaw) && zoomRaw > 0 ? zoomRaw : 1;

  let docTop;
  if (main && main.contains(el) && zoom !== 1) {
    const mainRect = main.getBoundingClientRect();
    const elRect = el.getBoundingClientRect();
    const mainDocTop = mainRect.top + scrollY;
    const offsetInsideMain = (elRect.top - mainRect.top) / zoom;
    docTop = mainDocTop + offsetInsideMain;
  } else {
    docTop = el.getBoundingClientRect().top + scrollY;
  }

    // Sticky header sits over the top of the viewport — clear it so section
  // headings aren't hidden behind it when we land.
  const header = document.querySelector('.header');
  const headerH = header ? header.getBoundingClientRect().height : 0;
  const offset = headerH + 16;
  const target = Math.max(0, docTop - offset);

  animateScrollTo(target);
};

/* Mobile dropdown menu */
(function () {
  const hamburger = document.getElementById('hamburger');
  const mobileMenu = document.getElementById('mobileMenu');
  const overlay = document.getElementById('menuOverlay');
  const header = document.querySelector('.header');
  if (!hamburger || !mobileMenu || !overlay) return;

  function positionMenu() {
    const underLine = header ? header.getBoundingClientRect().bottom - 8 : 0;
    const underButton = hamburger.getBoundingClientRect().bottom + 10;
    mobileMenu.style.top = `${Math.max(underLine, underButton)}px`;
  }

  function setMenu(open) {
    if (open) positionMenu();
    hamburger.classList.toggle('open', open);
    mobileMenu.classList.toggle('open', open);
    overlay.classList.toggle('open', open);
    hamburger.setAttribute('aria-expanded', String(open));
    hamburger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');

    const wasOpen = document.body.classList.contains('menu-open');
    document.body.classList.toggle('menu-open', open);
    if (open && !wasOpen) lockScroll();
    else if (!open && wasOpen) unlockScroll();
  }

  hamburger.addEventListener('click', () => setMenu(!mobileMenu.classList.contains('open')));
  overlay.addEventListener('click', () => setMenu(false));

  mobileMenu.querySelectorAll('a[href^="#"]').forEach((link) => {
    link.addEventListener('click', (e) => {
      const target = document.querySelector(link.getAttribute('href'));
      if (!target) return;
      e.preventDefault();
      setMenu(false);
      setTimeout(() => window.scrollToSection(target), 100);
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && mobileMenu.classList.contains('open')) setMenu(false);
  });

  window.matchMedia('(min-width: 769px)').addEventListener('change', (e) => {
    if (e.matches) setMenu(false);
  });
})();

(function () {
  if (!document.documentElement.classList.contains('js-reveal')) return;

  const CARDS = '.project-container, .experience-item, .education-item, .acheivement-item';
  const blocks = document.querySelectorAll(
    `main > :not(:first-child), main > :first-child :is(${CARDS})`
  );
  if (!blocks.length) return;

  const io = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('is-visible');
      io.unobserve(entry.target);
    });
  }, {
    threshold: 0,
    rootMargin: '0px 0px -10% 0px'
  });

  blocks.forEach((el) => io.observe(el));
})();

/* Desktop + logo smooth-scroll IIFE */
(function () {
  document.querySelectorAll('a[href^="#"]').forEach((link) => {
    if (link.closest('#mobileMenu')) return;

    link.addEventListener('click', (e) => {
      const href = link.getAttribute('href');
      if (!href || href === '#') return;

      const target = document.querySelector(href);
      if (!target) return;

      e.preventDefault();

      const mobileMenu = document.getElementById('mobileMenu');
      if (mobileMenu && mobileMenu.classList.contains('open')) {
        document.getElementById('hamburger')?.click();
      }

      window.scrollToSection(target);
    });
  });
})();