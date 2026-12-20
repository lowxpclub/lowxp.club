(function () {
  'use strict';

  const root = document.documentElement;
  const splash = document.querySelector('#chalk-splash');
  const enter = splash.querySelector('.chalk-enter');
  const key = 'lowxp:chalk-entered';
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const navigation = performance.getEntriesByType('navigation')[0];

  // Keep direct section links and restored history entries navigable.
  if (window.location.hash || navigation?.type === 'back_forward') return;

  function read(storage) {
    try {
      return window[storage].getItem(key) === '1';
    } catch (error) {
      console.warn('Pastel Chalk could not read ' + storage, error);
      return false;
    }
  }

  function save() {
    for (const storage of ['localStorage', 'sessionStorage']) {
      try {
        window[storage].setItem(key, '1');
        return;
      } catch (error) {
        console.warn('Pastel Chalk could not save to ' + storage, error);
      }
    }
  }

  const returning = read('localStorage') || read('sessionStorage');
  if (returning && motion.matches) return;

  let autoTimer;
  let exitTimer;

  function finish(focusSite = false) {
    clearTimeout(autoTimer);
    clearTimeout(exitTimer);
    splash.hidden = true;
    delete root.dataset.splash;
    window.removeEventListener('hashchange', onHashChange);
    motion.removeEventListener('change', onMotionChange);
    if (focusSite) document.querySelector('#site-title')?.focus({ preventScroll: true });
  }

  function dismiss(focusSite) {
    if (motion.matches) {
      finish(focusSite);
    } else {
      root.dataset.splash = 'leaving';
      exitTimer = setTimeout(() => finish(focusSite), 180);
    }
  }

  function onHashChange() {
    finish();
  }

  function onMotionChange(event) {
    if (returning && event.matches) finish();
  }

  splash.hidden = false;
  root.dataset.splash = returning ? 'returning' : 'first';
  window.addEventListener('hashchange', onHashChange);
  motion.addEventListener('change', onMotionChange);

  if (returning) {
    autoTimer = setTimeout(() => dismiss(false), 1850);
  } else {
    enter.hidden = false;
    enter.addEventListener('click', () => {
      save();
      dismiss(true);
    }, { once: true });
  }
})();
