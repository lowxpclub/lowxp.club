(function () {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const root = document.documentElement;
  const P = window.PSX;
  const ORDER = P ? P.ORDER : ['day', 'sunset', 'dusk', 'night'];

  // ---------- sky / theme ----------
  const skyBtn = $('#sky-btn');
  const skyLabel = $('#sky-label');
  const skyIcon = $('#sky-icon');
  const clockEl = $('#clock');
  const metaTheme = $('meta[name="theme-color"]');

  function ditherEdge() {
    const bg = getComputedStyle(root).getPropertyValue('--bg').trim();
    const c = document.createElement('canvas');
    c.width = 4;
    c.height = 24;
    const g = c.getContext('2d');
    const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    g.fillStyle = bg;
    for (let y = 0; y < 24; y++) {
      const t = (y + 0.5) / 24;
      for (let x = 0; x < 4; x++) {
        if (t > (bayer[(y & 3) * 4 + x] + 0.5) / 16) g.fillRect(x, y, 1, 1);
      }
    }
    root.style.setProperty('--dither', `url(${c.toDataURL()})`);
    if (metaTheme) metaTheme.setAttribute('content', bg);
  }

  // Same hour ranges as the inline script in <head> that picks the first paint.
  const skyForHour = (h) => (h >= 6 && h < 16 ? 'day' : h >= 16 && h < 19 ? 'sunset' : h >= 19 && h < 22 ? 'dusk' : 'night');
  const MODES = ['auto'].concat(ORDER);
  let skyMode = 'auto';

  function setTheme(name, notify = true) {
    root.dataset.theme = name;
    const t = P && P.THEMES[name];
    if (skyLabel) skyLabel.textContent = skyMode === 'auto' ? `${name} (auto)` : name;
    if (skyIcon && t) skyIcon.textContent = t.icon;
    ditherEdge();
    if (notify) window.dispatchEvent(new CustomEvent('lowxp:theme', { detail: { name } }));
  }

  // In auto mode the sky follows the visitor's clock, even while the tab stays open.
  function syncSky() {
    if (skyMode !== 'auto') return;
    const name = skyForHour(new Date().getHours());
    if (name !== root.dataset.theme) setTheme(name);
  }

  function tickClock() {
    if (clockEl) {
      const d = new Date();
      clockEl.textContent = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    }
    syncSky();
  }

  if (skyBtn) {
    skyBtn.addEventListener('click', () => {
      skyMode = MODES[(MODES.indexOf(skyMode) + 1) % MODES.length];
      if (skyMode === 'auto') {
        const name = skyForHour(new Date().getHours());
        setTheme(name);
        toast('sky follows your clock');
      } else {
        setTheme(skyMode);
      }
    });
  }

  // Timers are throttled in background tabs, so re-check when the tab comes back.
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tickClock(); });
  window.addEventListener('focus', tickClock);

  // ---------- toast ----------
  const toastEl = $('#toast');
  const queue = [];
  let busy = false;

  function toast(msg) {
    if (!toastEl) return;
    queue.push(msg);
    if (!busy) next();
  }

  function next() {
    const msg = queue.shift();
    if (!msg) { busy = false; return; }
    busy = true;
    toastEl.textContent = msg;
    toastEl.classList.add('is-on');
    setTimeout(() => {
      toastEl.classList.remove('is-on');
      setTimeout(next, 300);
    }, 2000);
  }

  // ---------- HUD: level, xp, score ----------
  const hud = $('.hud');
  const scoreEl = $('#score');
  const lvEl = $('#lv');
  const xpFill = $('#xp-fill');
  const PUP_AT = 2500;
  let score = 0;
  let level = 1;
  let pupUnlocked = false;

  function addScore(n) {
    score = Math.min(999999, score + n);
    if (scoreEl) scoreEl.textContent = String(score).padStart(6, '0');
    if (!pupUnlocked && score >= PUP_AT) {
      pupUnlocked = true;
      // Next tick, so the toast for whatever earned the points (level up, cheat code) comes first.
      setTimeout(unlockPup, 0);
    }
  }

  function levelUp(to, msg) {
    if (level >= to) return;
    level = to;
    if (lvEl) lvEl.textContent = String(level).padStart(2, '0');
    addScore(500);
    toast(msg);
  }

  // The puppy mascot stays hidden until the score reaches PUP_AT.
  function unlockPup() {
    window.dispatchEvent(new CustomEvent('lowxp:mascot'));
    const pup = $('#mascot');
    if (!pup || pup.hidden) return;
    const above = pup.getBoundingClientRect().bottom < 0;
    toast(above ? 'unlocked \u2014 a new friend, up top \u2191' : 'unlocked \u2014 a new friend');
  }

  let scrollQueued = false;
  function onScroll() {
    scrollQueued = false;
    const max = root.scrollHeight - window.innerHeight;
    const p = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 1;
    if (xpFill) xpFill.style.setProperty('--xp', Math.max(0.03, p).toFixed(3));
    if (hud) hud.classList.toggle('is-scrolled', window.scrollY > 40);
  }
  window.addEventListener('scroll', () => {
    if (scrollQueued) return;
    scrollQueued = true;
    requestAnimationFrame(onScroll);
  }, { passive: true });

  // ---------- reveal + milestones ----------
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        en.target.classList.add('is-visible');
        io.unobserve(en.target);
      });
    }, { rootMargin: '0px 0px -10% 0px' });
    $$('.reveal').forEach((el) => io.observe(el));

    const ms = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        if (en.target.id === 'about') levelUp(2, 'level up \u2014 lv 02');
        if (en.target.id === 'contact') levelUp(3, 'achievement \u2014 say hello');
        ms.unobserve(en.target);
      });
    }, { rootMargin: '0px 0px -40% 0px' });
    ['#about', '#contact'].forEach((s) => $(s) && ms.observe($(s)));
  } else {
    $$('.reveal').forEach((el) => el.classList.add('is-visible'));
  }

  // ---------- poke the scene ----------
  function popXP(x, y, text) {
    const pop = document.createElement('span');
    pop.className = 'xp-pop';
    pop.textContent = text;
    pop.style.left = `${x}px`;
    pop.style.top = `${y}px`;
    pop.addEventListener('animationend', () => pop.remove());
    document.body.appendChild(pop);
    setTimeout(() => pop.remove(), 1500);
  }

  const hero = $('#top');
  if (hero) {
    hero.addEventListener('pointerdown', (e) => {
      if (e.target.closest('a, button')) return;
      window.dispatchEvent(new CustomEvent('lowxp:poke', { detail: { x: e.clientX, y: e.clientY } }));
      addScore(10);
      popXP(e.clientX, e.clientY, '+10 xp');
    });
  }

  // ---------- pet the puppy ----------
  let pets = 0;
  window.addEventListener('lowxp:pet', (e) => {
    addScore(25);
    popXP(e.detail.x, e.detail.y, '+25 xp');
    pets++;
    if (pets === 10) toast('achievement \u2014 good pup');
  });

  // ---------- copy email ----------
  const copyBtn = $('#copy-email');
  if (copyBtn) {
    const label = copyBtn.textContent;
    copyBtn.addEventListener('click', async () => {
      const email = copyBtn.dataset.email;
      let ok = false;
      try {
        await navigator.clipboard.writeText(email);
        ok = true;
      } catch {
        const ta = document.createElement('textarea');
        ta.value = email;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try { ok = document.execCommand('copy'); } catch { ok = false; }
        ta.remove();
      }
      copyBtn.textContent = ok ? 'copied' : email;
      if (ok) {
        addScore(50);
        toast('email copied \u2014 +50 xp');
      }
      setTimeout(() => { copyBtn.textContent = label; }, 1600);
    });
  }

  // ---------- konami ----------
  const KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
  const keys = [];
  window.addEventListener('keydown', (e) => {
    keys.push(e.key.length === 1 ? e.key.toLowerCase() : e.key);
    if (keys.length > KONAMI.length) keys.shift();
    if (keys.join() === KONAMI.join()) {
      keys.length = 0;
      addScore(9999);
      toast('cheat code \u2014 +9999 xp');
    }
  });

  // ---------- init ----------
  const year = $('#year');
  if (year) year.textContent = String(new Date().getFullYear());
  tickClock();
  setInterval(tickClock, 15000);
  setTheme(root.dataset.theme || 'dusk', false);
  onScroll();

  console.log('%c lowxp.club %c say hi \u2192 hello@lowxp.club', 'background:#f2a9b6;color:#16101f;padding:3px 6px', 'color:#b6a1e8');
})();
