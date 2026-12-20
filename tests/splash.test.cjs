'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

const script = fs.readFileSync(path.join(__dirname, '../js/splash.js'), 'utf8');

function open({ local = new Map(), session = new Map(), blocked = false, reduced = false, hash = '', type = 'navigate' } = {}) {
  const root = { dataset: {} };
  const button = Object.assign(new EventTarget(), { hidden: true });
  const splash = { hidden: true, querySelector: () => button };
  const motion = Object.assign(new EventTarget(), { matches: reduced });
  let focused = false;
  const title = { focus() { focused = true; } };
  const document = {
    documentElement: root,
    querySelector: (selector) => ({ '#chalk-splash': splash, '#site-title': title })[selector],
  };
  const storage = (map, deny = false) => ({
    getItem(key) {
      if (deny) throw new Error('Storage disabled');
      return map.get(key) ?? null;
    },
    setItem(key, value) {
      if (deny) throw new Error('Storage disabled');
      map.set(key, value);
    },
  });
  const window = Object.assign(new EventTarget(), {
    location: { hash },
    matchMedia: () => motion,
    localStorage: storage(local, blocked),
    sessionStorage: storage(session),
  });
  let elapsed = 0;
  let sequence = 0;
  const timers = new Map();
  vm.runInNewContext(script, {
    document, window,
    performance: { getEntriesByType: () => [{ type }] },
    console: { warn() {} },
    setTimeout(run, delay) {
      timers.set(++sequence, { run, at: elapsed + delay });
      return sequence;
    },
    clearTimeout(id) { timers.delete(id); },
  });
  return {
    splash, button, root, window,
    get focused() { return focused; },
    advance(ms) {
      const end = elapsed + ms;
      while (timers.size) {
        const [id, timer] = [...timers].sort((a, b) => a[1].at - b[1].at)[0];
        if (timer.at > end) break;
        elapsed = timer.at;
        timers.delete(id);
        timer.run();
      }
      elapsed = end;
    },
  };
}

test('first visit waits for entry and does not mark a visitor as returning before the CTA', () => {
  const local = new Map();
  const page = open({ local });
  page.advance(5000);
  assert.equal(page.root.dataset.splash, 'first');
  assert.equal(page.splash.hidden, false);
  assert.equal(page.button.hidden, false);
  assert.equal(open({ local }).button.hidden, false);

  page.button.dispatchEvent(new Event('click'));
  page.advance(200);
  assert.equal(page.splash.hidden, true);
  assert.equal(page.root.dataset.splash, undefined);
  assert.equal(page.focused, true);
});

test('entry persists across launches, and the returning splash dismisses without a CTA', () => {
  const local = new Map();
  open({ local }).button.dispatchEvent(new Event('click'));
  const page = open({ local });
  assert.equal(page.root.dataset.splash, 'returning');
  assert.equal(page.splash.hidden, false);
  assert.equal(page.button.hidden, true);
  page.advance(1000);
  assert.equal(page.splash.hidden, false);
  page.advance(1200);
  assert.equal(page.splash.hidden, true);
  assert.equal(page.root.dataset.splash, undefined);
  assert.equal(page.focused, false);
});

test('reduced motion keeps first entry available, then skips the returning splash', () => {
  const local = new Map();
  const first = open({ local, reduced: true });
  assert.equal(first.button.hidden, false);
  first.button.dispatchEvent(new Event('click'));
  assert.equal(first.splash.hidden, true);
  assert.equal(open({ local, reduced: true }).splash.hidden, true);
});

test('blocked local storage still allows entry and remembers it within the tab', () => {
  const session = new Map();
  const first = open({ session, blocked: true });
  first.button.dispatchEvent(new Event('click'));
  first.advance(200);
  assert.equal(first.splash.hidden, true);
  assert.equal(open({ session, blocked: true }).root.dataset.splash, 'returning');
});

test('direct links and history restoration do not interrupt site navigation', () => {
  assert.equal(open({ hash: '#contact' }).splash.hidden, true);
  assert.equal(open({ type: 'back_forward' }).splash.hidden, true);
  const page = open();
  page.window.dispatchEvent(new Event('hashchange'));
  assert.equal(page.splash.hidden, true);
  assert.equal(page.root.dataset.splash, undefined);
});
