/*
 * lowxp.club — tiny PSX-style software renderer.
 * Flat-shaded triangles, vertex snapping, distance fog and an ordered-dither
 * palette quantizer, plus the sky themes. Exposed as window.PSX.
 */
(function () {
  'use strict';

  // ---------- math ----------
  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const css = (c, a) => (a === undefined
    ? `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`
    : `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`);
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = (a) => {
    const l = Math.hypot(a[0], a[1], a[2]) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  };

  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // 2D value noise; optionally tileable along x with an integer lattice period.
  function valueNoise(seed) {
    const r = rng(seed);
    const vals = new Float32Array(256);
    const perm = new Uint8Array(256);
    for (let i = 0; i < 256; i++) { vals[i] = r(); perm[i] = i; }
    for (let i = 255; i > 0; i--) {
      const j = (r() * (i + 1)) | 0;
      const t = perm[i]; perm[i] = perm[j]; perm[j] = t;
    }
    const hash = (x, y) => vals[perm[(perm[x & 255] + y) & 255]];
    const fade = (t) => t * t * (3 - 2 * t);
    return (x, y, period) => {
      let xi = Math.floor(x);
      const yi = Math.floor(y);
      const tx = fade(x - xi), ty = fade(y - yi);
      let xj = xi + 1;
      if (period) {
        xi = ((xi % period) + period) % period;
        xj = (xi + 1) % period;
      }
      const a = hash(xi, yi), b = hash(xj, yi), c = hash(xi, yi + 1), d = hash(xj, yi + 1);
      return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
    };
  }

  // ---------- sky themes (palettes lifted from dusky pixel-art skies) ----------
  const THEMES = {
    day: {
      label: 'day', icon: '\u2600',
      sky: ['#2f4fd6', '#4a6fe8', '#7fa6f4', '#cfe4ff'],
      stars: 0,
      orb: { color: '#fffbe6', glow: '#ffffff', glowAlpha: 0.45, crescent: false, x: 0.74, y: 0.17, r: 0.04 },
      clouds: ['#a3b9ea', '#d9e5fa', '#ffffff'],
      cloudCover: 0.55, cloudStretch: 1.5,
      mountain: ['#4f6fb0', '#a4c0ee'],
      fog: '#c4dafb',
      hill: ['#1e5e2a', '#46a043'],
      tree: ['#103a1c', '#2a7a36'],
      water: '#2a5cae',
      sparkle: '#ffffff',
      light: [0.6, 0.8, -0.4],
      mini: { a: ['#1f6a2e', '#86e690'], b: ['#2a5cae', '#d6ebff'], c: ['#3b2b3b', '#8f6f5f'] },
    },
    sunset: {
      label: 'sunset', icon: '\u25D2',
      sky: ['#6f6494', '#a45aa8', '#e56aae', '#ff5d8c', '#ff9b5c'],
      stars: 0.15,
      orb: { color: '#ffd59a', glow: '#ff7a7a', glowAlpha: 0.55, crescent: false, x: 0.5, y: 0.37, r: 0.07 },
      clouds: ['#7a6098', '#b06aac', '#ffa6b8'],
      cloudCover: 0.42, cloudStretch: 4.2,
      mountain: ['#3a2150', '#8a4a86'],
      fog: '#d86a9c',
      hill: ['#1c0e22', '#2e1636'],
      tree: ['#140a19', '#26122c'],
      water: '#2a1636',
      sparkle: '#ffd0dc',
      light: [0.1, 0.4, 1],
      mini: { a: ['#5a2a6a', '#ff8fb0'], b: ['#7a3a6a', '#ffc48a'], c: ['#2b1533', '#7a4a7a'] },
    },
    dusk: {
      label: 'dusk', icon: '\u25D0',
      sky: ['#5f5288', '#7c69a2', '#a07fb2', '#d89cb4'],
      stars: 0.55,
      orb: { color: '#ffb1a0', glow: '#ff9aa8', glowAlpha: 0.3, crescent: false, x: 0.34, y: 0.17, r: 0.032 },
      clouds: ['#6c5a98', '#b083b4', '#f2a9b6'],
      cloudCover: 0.6, cloudStretch: 1.7,
      mountain: ['#45305f', '#e59cb0'],
      fog: '#9a7cb0',
      hill: ['#1b1128', '#2c1c3c'],
      tree: ['#120b1b', '#22152d'],
      water: '#251a3c',
      sparkle: '#ffc8c4',
      light: [0.85, 0.45, 0.2],
      mini: { a: ['#4a3266', '#eaa8ba'], b: ['#6f5d9a', '#ffd6c8'], c: ['#24162f', '#7a5a8a'] },
    },
    night: {
      label: 'night', icon: '\u263E',
      sky: ['#080a20', '#12163e', '#1f2463', '#2e3284'],
      stars: 1,
      orb: { color: '#f4f0ff', glow: '#8c8fe0', glowAlpha: 0.25, crescent: true, x: 0.5, y: 0.14, r: 0.034 },
      clouds: ['#20255a', '#383d76', '#5f6196'],
      cloudCover: 0.5, cloudStretch: 2,
      mountain: ['#0e1132', '#3a3f8f'],
      fog: '#1f2463',
      hill: ['#070818', '#10132f'],
      tree: ['#05060f', '#0d0f28'],
      water: '#0c0f34',
      sparkle: '#c9c9ff',
      light: [-0.5, 0.6, 0.6],
      mini: { a: ['#1f2463', '#8084ff'], b: ['#2c3080', '#e1e2ff'], c: ['#0d0f28', '#3a3f8f'] },
    },
  };
  const ORDER = ['day', 'sunset', 'dusk', 'night'];

  function paletteFor(theme, extra = []) {
    const list = [
      ...theme.sky, ...theme.clouds, theme.orb.color, theme.orb.glow, ...theme.mountain, theme.fog,
      ...theme.hill, ...theme.tree, theme.water, theme.sparkle,
      ...theme.mini.a, ...theme.mini.b, ...theme.mini.c, ...extra,
    ].map(hex);
    const sky = theme.sky.map(hex);
    const water = hex(theme.water);
    const fog = hex(theme.fog);
    for (let i = 0; i < sky.length - 1; i++) list.push(mix(sky[i], sky[i + 1], 0.5));
    sky.concat(theme.clouds.map(hex), [hex(theme.orb.color)]).forEach((c) => list.push(mix(c, water, 0.45)));
    list.push(mix(hex(theme.mountain[0]), hex(theme.mountain[1]), 0.5));
    list.push(mix(hex(theme.mountain[0]), fog, 0.5), mix(hex(theme.mountain[1]), fog, 0.5));
    list.push(mix(hex(theme.hill[1]), fog, 0.35));
    Object.values(theme.mini).forEach(([a, b]) => list.push(mix(hex(a), hex(b), 0.5)));
    return list.map((c) => c.map(Math.round));
  }

  // 15-bit RGB -> nearest palette colour (packed little-endian RGBA).
  function buildLUT(palette) {
    const lut = new Uint32Array(32768);
    for (let r = 0; r < 32; r++) {
      for (let g = 0; g < 32; g++) {
        for (let b = 0; b < 32; b++) {
          const R = (r << 3) + 4, G = (g << 3) + 4, B = (b << 3) + 4;
          let best = 0, bd = Infinity;
          for (let i = 0; i < palette.length; i++) {
            const p = palette[i];
            const dr = R - p[0], dg = G - p[1], db = B - p[2];
            const rm = (R + p[0]) / 512;
            const d = (2 + rm) * dr * dr + 4 * dg * dg + (3 - rm) * db * db;
            if (d < bd) { bd = d; best = i; }
          }
          const p = palette[best];
          lut[(r << 10) | (g << 5) | b] = (255 << 24) | (p[2] << 16) | (p[1] << 8) | p[0];
        }
      }
    }
    return lut;
  }

  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

  // Ordered (Bayer 4x4) dithering into the palette — the PS1 "15-bit" look.
  function dither(ctx, w, h, lut, spread, keepAlpha) {
    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    const out = new Uint32Array(d.buffer);
    const off = BAYER.map((v) => Math.round((v / 16 - 0.47) * spread));
    for (let y = 0, i = 0; y < h; y++) {
      const row = (y & 3) << 2;
      for (let x = 0; x < w; x++, i++) {
        const t = off[row | (x & 3)];
        const o = i << 2;
        if (keepAlpha && d[o + 3] < 128) { out[i] = 0; continue; }
        let r = d[o] + t, g = d[o + 1] + t, b = d[o + 2] + t;
        r = r < 0 ? 0 : r > 255 ? 255 : r;
        g = g < 0 ? 0 : g > 255 ? 255 : g;
        b = b < 0 ? 0 : b > 255 ? 255 : b;
        out[i] = lut[((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3)];
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  // ---------- geometry ----------
  // A face stores world-space vertices, an outward normal and a colour ramp key.
  function tri(list, a, b, c, ramp, ref, bias = 0) {
    let n = norm(cross(sub(b, a), sub(c, a)));
    const cen = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3];
    const flip = ref === 'up' ? n[1] < 0 : ref ? dot(n, sub(cen, ref)) < 0 : false;
    if (flip) n = [-n[0], -n[1], -n[2]];
    list.push({ a, b, c, n, cen, ramp, bias, col: null, fogCss: null });
  }

  function cone(list, x, y, z, r, h, sides, rot, ramp, bias) {
    const apex = [x, y + h, z];
    const ring = [];
    for (let i = 0; i < sides; i++) {
      const a = rot + (i / sides) * Math.PI * 2;
      ring.push([x + Math.cos(a) * r, y, z + Math.sin(a) * r]);
    }
    const inside = [x, y + h * 0.3, z];
    const base = [x, y, z];
    for (let i = 0; i < sides; i++) {
      const p = ring[i], q = ring[(i + 1) % sides];
      tri(list, apex, p, q, ramp, inside, bias);
      tri(list, base, q, p, ramp, [x, y + 1, z], bias);
    }
  }

  function box(list, x, y, z, w, h, d, ramp, bias) {
    const X = [x - w / 2, x + w / 2], Y = [y, y + h], Z = [z - d / 2, z + d / 2];
    const v = (i, j, k) => [X[i], Y[j], Z[k]];
    const c = [x, y + h / 2, z];
    const quads = [
      [v(0, 0, 0), v(1, 0, 0), v(1, 1, 0), v(0, 1, 0)],
      [v(0, 0, 1), v(1, 0, 1), v(1, 1, 1), v(0, 1, 1)],
      [v(0, 0, 0), v(0, 0, 1), v(0, 1, 1), v(0, 1, 0)],
      [v(1, 0, 0), v(1, 0, 1), v(1, 1, 1), v(1, 1, 0)],
      [v(0, 1, 0), v(1, 1, 0), v(1, 1, 1), v(0, 1, 1)],
      [v(0, 0, 0), v(1, 0, 0), v(1, 0, 1), v(0, 0, 1)],
    ];
    for (const [a, b, cc, dd] of quads) {
      tri(list, a, b, cc, ramp, c, bias);
      tri(list, a, cc, dd, ramp, c, bias);
    }
  }

  function pine(list, x, y, z, height, radius, sides, tiers, rand, ramp, trunkRamp) {
    box(list, x, y - 0.2, z, radius * 0.22, height * 0.3, radius * 0.22, trunkRamp, 0.4);
    const span = (height * 0.8) / tiers;
    for (let k = 0; k < tiers; k++) {
      const yb = y + height * 0.2 + k * span * 0.78;
      const top = k === tiers - 1 ? y + height : yb + span * 1.55;
      const r = radius * (1 - (k / tiers) * 0.62);
      cone(list, x, yb, z, r, top - yb, sides, rand() * Math.PI, ramp, 0.4);
    }
  }

  // Precompute lit colours and fogged CSS strings for every face.
  const FOG_STEPS = 12;
  function shade(faces, theme, ramps) {
    const L = norm(theme.light);
    const fog = hex(theme.fog);
    for (const f of faces) {
      const [dark, light] = ramps[f.ramp];
      const s = clamp(0.18 + 0.82 * Math.max(0, dot(f.n, L)) + f.n[1] * 0.12, 0, 1);
      f.col = mix(dark, light, s);
      f.fogCss = [];
      for (let i = 0; i < FOG_STEPS; i++) f.fogCss.push(css(mix(f.col, fog, (i / (FOG_STEPS - 1)) * 0.88)));
    }
  }

  // Project, cull, fog, depth-sort and fill a face list. `mirror` reflects the
  // world through the water plane (y = 0) for reflections.
  function drawFaces(ctx, faces, cam, mirror, W, H) {
    const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw);
    const out = [];
    const proj = (p) => {
      const x = p[0] - cam.x, y = (mirror ? -p[1] : p[1]) - cam.y, z = p[2] - cam.z;
      const xr = x * cy - z * sy, zr = x * sy + z * cy;
      return [xr, y, zr];
    };
    for (const f of faces) {
      const ny = mirror ? -f.n[1] : f.n[1];
      const vy = (mirror ? -f.cen[1] : f.cen[1]) - cam.y;
      if (f.n[0] * (f.cen[0] - cam.x) + ny * vy + f.n[2] * (f.cen[2] - cam.z) >= 0) continue;
      const a = proj(f.a), b = proj(f.b), c = proj(f.c);
      if (a[2] < 0.3 || b[2] < 0.3 || c[2] < 0.3) continue;
      // Rounding to whole pixels gives the wobbly PS1 vertex snapping.
      const ax = Math.round(cam.cx + (a[0] / a[2]) * cam.f), ay = Math.round(cam.cy - (a[1] / a[2]) * cam.f);
      const bx = Math.round(cam.cx + (b[0] / b[2]) * cam.f), by = Math.round(cam.cy - (b[1] / b[2]) * cam.f);
      const cx = Math.round(cam.cx + (c[0] / c[2]) * cam.f), cyy = Math.round(cam.cy - (c[1] / c[2]) * cam.f);
      if ((ax < 0 && bx < 0 && cx < 0) || (ax > W && bx > W && cx > W)) continue;
      if ((ay < 0 && by < 0 && cyy < 0) || (ay > H && by > H && cyy > H)) continue;
      const depth = (a[2] + b[2] + c[2]) / 3;
      const t = clamp((depth - cam.fogNear) / (cam.fogFar - cam.fogNear), 0, 1);
      out.push({ d: depth - f.bias, ax, ay, bx, by, cx, cy: cyy, s: f.fogCss[Math.round(t * (FOG_STEPS - 1))] });
    }
    out.sort((p, q) => q.d - p.d);
    ctx.lineWidth = 1;
    for (const o of out) {
      ctx.beginPath();
      ctx.moveTo(o.ax, o.ay);
      ctx.lineTo(o.bx, o.by);
      ctx.lineTo(o.cx, o.cy);
      ctx.closePath();
      ctx.fillStyle = o.s;
      ctx.strokeStyle = o.s;
      ctx.fill();
      ctx.stroke();
    }
  }

  window.PSX = {
    hex, mix, clamp, css, sub, dot, cross, norm, rng, valueNoise,
    THEMES, ORDER, paletteFor, buildLUT, dither,
    tri, cone, box, pine, shade, drawFaces,
  };
})();
