// Courses are written by hand as a list of straights and bends, then turned into a road one sample a metre.
// L(radius, degrees, options) / R(...) / S(metres, options).
// options: w width, g grade (minus = downhill), in/out = low lanterns on the inside/outside, tall = tall lanterns outside,
//          sky = string of lanterns over the road, gate = brazier that keeps what you have earned.
// On the road itself: rank = the car you get for it (0 E to 5 S), gutter = a ditch you can hook a wheel in, wet = grip in the rain,
// bronze = the bronze time in seconds. Rattlejaw keeps to it. wakes = where it wakes, in metres (otherwise a few seconds after the start).
const L = (r, deg, o = {}) => ({ k: 1 / r, len: r * deg * Math.PI / 180, ...o });
const R = (r, deg, o = {}) => ({ k: -1 / r, len: r * deg * Math.PI / 180, ...o });
const S = (len, o = {}) => ({ k: 0, len, ...o });

export const COURSES = [
  { id: 'yard', name: 'First Light', place: 'The practice road', rank: 0, theme: 'harbour', intro: true, seed: 5, y0: 9, bronze: 30, wakes: 340, w: 17,
    medals: [1200, 4000, 9500],
    segs: [S(46), S(24, { g: -.01 }), L(38, 150, { in: 4, out: 3 }), S(26), R(38, 165, { in: 4, out: 3, gate: 1 }), S(22),
      L(34, 95, { in: 2, out: 2 }), R(34, 95, { in: 2, out: 2, tall: 1 }), S(40, { sky: 1 }), S(50)] },
  { id: 'harbour', name: 'Low Tide', place: 'Around the sleeping harbour', rank: 1, theme: 'harbour', seed: 11, y0: 10, bronze: 61, w: 14,
    medals: [5500, 16000, 32000],
    segs: [S(75), R(44, 80, { in: 3, out: 2 }), S(20), L(36, 105, { in: 3, out: 3 }), S(18), R(30, 90, { in: 2, out: 2, tall: 1 }), S(34, { gate: 1 }),
      L(52, 75, { in: 2, out: 3 }), R(40, 85, { in: 3, tall: 2, g: -.015 }), S(24, { sky: 1 }), R(34, 70, { in: 2, out: 2 }), L(30, 120, { in: 3, out: 2, tall: 1, w: 15 }), S(26, { gate: 1 }),
      L(46, 70, { in: 2, out: 2 }), R(28, 125, { in: 3, out: 3, w: 15 }), S(20, { sky: 1 }), L(40, 70, { in: 2, out: 2 }), S(72)] },
  { id: 'terrace', name: 'Mirror Steps', place: 'Down through the flooded rice terraces', rank: 2, theme: 'terrace', seed: 23, y0: 46, bronze: 73, w: 12.5,
    medals: [5500, 16000, 32000],
    segs: [S(70, { g: -.02 }), L(34, 70, { in: 2, out: 2, g: -.045 }), R(32, 80, { in: 3, out: 1, g: -.045 }), L(28, 85, { in: 2, out: 2, g: -.045 }), R(30, 80, { in: 2, tall: 1, g: -.04 }), S(30, { gate: 1, g: -.04 }),
      R(18, 150, { in: 4, out: 3, w: 14, g: -.035 }), S(46, { sky: 1, g: -.05 }), L(18, 165, { in: 4, out: 3, w: 14, g: -.035 }), S(28, { g: -.04 }),
      R(42, 60, { in: 2, out: 2, g: -.05 }), L(30, 75, { in: 2, tall: 2, g: -.05 }), R(26, 85, { in: 3, out: 2, g: -.045 }), S(18, { gate: 1, g: -.04 }), L(24, 100, { in: 3, out: 2, g: -.04 }), S(16, { sky: 1, g: -.03 }),
      R(30, 90, { in: 2, out: 2, tall: 1, g: -.03 }), L(38, 60, { in: 2, out: 2, g: -.02 }), S(70)] },
  { id: 'lake', name: 'Five Folds', place: 'Five hairpins down from the lake', rank: 3, theme: 'maple', gutter: 1, seed: 63, y0: 92, bronze: 62, w: 11.5,
    medals: [5000, 16000, 42000],
    segs: [S(92, { g: -.04 }), L(60, 45, { in: 2, out: 1, g: -.05 }), R(44, 60, { in: 2, out: 2, g: -.05 }), S(34, { gate: 1, g: -.05 }),
      R(18, 172, { in: 4, out: 3, w: 13, g: -.045 }), S(58, { sky: 1, g: -.06 }), L(17, 172, { in: 4, out: 3, w: 13, g: -.045 }), S(52, { tall: 1, g: -.06 }), R(17, 172, { in: 4, out: 3, w: 13, g: -.045 }), S(56, { gate: 1, g: -.06 }), L(17, 172, { in: 4, out: 3, w: 13, g: -.045 }), S(52, { sky: 1, g: -.06 }), R(18, 168, { in: 4, out: 3, w: 13, g: -.045 }), S(40, { g: -.05 }),
      L(36, 85, { in: 2, tall: 2, g: -.05 }), R(28, 80, { in: 2, out: 2, g: -.04 }), S(76, { sky: 1, g: -.01 })] },
  { id: 'cedar', name: 'Nine Turns', place: 'The old cedar pass', rank: 4, theme: 'cedar', gutter: 1, seed: 37, y0: 78, bronze: 62, w: 11,
    medals: [4000, 11000, 26000],
    segs: [S(60, { g: -.03 }), R(26, 75, { in: 2, out: 2, g: -.05 }), L(17, 155, { in: 4, out: 3, w: 13, g: -.045 }), S(44, { g: -.06, tall: 1 }), R(16, 170, { in: 4, out: 3, w: 13, g: -.045 }), S(38, { sky: 1, g: -.06 }),
      L(24, 60, { in: 2, out: 2, g: -.06 }), R(22, 80, { in: 2, tall: 1, g: -.06 }), S(20, { gate: 1, g: -.06 }), L(16, 165, { in: 4, out: 3, w: 13, g: -.045 }), S(52, { g: -.065 }), R(17, 160, { in: 4, out: 3, w: 13, g: -.045 }), S(24, { sky: 1, g: -.06 }),
      L(28, 70, { in: 2, tall: 2, g: -.06 }), R(24, 75, { in: 2, out: 2, g: -.06 }), S(16, { gate: 1, g: -.05 }), L(20, 110, { in: 3, out: 2, w: 12, g: -.05 }), R(30, 80, { in: 2, out: 2, tall: 1, g: -.04 }), S(66, { sky: 1, g: -.01 })] },
  { id: 'mist', name: 'White Breath', place: 'A pass that never sees the sun', rank: 5, theme: 'mist', seed: 71, y0: 84, bronze: 66, w: 12,
    medals: [6000, 17000, 34000],
    segs: [S(80, { g: -.03 }), R(56, 65, { in: 2, out: 2, g: -.045 }), L(40, 90, { in: 3, out: 2, g: -.045 }), R(26, 105, { in: 3, out: 2, g: -.045 }), S(28, { gate: 1, g: -.05 }), L(50, 70, { in: 2, tall: 2, g: -.05 }), R(34, 80, { in: 2, out: 2, g: -.05 }), L(22, 130, { in: 4, out: 3, w: 13, g: -.045 }), S(40, { sky: 1, g: -.05 }),
      R(24, 120, { in: 3, out: 3, w: 13, g: -.045 }), L(46, 60, { in: 2, out: 2, g: -.05 }), S(24, { gate: 1, g: -.05 }), R(30, 90, { in: 3, tall: 1, g: -.045 }), L(28, 100, { in: 3, out: 2, g: -.04 }), S(76, { sky: 1, g: -.01 })] },
  { id: 'crown', name: 'Crown of Snow', place: 'The ridge above the clouds', rank: 5, theme: 'snow', seed: 51, y0: 104, bronze: 76, w: 10.5,
    medals: [7000, 17500, 36000],
    segs: [S(84, { g: -.05 }), L(48, 60, { in: 2, out: 2, g: -.06 }), R(36, 80, { in: 2, tall: 2, g: -.06 }), L(22, 115, { in: 3, out: 3, w: 12, g: -.05 }), R(28, 70, { in: 2, out: 2, g: -.06 }), S(46, { gate: 1, g: -.06 }),
      R(15, 165, { in: 4, out: 3, w: 12.5, g: -.045 }), S(60, { sky: 1, g: -.07 }), L(15, 170, { in: 4, out: 3, w: 12.5, g: -.045 }), S(30, { tall: 1, g: -.06 }), R(32, 65, { in: 2, out: 2, g: -.06 }), L(26, 70, { in: 2, tall: 1, g: -.06 }), R(22, 75, { in: 2, out: 2, g: -.06 }), L(20, 85, { in: 2, out: 2, g: -.055 }), S(18, { gate: 1, g: -.06 }),
      L(50, 60, { in: 2, tall: 2, g: -.07 }), R(18, 140, { in: 3, out: 3, w: 12.5, g: -.05 }), S(30, { sky: 1, g: -.06 }), L(24, 95, { in: 3, out: 2, g: -.05 }), R(34, 70, { in: 2, tall: 2, g: -.04 }), S(74, { sky: 1, g: -.01 })] },
  { id: 'rain', name: 'Long Rain', place: 'Wet road, less grip', rank: 5, theme: 'rain', gutter: 1, wet: .88, seed: 83, y0: 88, bronze: 63, w: 12,
    medals: [6000, 17000, 34000],
    segs: [S(84, { g: -.04 }), L(42, 80, { in: 3, out: 2, g: -.045 }), R(34, 95, { in: 3, out: 2, g: -.045 }), S(36, { gate: 1, g: -.05 }), R(20, 150, { in: 4, out: 3, w: 13.5, g: -.04 }), S(64, { sky: 1, g: -.055 }), L(20, 160, { in: 4, out: 3, w: 13.5, g: -.04 }), S(30, { tall: 1, g: -.05 }), R(48, 60, { in: 2, out: 2, g: -.05 }), L(32, 90, { in: 3, tall: 1, g: -.045 }), S(24, { gate: 1, g: -.05 }),
      R(28, 95, { in: 3, out: 2, g: -.045 }), L(26, 85, { in: 2, out: 2, g: -.045 }), R(40, 70, { in: 2, tall: 2, g: -.04 }), S(80, { sky: 1, g: -.01 })] },
  { id: 'dragon', name: 'Paper Dragon', place: 'Hairpin after hairpin, no rest', rank: 5, theme: 'maple', gutter: 1, seed: 97, y0: 122, bronze: 80, w: 10.5,
    medals: [9000, 24000, 48000],
    segs: [S(70, { g: -.05 }), R(30, 60, { in: 2, out: 2, g: -.055 }), L(15, 172, { in: 4, out: 3, w: 12.5, g: -.045 }), S(36, { g: -.065 }), R(15, 172, { in: 4, out: 3, w: 12.5, g: -.045 }), S(40, { sky: 1, g: -.065 }), L(15, 172, { in: 4, out: 3, w: 12.5, g: -.045 }), S(34, { gate: 1, g: -.065 }), R(15, 172, { in: 4, out: 3, w: 12.5, g: -.045 }), S(42, { tall: 1, g: -.065 }), L(16, 168, { in: 4, out: 3, w: 12.5, g: -.045 }), S(20, { g: -.06 }),
      R(34, 80, { in: 2, tall: 2, g: -.06 }), L(24, 80, { in: 2, out: 2, g: -.055 }), S(26, { gate: 1, g: -.06 }), R(15, 172, { in: 4, out: 3, w: 12.5, g: -.045 }), S(38, { sky: 1, g: -.065 }), L(15, 172, { in: 4, out: 3, w: 12.5, g: -.045 }), S(36, { g: -.065 }), R(15, 172, { in: 4, out: 3, w: 12.5, g: -.045 }), S(30, { gate: 1, g: -.06 }), L(26, 90, { in: 3, out: 2, g: -.045 }), S(72, { sky: 1, g: -.01 })] },
  { id: 'dawn', name: 'Last Light', place: 'The whole mountain, before sunrise', rank: 5, hunter: 2, theme: 'dawn', gutter: 1, seed: 109, y0: 150, bronze: 98, w: 11.5,
    medals: [11000, 30000, 60000],
    segs: [S(130, { g: -.055 }), L(80, 45, { in: 2, out: 2, g: -.06 }), R(62, 60, { in: 2, tall: 2, g: -.06 }), S(60, { gate: 1, g: -.065 }), L(20, 150, { in: 4, out: 3, w: 13, g: -.045 }), S(96, { sky: 1, g: -.07 }), R(18, 165, { in: 4, out: 3, w: 13, g: -.045 }), S(50, { tall: 1, g: -.065 }), L(36, 75, { in: 2, out: 2, g: -.06 }), R(30, 85, { in: 3, out: 2, g: -.055 }), S(30, { gate: 1, g: -.06 }),
      L(56, 70, { in: 2, tall: 2, g: -.06 }), S(80, { sky: 1, g: -.07 }), R(17, 170, { in: 4, out: 3, w: 13, g: -.045 }), S(56, { g: -.065 }), L(17, 170, { in: 4, out: 3, w: 13, g: -.045 }), S(48, { gate: 1, g: -.065 }), R(26, 80, { in: 2, out: 2, g: -.055 }), L(22, 85, { in: 2, out: 2, g: -.055 }), R(40, 80, { in: 2, tall: 2, g: -.05 }), L(30, 70, { in: 2, out: 2, g: -.045 }), S(110, { sky: 1, g: -.01 })] },
];

export const SHOULDER = 1.1;              // rough strip between the road and the rail
export const rng = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

const blur = (a, r) => { const n = a.length, o = new Float64Array(n); let s = 0; for (let i = -r; i <= r; i++) s += a[Math.min(n - 1, Math.max(0, i))]; for (let i = 0; i < n; i++) { o[i] = s / (2 * r + 1); s += a[Math.min(n - 1, i + r + 1)] - a[Math.max(0, i - r)]; } return o; };

export function buildCourse(def) {
  const k0 = [], g0 = [], w0 = [], marks = [];
  let at = 0;
  for (const sg of def.segs) {
    const n = Math.round(sg.len); marks.push([at, n, sg]);
    for (let i = 0; i < n; i++) { k0.push(sg.k); g0.push(sg.g || 0); w0.push(sg.w || def.w); }
    at += n;
  }
  const n = k0.length, k = blur(blur(k0, 4), 4), g = blur(blur(g0, 12), 12), w = blur(blur(w0, 8), 8);
  const x = new Float64Array(n), y = new Float64Array(n), z = new Float64Array(n), h = new Float64Array(n);
  let X = 0, Z = 0, H = 0, Y = def.y0;
  for (let i = 0; i < n; i++) { x[i] = X; y[i] = Y; z[i] = Z; h[i] = H; const hm = H + k[i] / 2; X += Math.sin(hm); Z += Math.cos(hm); H += k[i]; Y += g[i]; }
  const c = { def, n, k, g, w, x, y, z, h, start: 22, finish: n - 34, lanterns: [], gates: [], strings: [] };
  const put = (s, d, kind, hgt) => {
    s = Math.round(s); if (s < c.start + 14 || s > c.finish - 3) return;
    const L = { s, d, kind, x: x[s] + Math.cos(h[s]) * d, z: z[s] - Math.sin(h[s]) * d, y: y[s], h: h[s], top: hgt };
    c.lanterns.push(L); return L;
  };
  for (const [a, len, sg] of marks) {
    const side = Math.sign(sg.k) || 1, half = s => w[Math.round(Math.min(n - 1, s))] / 2;
    const row = (count, from, to, fn) => { for (let i = 0; i < count; i++) fn(a + len * (count === 1 ? (from + to) / 2 : from + (to - from) * i / (count - 1))); };
    row(sg.in || 0, .3, .72, s => put(s, side * (half(s) + 1.7), 0, 1.5));
    row(sg.out || 0, .5, .98, s => put(s, -side * (half(s) + 1.7), 0, 1.5));
    row(sg.tall || 0, .35, .8, s => put(s, -side * (half(s) + 2.3), 1, 5.2));
    if (sg.sky) { const s = a + len * .5; const hw = half(s) + 1.9; const set = [-.5, 0, .5].map(f => put(s, f * hw * 1.25, 2, 5 - .55 * (1 - 4 * f * f * .4))).filter(Boolean); if (set.length) c.strings.push({ s: Math.round(s), hw, set }); }
    if (sg.gate) c.gates.push({ s: Math.round(a + len * .5) });
  }
  c.lanterns.sort((p, q) => p.s - q.s); c.lanterns.forEach((l, i) => l.i = i);
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let i = 0; i < n; i++) { x0 = Math.min(x0, x[i]); x1 = Math.max(x1, x[i]); z0 = Math.min(z0, z[i]); z1 = Math.max(z1, z[i]); }
  c.box = { x0, x1, z0, z1 };
  // where a bronze run would be: seconds at every metre, slower through the bends
  if (def.bronze) { const T = c.par = new Float32Array(n); let q = 0; for (let i = c.start; i < n; i++) { T[i] = q; if (i < c.finish) q += 1 / Math.min(1.35, Math.sqrt(.045 / Math.max(Math.abs(k[i]), .001))); } for (let i = 0; i < n; i++) T[i] = 2.5 + T[i] / q * (def.bronze - 2.5); }
  // Rattlejaw's own speed at every metre: what the bends allow, braking before them and pulling away after, at the bronze pace overall
  if (def.bronze) { const P = c.pace = new Float32Array(n), base = (c.finish - c.start) / (def.bronze - 2.5); let f = 1; for (let i = 0; i < n; i++) P[i] = base * 1.35 * Math.min(1, Math.sqrt(.0247 / Math.max(Math.abs(k[i]), .001)));
    for (let i = n - 2; i >= 0; i--) P[i] = Math.min(P[i], Math.sqrt(P[i + 1] ** 2 + 12)); for (let i = 1; i < n; i++) P[i] = Math.min(P[i], Math.sqrt(P[i - 1] ** 2 + 9)); let T = 0; for (let i = c.start; i < c.finish; i++) T += 1 / P[i]; f = T / (def.bronze - 2.5); for (let i = 0; i < n; i++) P[i] *= f;
    const B = c.brake = new Float32Array(n).fill(60); for (let i = n - 2; i >= 0; i--) B[i] = Math.min(Math.sqrt(9 / Math.max(Math.abs(k[i]), .001)), Math.sqrt(B[i + 1] ** 2 + 13)); }   // the fastest he can go here and still get round the next bend
  return c;
}

/** A place on the road by distance along it. Between samples, so things that follow the road move smoothly. */
export function placeAt(c, s, d = 0) { s = Math.min(c.n - 1.01, Math.max(0, s)); const i = Math.floor(s), f = s - i, L = a => a[i] + (a[i + 1] - a[i]) * f, h = L(c.h); return { x: L(c.x) + Math.cos(h) * d, y: L(c.y), z: L(c.z) - Math.sin(h) * d, h, slope: L(c.g) }; }

/** Where is this point on the road? Looks near `hint` only, so a road that doubles back is never confused. */
export function locate(c, x, z, hint, out = {}, span = 9) {
  let best = 1e18, bi = hint; const a = Math.max(0, hint - span), b = Math.min(c.n - 1, hint + span);
  for (let i = a; i <= b; i++) { const dx = x - c.x[i], dz = z - c.z[i], q = dx * dx + dz * dz; if (q < best) { best = q; bi = i; } }
  const sh = Math.sin(c.h[bi]), ch = Math.cos(c.h[bi]), dx = x - c.x[bi], dz = z - c.z[bi], along = Math.min(.5, Math.max(-.5, dx * sh + dz * ch));
  out.i = bi; out.s = bi + along; out.d = dx * ch - dz * sh; out.half = c.w[bi] / 2; out.h = c.h[bi] + c.k[bi] * along; out.y = c.y[bi] + c.g[bi] * along;
  return out;
}

/** Closest the road comes to itself (edge to edge) between places that are not neighbours. Used by the tests. */
export function closest(c) {
  let m = [1e9]; for (let i = 0; i < c.n; i += 3) for (let j = i + 70; j < c.n; j += 3) { const d = Math.hypot(c.x[i] - c.x[j], c.z[i] - c.z[j]) - (c.w[i] + c.w[j]) / 2; if (d < m[0]) m = [d, i, j]; } return m;
}
