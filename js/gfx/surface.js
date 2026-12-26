// Surfaces made of numbers: eight tiling materials in one texture array. No image files.
// Each texel holds the bump direction (red, green), how rough it is (blue) and how light or dark it is (alpha, .5 leaves the colour alone).
import { THREE } from './kit.js';
export const LAYER = { plain: 0, asphalt: 1, rock: 2, wood: 3, stone: 4, metal: 5, paint: 6, snow: 7 };
const N = 256;
/** Value noise that repeats every `p` cells, so a tile has no seams. */
const cells = seed => { let r = seed * 7919 + 17; const t = new Float32Array(4096); for (let i = 0; i < 4096; i++) t[i] = (r = r * 48271 % 2147483647) / 2147483647; return t; };
function field(seed, px, py, ex = 1) {
  const t = cells(seed), o = new Float32Array(N * N), at = (i, j) => t[(i % px) * 67 + (j % py) * 131 & 4095];
  for (let y = 0; y < N; y++) { const v = y / N * py, j = Math.floor(v), b = v - j, B = b * b * (3 - 2 * b); for (let x = 0; x < N; x++) { const u = x / N * px, i = Math.floor(u), a = u - i, A = a * a * (3 - 2 * a), p = at(i, j), q = at(i, j + 1); const m = (p + (at(i + 1, j) - p) * A) * (1 - B) + (q + (at(i + 1, j + 1) - q) * A) * B; o[y * N + x] = ex === 1 ? m : m ** ex; } }
  return o;
}
/** Nearest-stone pattern that repeats: distance to the closest of p*p scattered points. */
function stones(seed, p) {
  const t = cells(seed), o = new Float32Array(N * N), X = (i, j) => t[(i * 67 + j * 131) & 4095], Y = (i, j) => t[(i * 91 + j * 57 + 700) & 4095];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / N * p, v = y / N * p, i = Math.floor(u), j = Math.floor(v); let d = 9; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const I = (i + a + p) % p, J = (j + b + p) % p, dx = i + a + X(I, J) - u, dy = j + b + Y(I, J) - v, q = dx * dx + dy * dy; if (q < d) d = q; } o[y * N + x] = Math.sqrt(d); }
  return o;
}
const sat = x => x < 0 ? 0 : x > 1 ? 1 : x;
// each returns [height, roughness, lightness] for a texel, and says how deep the bumps are
const MAKE = [
  () => [0, () => [0, .85, .5]],
  () => { const s = stones(3, 34), f = field(5, 64, 64), m = field(6, 9, 9), c = field(7, 5, 5); return [2.2, i => { const g = sat(1.15 - s[i] * 1.5), tar = sat((c[i] - .62) * 5); return [g * .8 + f[i] * .3, .92 - .22 * g + .06 * m[i], .33 + .27 * g * (.6 + f[i] * .8) + .1 * m[i] - .08 * tar]; }]; },
  () => { const a = field(11, 6, 6), b = field(12, 14, 14), c = field(13, 40, 40), s = stones(14, 7); return [3, i => { const r = 1 - Math.abs(a[i] * 2 - 1), h = r * .5 + b[i] * .3 + c[i] * .15 + sat(s[i]) * .3; return [h, .95 - .2 * r, .26 + .42 * h]; }]; },
  () => { const g = field(21, 48, 5), f = field(22, 120, 8), k = field(23, 7, 3); return [1.6, (i, x) => { const e = x % 64, gap = e < 2 || e > 61 ? 1 : 0, w = g[i] * .6 + f[i] * .4; return [w * .6 - gap * .9, .8 - .2 * w, .32 + .3 * w + .1 * k[i] - .2 * gap]; }]; },
  () => { const a = field(31, 10, 10), b = field(32, 34, 34), c = field(33, 90, 90, 4), s = stones(34, 12); return [1.8, i => { const pit = c[i] * sat(b[i] * 2 - .5), crack = sat((.08 - Math.abs(a[i] - .5)) * 6) * sat(b[i] * 3 - 1.2); return [a[i] * .3 + b[i] * .25 - pit * .7 - crack * .5 + s[i] * .08, .72 + .2 * b[i] + .08 * pit, .4 + .16 * a[i] + .1 * b[i] - .16 * pit - .15 * crack]; }]; },
  () => { const a = field(41, 90, 4), r = field(42, 9, 9), f = field(43, 40, 40), s = field(44, 5, 80, 6); return [1.1, i => { const rust = sat((r[i] * .7 + f[i] * .3 - .5) * 5); return [a[i] * .25 + f[i] * rust * .7 - s[i] * .5, .34 + .1 * a[i] + .5 * rust - .1 * s[i], .5 + .08 * a[i] - .16 * rust + .2 * s[i]]; }]; },
  () => { const o = field(51, 26, 26), f = field(52, 128, 128, 3), g = field(53, 6, 6); return [.35, i => [o[i] * .5 + f[i] * .2, .2 + .06 * g[i], .47 + .06 * f[i]]]; },
  () => { const a = field(61, 5, 5), b = field(62, 18, 18), c = field(63, 100, 100); return [1.4, i => [a[i] * .7 + b[i] * .3 + c[i] * .12, .82 - .5 * sat((c[i] - .86) * 9), .45 + .08 * a[i] + .07 * c[i]]]; },
];
/** Paints the array one layer at a time, so a loading screen can keep moving. Finish it to get the texture. */
export function* surfaceSteps() {
  const D = new Uint8Array(N * N * 4 * MAKE.length), H = new Float32Array(N * N);
  for (let l = 0; l < MAKE.length; l++) {
    const [deep, f] = MAKE[l](), o = l * N * N * 4, w = N - 1; yield;
    for (let i = 0; i < N * N; i++) { const [h, r, a] = f(i, i & w); H[i] = h; D[o + i * 4 + 2] = sat(r) * 255; D[o + i * 4 + 3] = sat(a) * 255; }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, dx = (H[y * N + (x + 1 & w)] - H[y * N + (x - 1 & w)]) * deep, dy = (H[(y + 1 & w) * N + x] - H[(y - 1 & w) * N + x]) * deep, q = 1 / Math.sqrt(dx * dx + dy * dy + 1); D[o + i * 4] = 127.5 - dx * q * 127; D[o + i * 4 + 1] = 127.5 - dy * q * 127; }
    yield;
  }
  const t = new THREE.DataArrayTexture(D, N, N, MAKE.length); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 2; t.needsUpdate = true; return t;
}
export function surfaces() { const g = surfaceSteps(); let q; while (!(q = g.next()).done); return q.value; }
