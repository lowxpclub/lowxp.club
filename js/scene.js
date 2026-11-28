/*
 * lowxp.club — hero scene: a PSX-style lake under a dithered pixel sky.
 * Also renders the little spinning low-poly objects in the about section.
 */
(function () {
  'use strict';

  const P = window.PSX;
  const canvas = document.getElementById('scene');
  if (!P || !canvas || !canvas.getContext) return;

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const refl = document.createElement('canvas');
  const rctx = refl.getContext('2d');
  const root = document.documentElement;
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const { hex, mix, clamp, css } = P;

  let theme = P.THEMES[root.dataset.theme] || P.THEMES.dusk;
  let W = 0, H = 0, HZ = 0, lastVW = 0, lastVH = 0;
  let lut = null, wireCss = '#000';
  let layers = { far: [], mid: [], near: [] };
  let wires = [];
  let cloudTex = null, cloudP = 0, orbTex = null, orbR = 0;
  let stars = [], sparkles = [];
  const ripples = [], meteors = [];
  const cam = { x: 0, y: 1.5, z: 0, yaw: 0, f: 1, cx: 0, cy: 0, fogNear: 16, fogFar: 260 };
  const mouse = { x: 0, tx: 0 };
  let time = 9, glitch = 0, heroVisible = true, raf = 0, last = 0, acc = 0;

  // ---------- world ----------
  const halfW = (z) => (W / 2 / cam.f) * z;
  const sxToX = (s, z) => (s - 0.5) * 2 * halfW(z);

  function terrain(list, o) {
    const pts = [];
    for (let j = 0; j <= o.nz; j++) {
      const row = [];
      for (let i = 0; i <= o.nx; i++) {
        const edge = i === 0 || i === o.nx || j === 0 || j === o.nz;
        const u = (i + (edge ? 0 : (o.rand() - 0.5) * 0.6)) / o.nx;
        const v = (j + (edge ? 0 : (o.rand() - 0.5) * 0.6)) / o.nz;
        const x = o.x0 + (o.x1 - o.x0) * u;
        const z = o.z0 + (o.z1 - o.z0) * v;
        row.push([x, Math.max(-0.05, o.height(u, v, x, z)), z]);
      }
      pts.push(row);
    }
    for (let j = 0; j < o.nz; j++) {
      for (let i = 0; i < o.nx; i++) {
        const a = pts[j][i], b = pts[j][i + 1], c = pts[j + 1][i], d = pts[j + 1][i + 1];
        if (a[1] <= 0 && b[1] <= 0 && c[1] <= 0 && d[1] <= 0) continue;
        if ((i + j) & 1) {
          P.tri(list, a, b, d, o.ramp, 'up');
          P.tri(list, a, d, c, o.ramp, 'up');
        } else {
          P.tri(list, a, b, c, o.ramp, 'up');
          P.tri(list, b, d, c, o.ramp, 'up');
        }
      }
    }
  }

  function shore(list, o, rand, noise) {
    const zm = (o.z0 + o.z1) / 2;
    const x0 = sxToX(o.s0, zm), x1 = sxToX(o.s1, zm);
    const height = (u, v, x, z) => {
      const d = Math.hypot((u - o.pu) / o.r, (v - o.pv) / (o.r * 0.9));
      const base = Math.max(0, 1 - d);
      return o.peak * Math.pow(base, 0.6) * (0.7 + 0.6 * noise(x * 0.15, z * 0.15)) - 0.35;
    };
    terrain(list, { x0, x1, z0: o.z0, z1: o.z1, nx: o.nx, nz: o.nz, ramp: 'hill', rand, height });
    return { x0, x1, height, at: (s, z) => {
      const x = sxToX(s, zm);
      const u = (x - x0) / (x1 - x0), v = (z - o.z0) / (o.z1 - o.z0);
      return [x, Math.max(0, height(u, v, x, z)), z];
    } };
  }

  function forest(list, sh, o, count, rand, scale) {
    for (let i = 0, placed = 0; i < count * 4 && placed < count; i++) {
      const u = rand(), v = rand();
      const x = sh.x0 + (sh.x1 - sh.x0) * u, z = o.z0 + (o.z1 - o.z0) * v;
      const y = sh.height(u, v, x, z);
      if (y < 0.5) continue;
      placed++;
      const h = (2.2 + rand() * 2.8) * scale;
      P.pine(list, x, y - 0.25, z, h, h * (0.26 + rand() * 0.08), 4, 3, rand, 'tree', 'tree');
    }
  }

  function buildWorld() {
    const rand = P.rng(1337);
    const noise = P.valueNoise(7);
    const far = [], mid = [], near = [];
    const aspect = W / H;
    const slim = clamp(aspect / 1.6, 0.5, 1);

    const X = halfW(200) * 1.3 + 40;
    terrain(far, {
      x0: -X, x1: X, z0: 105, z1: 205, nx: 30, nz: 4, ramp: 'mtn', rand,
      height: (u, v, x, z) => {
        if (v === 0) return -0.05;
        const n = noise(x * 0.018, z * 0.02) * 0.65 + noise(x * 0.05 + 40, z * 0.05) * 0.35;
        const sides = 0.72 + 0.28 * Math.min(1, Math.abs(x) / (halfW(z) * 0.85));
        return (Math.pow(n, 1.35) * 52 + 3) * Math.min(1, v * 1.7) * sides;
      },
    });

    const L = { z0: 34, z1: 72, s0: -0.3, s1: 0.42, peak: 7, pu: 0.22, pv: 0.55, r: 0.78, nx: 12, nz: 6 };
    const R = { z0: 26, z1: 60, s0: 0.6, s1: 1.3, peak: 5.5, pu: 0.75, pv: 0.5, r: 0.72, nx: 12, nz: 6 };
    const left = shore(mid, L, rand, noise);
    const right = shore(mid, R, rand, noise);
    forest(mid, left, L, 34, rand, 1);
    forest(mid, right, R, 26, rand, 0.9);

    const NL = { z0: 6.5, z1: 17, s0: -0.4, s1: 0.32, peak: 1.5, pu: 0.3, pv: 0.45, r: 0.75, nx: 8, nz: 5 };
    const NR = { z0: 12, z1: 26, s0: 0.66, s1: 1.35, peak: 1.3, pu: 0.55, pv: 0.45, r: 0.8, nx: 8, nz: 5 };
    const nl = shore(near, NL, rand, noise);
    const nr = shore(near, NR, rand, noise);

    const big = [[0.04, 10, 12.5, 2.1], [0.2, 14, 9.5, 1.7], [-0.1, 8, 10, 1.9]];
    for (const [s, z, h, r] of big) {
      const p = nl.at(s, z);
      P.pine(near, p[0], p[1] - 0.3, z, h, r * slim, 6, 4, rand, 'tree', 'trunk');
    }
    const small = nr.at(0.98, 15);
    P.pine(near, small[0], small[1] - 0.3, 15, 6.5, 1.3 * slim, 5, 3, rand, 'tree', 'trunk');

    // Telephone poles + sagging wires.
    wires = [];
    const portrait = aspect < 0.9;
    const poles = [nr.at(portrait ? 0.94 : 0.8, 17), right.at(portrait ? 0.97 : 0.88, 44)];
    poles.forEach((p, i) => {
      const list = i ? mid : near;
      const h = 7.4;
      P.box(list, p[0], p[1] - 0.3, p[2], 0.16, h, 0.16, 'pole', 0);
      P.box(list, p[0], p[1] + h - 0.9, p[2], 2.3, 0.12, 0.12, 'pole', 0);
    });
    const a = poles[0], b = poles[1];
    for (const k of [-1, 0, 1]) {
      const pa = [a[0] + k * 1.05, a[1] + 6.62 + (k === 0 ? 0.6 : 0), a[2]];
      const pb = [b[0] + k * 1.05, b[1] + 6.62 + (k === 0 ? 0.6 : 0), b[2]];
      wires.push({ a: pa, b: pb, sag: 0.7 });
      wires.push({ a: pa, b: [pa[0] + 4 + k * 1.5, pa[1] + 4, 1.2], sag: 0.9 });
    }

    layers = { far, mid, near };
    shadeWorld();
  }

  function ramps() {
    return {
      mtn: theme.mountain.map(hex),
      hill: theme.hill.map(hex),
      tree: theme.tree.map(hex),
      trunk: [hex(theme.tree[0]), hex(theme.hill[0])],
      pole: [hex(theme.tree[0]), mix(hex(theme.tree[1]), hex(theme.hill[1]), 0.5)],
    };
  }

  function shadeWorld() {
    const r = ramps();
    P.shade(layers.far, theme, r);
    P.shade(layers.mid, theme, r);
    P.shade(layers.near, theme, r);
    wireCss = css(mix(hex(theme.tree[0]), hex(theme.tree[1]), 0.5));
  }

  // ---------- sky textures ----------
  function makeClouds() {
    const p = 64 * Math.ceil(W / 64) + 64;
    const h = Math.max(8, Math.round(HZ * 0.98));
    const c = document.createElement('canvas');
    c.width = p;
    c.height = h;
    const g = c.getContext('2d');
    const img = g.createImageData(p, h);
    const data = img.data;
    const noise = P.valueNoise(42);
    const lat = p / 64;
    const st = theme.cloudStretch;
    const D = new Float32Array(p * h);
    for (let y = 0; y < h; y++) {
      const e = clamp(1 - Math.pow((y / h - 0.55) / 0.5, 2), 0, 1);
      for (let x = 0; x < p; x++) {
        let v = 0, amp = 0.5, fq = 1, tot = 0;
        for (let o = 0; o < 5; o++) {
          v += noise((x / 64) * fq, (y / 64) * st * fq + o * 17, lat * fq) * amp;
          tot += amp;
          amp *= 0.5;
          fq *= 2;
        }
        D[y * p + x] = (v / tot) * (0.55 + 0.45 * e) * (e > 0 ? 1 : 0.6);
      }
    }
    const thr = 0.56 - theme.cloudCover * 0.2;
    const [cs, cm, cl] = theme.clouds.map(hex);
    const lx = theme.light[0] > 0 ? 2 : -2;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < p; x++) {
        const v = D[y * p + x];
        if (v < thr) continue;
        const above = D[Math.max(0, y - 3) * p + ((x + lx + p) % p)];
        const below = y + 2 < h ? D[(y + 2) * p + x] : 0;
        const col = v - above > 0.018 ? cl : below < thr || v - above < -0.012 ? cs : cm;
        const o = (y * p + x) * 4;
        data[o] = col[0];
        data[o + 1] = col[1];
        data[o + 2] = col[2];
        data[o + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    cloudTex = c;
    cloudP = p;
  }

  function makeOrb() {
    const r = Math.max(3, Math.round(theme.orb.r * H));
    const s = r * 2 + 3;
    const c = document.createElement('canvas');
    c.width = s;
    c.height = s;
    const g = c.getContext('2d');
    const img = g.createImageData(s, s);
    const col = hex(theme.orb.color);
    const lit = mix(col, [255, 255, 255], 0.4);
    const dim = mix(col, hex(theme.sky[1]), 0.22);
    for (let y = 0; y < s; y++) {
      for (let x = 0; x < s; x++) {
        const dx = x - s / 2 + 0.5, dy = y - s / 2 + 0.5;
        if (dx * dx + dy * dy > r * r) continue;
        if (theme.orb.crescent && (dx - r * 0.42) ** 2 + (dy + r * 0.12) ** 2 < (r * 0.9) ** 2) continue;
        const k = (dx * 0.6 + dy * 0.8) / r;
        const c2 = theme.orb.crescent ? col : k < -0.55 ? lit : k > 0.4 ? dim : col;
        const o = (y * s + x) * 4;
        img.data[o] = c2[0];
        img.data[o + 1] = c2[1];
        img.data[o + 2] = c2[2];
        img.data[o + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    orbTex = c;
    orbR = r;
  }

  function makeStars() {
    const r = P.rng(99);
    const n = Math.round(((W * HZ) / 140) * theme.stars);
    stars = Array.from({ length: n }, () => ({
      x: Math.round(r() * W),
      y: Math.round(Math.pow(r(), 1.3) * HZ * 0.85),
      p: r() * 6.28,
      sp: 0.6 + r() * 2.2,
      big: r() < 0.06,
    }));
  }

  function makeSparkles() {
    const r = P.rng(5);
    const ox = theme.orb.x * W;
    sparkles = Array.from({ length: Math.round(W * 0.4) }, (_, i) => {
      const k = Math.pow(r(), 1.5);
      const near = i % 2 === 0;
      const spread = 3 + k * W * 0.1;
      return {
        x: Math.round(near ? ox + (r() + r() + r() - 1.5) * spread : r() * W),
        y: Math.round(HZ + 2 + k * (H - HZ - 4)),
        len: 1 + Math.round(r() * (2 + k * 8)),
        p: r() * 6.28,
        sp: 0.8 + r() * 2.4,
        near,
      };
    });
  }

  // ---------- drawing ----------
  function project(p, mirror) {
    const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw);
    const x = p[0] - cam.x, y = (mirror ? -p[1] : p[1]) - cam.y, z = p[2] - cam.z;
    const xr = x * cy - z * sy, zr = x * sy + z * cy;
    return [Math.round(cam.cx + (xr / zr) * cam.f), Math.round(cam.cy - (y / zr) * cam.f), zr];
  }

  function drawSky(c, mirrored) {
    c.save();
    if (mirrored) {
      c.translate(0, 2 * HZ);
      c.scale(1, -1);
    }
    const g = c.createLinearGradient(0, 0, 0, HZ);
    theme.sky.forEach((s, i) => g.addColorStop(i / (theme.sky.length - 1), s));
    c.fillStyle = g;
    c.fillRect(0, 0, W, HZ + 1);

    if (!mirrored) {
      for (const s of stars) {
        const a = theme.stars * (0.3 + 0.7 * (0.5 + 0.5 * Math.sin(time * s.sp + s.p)));
        c.fillStyle = `rgba(255,248,255,${a.toFixed(2)})`;
        c.fillRect(s.x, s.y, 1, 1);
        if (s.big && a > 0.7) {
          c.fillRect(s.x - 1, s.y, 3, 1);
          c.fillRect(s.x, s.y - 1, 1, 3);
        }
      }
    }

    const shift = cam.yaw * cam.f;
    const ox = Math.round(theme.orb.x * W - shift - mouse.x * 2);
    const oy = Math.round(theme.orb.y * H);
    const gr = orbR * 7;
    const glow = c.createRadialGradient(ox, oy, orbR * 0.8, ox, oy, gr);
    const gc = hex(theme.orb.glow);
    glow.addColorStop(0, css(gc, theme.orb.glowAlpha));
    glow.addColorStop(1, css(gc, 0));
    c.fillStyle = glow;
    c.fillRect(ox - gr, Math.max(0, oy - gr), gr * 2, Math.min(HZ, oy + gr) - Math.max(0, oy - gr));
    c.drawImage(orbTex, ox - orbTex.width / 2, oy - orbTex.height / 2);

    const off = Math.round(-((((time * 1.3 + shift + mouse.x * 5) % cloudP) + cloudP) % cloudP));
    c.drawImage(cloudTex, off, 0);
    c.drawImage(cloudTex, off + cloudP, 0);
    c.restore();
  }

  function drawWires(c, mirror) {
    c.strokeStyle = wireCss;
    c.lineWidth = 1;
    c.beginPath();
    for (const w of wires) {
      let started = false;
      for (let i = 0; i <= 18; i++) {
        const t = i / 18;
        const p = [
          w.a[0] + (w.b[0] - w.a[0]) * t,
          w.a[1] + (w.b[1] - w.a[1]) * t - w.sag * 4 * t * (1 - t),
          w.a[2] + (w.b[2] - w.a[2]) * t,
        ];
        const s = project(p, mirror);
        if (s[2] < 0.3) { started = false; continue; }
        if (started) c.lineTo(s[0] + 0.5, s[1] + 0.5);
        else c.moveTo(s[0] + 0.5, s[1] + 0.5);
        started = true;
      }
    }
    c.stroke();
  }

  function drawWorld(c, mirror) {
    P.drawFaces(c, layers.far, cam, mirror, W, H);
    P.drawFaces(c, layers.mid, cam, mirror, W, H);
    P.drawFaces(c, layers.near, cam, mirror, W, H);
    drawWires(c, mirror);
  }

  function drawWater() {
    const span = H - HZ;
    const water = hex(theme.water);
    ctx.fillStyle = theme.water;
    ctx.fillRect(0, HZ, W, span);
    for (let y = HZ; y < H; y++) {
      const k = (y - HZ) / span;
      const dx = Math.round(Math.sin(y * 0.8 + time * 2.4) * (0.3 + k * 1.6) + Math.sin(y * 0.21 - time * 1.1) * k * 1.4);
      ctx.drawImage(refl, 0, y, W, 1, dx, y, W, 1);
    }
    ctx.fillStyle = css(water, 0.45);
    ctx.fillRect(0, HZ, W, span);

    const sp = hex(theme.sparkle);
    for (const s of sparkles) {
      if (Math.sin(time * s.sp + s.p) < (s.near ? 0.15 : 0.8)) continue;
      ctx.fillStyle = css(sp, s.near ? 0.9 : 0.55);
      ctx.fillRect(s.x, s.y, s.len, 1);
    }

    for (let i = ripples.length - 1; i >= 0; i--) {
      const r = ripples[i];
      const age = time - r.t;
      if (age > 1.8) { ripples.splice(i, 1); continue; }
      const k = (r.y - HZ) / span;
      const flat = 0.15 + k * 0.25;
      ctx.lineWidth = 1;
      for (const m of [1, 0.6]) {
        const rad = (2 + age * W * 0.06) * m;
        ctx.strokeStyle = css(sp, Math.max(0, 1 - age / 1.8) * 0.85);
        ctx.beginPath();
        ctx.ellipse(r.x, r.y, rad, Math.max(1, rad * flat), 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    ctx.fillStyle = css(mix(hex(theme.fog), sp, 0.4), 0.6);
    ctx.fillRect(0, HZ, W, 1);
  }

  function drawMeteors() {
    const sp = hex(theme.sparkle);
    for (let i = meteors.length - 1; i >= 0; i--) {
      const m = meteors[i];
      const age = time - m.t;
      if (age > 0.9) { meteors.splice(i, 1); continue; }
      const x = m.x + m.vx * age, y = m.y + m.vy * age;
      ctx.strokeStyle = css(sp, (1 - age / 0.9) * 0.9);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - m.vx * 0.12, y - m.vy * 0.12);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
    }
  }

  function renderHero() {
    drawSky(rctx, true);
    drawWorld(rctx, true);

    drawSky(ctx, false);
    drawWater();
    drawWorld(ctx, false);
    drawMeteors();

    if (glitch > 0) {
      glitch--;
      for (let i = 0; i < 2; i++) {
        const y = (Math.random() * H) | 0;
        const h = 1 + ((Math.random() * 4) | 0);
        const dx = (Math.random() < 0.5 ? -1 : 1) * (2 + ((Math.random() * 5) | 0));
        ctx.drawImage(canvas, 0, y, W, h, dx, y, W, h);
      }
    }
    P.dither(ctx, W, H, lut, 22);
  }

  // ---------- little spinning objects (about section) ----------
  function phoneMesh() {
    const L = [];
    P.box(L, 0, -0.95, 0, 0.95, 1.9, 0.16, 'a');
    const z = -0.09;
    P.tri(L, [-0.38, -0.74, z], [0.38, -0.74, z], [0.38, 0.72, z], 'b', [0, 0, 1]);
    P.tri(L, [-0.38, -0.74, z], [0.38, 0.72, z], [-0.38, 0.72, z], 'b', [0, 0, 1]);
    P.box(L, -0.22, 0.5, 0.1, 0.28, 0.28, 0.06, 'c');
    return L;
  }

  function islandMesh() {
    const L = [];
    const r = P.rng(3);
    const sides = 7;
    const top = [];
    for (let i = 0; i < sides; i++) {
      const a = 0.3 + (i / sides) * Math.PI * 2;
      const rr = 1.15 * (0.85 + r() * 0.25);
      top.push([Math.cos(a) * rr, 0, Math.sin(a) * rr]);
    }
    const mid = top.map((p) => [p[0] * 0.68, -0.45, p[2] * 0.68]);
    const tip = [0.1, -1.35, -0.05];
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      P.tri(L, [0, 0, 0], top[i], top[j], 'a', [0, -1, 0]);
      P.tri(L, top[i], top[j], mid[j], 'c', [0, -0.3, 0]);
      P.tri(L, top[i], mid[j], mid[i], 'c', [0, -0.3, 0]);
      P.tri(L, mid[i], mid[j], tip, 'c', [0, -0.6, 0]);
    }
    P.pine(L, -0.2, 0, 0.1, 1.55, 0.5, 6, 3, r, 'ad', 'c');
    P.cone(L, 0.55, 0, -0.3, 0.24, 0.26, 4, 0.4, 'c');
    return L;
  }

  const minis = Array.from(document.querySelectorAll('canvas[data-psx]')).map((c, i) => {
    const kind = c.dataset.psx;
    return {
      c,
      g: c.getContext('2d', { willReadFrequently: true }),
      faces: kind === 'phone' ? phoneMesh() : islandMesh(),
      dist: kind === 'phone' ? 3.7 : 4.7,
      cy: kind === 'phone' ? 0 : 0.1,
      phase: i * 2.1,
      visible: false,
      ramps: null,
    };
  });

  function miniRamps() {
    const m = theme.mini;
    const a = m.a.map(hex), b = m.b.map(hex), c = m.c.map(hex);
    return { a, b, c, ad: [a[0], mix(a[0], a[1], 0.55)] };
  }

  function renderMini(m) {
    const { c, g, faces } = m;
    const w = c.width, h = c.height;
    g.clearRect(0, 0, w, h);
    const ry = time * 0.8 + m.phase, rx = -0.4;
    const c1 = Math.cos(ry), s1 = Math.sin(ry), c2 = Math.cos(rx), s2 = Math.sin(rx);
    const rot = (p) => {
      const x = p[0] * c1 + p[2] * s1, z = -p[0] * s1 + p[2] * c1;
      return [x, p[1] * c2 - z * s2, p[1] * s2 + z * c2];
    };
    const L = P.norm([-0.5, 0.75, -0.6]);
    const bob = Math.sin(time * 1.6 + m.phase) * 0.06 - m.cy;
    const f = w * 1.25;
    const out = [];
    for (const face of faces) {
      const n = rot(face.n);
      const a = rot(face.a), b = rot(face.b), d = rot(face.c);
      const cen = [(a[0] + b[0] + d[0]) / 3, (a[1] + b[1] + d[1]) / 3 + bob, (a[2] + b[2] + d[2]) / 3 + m.dist];
      if (P.dot(n, cen) >= 0) continue;
      const s = clamp(0.2 + 0.8 * Math.max(0, P.dot(n, L)), 0, 1);
      const [lo, hi] = m.ramps[face.ramp];
      const pr = (p) => [
        Math.round(w / 2 + (p[0] / (p[2] + m.dist)) * f),
        Math.round(h / 2 - ((p[1] + bob) / (p[2] + m.dist)) * f),
      ];
      out.push({ z: cen[2], p: [pr(a), pr(b), pr(d)], col: css(mix(lo, hi, s)) });
    }
    out.sort((p, q) => q.z - p.z);
    g.lineWidth = 1;
    for (const o of out) {
      g.beginPath();
      g.moveTo(o.p[0][0], o.p[0][1]);
      g.lineTo(o.p[1][0], o.p[1][1]);
      g.lineTo(o.p[2][0], o.p[2][1]);
      g.closePath();
      g.fillStyle = o.col;
      g.strokeStyle = o.col;
      g.fill();
      g.stroke();
    }
    P.dither(g, w, h, lut, 16, true);
  }

  // ---------- lifecycle ----------
  function readBg() {
    const v = getComputedStyle(root).getPropertyValue('--bg').trim();
    return /^#[0-9a-f]{6}$/i.test(v) ? v : '#120c1a';
  }

  function applyTheme(name) {
    theme = P.THEMES[name] || theme;
    lut = P.buildLUT(P.paletteFor(theme, [readBg()]));
    const mr = miniRamps();
    minis.forEach((m) => { m.ramps = mr; });
    if (W) {
      shadeWorld();
      makeClouds();
      makeOrb();
      makeStars();
      makeSparkles();
    }
    drawStill();
  }

  function resize(force) {
    const vw = window.innerWidth, vh = window.innerHeight;
    // Ignore small height-only changes (mobile URL bar) to avoid rebuilding.
    if (!force && vw === lastVW && Math.abs(vh - lastVH) < 160) return;
    lastVW = vw;
    lastVH = vh;
    const scale = Math.max(2, Math.round(Math.max(vw, vh) / 400));
    W = Math.ceil(vw / scale);
    H = Math.ceil(vh / scale);
    canvas.width = refl.width = W;
    canvas.height = refl.height = H;
    HZ = Math.round(H * (W / H < 0.9 ? 0.6 : 0.58));
    cam.f = H * 0.95;
    cam.cx = W / 2;
    cam.cy = HZ;
    buildWorld();
    makeClouds();
    makeOrb();
    makeStars();
    makeSparkles();
    drawStill();
  }

  function update(dt) {
    mouse.x += (mouse.tx - mouse.x) * Math.min(1, dt * 2);
    cam.x = Math.sin(time * 0.07) * 0.5 + mouse.x * 0.8;
    cam.y = 1.5 + Math.sin(time * 0.23) * 0.05;
    cam.yaw = Math.sin(time * 0.05) * 0.012 + mouse.x * 0.015;
    if (Math.random() < dt * 0.06) glitch = 2 + ((Math.random() * 3) | 0);
  }

  function drawStill() {
    if (!motion.matches || !lut || !W) return;
    update(0);
    renderHero();
    minis.forEach(renderMini);
  }

  function loop(now) {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.1, (now - last) / 1000 || 0);
    last = now;
    acc += dt;
    if (acc < 1 / 30) return;
    const step = acc;
    acc = 0;
    time += step;
    update(step);
    if (heroVisible) renderHero();
    for (const m of minis) if (m.visible) renderMini(m);
  }

  function start() {
    cancelAnimationFrame(raf);
    if (motion.matches) {
      drawStill();
      return;
    }
    last = performance.now();
    raf = requestAnimationFrame(loop);
  }

  // ---------- events ----------
  window.addEventListener('pointermove', (e) => {
    mouse.tx = (e.clientX / window.innerWidth - 0.5) * 2;
  }, { passive: true });

  window.addEventListener('lowxp:theme', (e) => applyTheme(e.detail.name));

  window.addEventListener('lowxp:poke', (e) => {
    const x = (e.detail.x / window.innerWidth) * W;
    const y = (e.detail.y / window.innerHeight) * H;
    if (y > HZ + 1) {
      ripples.push({ x, y, t: time });
    } else {
      const dir = Math.random() < 0.5 ? -1 : 1;
      meteors.push({ x, y, vx: dir * W * 0.5, vy: H * 0.22, t: time });
    }
    glitch = Math.max(glitch, 1);
  });

  let queued = false;
  window.addEventListener('resize', () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      resize(false);
    });
  });

  if ('IntersectionObserver' in window) {
    const hero = document.getElementById('top');
    if (hero) new IntersectionObserver(([en]) => { heroVisible = en.isIntersecting; }).observe(hero);
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        const m = minis.find((x) => x.c === en.target);
        if (m) m.visible = en.isIntersecting;
      });
    });
    minis.forEach((m) => io.observe(m.c));
  } else {
    minis.forEach((m) => { m.visible = true; });
  }

  if (motion.addEventListener) motion.addEventListener('change', start);

  applyTheme(theme.label);
  resize(true);
  start();
})();
