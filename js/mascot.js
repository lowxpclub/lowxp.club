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
    fur: hex('#33303f'),
    white: hex('#f2ece5'),
    tan: hex('#b9814f'),
    earIn: hex('#c99a78'),
    nose: hex('#17141b'),
    eye: hex('#0e0b12'),
    iris: hex('#8a5634'),
    lid: hex('#b9abc2'),
    shine: hex('#ffffff'),
    tongue: hex('#ee7b8c'),
    mouth: hex('#2a2430'),
    sweater: hex('#25a5bd'),
    knit: hex('#1c8aa1'),
    rib: hex('#15738a'),
    bloom: hex('#f2909d'),
    gold: hex('#f6d35a'),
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

  function stamp(t, x, y, rows, pal) {
    rows.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) if (pal[row[i]]) put(t, x + i, y + j, pal[row[i]]);
    });
  }

  function knitInto(t) {
    for (let y = 0; y < t.h; y++) for (let x = 0; x < t.w; x++) if ((x + (y >> 1)) & 1) put(t, x, y, C.knit);
    return t;
  }

  // Teal knit with a few embroidered flowers and a ribbed hem.
  function sweaterTex() {
    const t = knitInto(tex(24, 20, C.sweater));
    const flower = ['.p.', 'pyp', '.p.'];
    const pal = { p: C.bloom, y: C.gold };
    stamp(t, 3, 8, flower, pal);
    stamp(t, 15, 5, flower, pal);
    stamp(t, 9, 12, flower, pal);
    stamp(t, 19, 11, flower, pal);
    for (let y = 17; y < 20; y++) for (let x = 0; x < 24; x++) put(t, x, y, x & 1 ? C.rib : C.knit);
    return t;
  }

  function ribTex() {
    const t = tex(8, 4, C.sweater);
    for (let y = 0; y < 4; y++) for (let x = 1; x < 8; x += 2) put(t, x, y, C.rib);
    return t;
  }

  // ---------- proportions (a sitting pup, face looks down -z) ----------
  const NECK = [0, 0.64, -0.03];
  const EAR_PIVOT = [[-0.165, 1.02, 0.02], [0.165, 1.02, 0.02]];
  const TAIL_PIVOT = [0.12, 0.06, 0.38];
  const BUBBLE_AT = [-0.45, 1.05, -0.25];
  const SNORE_AT = [0.42, 1.12, -0.1];

  // Materials: flat albedo (c), textured (tex + projection), or a theme ramp.
  const M = {
    fur: { c: C.fur },
    white: { c: C.white },
    tan: { c: C.tan },
    nose: { c: C.nose },
    eye: { c: C.eye, emit: true },
    iris: { c: C.iris, emit: true },
    lid: { c: C.lid, emit: true },
    shine: { c: C.shine, emit: true },
    mouth: { c: C.mouth, emit: true },
    tongue: { c: C.tongue, emit: true },
    earIn: { c: C.earIn },
    cuff: { c: C.rib },
    petal: { c: C.petal },
    petal2: { c: C.petal2 },
    sweater: { c: C.sweater, tex: sweaterTex(), proj: 'box', b: [-0.32, 0.32, 0.0, 0.56, -0.32, 0.38] },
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

  // `mat` may be a function (centroid, normal) -> material, for per-face markings.
  // `tag` marks expression-only triangles (eyes, mouth) that are drawn conditionally.
  function tri(P, a, b, c, mat, ref, uv, tag) {
    const A = P.v[a], B = P.v[b], Q = P.v[c];
    let n = cross(sub(B, A), sub(Q, A));
    const len = Math.hypot(n[0], n[1], n[2]);
    if (len < 1e-10) return;
    n = [n[0] / len, n[1] / len, n[2] / len];
    const cen = [(A[0] + B[0] + Q[0]) / 3, (A[1] + B[1] + Q[1]) / 3, (A[2] + B[2] + Q[2]) / 3];
    if (ref && dot(n, sub(cen, ref)) < 0) n = [-n[0], -n[1], -n[2]];
    const m = typeof mat === 'function' ? mat(cen, n) : mat;
    P.t.push({ a, b, c, n, mat: m, cen, tag: tag || null, uv: uv || (m.tex ? projUV(m, A, B, Q, n) : null), r: null });
  }

  function quad(P, a, b, c, d, mat, ref, tag) {
    tri(P, a, b, c, mat, ref, null, tag);
    tri(P, a, c, d, mat, ref, null, tag);
  }

  // A chamfered box (every edge bevelled).
  function box(P, c, size, bev, mat) {
    const b = Array.isArray(bev) ? bev : [bev, bev, bev];
    const hx = size[0] / 2, hy = size[1] / 2, hz = size[2] / 2;
    const ix = hx - b[0], iy = hy - b[1], iz = hz - b[2];
    const id = {};
    const S = [-1, 1];
    const at = (k, x, y, z) => { id[k] = vert(P, [x + c[0], y + c[1], z + c[2]]); };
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

  // A faceted tube along a path of {p, ru, rv} rings (elliptical, 8 sides by default).
  function tube(P, path, N, mat, caps) {
    const rings = path.map((s, k) => {
      const a = path[Math.max(0, k - 1)].p, b = path[Math.min(path.length - 1, k + 1)].p;
      const t = norm(sub(b, a));
      let u = cross(t, [0, 1, 0]);
      if (Math.hypot(u[0], u[1], u[2]) < 1e-4) u = [1, 0, 0];
      u = norm(u);
      const v = cross(t, u);
      const ids = [];
      for (let i = 0; i < N; i++) {
        const ang = ((i + 0.5) / N) * Math.PI * 2;
        const cu = Math.cos(ang) * s.ru, cv = Math.sin(ang) * s.rv;
        ids.push(vert(P, [s.p[0] + u[0] * cu + v[0] * cv, s.p[1] + u[1] * cu + v[1] * cv, s.p[2] + u[2] * cu + v[2] * cv]));
      }
      return { ids, p: s.p };
    });
    for (let k = 0; k < rings.length - 1; k++) {
      const r0 = rings[k], r1 = rings[k + 1];
      const ref = [(r0.p[0] + r1.p[0]) / 2, (r0.p[1] + r1.p[1]) / 2, (r0.p[2] + r1.p[2]) / 2];
      for (let i = 0; i < N; i++) {
        const j = (i + 1) % N;
        quad(P, r0.ids[i], r0.ids[j], r1.ids[j], r1.ids[i], mat, ref);
      }
    }
    const cap = (r, other) => {
      const c = vert(P, r.p);
      for (let i = 0; i < N; i++) tri(P, c, r.ids[i], r.ids[(i + 1) % N], mat, other.p);
    };
    if (caps && caps[0]) cap(rings[0], rings[1]);
    if (caps && caps[1]) cap(rings[rings.length - 1], rings[rings.length - 2]);
  }

  function ring(P, c, r, y, n, rot) {
    const out = [];
    for (let i = 0; i < n; i++) {
      const a = rot + (i / n) * Math.PI * 2;
      out.push(vert(P, [c[0] + Math.cos(a) * r, y, c[2] + Math.sin(a) * r]));
    }
    return out;
  }

  function cone(P, c, r, h, n, mat, rot) {
    const base = ring(P, c, r, c[1], n, rot);
    const tip = vert(P, [c[0], c[1] + h, c[2]]);
    const ref = [c[0], c[1] + h * 0.3, c[2]];
    for (let i = 0; i < n; i++) tri(P, base[i], base[(i + 1) % n], tip, mat, ref);
  }

  // Big upright ears with rounded tips, turned a little outward; tan inside.
  // Outline in [outward, up] offsets from the ear base (EAR_PIVOT).
  const EAR = [[-0.085, -0.03], [0.1, -0.07], [0.165, 0.11], [0.155, 0.24], [0.105, 0.31], [0.045, 0.305], [-0.045, 0.15]];

  function earGeo(P, s) {
    const pv = EAR_PIVOT[s < 0 ? 0 : 1];
    const m = xf(pv, 0, -s * 0.35, -s * 0.2, I3, O3);
    const place = (dx, dy, dz) => {
      const p = [pv[0] + s * dx, pv[1] + dy, pv[2] + dz];
      return [
        m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[3],
        m[4] * p[0] + m[5] * p[1] + m[6] * p[2] + m[7],
        m[8] * p[0] + m[9] * p[1] + m[10] * p[2] + m[11],
      ];
    };
    const at = (dx, dy, dz) => vert(P, place(dx, dy, dz));
    const cx = 0.04, cy = 0.12, zf = -0.018, zb = 0.018;
    const ref = place(cx, cy, 0);
    const front = EAR.map(([x, y]) => at(x, y, zf));
    const back = EAR.map(([x, y]) => at(x, y, zb));
    const inner = EAR.map(([x, y]) => at(cx + (x - cx) * 0.62, cy + (y - cy) * 0.62, zf - 0.006));
    const mid = at(cx, cy, zf), midIn = at(cx, cy, zf - 0.006), mid2 = at(cx, cy, zb);
    for (let i = 0; i < EAR.length; i++) {
      const j = (i + 1) % EAR.length;
      tri(P, mid, front[i], front[j], M.fur, ref);
      tri(P, midIn, inner[i], inner[j], M.earIn, ref);
      tri(P, mid2, back[i], back[j], M.fur, ref);
      quad(P, front[i], front[j], back[j], back[i], M.fur, ref);
    }
  }

  // A loft of rings lying in constant-z planes, so a stepped profile (brow → muzzle)
  // stays crisp instead of twisting. Ring: { z, y, ru, rv, tp: top width, fl: bottom width }.
  // N divisible by 4 gives a flat top and flat sides.
  function loftZ(P, rings, N, mat) {
    const ids = rings.map((r) => {
      const out = [];
      for (let i = 0; i < N; i++) {
        const a = ((i + 0.5) / N) * Math.PI * 2;
        const sy = Math.sin(a);
        out.push(vert(P, [Math.cos(a) * r.ru * (sy > 0 ? r.tp || 1 : r.fl || 1), r.y + sy * r.rv, r.z]));
      }
      return out;
    });
    for (let k = 0; k < rings.length - 1; k++) {
      const A = rings[k], B = rings[k + 1];
      const ref = [0, (A.y + B.y) / 2, (A.z + B.z) / 2];
      for (let i = 0; i < N; i++) {
        const j = (i + 1) % N;
        quad(P, ids[k][i], ids[k][j], ids[k + 1][j], ids[k + 1][i], mat, ref);
      }
    }
    for (const k of [0, rings.length - 1]) {
      const r = rings[k];
      const c = vert(P, [0, r.y, r.z]);
      const ref = [0, r.y, r.z + (k === 0 ? -0.05 : 0.05)];
      for (let i = 0; i < N; i++) tri(P, c, ids[k][i], ids[k][(i + 1) % N], mat, ref);
    }
  }

  // Front-most surface point of triangles [from, to) at (x, y), seen from the camera side.
  function rayZ(P, x, y, from, to) {
    let best = null;
    for (let k = from; k < to; k++) {
      const T = P.t[k];
      const A = P.v[T.a], B = P.v[T.b], Q = P.v[T.c];
      const d = (B[1] - Q[1]) * (A[0] - Q[0]) + (Q[0] - B[0]) * (A[1] - Q[1]);
      if (Math.abs(d) < 1e-12) continue;
      const w0 = ((B[1] - Q[1]) * (x - Q[0]) + (Q[0] - B[0]) * (y - Q[1])) / d;
      const w1 = ((Q[1] - A[1]) * (x - Q[0]) + (A[0] - Q[0]) * (y - Q[1])) / d;
      const w2 = 1 - w0 - w1;
      if (w0 < 0 || w1 < 0 || w2 < 0) continue;
      const z = w0 * A[2] + w1 * B[2] + w2 * Q[2];
      if (!best || z < best.z) best = { z, n: T.n };
    }
    return best;
  }

  // A flat convex shape stuck onto a surface (eyes, brows, mouth). pts are [right, up] offsets.
  function decal(P, c, n, pts, lift, mat, tag) {
    const u = norm(cross(n, [0, 1, 0]));
    const v = cross(u, n);
    const o = [c[0] + n[0] * lift, c[1] + n[1] * lift, c[2] + n[2] * lift];
    const ids = pts.map(([a, b]) => vert(P, [o[0] + u[0] * a + v[0] * b, o[1] + u[1] * a + v[1] * b, o[2] + u[2] * a + v[2] * b]));
    const ref = [c[0] - n[0], c[1] - n[1], c[2] - n[2]];
    for (let i = 1; i < ids.length - 1; i++) tri(P, ids[0], ids[i], ids[i + 1], mat, ref, null, tag);
  }

  const circle = (r, n = 8, ox = 0, oy = 0, sx = 1, sy = 1) => Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return [ox + Math.cos(a) * r * sx, oy + Math.sin(a) * r * sy];
  });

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
    const S = 0.8, OZ = 0.1; // island radius and where it sits under the pup
    const rad = Array.from({ length: N }, () => (0.86 + r() * 0.16) * S);
    const loop = (y, k, jit) => rad.map((rr, i) => {
      const a = 0.35 + (i / N) * Math.PI * 2;
      return vert(P, [Math.cos(a) * rr * k, y + (r() - 0.5) * jit, Math.sin(a) * rr * k + OZ]);
    });
    const top = vert(P, [0, 0, OZ]);
    const r0 = loop(-0.02, 1, 0.02);
    const r1 = loop(-0.12, 1.04, 0.03);
    const r2 = loop(-0.34, 0.9, 0.06);
    const r3 = loop(-0.58, 0.58, 0.08);
    const tip = vert(P, [0.04, -0.74, 0.04 + OZ]);
    const ref = [0, -0.3, 0];
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      tri(P, top, r0[i], r0[j], M.grass, [0, -1, 0]);
      quad(P, r0[i], r0[j], r1[j], r1[i], M.grass, ref);
      quad(P, r1[i], r1[j], r2[j], r2[i], M.rock, ref);
      quad(P, r2[i], r2[j], r3[j], r3[i], M.deep, ref);
      tri(P, r3[i], r3[j], tip, M.deep, [0, -0.2, 0]);
    }
    for (const [x, z] of [[-0.55, -0.4], [0.62, -0.28], [0.52, 0.55], [-0.45, 0.58], [-0.66, 0.1], [0.12, 0.74]]) {
      cone(P, [x, -0.03, z * S + OZ], 0.06, 0.1 + r() * 0.06, 3, M.tuft, r() * 3);
      cone(P, [x + 0.05, -0.03, z * S + OZ + 0.03], 0.045, 0.08 + r() * 0.05, 3, M.tuft, r() * 3);
    }
    flower(P, 0.56, -0.42 * S + OZ, M.petal);
    flower(P, -0.6, -0.16 * S + OZ, M.petal2);
    box(P, [0.5, 0.01, -0.1 * S + OZ], [0.15, 0.1, 0.12], 0.035, M.rock);
  }

  // Black head: white blaze, muzzle and chin, small tan cheeks (picked per face).
  const markHead = (cen, n) => {
    const x = Math.abs(cen[0]), y = cen[1], z = cen[2];
    if (z < -0.175) return M.white;
    if (n[1] < -0.6) return M.white;
    if (x < (z < -0.12 ? 0.07 : 0.045) && n[1] > -0.3 && z < 0.11) return M.white;
    if (z < -0.04 && y < 0.8 && x > 0.12) return M.tan;
    return M.fur;
  };
  const markNeck = (cen, n) => (n[2] < -0.25 ? M.white : M.fur);
  const markTail = (cen) => (cen[1] > 0.36 ? M.white : M.fur);

  function build() {
    const island = Part('island'), body = Part('body'), head = Part('head');
    const earL = Part('earL'), earR = Part('earR'), tail = Part('tail');
    buildIsland(island);

    const rg = (y, z, ru, rv) => ({ p: [0, y, z], ru, rv });
    tube(body, [rg(0.0, 0.1, 0.27, 0.28), rg(0.12, 0.09, 0.3, 0.3), rg(0.28, 0.02, 0.27, 0.26), rg(0.43, -0.04, 0.21, 0.21), rg(0.51, -0.05, 0.16, 0.17)], 8, M.sweater, [true, false]);
    tube(body, [rg(0.49, -0.05, 0.168, 0.178), rg(0.57, -0.04, 0.15, 0.16)], 8, M.rib, null);
    tube(body, [rg(0.55, -0.04, 0.13, 0.14), rg(0.65, -0.035, 0.125, 0.135)], 8, markNeck, null);

    // Short front legs tucked into the chest: sleeve, a thin cuff, small white paws.
    // Hind legs are small rounded haunches with white feet poking out front.
    for (const s of [-1, 1]) {
      const x = s * 0.105, z = -0.17;
      box(body, [x, 0.25, z], [0.13, 0.16, 0.13], 0.04, M.knit);
      box(body, [x, 0.165, z], [0.14, 0.035, 0.14], 0.012, M.cuff);
      box(body, [x, 0.08, z], [0.105, 0.13, 0.105], 0.03, M.white);
      box(body, [x, 0.028, z - 0.04], [0.12, 0.056, 0.16], 0.022, M.white);
      box(body, [s * 0.28, 0.13, 0.12], [0.21, 0.25, 0.36], 0.09, M.fur);
      box(body, [s * 0.27, 0.028, -0.08], [0.12, 0.056, 0.2], 0.022, M.white);
    }

    // A dog head: broad skull, a steep brow ("stop"), then a short blunt muzzle that
    // flares a little at the bottom like a real dog's lips — not a pointy fox snout.
    loftZ(head, [
      { z: 0.17, y: 0.84, ru: 0.15, rv: 0.15 },
      { z: 0.09, y: 0.86, ru: 0.26, rv: 0.245, tp: 0.86 },
      { z: -0.05, y: 0.86, ru: 0.265, rv: 0.24, tp: 0.86 },
      { z: -0.11, y: 0.83, ru: 0.225, rv: 0.2, tp: 0.84 },
      { z: -0.17, y: 0.73, ru: 0.15, rv: 0.11, tp: 0.9, fl: 1.1 },
      { z: -0.32, y: 0.72, ru: 0.14, rv: 0.1, tp: 0.9, fl: 1.1 },
      { z: -0.35, y: 0.72, ru: 0.12, rv: 0.085, tp: 0.9, fl: 1.08 },
    ], 12, markHead);
    const skull = head.t.length;
    const surf = (x, y) => rayZ(head, x, y, 0, skull);

    box(head, [0, 0.79, -0.36], [0.13, 0.075, 0.07], 0.026, M.nose);
    for (const s of [-1, 1]) {
      const ex = s * 0.115, ey = 0.905;
      const h = surf(ex, ey);
      const c = [ex, ey, h.z];
      decal(head, c, h.n, circle(0.04), 0.006, M.iris, 'eyeOpen');
      decal(head, c, h.n, circle(0.027, 8, 0, -0.004), 0.012, M.eye, 'eyeOpen');
      decal(head, c, h.n, [[-0.025, 0.006], [-0.009, 0.006], [-0.009, 0.022], [-0.025, 0.022]], 0.018, M.shine, 'eyeOpen');
      decal(head, c, h.n, [[-0.042, 0.008], [0, -0.006], [0, -0.018], [-0.042, -0.004]], 0.008, M.lid, 'eyeShut');
      decal(head, c, h.n, [[0, -0.006], [0.042, 0.008], [0.042, -0.004], [0, -0.018]], 0.008, M.lid, 'eyeShut');
      decal(head, c, h.n, [[-0.044, -0.03], [-0.044, -0.012], [0, 0.026], [0, 0.008]], 0.008, M.lid, 'eyeHappy');
      decal(head, c, h.n, [[0, 0.008], [0, 0.026], [0.044, -0.012], [0.044, -0.03]], 0.008, M.lid, 'eyeHappy');
      const bx = ex + s * 0.012, by = ey + 0.07, bh = surf(bx, by);
      decal(head, [bx, by, bh.z], bh.n, circle(0.03, 6, 0, 0, 1.25, 0.6), 0.006, M.tan);
    }
    const mh = surf(0, 0.7);
    const mc = [0, 0.7, mh.z];
    decal(head, mc, mh.n, [[-0.006, 0.05], [0.006, 0.05], [0.006, 0.004], [-0.006, 0.004]], 0.006, M.mouth, 'mouthCalm');
    decal(head, mc, mh.n, [[-0.05, 0.008], [0.05, 0.008], [0.045, -0.004], [-0.045, -0.004]], 0.006, M.mouth, 'mouthCalm');
    decal(head, mc, mh.n, [[-0.055, 0.035], [0.055, 0.035], [0.045, -0.03], [-0.045, -0.03]], 0.006, M.mouth, 'mouthHappy');
    decal(head, mc, mh.n, [[-0.03, -0.012], [0.03, -0.012], [0.027, -0.075], [-0.027, -0.075]], 0.012, M.tongue, 'mouthHappy');
    earGeo(earL, -1);
    earGeo(earR, 1);

    const tp = (x, y, z, r) => ({ p: [x, y, z], ru: r, rv: r });
    tube(tail, [tp(0.12, 0.06, 0.38, 0.06), tp(0.32, 0.09, 0.46, 0.055), tp(0.46, 0.2, 0.44, 0.05), tp(0.52, 0.34, 0.36, 0.044), tp(0.48, 0.46, 0.3, 0.03)], 6, markTail, [false, true]);

    // Random fly-in directions for the "assembling polygons" entrance.
    const r = rng(77);
    const parts = [island, body, head, earL, earR, tail];
    for (const P of parts) {
      for (const T of P.t) {
        const d = norm([T.cen[0] + (r() - 0.5), T.cen[1] - 0.45 + (r() - 0.5), T.cen[2] + (r() - 0.5) * 0.6 - 0.15]);
        const m = 0.6 + r() * 1.0;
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

  const BAYER_IDX = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const BAYER = BAYER_IDX.map((v) => (v / 16 - 0.47) * 9);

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
      const root = xf(O3, 0, this.spin + sway + e * 1.6, 0, I3, [0, bob - e * 0.3, 0]);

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

      const spread = rest ? 0.03 : asleep ? 0.42 : st.hover ? -0.05 : 0.03 + Math.sin(t * 0.9) * 0.03;
      const flop = jumpY * 1.2 - sq * 0.8;
      const tw = rest ? 0 : pulse(t - st.twitchStart, 0.32) * 0.4;
      const twL = st.twitchSide < 0 ? tw : 0, twR = st.twitchSide > 0 ? tw : 0;
      const earL = mul(head, xf(EAR_PIVOT[0], twL * 0.6, 0, spread + flop + twL, I3, O3));
      const earR = mul(head, xf(EAR_PIVOT[1], twR * 0.6, 0, -(spread + flop + twR), I3, O3));

      const happy = !rest && (st.hover || t < st.wagUntil);
      const wag = rest ? 0 : asleep ? 0.04 : Math.sin(t * (happy ? 19 : 7)) * (happy ? 0.55 : 0.18);
      const tail = mul(body, xf(TAIL_PIVOT, 0, wag, wag * 0.25, I3, O3));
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
      const on = { eyeOpen: eyes === 'open', eyeShut: eyes === 'shut', eyeHappy: eyes === 'happy', mouthCalm: mouth === 'calm', mouthHappy: mouth === 'happy' };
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
          if (T.tag && !on[T.tag]) continue;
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
            if (mat.emit) lr = lg = lb = 1;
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
      this.present(e);
    }

    // Ordered dither down to 15-bit colour, like the PS1's frame buffer. While assembling
    // (e > 0) the pup also dithers in, fading toward the canvas border so pieces flying
    // past it dissolve instead of showing a hard rectangular cut.
    present(e = 0) {
      const src = this.buf.color, out = this.out, W = this.W, H = this.H;
      const fading = e > 0.002;
      const k0 = 16 * (1 - e) ** 1.5, mx = W * 0.14, my = H * 0.14;
      for (let y = 0, i = 0; y < H; y++) {
        const row = (y & 3) << 2;
        const fy = Math.min(1, Math.min(y, H - 1 - y) / my);
        for (let x = 0; x < W; x++, i++) {
          const c = src[i];
          if (c === 0) {
            out[i] = 0;
            continue;
          }
          if (fading) {
            const edge = Math.min(fy, Math.min(x, W - 1 - x) / mx, 1);
            if (BAYER_IDX[row | (x & 3)] >= k0 * (edge + (1 - edge) * (1 - e) ** 4)) {
              out[i] = 0;
              continue;
            }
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
    let visible = true, raf = 0, last = 0, acc = 0, sayTimer = 0, lastLine = '', nextSnore = 0, greetAt = null;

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
      // Pup time stands still while it's off screen (and so do the entrance and the hello).
      if (!visible) {
        acc = 0;
        return;
      }
      acc += dt;
      if (acc < 1 / 30) return;
      const step = acc;
      acc = 0;
      pup.update(step);
      if (greetAt !== null && pup.st.t >= greetAt) {
        greetAt = null;
        pup.st.happyUntil = pup.st.t + 1.2;
        pup.st.wagUntil = pup.st.t + 2.4;
        say('hi!');
      }
      if (pup.asleep() && pup.st.t > nextSnore) {
        snore();
        nextSnore = pup.st.t + 1.7;
      }
      pup.draw();
    }

    // Hidden until main.js unlocks it. Pup time only runs while it's on screen, so the
    // assemble-in and the hello play when the visitor actually sees it.
    function reveal() {
      if (!el.hidden) return;
      el.hidden = false;
      size();
      if (motion.matches) return;
      const t = pup.st.t;
      pup.st.bornAt = t + 0.2;
      pup.st.awakeUntil = Math.max(pup.st.awakeUntil, t + 6); // stays up to say hi, even at night
      greetAt = t + 1.6;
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
    window.addEventListener('lowxp:mascot', reveal);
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
