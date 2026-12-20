# WEB-FEAT-0002 — Pastel Chalk website opening

The user approved replacing the studio site's recurring opening with the
Pastel Chalk welcome design while retaining the current site destination.

- First visits show “Let’s get chalking” until entry. The choice is stored per
  browser; subsequent visits dismiss the splash in about two seconds without
  any control. Reduced motion keeps the first-visit artwork still and skips
  the returning splash.
- The [site markup](../../../index.html) and [splash styles](../../../css/splash.css)
  use the approved Pastel Chalk light and dark layers, stroke guides, centered
  credit, and independently moving cloud banks. Direct section links bypass
  the opening.
- [Behavior tests](../../../tests/splash.test.cjs), JavaScript syntax, local
  asset references, and the scoped design scan passed. Chrome desktop and
  mobile emulation verified the artwork, keyboard entry and focus handoff,
  returning dismissal, and reduced motion. No build step, physical-device
  validation, or deployment was performed.
