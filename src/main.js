import './style.css';
import './analytics.js';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

gsap.registerPlugin(ScrollTrigger);

const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = window.matchMedia('(pointer: coarse)').matches;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

/* ---------------------------------------------------------------
   Smooth scroll: Lenis is the only engine, driven by the GSAP ticker.
   Skipped entirely under prefers-reduced-motion.
---------------------------------------------------------------- */
let lenis = null;
let tick = null;
if (!reduce) {
  lenis = new Lenis({ duration: 1.1, easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)) });
  lenis.on('scroll', ScrollTrigger.update);
  tick = (time) => lenis.raf(time * 1000);
  gsap.ticker.add(tick);
  gsap.ticker.lagSmoothing(0);
}

/* ---------------------------------------------------------------
   Preloader. Five strings are tied as the page really loads (fonts, hero photo,
   window load). The counter eases to 92 over the minimum show time, then waits
   for the real milestones before it finishes. When done the five slats lift and
   the promise resolves, so the hero intro starts under the lifting curtain.
   Shown once per browser session (the inline script in index.html decides), never under
   prefers-reduced-motion, and skippable by button, Esc, Enter or Space. If anything throws,
   the page opens anyway.
---------------------------------------------------------------- */
function runLoader() {
  const loader = $('#loader');
  const root = document.documentElement;
  if (!loader) return Promise.resolve();
  if (reduce || !root.classList.contains('has-loader')) {
    loader.remove();
    return Promise.resolve();
  }

  const strings = $$('.loader__string', loader);
  const pins = $$('.loader__pin', loader);
  const slats = $$('.loader__slat', loader);
  const count = $('#loaderCount', loader);
  const behind = [...document.body.children].filter((el) => el !== loader && el.tagName !== 'SCRIPT' && el.tagName !== 'NOSCRIPT');
  behind.forEach((el) => el.setAttribute('inert', ''));
  lenis?.stop();

  const MIN = 1; // seconds the strings take to tie, however fast the network is
  const CAP = 7000; // never hold the page longer than this on a slow connection
  const state = { p: 0 };
  const popped = new Set();

  const render = () => {
    const n = Math.round(state.p);
    const txt = String(n).padStart(3, '0');
    const lead = txt.match(/^0*/)[0];
    count.innerHTML = `<span class="loader__zero">${lead}</span>${txt.slice(lead.length)}`;
    strings.forEach((s, i) => {
      const own = gsap.utils.clamp(0, 1, (state.p - i * 9) / 64);
      s.style.setProperty('--p', own.toFixed(4));
      if (own >= 1 && !popped.has(i)) {
        popped.add(i);
        gsap.to(pins[i], { scale: 1, duration: 0.5, ease: 'back.out(2.6)' });
      }
    });
  };

  /* Each pin pops onto the end of its string once that string is fully tied */
  gsap.set(pins, { scale: 0 });

  const settle = (p) => new Promise((resolve) => {
    p.then(resolve, resolve);
  });
  const imgReady = (() => {
    const img = $('#par img');
    if (!img) return Promise.resolve();
    return img.complete ? Promise.resolve() : settle(img.decode ? img.decode() : new Promise((r) => img.addEventListener('load', r, { once: true })));
  })();
  const winReady = document.readyState === 'complete' ? Promise.resolve() : new Promise((r) => window.addEventListener('load', r, { once: true }));
  const fontsReady = settle(document.fonts?.ready ?? Promise.resolve());
  const real = Promise.race([
    Promise.all([fontsReady, settle(imgReady), winReady]),
    new Promise((r) => setTimeout(r, CAP)),
  ]);

  return new Promise((resolve) => {
    let finished = false;
    let progress = null;
    let last = null;
    const finish = (fast = false) => {
      if (finished) return;
      finished = true;
      try { sessionStorage.setItem('ks-intro', '1'); } catch { /* storage blocked: it will show next time */ }
      document.removeEventListener('keydown', onKey);
      const exit = gsap.timeline({
        onComplete: () => {
          loader.remove();
          root.classList.remove('has-loader');
          behind.forEach((el) => el.removeAttribute('inert'));
          lenis?.start();
          ScrollTrigger.refresh();
        },
      });
      exit
        .to(pins, { y: -6, duration: 0.18, ease: 'power2.out', stagger: 0.03 }, 0)
        .to(pins, { y: 0, duration: 0.3, ease: 'bounce.out', stagger: 0.03 }, 0.18)
        .to('.loader__ui', { opacity: 0, y: -24, duration: 0.35, ease: 'power2.in' }, 0.42)
        .to(slats, { yPercent: -100, duration: 0.95, ease: 'power4.inOut', stagger: 0.07 }, 0.55)
        .add(resolve, 0.95);
      if (fast) exit.timeScale(2);
    };

    /* Skip: jump the counter to 100 and run the same exit at double speed */
    const skip = () => {
      if (finished) return;
      progress?.kill();
      last?.kill();
      state.p = 100;
      render();
      finish(true);
    };
    const onKey = (e) => { if (e.key === 'Escape') skip(); };
    $('#loaderSkip', loader)?.addEventListener('click', skip);
    document.addEventListener('keydown', onKey);

    /* On any failure below, open the page rather than trap the visitor behind the curtain */
    try {
      progress = gsap
        .timeline({ onUpdate: render })
        .to(state, { p: 92, duration: MIN, ease: 'power2.out' })
        .add(() => {
          real.then(() => {
            if (finished) return;
            last = gsap.to(state, { p: 100, duration: 0.45, ease: 'power1.inOut', onUpdate: render, onComplete: () => finish() });
          });
        });
      render();
    } catch {
      finish();
    }
  });
}

const loaderDone = runLoader();

/* In-page links */
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#"]');
  if (!a) return;
  const id = a.getAttribute('href');
  const target = id.length > 1 ? $(id) : null;
  if (!target) return;
  e.preventDefault();
  closeMenu();
  if (lenis) lenis.scrollTo(target, { offset: 0, duration: 1.4 });
  else target.scrollIntoView({ block: 'start' });
  history.replaceState(null, '', id);
});

/* ---------------------------------------------------------------
   Mobile menu
---------------------------------------------------------------- */
const top = $('#top');
const burger = $('.top__burger');
const menu = $('#menu');
function closeMenu() {
  if (!burger || burger.getAttribute('aria-expanded') !== 'true') return;
  burger.setAttribute('aria-expanded', 'false');
  burger.setAttribute('aria-label', 'Open menu');
  menu.classList.remove('is-open');
  top.classList.remove('is-open');
  lenis?.start();
}
burger?.addEventListener('click', () => {
  const open = burger.getAttribute('aria-expanded') !== 'true';
  burger.setAttribute('aria-expanded', String(open));
  burger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  menu.classList.toggle('is-open', open);
  top.classList.toggle('is-open', open);
  if (open) lenis?.stop();
  else lenis?.start();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeMenu();
});

/* ---------------------------------------------------------------
   Split text. The heading keeps its full text as aria-label and the
   visual words are hidden from assistive tech. Never used on links.
---------------------------------------------------------------- */
function splitHeading(el, mode) {
  const probe = el.cloneNode(true);
  probe.querySelectorAll('br').forEach((br) => br.replaceWith(' '));
  const label = probe.textContent.replace(/\s+/g, ' ').trim();
  const inner = document.createElement('span');
  inner.setAttribute('aria-hidden', 'true');
  while (el.firstChild) inner.appendChild(el.firstChild);
  el.appendChild(inner);
  el.setAttribute('aria-label', el.getAttribute('aria-label') || label);

  const make = (txt) => {
    const w = document.createElement('span');
    w.className = 'w';
    const i = document.createElement('span');
    i.className = 'wi';
    i.textContent = txt;
    w.appendChild(i);
    return w;
  };
  const walk = (node) => {
    [...node.childNodes].forEach((n) => {
      if (n.nodeType === 3) {
        const frag = document.createDocumentFragment();
        const parts = mode === 'chars' ? [...n.textContent] : n.textContent.split(/(\s+)/);
        parts.forEach((p) => {
          if (!p) return;
          if (/^\s+$/.test(p)) frag.appendChild(document.createTextNode(' '));
          else frag.appendChild(make(p));
        });
        n.replaceWith(frag);
      } else if (n.nodeType === 1 && n.tagName !== 'BR') walk(n);
    });
  };
  walk(inner);
  return $$('.wi', inner);
}

const splits = $$('[data-split]').map((el) => ({ el, words: splitHeading(el, el.dataset.split) }));

/* ---------------------------------------------------------------
   Header theme + scene counter follow the section in view
---------------------------------------------------------------- */
/* The header stays clear over the hero, then takes the section colour so nav text never runs over headings */
ScrollTrigger.create({ start: 120, end: 'max', onToggle: (self) => top.classList.toggle('is-stuck', self.isActive) });

/* The header name only appears once the big hero wordmark has scrolled up under the header, so the name is never on screen twice */
ScrollTrigger.create({
  trigger: '#wordmark',
  start: () => `bottom top+=${top.offsetHeight}`,
  end: 'max',
  invalidateOnRefresh: true,
  onToggle: (self) => top.classList.toggle('has-mark', self.isActive),
});

const rail = $('#railText');
const navLinks = $$('[data-link]');
$$('section[data-scene]').forEach((sec) => {
  ScrollTrigger.create({
    trigger: sec,
    start: 'top 70px',
    end: 'bottom 70px',
    onToggle: (self) => {
      if (!self.isActive) return;
      top.dataset.theme = sec.dataset.theme;
      rail.textContent = `KowdStudio · 0${sec.dataset.scene} / 06`;
      navLinks.forEach((l) => l.classList.toggle('is-on', l.dataset.link === sec.id));
    },
  });
});

/* ---------------------------------------------------------------
   Motion. Everything below is skipped under reduced motion, which
   leaves the static final state of the page.
---------------------------------------------------------------- */
function hoverLinks() {
  /* callout <-> dot highlighting (works with reduced motion too) */
  $$('.call').forEach((c) => {
    const dot = $(`.dot[data-n="${c.dataset.n}"]`);
    c.addEventListener('pointerenter', () => { dot?.classList.add('on'); c.classList.add('on'); });
    c.addEventListener('pointerleave', () => { dot?.classList.remove('on'); c.classList.remove('on'); });
  });
}
hoverLinks();

/* Hero pin tips. The photo is masked and clipped at its edge, so a tip that would spill past it
   (the right-hand pins on a phone) drops below its pin and is nudged back inside. */
function placeTip(btn) {
  const tip = $('.pin__tip', btn);
  const box = $('#heroPhoto')?.getBoundingClientRect();
  if (!tip || !box) return;
  const edge = 8;
  /* Work from the pin's centre and the tip's layout width, not the tip's own rect, which is mid-transition here */
  const b = btn.getBoundingClientRect();
  const centre = b.left + b.width / 2;
  const w = tip.offsetWidth;
  btn.classList.remove('tip-below');
  tip.style.removeProperty('--nudge');
  if (centre + 25.5 + w <= box.right - edge) return; // fits to the right of the pin
  btn.classList.add('tip-below');
  const left = centre - w / 2;
  const nudge = Math.max(box.left + edge - left, Math.min(0, box.right - edge - (left + w)));
  tip.style.setProperty('--nudge', `${Math.round(nudge)}px`);
}
$$('.pin button').forEach((b) => {
  b.addEventListener('pointerenter', () => placeTip(b));
  b.addEventListener('focus', () => placeTip(b));
});

if (!reduce) {
  const heroWords = splits.find((s) => s.el.id === 'wordmark').words;
  const otherSplits = splits.filter((s) => s.el.id !== 'wordmark');

  /* Delight 1: the wordmark hangs from nails. A short ripple after the intro says
     the letters are alive; after that, moving across them (or tapping) makes them swing. */
  const wordEl = $('#wordmark');
  const clamp = gsap.utils.clamp;
  const swing = (el, angle, delay = 0) => {
    const from = clamp(-30, 30, gsap.getProperty(el, 'rotation') + angle);
    gsap.fromTo(el, { rotation: from }, { rotation: 0, duration: 1.9, delay, ease: 'elastic.out(1, 0.16)', overwrite: 'auto' });
  };
  function wordmarkLive() {
    wordEl.classList.add('is-live');
    gsap.to(heroWords, { keyframes: { rotation: [0, 7, -4, 0], easeEach: 'sine.inOut' }, duration: 1.3, stagger: 0.05 });
    let lastX = null;
    let lastLetter = null;
    wordEl.addEventListener('pointermove', (e) => {
      const w = e.target.closest('.w');
      const dx = lastX === null ? 0 : e.clientX - lastX;
      lastX = e.clientX;
      if (!w || w === lastLetter) return;
      lastLetter = w;
      const i = heroWords.indexOf(w.firstElementChild);
      const dir = Math.sign(dx) || (Math.random() < 0.5 ? -1 : 1);
      const power = clamp(9, 22, Math.abs(dx) * 0.9 + 9) * dir;
      swing(heroWords[i], power);
      /* neighbours follow a beat later, like a mobile */
      if (heroWords[i - 1]) swing(heroWords[i - 1], power * 0.4, 0.06);
      if (heroWords[i + 1]) swing(heroWords[i + 1], power * 0.4, 0.06);
    });
    wordEl.addEventListener('pointerleave', () => { lastLetter = null; lastX = null; });
    wordEl.addEventListener('pointerdown', (e) => {
      const w = e.target.closest('.w');
      if (!w) return;
      const i = heroWords.indexOf(w.firstElementChild);
      const dir = Math.random() < 0.5 ? -1 : 1;
      swing(heroWords[i], 18 * dir);
      if (heroWords[i - 1]) swing(heroWords[i - 1], 7 * dir, 0.06);
      if (heroWords[i + 1]) swing(heroWords[i + 1], 7 * dir, 0.06);
    });
  }

  /* Hero intro */
  gsap.set(heroWords, { yPercent: 115 });
  gsap.set('#par', { opacity: 0, scale: 1.06 });
  gsap.set('.pin button', { scale: 0 });
  gsap.set(['#lead p', '#glass'], { opacity: 0, y: 26 });

  const intro = () => {
    gsap
      .timeline({ defaults: { ease: 'power4.out' } })
      .to(heroWords, { yPercent: 0, duration: 1.1, stagger: 0.05 }, 0)
      .to('#par', { opacity: 1, scale: 1, duration: 1.6, ease: 'power3.out' }, 0.15)
      .to('.pin button', { scale: 1, duration: 0.6, stagger: 0.09, ease: 'back.out(2.4)' }, 0.9)
      .to(['#lead p', '#glass'], { opacity: 1, y: 0, duration: 0.9, stagger: 0.12 }, 0.5)
      .add(wordmarkLive, 1.35);
  };
  loaderDone.then(intro);

  /* Section headings: word by word */
  otherSplits.forEach(({ el, words }) => {
    gsap.set(words, { yPercent: 115 });
    ScrollTrigger.create({
      trigger: el,
      start: 'top 86%',
      once: true,
      onEnter: () => gsap.to(words, { yPercent: 0, duration: 0.9, stagger: 0.06, ease: 'power4.out' }),
    });
  });

  /* Supporting copy and media */
  gsap.set('[data-fade]', { opacity: 0, y: 30 });
  ScrollTrigger.batch('[data-fade]', {
    start: 'top 90%',
    once: true,
    onEnter: (els) => gsap.to(els, { opacity: 1, y: 0, duration: 0.85, stagger: 0.1, ease: 'power3.out', overwrite: true, clearProps: 'transform' }),
  });

  /* Scrubbed sequences, each one justified */
  gsap.fromTo('.lens__clip img', { scale: 1.25 }, {
    scale: 1, ease: 'none',
    scrollTrigger: { trigger: '.craft__lens', start: 'top bottom', end: 'center center', scrub: true },
  });
  gsap.fromTo('.contact__photo img', { yPercent: -6 }, {
    yPercent: 6, ease: 'none',
    scrollTrigger: { trigger: '.contact', start: 'top bottom', end: 'bottom top', scrub: true },
  });
  gsap.from('.dot', {
    scale: 0, stagger: 0.1, duration: 0.5, ease: 'back.out(2.4)',
    scrollTrigger: { trigger: '.craft__lens', start: 'top 70%', once: true },
  });

  /* Pointer parallax on the hero. Additive, pointer devices only. */
  if (!coarse) {
    const px = gsap.quickTo('#par', 'x', { duration: 1.3, ease: 'power3.out' });
    const py = gsap.quickTo('#par', 'y', { duration: 1.3, ease: 'power3.out' });
    const wx = gsap.quickTo('#wordmark', 'x', { duration: 1.6, ease: 'power3.out' });
    const lx = gsap.quickTo('#lead', 'x', { duration: 1.6, ease: 'power3.out' });
    const rest = () => { px(0); py(0); wx(0); lx(0); };
    let raf = 0;
    window.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch' || raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        if (window.scrollY > innerHeight) return;
        const nx = e.clientX / innerWidth - 0.5;
        const ny = e.clientY / innerHeight - 0.5;
        px(nx * -26); py(ny * -16); wx(nx * 14); lx(nx * -10);
      });
    }, { passive: true });
    window.addEventListener('blur', rest);
    document.addEventListener('visibilitychange', () => document.hidden && rest());
    document.addEventListener('mouseleave', rest);
  }
}

/* ---------------------------------------------------------------
   Delight 2: the contact puppet. It sways on its thread while the scene is on
   screen, hops as you type, shakes its head at a form error, and spins when
   the message is ready. Click it and it swings. Skipped under reduced motion.
---------------------------------------------------------------- */
const puppetEl = $('#puppet');
const puppetImg = puppetEl && $('img', puppetEl);
let puppetReact = {};
if (!reduce && puppetEl) {
  const sway = gsap.fromTo(puppetEl, { rotation: -2 }, { rotation: 2, duration: 2.8, yoyo: true, repeat: -1, ease: 'sine.inOut', paused: true });
  ScrollTrigger.create({ trigger: '#contact', start: 'top bottom', end: 'bottom top', onToggle: (self) => (self.isActive ? sway.play() : sway.pause()) });

  let lastHop = 0;
  puppetReact = {
    type() {
      const now = performance.now();
      if (now - lastHop < 110) return;
      lastHop = now;
      gsap.fromTo(puppetImg, { rotation: gsap.utils.random(-8, 8), y: -9 }, { rotation: 0, y: 0, duration: 0.9, ease: 'elastic.out(1, 0.3)', overwrite: true });
    },
    error() {
      gsap.fromTo(puppetImg, { x: 0 }, { keyframes: { x: [-9, 9, -6, 6, -3, 0], easeEach: 'power1.inOut' }, duration: 0.55, overwrite: true });
    },
    done() {
      gsap
        .timeline({ overwrite: true })
        .to(puppetImg, { y: -18, duration: 0.25, ease: 'power2.out' })
        .to(puppetImg, { rotationY: 360, duration: 0.8, ease: 'power2.inOut' }, '<')
        .to(puppetImg, { y: 0, duration: 0.55, ease: 'bounce.out' }, '>-0.15')
        .set(puppetImg, { rotationY: 0 });
    },
  };
  puppetImg.addEventListener('pointerdown', () => {
    gsap.fromTo(puppetImg, { rotation: gsap.utils.random([-28, 28]) }, { rotation: 0, duration: 2, ease: 'elastic.out(1, 0.15)', overwrite: true });
  });
}

/* ---------------------------------------------------------------
   Contact form. No backend: it opens the visitor's email app with
   the message filled in, after validating the fields.
---------------------------------------------------------------- */
const form = $('#form');
form?.addEventListener('input', (e) => {
  puppetReact.type?.();
  /* Clear a field's error as soon as the visitor starts fixing it */
  if (e.target.getAttribute('aria-invalid')) {
    e.target.removeAttribute('aria-invalid');
    e.target.removeAttribute('aria-describedby');
    if (!form.querySelector('[aria-invalid]')) err.hidden = true;
  }
});
const err = $('#formErr');
const hint = $('#formHint');
form?.addEventListener('submit', (e) => {
  e.preventDefault();
  const name = form.elements.name;
  const email = form.elements.email;
  const msg = form.elements.msg;
  [name, email, msg].forEach((f) => f.removeAttribute('aria-invalid'));
  let problem = '';
  let first = null;
  if (!name.value.trim()) { problem = 'Add your name so I know who to answer.'; first = name; }
  else if (!/^\S+@\S+\.\S+$/.test(email.value.trim())) { problem = 'That email looks off. Check it so I can reply.'; first = email; }
  else if (msg.value.trim().length < 10) { problem = 'Tell me a little more about the app, one or two lines is fine.'; first = msg; }
  if (problem) {
    err.textContent = problem;
    err.hidden = false;
    first.setAttribute('aria-invalid', 'true');
    first.setAttribute('aria-describedby', 'formErr');
    first.focus();
    puppetReact.error?.();
    return;
  }
  err.hidden = true;
  puppetReact.done?.();
  const subject = `Project idea from ${name.value.trim()}`;
  const body = `${msg.value.trim()}\n\n${name.value.trim()}\n${email.value.trim()}`;
  window.location.href = `mailto:benjo.freelancer@gmail.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  hint.classList.add('is-sent');
  hint.textContent = 'Your email app should open with the message ready. Nothing happened? Copy my address and send your message from any mail you use: ';
  const direct = document.createElement('a');
  direct.href = 'mailto:benjo.freelancer@gmail.com';
  direct.textContent = 'benjo.freelancer@gmail.com';
  hint.append(direct, '.');

  /* Brief confirmation on the button, and no double-sends while the mail app opens */
  const btn = $('#formBtn');
  const label = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'Opening your email app…';
  setTimeout(() => { btn.disabled = false; btn.textContent = label; }, 4000);
});

/* Copy my address: a way out when the visitor has no mail app set up */
const copyBtn = $('#copyEmail');
const copyStatus = $('#copyStatus');
copyBtn?.addEventListener('click', async () => {
  const label = copyBtn.textContent;
  const text = 'benjo.freelancer@gmail.com';
  let ok = false;
  try {
    /* The clipboard API can stall when the page is not focused, so never wait on it for long */
    await Promise.race([navigator.clipboard.writeText(text), new Promise((_, no) => setTimeout(no, 1200))]);
    ok = true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    ta.remove();
  }
  copyBtn.textContent = ok ? 'Copied' : 'Select the address above';
  copyStatus.textContent = ok ? 'Email address copied.' : 'Copying is blocked here. Select the address above instead.';
  setTimeout(() => { copyBtn.textContent = label; copyStatus.textContent = ''; }, 2500);
});

/* ---------------------------------------------------------------
   Measurements and cleanup
---------------------------------------------------------------- */
const refresh = () => ScrollTrigger.refresh();
/* Opening a "How it works" panel changes the page height */
document.addEventListener('toggle', (e) => { if (e.target.matches?.('.more')) refresh(); }, true);
window.addEventListener('load', refresh);
document.fonts?.ready.then(refresh);
$$('img[loading="lazy"]').forEach((img) => img.addEventListener('load', refresh, { once: true }));

window.addEventListener('pagehide', () => {
  if (tick) gsap.ticker.remove(tick);
  lenis?.destroy();
  ScrollTrigger.getAll().forEach((t) => t.kill());
});

/* ---------------------------------------------------------------
   Delight 3: small human touches
---------------------------------------------------------------- */
const title = document.title;
document.addEventListener('visibilitychange', () => {
  document.title = document.hidden ? 'The strings are tangling. Come back?' : title;
});
console.log(
  '%cKowdStudio%c You found the strings. Building an app? benjo.freelancer@gmail.com',
  'font:900 18px Georgia,serif;background:#ffd23f;color:#0e1a66;padding:2px 8px;border-radius:6px',
  'font:14px system-ui',
);
