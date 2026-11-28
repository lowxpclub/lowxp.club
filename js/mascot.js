/*
 * lowxp.club — the mascot: a low-poly puppy in a sweater on a floating island.
 * Drawn by a tiny PS1-style software rasterizer: affine ("swimmy") texture
 * mapping, a z-buffer, snapped vertices and a 15-bit ordered dither.
 * Exposed as window.LowxpMascot; mounts itself on #mascot when present.
 */
(function () {
  'use strict';

  // ---------- math ----------
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = (a) => {
    const l = Math.hypot(a[0], a[1], a[2]) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  };
  const pulse = (t, len) => (t >= 0 && t < len ? Math.sin((t / len) * Math.PI) : 0);

  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // 3x4 affine matrices, row-major: [r00 r01 r02 tx | r10 r11 r12 ty | r20 r21 r22 tz].
  function mul(A, B) {
    const o = new Array(12);
    for (let r = 0; r < 12; r += 4) {
      const a0 = A[r], a1 = A[r + 1], a2 = A[r + 2];
      o[r] = a0 * B[0] + a1 * B[4] + a2 * B[8];
      o[r + 1] = a0 * B[1] + a1 * B[5] + a2 * B[9];
      o[r + 2] = a0 * B[2] + a1 * B[6] + a2 * B[10];
      o[r + 3] = a0 * B[3] + a1 * B[7] + a2 * B[11] + A[r + 3];
    }
    return o;
  }

  // Rotate (yaw · pitch · roll) and scale about pivot p, then move by t.
  function xf(p, rx, ry, rz, s, t) {
    const cx = Math.cos(rx), sx = Math.sin(rx);
    const cy = Math.cos(ry), sy = Math.sin(ry);
    const cz = Math.cos(rz), sz = Math.sin(rz);
    const m = [
      (cy * cz + sy * sx * sz) * s[0], (sy * sx * cz - cy * sz) * s[1], sy * cx * s[2], 0,
      cx * sz * s[0], cx * cz * s[1], -sx * s[2], 0,
      (cy * sx * sz - sy * cz) * s[0], (sy * sz + cy * sx * cz) * s[1], cy * cx * s[2], 0,
    ];
    for (let r = 0; r < 3; r++) {
      const i = r * 4;
      m[i + 3] = p[r] + t[r] - (m[i] * p[0] + m[i + 1] * p[1] + m[i + 2] * p[2]);
    }
    return m;
  }

  const I3 = [1, 1, 1];
  const O3 = [0, 0, 0];

  // ---------- colours ----------
  const C = {
    fur: hex('#3a3646'),
    white: hex('#f2ece5'),
    tan: hex('#c98a4f'),
    earIn: hex('#d9989b'),
    nose: hex('#1b1820'),
    eye: hex('#0e0b12'),
    iris: hex('#6b4431'),
    shine: hex('#ffffff'),
    lid: hex('#e8d4c2'),
    blush: hex('#f2909d'),
    tongue: hex('#ee7b8c'),
    mouth: hex('#2a2430'),
    sweater: hex('#cd4357'),
    knit: hex('#b8394e'),
    rib: hex('#9f3048'),
    cream: hex('#f3e3c3'),
    petal: hex('#f7a8c4'),
    petal2: hex('#fff2cf'),
  };

  // ---------- tiny pixel textures ----------
  function tex(w, h, c) {
    const d = new Uint8Array(w * h * 3);
    for (let i = 0; i < w * h; i++) d.set(c, i * 3);
    return { w, h, d };
  }

  function put(t, x, y, c) {
    if (x >= 0 && y >= 0 && x < t.w && y < t.h) t.d.set(c, (y * t.w + x) * 3);
  }

  function fill(t, x, y, w, h, c) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) put(t, x + i, y + j, c);
  }

  function stamp(t, x, y, rows, pal) {
    rows.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) if (pal[row[i]]) put(t, x + i, y + j, pal[row[i]]);
    });
  }

  const EYES = {
    open: ['.ee.', 'esee', 'eeee', 'eeie', '.ee.'],
    shut: ['....', '....', 'l..l', '.ll.', '....'],
    happy: ['....', '.ll.', 'l..l', '....', '....'],
  };

  const MOUTHS = {
    calm: ['...kk...', '...kk...', 'k..kk..k', '.kk..kk.'],
    happy: ['...kk...', '...kk...', 'k..kk..k', '.kkppkk.', '...pp...'],
  };

  // Front view of the head: black fur, white blaze, tan brows and cheeks.
  function faceTex(eyes, blush) {
    const t = tex(32, 26, C.fur);
    fill(t, 14, 0, 4, 5, C.white);
    fill(t, 15, 5, 2, 9, C.white);
    fill(t, 14, 14, 4, 2, C.white);
    fill(t, 13, 16, 6, 10, C.white);
    fill(t, 9, 7, 2, 2, C.tan);
    fill(t, 21, 7, 2, 2, C.tan);
    const cheek = ['.ttt.', 'ttttt', 'ttttt', '.ttt.'];
    stamp(t, 5, 15, cheek, { t: C.tan });
    stamp(t, 22, 15, cheek, { t: C.tan });
    const pal = { e: C.eye, s: C.shine, i: C.iris, l: C.lid };
    stamp(t, 8, 10, EYES[eyes], pal);
    stamp(t, 20, 10, EYES[eyes], pal);
    if (blush) {
      fill(t, 6, 15, 3, 1, C.blush);
      fill(t, 23, 15, 3, 1, C.blush);
    }
    return t;
  }

  function muzzleTex(mouth) {
    const t = tex(16, 10, C.white);
    stamp(t, 4, 3, MOUTHS[mouth], { k: C.mouth, p: C.tongue });
    return t;
  }

  function earTex() {
    const t = tex(12, 16, C.fur);
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 12; x++) {
        const u = (x + 0.5) / 12, v = (y + 0.5) / 16;
        if (v > 0.2 && v < 0.9 && Math.abs(u - 0.5) < (v - 0.12) * 0.43) put(t, x, y, C.earIn);
      }
    }
    return t;
  }

  function knitInto(t) {
    for (let y = 0; y < t.h; y++) for (let x = 0; x < t.w; x++) if ((x + (y >> 1)) & 1) put(t, x, y, C.knit);
    return t;
  }

  // Sweater body: knit, a fair-isle band, a little heart and a ribbed hem.
  function sweaterTex() {
    const t = knitInto(tex(24, 20, C.sweater));
    fill(t, 0, 4, 24, 1, C.cream);
    for (let x = 0; x < 24; x++) {
      if (x % 4 === 1) {
        put(t, x, 5, C.cream);
        put(t, x, 7, C.cream);
      }
      if (x % 2 === 0) put(t, x, 6, C.cream);
    }
    fill(t, 0, 8, 24, 1, C.cream);
    stamp(t, 10, 11, ['.c.c.', 'ccccc', '.ccc.', '..c..'], { c: C.cream });
    for (let y = 17; y < 20; y++) for (let x = 0; x < 24; x++) put(t, x, y, x & 1 ? C.rib : C.knit);
    return t;
  }

  function ribTex() {
    const t = tex(8, 4, C.sweater);
    for (let y = 0; y < 4; y++) for (let x = 1; x < 8; x += 2) put(t, x, y, C.rib);
    return t;
  }

  const FACES = { open: faceTex('open'), shut: faceTex('shut'), happy: faceTex('happy', true) };
  const MUZZLES = { calm: muzzleTex('calm'), happy: muzzleTex('happy') };

  // ---------- proportions ----------
  const HY = 1.08; // head centre height
  const NECK = [0, HY - 0.38, -0.02];
  const EAR_PIVOT = [[-0.33, HY + 0.32, -0.04], [0.33, HY + 0.32, -0.04]];
  const TAIL_PIVOT = [0, 0.2, 0.26];
  const BUBBLE_AT = [-0.58, HY + 0.16, -0.42];
  const SNORE_AT = [0.42, HY + 0.44, -0.2];

  // Materials: flat albedo (c), textured (tex + projection), or a theme ramp.
  const M = {
    fur: { c: C.fur },
    white: { c: C.white },
    nose: { c: C.nose },
    cuff: { c: C.rib },
    petal: { c: C.petal },
    petal2: { c: C.petal2 },
    ear: { c: C.fur, tex: earTex() },
    face: { c: C.fur, tex: FACES.open, proj: 'front', b: [-0.52, 0.52, HY - 0.4, HY + 0.4] },
    muzzle: { c: C.white, tex: MUZZLES.calm, proj: 'front', b: [-0.22, 0.22, HY - 0.4, HY - 0.1] },
    sweater: { c: C.sweater, tex: sweaterTex(), proj: 'box', b: [-0.31, 0.31, 0.06, 0.6, -0.23, 0.27] },
    knit: { c: C.sweater, tex: knitInto(tex(8, 8, C.sweater)), proj: 'tile', k: 5, wrap: true },
    rib: { c: C.sweater, tex: ribTex(), proj: 'tile', k: 5, wrap: true },
    grass: { ramp: 'a', k: 1 },
    tuft: { ramp: 'a', k: 1.15 },
    rock: { ramp: 'c', k: 1 },
    deep: { ramp: 'c', k: 0.62 },
  };

  // Texture coordinates from a planar projection, decided once at build time.
  function projUV(mat, A, B, Q, n) {
    const pts = [A, B, Q];
    const ax = Math.abs(n[0]), ay = Math.abs(n[1]), az = Math.abs(n[2]);
    if (mat.proj === 'front') {
      if (n[2] > 0.5) return null;
      const [x0, x1, y0, y1] = mat.b;
      return pts.flatMap((p) => [(p[0] - x0) / (x1 - x0), (y1 - p[1]) / (y1 - y0)]);
    }
    if (mat.proj === 'box') {
      if (ay > ax && ay > az) return null;
      const [x0, x1, y0, y1, z0, z1] = mat.b;
      return pts.flatMap((p) => {
        const u = az >= ax ? (p[0] - x0) / (x1 - x0) : n[0] > 0 ? (p[2] - z0) / (z1 - z0) : (z1 - p[2]) / (z1 - z0);
        return [u, (y1 - p[1]) / (y1 - y0)];
      });
    }
    if (mat.proj === 'tile') {
      const k = mat.k;
      return pts.flatMap((p) => (ay > ax && ay > az ? [p[0] * k, p[2] * k] : az >= ax ? [p[0] * k, -p[1] * k] : [p[2] * k, -p[1] * k]));
    }
    return null;
  }

  // ---------- geometry ----------
  const Part = (name) => ({ name, v: [], t: [] });

  function vert(P, p) {
    P.v.push(p);
    return P.v.length - 1;
  }

  function tri(P, a, b, c, mat, ref, uv) {
    const A = P.v[a], B = P.v[b], Q = P.v[c];
    let n = cross(sub(B, A), sub(Q, A));
    const len = Math.hypot(n[0], n[1], n[2]);
    if (len < 1e-10) return;
    n = [n[0] / len, n[1] / len, n[2] / len];
    const cen = [(A[0] + B[0] + Q[0]) / 3, (A[1] + B[1] + Q[1]) / 3, (A[2] + B[2] + Q[2]) / 3];
    if (ref && dot(n, sub(cen, ref)) < 0) n = [-n[0], -n[1], -n[2]];
    P.t.push({ a, b, c, n, mat, cen, uv: uv || (mat.tex ? projUV(mat, A, B, Q, n) : null), r: null });
  }

  function quad(P, a, b, c, d, mat, ref) {
    tri(P, a, b, c, mat, ref);
    tri(P, a, c, d, mat, ref);
  }

  // A chamfered box (every edge bevelled) — the Toro-style building block.
  function box(P, c, size, bev, mat, deform) {
    const b = Array.isArray(bev) ? bev : [bev, bev, bev];
    const hx = size[0] / 2, hy = size[1] / 2, hz = size[2] / 2;
    const ix = hx - b[0], iy = hy - b[1], iz = hz - b[2];
    const id = {};
    const S = [-1, 1];
    const at = (k, x, y, z) => {
      const p = deform ? deform([x, y, z], hy) : [x, y, z];
      id[k] = vert(P, [p[0] + c[0], p[1] + c[1], p[2] + c[2]]);
    };
    for (const i of S) {
      for (const j of S) {
        for (const k of S) {
          at(`x${i}${j}${k}`, i * hx, j * iy, k * iz);
          at(`y${i}${j}${k}`, i * ix, j * hy, k * iz);
          at(`z${i}${j}${k}`, i * ix, j * iy, k * hz);
        }
      }
    }
    const X = (i, j, k) => id[`x${i}${j}${k}`];
    const Y = (i, j, k) => id[`y${i}${j}${k}`];
    const Z = (i, j, k) => id[`z${i}${j}${k}`];
    for (const s of S) {
      quad(P, X(s, -1, -1), X(s, 1, -1), X(s, 1, 1), X(s, -1, 1), mat, c);
      quad(P, Y(-1, s, -1), Y(1, s, -1), Y(1, s, 1), Y(-1, s, 1), mat, c);
      quad(P, Z(-1, -1, s), Z(1, -1, s), Z(1, 1, s), Z(-1, 1, s), mat, c);
    }
    for (const i of S) {
      for (const j of S) {
        quad(P, X(i, j, -1), X(i, j, 1), Y(i, j, 1), Y(i, j, -1), mat, c);
        quad(P, X(i, -1, j), X(i, 1, j), Z(i, 1, j), Z(i, -1, j), mat, c);
        quad(P, Y(-1, i, j), Y(1, i, j), Z(1, i, j), Z(-1, i, j), mat, c);
      }
    }
    for (const i of S) for (const j of S) for (const k of S) tri(P, X(i, j, k), Y(i, j, k), Z(i, j, k), mat, c);
  }

  const taper = (top, bottom) => (p, hy) => {
    const s = bottom + (top - bottom) * ((p[1] / hy + 1) / 2);
    return [p[0] * s, p[1], p[2] * s];
  };

  function ring(P, c, r, y, n, rot) {
    const out = [];
    for (let i = 0; i < n; i++) {
      const a = rot + (i / n) * Math.PI * 2;
      out.push(vert(P, [c[0] + Math.cos(a) * r, y, c[2] + Math.sin(a) * r]));
    }
    return out;
  }

  function prism(P, c, r, h, n, mat, rot) {
    const lo = ring(P, c, r, c[1], n, rot);
    const hi = ring(P, c, r, c[1] + h, n, rot);
    const top = vert(P, [c[0], c[1] + h, c[2]]);
    const ref = [c[0], c[1] + h / 2, c[2]];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      quad(P, lo[i], lo[j], hi[j], hi[i], mat, ref);
      tri(P, top, hi[i], hi[j], mat, ref);
    }
  }

  function cone(P, c, r, h, n, mat, rot) {
    const base = ring(P, c, r, c[1], n, rot);
    const tip = vert(P, [c[0], c[1] + h, c[2]]);
    const ref = [c[0], c[1] + h * 0.3, c[2]];
    for (let i = 0; i < n; i++) tri(P, base[i], base[(i + 1) % n], tip, mat, ref);
  }

  // Big bat ears: a thin triangular prism with a pink inner face.
  function ear(P, s) {
    const zf = -0.1, zb = 0.03;
    const A = [s * 0.54, HY + 0.22, zf], B = [s * 0.11, HY + 0.37, zf], Q = [s * 0.45, HY + 0.96, zf + 0.04];
    const a = vert(P, A), b = vert(P, B), c = vert(P, Q);
    const a2 = vert(P, [A[0], A[1], zb]), b2 = vert(P, [B[0], B[1], zb]), c2 = vert(P, [Q[0], Q[1], zb - 0.02]);
    const ref = [s * 0.36, HY + 0.52, (zf + zb) / 2];
    tri(P, a, b, c, M.ear, ref, s < 0 ? [0, 1, 1, 1, 0.5, 0] : [1, 1, 0, 1, 0.5, 0]);
    tri(P, a2, c2, b2, M.fur, ref);
    quad(P, a, c, c2, a2, M.fur, ref);
    quad(P, b, b2, c2, c, M.fur, ref);
    quad(P, a, a2, b2, b, M.fur, ref);
  }

  function flower(P, x, z, mat) {
    box(P, [x, 0.03, z], [0.02, 0.08, 0.02], 0, M.tuft);
    const c = [x, 0.09, z];
    const petals = [[0.055, 0], [0, 0.055], [-0.055, 0], [0, -0.055]].map(([dx, dz]) => vert(P, [x + dx, c[1], z + dz]));
    const up = vert(P, [x, c[1] + 0.025, z]);
    const down = vert(P, [x, c[1] - 0.02, z]);
    for (let i = 0; i < 4; i++) {
      tri(P, petals[i], petals[(i + 1) % 4], up, mat, c);
      tri(P, petals[i], petals[(i + 1) % 4], down, mat, c);
    }
  }

  function buildIsland(P) {
    const r = rng(11);
    const N = 9;
    const rad = Array.from({ length: N }, () => 0.86 + r() * 0.16);
    const loop = (y, k, jit) => rad.map((rr, i) => {
      const a = 0.35 + (i / N) * Math.PI * 2;
      return vert(P, [Math.cos(a) * rr * k, y + (r() - 0.5) * jit, Math.sin(a) * rr * k]);
    });
    const top = vert(P, [0, 0, 0]);
    const r0 = loop(-0.02, 1, 0.02);
    const r1 = loop(-0.12, 1.04, 0.03);
    const r2 = loop(-0.34, 0.9, 0.06);
    const r3 = loop(-0.58, 0.58, 0.08);
    const tip = vert(P, [0.05, -0.82, 0.04]);
    const ref = [0, -0.3, 0];
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      tri(P, top, r0[i], r0[j], M.grass, [0, -1, 0]);
      quad(P, r0[i], r0[j], r1[j], r1[i], M.grass, ref);
      quad(P, r1[i], r1[j], r2[j], r2[i], M.rock, ref);
      quad(P, r2[i], r2[j], r3[j], r3[i], M.deep, ref);
      tri(P, r3[i], r3[j], tip, M.deep, [0, -0.2, 0]);
    }
    for (const [x, z] of [[-0.62, -0.44], [0.7, -0.3], [0.5, 0.52], [-0.52, 0.56], [-0.78, 0.08], [0.2, 0.72]]) {
      cone(P, [x, -0.03, z], 0.06, 0.1 + r() * 0.06, 3, M.tuft, r() * 3);
      cone(P, [x + 0.05, -0.03, z + 0.03], 0.045, 0.08 + r() * 0.05, 3, M.tuft, r() * 3);
    }
    flower(P, 0.64, -0.55, M.petal);
    flower(P, -0.72, -0.2, M.petal2);
    box(P, [0.56, 0.01, 0.26], [0.16, 0.1, 0.13], 0.035, M.rock);
  }

  function build() {
    const island = Part('island'), body = Part('body'), head = Part('head');
    const earL = Part('earL'), earR = Part('earR'), tail = Part('tail');
    buildIsland(island);

    box(body, [0, 0.33, 0.02], [0.62, 0.54, 0.5], [0.1, 0.09, 0.1], M.sweater, taper(0.92, 1.06));
    prism(body, [0, 0.54, 0.02], 0.29, HY - 0.36 - 0.54, 8, M.rib, Math.PI / 8);
    for (const s of [-1, 1]) {
      box(body, [s * 0.16, 0.31, -0.2], [0.17, 0.3, 0.17], 0.045, M.knit);
      box(body, [s * 0.16, 0.165, -0.2], [0.19, 0.06, 0.19], 0.02, M.cuff);
      box(body, [s * 0.16, 0.09, -0.21], [0.14, 0.13, 0.14], 0.035, M.white);
      box(body, [s * 0.16, 0.035, -0.255], [0.17, 0.07, 0.2], 0.03, M.white);
      box(body, [s * 0.275, 0.15, 0.08], [0.22, 0.28, 0.36], 0.08, M.fur);
      box(body, [s * 0.33, 0.035, -0.12], [0.15, 0.07, 0.22], 0.03, M.white);
    }

    box(head, [0, HY, -0.02], [1.04, 0.8, 0.8], [0.17, 0.17, 0.17], M.face, (p, hy) => {
      const s = 1.05 - 0.1 * ((p[1] / hy + 1) / 2);
      return [p[0] * s, p[1], p[2]];
    });
    box(head, [0, HY - 0.25, -0.45], [0.44, 0.3, 0.36], 0.08, M.muzzle);
    box(head, [0, HY - 0.145, -0.635], [0.17, 0.11, 0.09], 0.035, M.nose);
    ear(earL, -1);
    ear(earR, 1);

    box(tail, [0, 0.36, 0.27], [0.12, 0.32, 0.12], 0.035, M.fur, taper(0.6, 1));
    box(tail, [0, 0.56, 0.27], [0.085, 0.12, 0.085], 0.03, M.white);

    // Random fly-in directions for the "assembling polygons" entrance.
    const r = rng(77);
    const parts = [island, body, head, earL, earR, tail];
    for (const P of parts) {
      for (const T of P.t) {
        const d = norm([T.cen[0] + (r() - 0.5), T.cen[1] - 0.6 + (r() - 0.5), T.cen[2] + (r() - 0.5) - 0.4]);
        const m = 1.2 + r() * 1.8;
        T.r = [d[0] * m, d[1] * m, d[2] * m];
      }
    }
    return parts;
  }

  const PARTS = build();

  // ---------- lighting per sky ----------
  const LIGHT = norm([-0.5, 0.72, -0.48]);
  const LIGHTS = {
    day: { key: [1.0, 0.97, 0.9], amb: [0.44, 0.48, 0.6], rim: [0.3, 0.4, 0.56] },
    sunset: { key: [1.05, 0.82, 0.72], amb: [0.42, 0.32, 0.46], rim: [0.78, 0.42, 0.52] },
    dusk: { key: [0.96, 0.86, 0.94], amb: [0.4, 0.35, 0.54], rim: [0.56, 0.42, 0.68] },
    night: { key: [0.56, 0.62, 0.96], amb: [0.24, 0.26, 0.46], rim: [0.3, 0.35, 0.8] },
  };
  // Island colours, used when psx.js (which owns the sky themes) isn't loaded.
  const RAMPS = {
    day: { a: ['#1f6a2e', '#86e690'], c: ['#3b2b3b', '#8f6f5f'] },
    sunset: { a: ['#5a2a6a', '#ff8fb0'], c: ['#2b1533', '#7a4a7a'] },
    dusk: { a: ['#4a3266', '#eaa8ba'], c: ['#24162f', '#7a5a8a'] },
    night: { a: ['#1f2463', '#8084ff'], c: ['#0d0f28', '#3a3f8f'] },
  };

  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v / 16 - 0.47) * 9);

  const pack = (r, g, b) => (0xff000000 | (Math.min(255, b) << 16) | (Math.min(255, g) << 8) | Math.min(255, r)) >>> 0;

  // Edge-function triangle fill with affine UVs (no perspective correction, on purpose).
  function raster(R, ax, ay, az, au, av, bx, by, bz, bu, bv, qx, qy, qz, qu, qv, tex, wrap, lr, lg, lb, solid) {
    const W = R.w, H = R.h;
    const area = (bx - ax) * (qy - ay) - (qx - ax) * (by - ay);
    if (area === 0) return;
    const minX = Math.max(0, Math.min(ax, bx, qx)), maxX = Math.min(W - 1, Math.max(ax, bx, qx));
    const minY = Math.max(0, Math.min(ay, by, qy)), maxY = Math.min(H - 1, Math.max(ay, by, qy));
    if (minX > maxX || minY > maxY) return;
    const inv = 1 / area;
    const e0x = -(qy - by) * inv, e0y = (qx - bx) * inv;
    const e1x = -(ay - qy) * inv, e1y = (ax - qx) * inv;
    const e2x = -(by - ay) * inv, e2y = (bx - ax) * inv;
    const px = minX + 0.5, py = minY + 0.5;
    let r0 = ((qx - bx) * (py - by) - (qy - by) * (px - bx)) * inv;
    let r1 = ((ax - qx) * (py - qy) - (ay - qy) * (px - qx)) * inv;
    let r2 = ((bx - ax) * (py - ay) - (by - ay) * (px - ax)) * inv;
    const color = R.color, depth = R.depth;
    const tw = tex ? tex.w : 0, th = tex ? tex.h : 0, td = tex ? tex.d : null;
    for (let y = minY; y <= maxY; y++) {
      let w0 = r0, w1 = r1, w2 = r2;
      let i = y * W + minX;
      for (let x = minX; x <= maxX; x++, i++) {
        if (w0 >= 0 && w1 >= 0 && w2 >= 0) {
          const z = w0 * az + w1 * bz + w2 * qz;
          if (z < depth[i]) {
            depth[i] = z;
            if (td) {
              let tx = Math.floor((w0 * au + w1 * bu + w2 * qu) * tw);
              let ty = Math.floor((w0 * av + w1 * bv + w2 * qv) * th);
              if (wrap) {
                tx = ((tx % tw) + tw) % tw;
                ty = ((ty % th) + th) % th;
              } else {
                tx = tx < 0 ? 0 : tx >= tw ? tw - 1 : tx;
                ty = ty < 0 ? 0 : ty >= th ? th - 1 : ty;
              }
              const o = (ty * tw + tx) * 3;
              color[i] = pack((td[o] * lr) | 0, (td[o + 1] * lg) | 0, (td[o + 2] * lb) | 0);
            } else {
              color[i] = solid;
            }
          }
        }
        w0 += e0x;
        w1 += e1x;
        w2 += e2x;
      }
      r0 += e0y;
      r1 += e1y;
      r2 += e2y;
    }
  }

  // ---------- the puppy ----------
  class Pup {
    constructor(canvas, opts = {}) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.cam = { pitch: 0.2, y: 2.1, d: 7.4, f: 1, cx: 0, cy: 0 };
      this.spin = 0;
      this.st = {
        t: 0, yaw: 0, pitch: 0, roll: 0, ptrYaw: 0, ptrPitch: 0, pointerAt: -99,
        glance: [0, 0], glanceAt: 1.5, hover: false, tiltDir: 1, tiltAt: 6, tiltUntil: 0,
        blinkAt: 2.2, blinkUntil: 0, twitchAt: 3.5, twitchStart: -9, twitchSide: 1,
        jumpAt: -9, wagUntil: 0, happyUntil: 0, awakeUntil: -1, bornAt: opts.born === undefined ? 0.35 : opts.born,
      };
      const p = this.cam.pitch, c = Math.cos(p), s = Math.sin(p);
      this.V = mul([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0], [1, 0, 0, 0, 0, 1, 0, -this.cam.y, 0, 0, 1, this.cam.d]);
      this.setTheme(opts.theme || 'dusk');
      this.resize(opts.width || canvas.width, opts.height || canvas.height);
    }

    setTheme(name) {
      this.theme = LIGHTS[name] ? name : 'dusk';
      this.light = LIGHTS[this.theme];
      const psx = window.PSX && window.PSX.THEMES[this.theme];
      const src = (psx && psx.mini) || RAMPS[this.theme];
      this.ramps = { a: src.a.map(hex), c: src.c.map(hex) };
    }

    resize(w, h) {
      this.W = Math.max(24, w | 0);
      this.H = Math.max(30, h | 0);
      this.canvas.width = this.W;
      this.canvas.height = this.H;
      this.buf = { w: this.W, h: this.H, color: new Uint32Array(this.W * this.H), depth: new Float32Array(this.W * this.H) };
      this.img = this.ctx.createImageData(this.W, this.H);
      this.out = new Uint32Array(this.img.data.buffer);
      this.fit();
    }

    // Frame the rest pose, leaving headroom for jumps and ear flops.
    fit() {
      const P = this.pose(true);
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const part of PARTS) {
        const m = mul(this.V, P[part.name]);
        for (const p of part.v) {
          const x = m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[3];
          const y = m[4] * p[0] + m[5] * p[1] + m[6] * p[2] + m[7];
          const z = m[8] * p[0] + m[9] * p[1] + m[10] * p[2] + m[11];
          minX = Math.min(minX, x / z);
          maxX = Math.max(maxX, x / z);
          minY = Math.min(minY, -y / z);
          maxY = Math.max(maxY, -y / z);
        }
      }
      const top = 0.14, bottom = 0.04, side = 0.05;
      const f = Math.min((this.W * (1 - side * 2)) / (maxX - minX), (this.H * (1 - top - bottom)) / (maxY - minY));
      this.cam.f = f;
      this.cam.cx = this.W / 2 - (f * (minX + maxX)) / 2;
      this.cam.cy = this.H * (1 - bottom) - f * maxY;
    }

    asleep() {
      return this.theme === 'night' && this.st.t > this.st.awakeUntil;
    }

    hover(on) {
      this.st.hover = on;
      if (on) this.st.tiltDir = Math.random() < 0.5 ? -1 : 1;
    }

    look(px, py, rect, vw, vh) {
      const st = this.st;
      const hx = rect.left + rect.width * 0.5, hy = rect.top + rect.height * 0.36;
      st.ptrYaw = clamp((-(px - hx) / (vw * 0.5)) * 0.95, -0.85, 0.85);
      st.ptrPitch = clamp((-(py - hy) / (vh * 0.5)) * 0.55, -0.32, 0.42);
      st.pointerAt = st.t;
    }

    pet() {
      const st = this.st, t = st.t;
      if (t - st.jumpAt > 0.45) st.jumpAt = t;
      st.wagUntil = t + 2.4;
      if (this.asleep()) {
        st.awakeUntil = t + 9;
        return 'startled';
      }
      st.happyUntil = t + 1.3;
      return 'happy';
    }

    update(dt) {
      const st = this.st;
      st.t += dt;
      const t = st.t;
      const asleep = this.asleep();
      let yawT = 0, pitchT = 0, rollT = 0;
      if (asleep) {
        pitchT = -0.34;
        rollT = 0.16;
      } else if (t - st.pointerAt < 3.5) {
        yawT = st.ptrYaw;
        pitchT = st.ptrPitch;
      } else {
        if (t > st.glanceAt) {
          st.glance = Math.random() < 0.35 ? [0, 0] : [(Math.random() - 0.5) * 0.8, (Math.random() - 0.4) * 0.3];
          st.glanceAt = t + 1.8 + Math.random() * 2.6;
        }
        [yawT, pitchT] = st.glance;
      }
      if (!asleep && (st.hover || t < st.tiltUntil)) rollT = st.tiltDir * (st.hover ? 0.22 : 0.17);
      const k = Math.min(1, dt * 6);
      st.yaw += (yawT - st.yaw) * k;
      st.pitch += (pitchT - st.pitch) * k;
      st.roll += (rollT - st.roll) * Math.min(1, dt * 4);

      if (!asleep && t > st.blinkAt) {
        st.blinkUntil = t + 0.12;
        st.blinkAt = t + (Math.random() < 0.2 ? 0.3 : 2 + Math.random() * 3.6);
      }
      if (t > st.twitchAt) {
        st.twitchSide = Math.random() < 0.5 ? -1 : 1;
        st.twitchStart = t;
        st.twitchAt = t + 3 + Math.random() * 5;
      }
      if (!asleep && t > st.tiltAt) {
        st.tiltDir = Math.random() < 0.5 ? -1 : 1;
        st.tiltUntil = t + 1.4;
        st.tiltAt = t + 7 + Math.random() * 6;
      }
    }

    pose(rest) {
      const st = this.st;
      const t = rest ? 0 : st.t;
      const asleep = !rest && this.asleep();
      const e = rest ? 0 : (1 - clamp((t - st.bornAt) / 1.3, 0, 1)) ** 3;
      const bob = rest ? 0 : Math.sin(t * (asleep ? 0.8 : 1.3)) * (asleep ? 0.03 : 0.045);
      const sway = rest ? 0 : Math.sin(t * 0.37) * 0.07;
      const root = xf(O3, 0, this.spin + sway + e * 1.6, 0, I3, [0, bob - e * 0.6, 0]);

      const j = rest ? -1 : (t - st.jumpAt) / 0.55;
      let jumpY = 0, sq = 0;
      if (j >= 0 && j <= 1) {
        jumpY = 4 * j * (1 - j) * 0.3;
        sq = pulse(j, 0.14) * 0.12 - (j > 0.14 && j < 0.86 ? 0.05 : 0) + pulse(j - 0.86, 0.14) * 0.14;
      }
      const breath = rest ? 0 : asleep ? Math.sin(t * 1.2) * 0.024 : Math.sin(t * 2.2) * 0.012;
      const sy = (1 - sq) * (1 + breath), sxz = 1 + sq * 0.5;
      const yaw = rest ? 0 : st.yaw;
      const body = mul(root, xf(O3, 0, yaw * 0.3, 0, [sxz, sy, sxz], [0, jumpY, 0]));
      const head = mul(body, xf(NECK, rest ? 0 : st.pitch, yaw * 0.7, rest ? 0 : st.roll, I3, O3));

      const spread = rest ? 0.1 : asleep ? 0.38 : st.hover ? 0.02 : 0.1 + Math.sin(t * 0.9) * 0.03;
      const flop = jumpY * 1.2 - sq * 0.8;
      const tw = rest ? 0 : pulse(t - st.twitchStart, 0.32) * 0.4;
      const twL = st.twitchSide < 0 ? tw : 0, twR = st.twitchSide > 0 ? tw : 0;
      const earL = mul(head, xf(EAR_PIVOT[0], twL * 0.6, 0, spread + flop + twL, I3, O3));
      const earR = mul(head, xf(EAR_PIVOT[1], twR * 0.6, 0, -(spread + flop + twR), I3, O3));

      const happy = !rest && (st.hover || t < st.wagUntil);
      const wag = rest ? 0 : asleep ? 0.35 : Math.sin(t * (happy ? 19 : 7)) * (happy ? 0.85 : 0.3);
      const tail = mul(body, xf(TAIL_PIVOT, asleep ? 1.25 : 0.55, 0, wag, I3, O3));
      return { island: root, body, head, earL, earR, tail, e };
    }

    expression() {
      const st = this.st;
      if (this.asleep()) return ['shut', 'calm'];
      if (st.t < st.happyUntil) return ['happy', 'happy'];
      if (st.t < st.blinkUntil) return ['shut', 'calm'];
      return ['open', 'calm'];
    }

    // Canvas-relative position (0–1) of a point on a part, for the speech bubble etc.
    anchor(p, partName) {
      const m = mul(this.V, this.pose(false)[partName]);
      const x = m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[3];
      const y = m[4] * p[0] + m[5] * p[1] + m[6] * p[2] + m[7];
      const z = m[8] * p[0] + m[9] * p[1] + m[10] * p[2] + m[11];
      return [(this.cam.cx + (x / z) * this.cam.f) / this.W, (this.cam.cy - (y / z) * this.cam.f) / this.H];
    }

    draw() {
      const R = this.buf;
      R.color.fill(0);
      R.depth.fill(Infinity);
      const P = this.pose(false);
      const [eyes, mouth] = this.expression();
      M.face.tex = FACES[eyes];
      M.muzzle.tex = MUZZLES[mouth];
      const { f, cx, cy } = this.cam;
      const lit = this.light, ramps = this.ramps, e = P.e;

      for (const part of PARTS) {
        const m = mul(this.V, P[part.name]);
        const n = part.v.length;
        if (!part.X || part.X.length !== n * 3) {
          part.X = new Float32Array(n * 3);
          part.S = new Int32Array(n * 2);
        }
        const X = part.X, S = part.S;
        for (let i = 0; i < n; i++) {
          const p = part.v[i];
          const x = m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[3];
          const y = m[4] * p[0] + m[5] * p[1] + m[6] * p[2] + m[7];
          const z = m[8] * p[0] + m[9] * p[1] + m[10] * p[2] + m[11];
          X[i * 3] = x;
          X[i * 3 + 1] = y;
          X[i * 3 + 2] = z;
          // Whole-pixel vertices: the PS1 "wobble".
          S[i * 2] = Math.round(cx + (x / z) * f);
          S[i * 2 + 1] = Math.round(cy - (y / z) * f);
        }

        for (const T of part.t) {
          let nx = m[0] * T.n[0] + m[1] * T.n[1] + m[2] * T.n[2];
          let ny = m[4] * T.n[0] + m[5] * T.n[1] + m[6] * T.n[2];
          let nz = m[8] * T.n[0] + m[9] * T.n[1] + m[10] * T.n[2];
          const nl = Math.hypot(nx, ny, nz) || 1;
          nx /= nl;
          ny /= nl;
          nz /= nl;
          const a = T.a, b = T.b, c = T.c;
          if (nx * X[a * 3] + ny * X[a * 3 + 1] + nz * X[a * 3 + 2] >= 0) continue;

          const key = Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]);
          const facing = nz < 0 ? -nz : 0;
          const rim = (1 - facing) * (1 - facing);
          const mat = T.mat;
          let tex = null, lr = 1, lg = 1, lb = 1, solid = 0;
          if (mat.ramp) {
            const s = clamp((0.14 + 0.86 * key + 0.12 * ny + 0.16 * rim) * mat.k, 0, 1);
            const [lo, hi] = ramps[mat.ramp];
            solid = pack((lo[0] + (hi[0] - lo[0]) * s) | 0, (lo[1] + (hi[1] - lo[1]) * s) | 0, (lo[2] + (hi[2] - lo[2]) * s) | 0);
          } else {
            const hemi = 0.78 + 0.22 * ny;
            lr = lit.amb[0] * hemi + lit.key[0] * key + lit.rim[0] * rim * 0.7;
            lg = lit.amb[1] * hemi + lit.key[1] * key + lit.rim[1] * rim * 0.7;
            lb = lit.amb[2] * hemi + lit.key[2] * key + lit.rim[2] * rim * 0.7;
            if (mat.tex && T.uv) tex = mat.tex;
            else solid = pack((mat.c[0] * lr) | 0, (mat.c[1] * lg) | 0, (mat.c[2] * lb) | 0);
          }

          const uv = T.uv || O6;
          let ax, ay, az, bx, by, bz, qx, qy, qz;
          if (e > 0.002) {
            const ox = T.r[0] * e, oy = T.r[1] * e, oz = T.r[2] * e;
            az = X[a * 3 + 2] + oz;
            bz = X[b * 3 + 2] + oz;
            qz = X[c * 3 + 2] + oz;
            ax = Math.round(cx + ((X[a * 3] + ox) / az) * f);
            ay = Math.round(cy - ((X[a * 3 + 1] + oy) / az) * f);
            bx = Math.round(cx + ((X[b * 3] + ox) / bz) * f);
            by = Math.round(cy - ((X[b * 3 + 1] + oy) / bz) * f);
            qx = Math.round(cx + ((X[c * 3] + ox) / qz) * f);
            qy = Math.round(cy - ((X[c * 3 + 1] + oy) / qz) * f);
          } else {
            ax = S[a * 2];
            ay = S[a * 2 + 1];
            az = X[a * 3 + 2];
            bx = S[b * 2];
            by = S[b * 2 + 1];
            bz = X[b * 3 + 2];
            qx = S[c * 2];
            qy = S[c * 2 + 1];
            qz = X[c * 3 + 2];
          }
          raster(R, ax, ay, az, uv[0], uv[1], bx, by, bz, uv[2], uv[3], qx, qy, qz, uv[4], uv[5], tex, !!mat.wrap, lr, lg, lb, solid);
        }
      }
      this.present();
    }

    // Ordered dither down to 15-bit colour, like the PS1's frame buffer.
    present() {
      const src = this.buf.color, out = this.out, W = this.W, H = this.H;
      for (let y = 0, i = 0; y < H; y++) {
        const row = (y & 3) << 2;
        for (let x = 0; x < W; x++, i++) {
          const c = src[i];
          if (c === 0) {
            out[i] = 0;
            continue;
          }
          const d = BAYER[row | (x & 3)];
          let r = (c & 255) + d, g = ((c >>> 8) & 255) + d, b = ((c >>> 16) & 255) + d;
          r = r < 0 ? 0 : r > 255 ? 255 : r | 0;
          g = g < 0 ? 0 : g > 255 ? 255 : g | 0;
          b = b < 0 ? 0 : b > 255 ? 255 : b | 0;
          r = (r >> 3) << 3;
          g = (g >> 3) << 3;
          b = (b >> 3) << 3;
          out[i] = (0xff000000 | ((b | (b >> 5)) << 16) | ((g | (g >> 5)) << 8) | (r | (r >> 5))) >>> 0;
        }
      }
      this.ctx.putImageData(this.img, 0, 0);
    }
  }

  const O6 = [0, 0, 0, 0, 0, 0];

  window.LowxpMascot = { Pup, BUBBLE_AT, SNORE_AT };

  // ---------- page wiring ----------
  function mount() {
    const el = document.getElementById('mascot');
    if (!el) return;
    const canvas = el.querySelector('canvas');
    const bubble = el.querySelector('.mascot__bubble');
    const root = document.documentElement;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const pup = new Pup(canvas, { theme: root.dataset.theme, born: motion.matches ? -9 : 0.35 });
    const LINES = ['wan!', 'wan wan!', '\u30ef\u30f3!', 'hi!', '\u2665', '*wag wag*', 'hello!'];
    const WAKE = ['!?', 'huh?', '\u2026wan?'];
    let rect = el.getBoundingClientRect();
    let visible = true, raf = 0, last = 0, acc = 0, sayTimer = 0, lastLine = '', nextSnore = 0;

    const pick = (list) => {
      let s;
      do s = list[(Math.random() * list.length) | 0]; while (s === lastLine && list.length > 1);
      lastLine = s;
      return s;
    };

    function size() {
      rect = el.getBoundingClientRect();
      if (!rect.width) return;
      const scale = Math.max(2, Math.round(rect.width / 150));
      pup.resize(Math.round(rect.width / scale), Math.round(rect.height / scale));
      if (motion.matches) pup.draw();
    }

    function place(node, at) {
      const [fx, fy] = pup.anchor(at, 'head');
      node.style.left = `${(fx * 100).toFixed(1)}%`;
      node.style.top = `${(fy * 100).toFixed(1)}%`;
    }

    function say(text) {
      bubble.textContent = text;
      place(bubble, BUBBLE_AT);
      bubble.classList.remove('is-on');
      void bubble.offsetWidth;
      bubble.classList.add('is-on');
      clearTimeout(sayTimer);
      sayTimer = setTimeout(() => bubble.classList.remove('is-on'), 1700);
    }

    function snore() {
      const z = document.createElement('span');
      z.className = 'mascot__z';
      z.setAttribute('aria-hidden', 'true');
      z.textContent = Math.random() < 0.5 ? 'z' : 'Z';
      place(z, SNORE_AT);
      z.addEventListener('animationend', () => z.remove());
      el.appendChild(z);
    }

    function frame(now) {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.1, (now - last) / 1000 || 0);
      last = now;
      acc += dt;
      if (acc < 1 / 30 || !visible) return;
      const step = acc;
      acc = 0;
      pup.update(step);
      if (pup.asleep() && pup.st.t > nextSnore) {
        snore();
        nextSnore = pup.st.t + 1.7;
      }
      pup.draw();
    }

    function start() {
      cancelAnimationFrame(raf);
      if (motion.matches) {
        pup.st.bornAt = -9;
        pup.draw();
        return;
      }
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }

    el.addEventListener('click', (e) => {
      const mood = pup.pet();
      say(pick(mood === 'startled' ? WAKE : LINES));
      const x = e.clientX || rect.left + rect.width / 2;
      const y = e.clientY || rect.top + rect.height * 0.3;
      window.dispatchEvent(new CustomEvent('lowxp:pet', { detail: { x, y } }));
      if (motion.matches) {
        pup.draw();
        setTimeout(() => {
          pup.st.t += 1.5;
          pup.draw();
        }, 1500);
      }
    });
    el.addEventListener('pointerenter', () => pup.hover(true));
    el.addEventListener('pointerleave', () => pup.hover(false));
    const follow = (e) => pup.look(e.clientX, e.clientY, rect, window.innerWidth, window.innerHeight);
    window.addEventListener('pointermove', follow, { passive: true });
    window.addEventListener('pointerdown', follow, { passive: true });
    window.addEventListener('scroll', () => { rect = el.getBoundingClientRect(); }, { passive: true });
    window.addEventListener('resize', size);
    window.addEventListener('lowxp:theme', (e) => {
      pup.setTheme(e.detail.name);
      if (motion.matches) pup.draw();
    });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([en]) => { visible = en.isIntersecting; }).observe(el);
    }
    if (motion.addEventListener) motion.addEventListener('change', start);

    size();
    start();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
