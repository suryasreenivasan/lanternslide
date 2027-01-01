// Scenery drawn in copies. Every copy has a fixed place that comes from the road's seed; only the ones you can see are sent to the graphics card.
import { THREE, Mesher, lit, col, lerp } from './kit.js';
import { LAYER } from './surface.js';
import { SHOULDER, rng } from '../course.js';
const m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), eu = new THREE.Euler(), pv = new THREE.Vector3(), sv = new THREE.Vector3();

/** One kind of thing. items: [x, y, z, turn, size, height, r, g, b, lean]. reach: metres at which copies have shrunk away. extra: only drawn on the higher quality levels.
 *  from: copies nearer than this are left out, because a `detail` version of the same thing stands there. */
export class Field {
  constructor(geo, mat, items, { reach = 900, far, extra = false, mirror = false, name = '', from = 0, detail = false } = {}) {
    const n = items.length; Object.assign(this, { n, reach, far, extra, mirror, name, from: from * from, detail, shown: 0, X: new Float32Array(n), Z: new Float32Array(n), M: new Float32Array(n * 16), C: new Float32Array(n * 3) });
    items.forEach((p, i) => { m4.compose(pv.set(p[0], p[1], p[2]), qt.setFromEuler(eu.set(p[9] || 0, p[3], 0, 'YXZ')), sv.set(p[4], p[5], p[4])).toArray(this.M, i * 16); this.X[i] = p[0]; this.Z[i] = p[2]; this.C.set([p[6], p[7], p[8]], i * 3); });
    const k = this.mesh = new THREE.InstancedMesh(geo, mat, n); k.setColorAt(0, new THREE.Color()); k.frustumCulled = false; k.instanceMatrix.setUsage(THREE.DynamicDrawUsage); k.instanceColor.setUsage(THREE.DynamicDrawUsage); if (mirror) k.layers.enable(1); this.all();
  }
  all() { this.pick(0, 0, 0, 0, 1e9, 1); }
  /** Keeps the copies within reach and roughly in view. share: how many of them this quality level draws. */
  pick(x, z, dx, dz, reach, share) {
    const k = this.mesh, A = k.instanceMatrix.array, B = k.instanceColor.array, { M, C, X, Z } = this, R = reach * reach, n = Math.round(this.n * share), wide = !dx && !dz; let o = 0;
    // the ones close by go first, because the mirror picture draws only those
    const near = this.mirror && !wide ? 80 * 80 : 0; for (let pass = near ? 0 : 1; pass < 2; pass++, this.close = pass === 1 ? o : this.close) for (let i = 0; i < n; i++) { const u = X[i] - x, v = Z[i] - z, d = u * u + v * v; if (d > R || d < this.from || (near && (d < near) !== !pass)) continue; if (!wide && d > 256) { const f = u * dx + v * dz; if (f < 0 || f * f < d * .1) continue; } for (let q = 0; q < 16; q++) A[o * 16 + q] = M[i * 16 + q]; B[o * 3] = C[i * 3]; B[o * 3 + 1] = C[i * 3 + 1]; B[o * 3 + 2] = C[i * 3 + 2]; o++; }
    if (!near) this.close = o; this.shown = k.count = o; k.visible = o > 0; for (const [a, s] of [[k.instanceMatrix, 16], [k.instanceColor, 3]]) { a.clearUpdateRanges(); a.addUpdateRange(0, o * s); a.needsUpdate = o > 0; }
  }
}

const blade = (m, a, r, lean, h, w, k0, k1) => { const X = Math.sin(a), Z = Math.cos(a), b = [X * r, 0, Z * r], s = [Z * w, -X * w], mid = [b[0] + X * lean * .35, h * .6, b[2] + Z * lean * .35], tip = [b[0] + X * lean, h, b[2] + Z * lean]; m.quad([b[0] - s[0], -.25, b[2] - s[1]], [b[0] + s[0], -.25, b[2] + s[1]], [mid[0] + s[0] * .7, mid[1], mid[2] + s[1] * .7], [mid[0] - s[0] * .7, mid[1], mid[2] - s[1] * .7], k0); m.tri([mid[0] - s[0] * .7, mid[1], mid[2] - s[1] * .7], [mid[0] + s[0] * .7, mid[1], mid[2] + s[1] * .7], tip, k1); };
const SHAPES = {
  tuft(k) { const m = new Mesher(), [a, b] = k.map(col); for (let i = 0; i < 6; i++) blade(m, i * 1.05 + .3 * (i % 2), .05 + .05 * (i % 3), .16 + .14 * (i % 3), .42 + .16 * (i * 5 % 4), .035, a, b); return m; },
  reed(k) { const m = new Mesher(), [a, b, h] = k.map(col); for (let i = 0; i < 5; i++) { const t = i * 1.3, l = .12 + .08 * (i % 3), y = 1.25 + .3 * (i * 3 % 4); blade(m, t, .1, l, y, .022, a, b); if (i % 2 === 0) m.lathe([[0, y - .3, h, 0], [.035, y - .25, h, 0], [.03, y - .02, h, 0], [0, y + .02, h, 0]], 4, Math.sin(t) * (.1 + l * .85), Math.cos(t) * (.1 + l * .85)); } return m; },
  fern(k) { const m = new Mesher(), [a, b] = k.map(col); for (let i = 0; i < 7; i++) { const t = i * .9, X = Math.sin(t), Z = Math.cos(t), P = (r, y, s) => [X * r + Z * s, y, Z * r - X * s]; m.tri(P(.02, .0, 0), P(.3, .34, .11), P(.3, .30, -.11), a); m.quad(P(.3, .30, -.11), P(.3, .34, .11), P(.55, .30, .06), P(.55, .27, -.06), b); m.tri(P(.55, .27, -.06), P(.55, .30, .06), P(.74, .1, 0), b); } return m; },
  flower(k) { const m = new Mesher(), [a, b, f] = k.map(col); for (let i = 0; i < 4; i++) { const t = i * 1.6, y = .5 + .14 * (i % 3), l = .1; blade(m, t, .06, l, y, .015, a, b); const x = Math.sin(t) * (.06 + l), z = Math.cos(t) * (.06 + l); for (let q = 0; q < 5; q++) { const u = q * 1.257, c = Math.sin(u), d = Math.cos(u); m.tri([x, y, z], [x + c * .11 - d * .03, y + .07, z + d * .11 + c * .03], [x + c * .11 + d * .03, y + .07, z + d * .11 - c * .03], f); } } return m; },
  pebble(k) { const m = new Mesher(), [a] = k.map(col), g = LAYER.rock; m.lathe([[.5, -.2, a, g], [.62, .12, a, g], [.36, .42, a, g], [0, .5, a, g]], 6); return m; },
  leaves(k) { const m = new Mesher(), c = k.map(col); for (let i = 0; i < 9; i++) { const t = i * 2.4, r = .12 + .09 * i, x = Math.sin(t) * r, z = Math.cos(t) * r, y = .05 + .02 * (i % 3), a = i * 1.7, s = .09, u = Math.sin(a) * s, v = Math.cos(a) * s; m.quad([x - u, y, z - v], [x + v * .6, y + .05, z - u * .6], [x + u, y + .01, z + v], [x - v * .6, y + .03, z + u * .6], c[i % c.length]); } return m; },
  drift(k) { const m = new Mesher(), [a, b] = k.map(col), g = LAYER.snow; m.lathe([[1, -.3, a, g], [.86, .1, a, g], [.5, .34, b, g], [0, .42, b, g]], 8); return m; },
  shard(k) { const m = new Mesher(), [a, b] = k.map(col), g = LAYER.paint; for (const [x, z, h, r] of [[0, 0, .9, .15], [.2, .1, .55, .11], [-.16, .14, .4, .1]]) m.lathe([[r, -.2, a, g], [r * .9, h * .55, b, g], [0, h, b, g]], 5, x, z, x * 9); return m; },
  /** A road marker with a reflector that answers the headlamps. */
  marker(k) { const m = new Mesher(), [a, b, r] = k.map(col), g = LAYER.metal; m.box(0, .45, 0, .11, 1.5, .05, a, g); m.box(0, 1.02, 0, .115, .16, .055, b, g); m.box(0, .86, 0, .07, .1, .07, r, 9); return m; },
};
const GREEN = [0x2f5a58, 0x7fa88c], DRY = [0x5a5a4c, 0xb0a27a], POST = [0xd8dee6, 0x2a3458, 0xf4f0e0];
// what grows beside each kind of road: [shape, copies a metre of road, colours, nearest, furthest, smallest, largest]
const BESIDE = {
  harbour: [['tuft', 3.2, GREEN, .6, 9, .8, 1.7], ['reed', 1.1, [0x4a6a5c, 0x93a878, 0x5a4434], 1.5, 14, .7, 1.2], ['pebble', .8, [0x73819a], .6, 7, .12, .5]],
  terrace: [['tuft', 3.2, [0x2f6350, 0x86b482], .6, 8, .8, 1.5], ['flower', .9, [0x3c6a50, 0x6c9a66, 0xc8453c], .7, 6, .9, 1.5], ['reed', .7, [0x4c7050, 0xa2b46c, 0x7a6038], 5, 16, .6, 1], ['pebble', .6, [0x74807c], .6, 6, .12, .45]],
  maple: [['tuft', 2.4, DRY, .6, 9, .8, 1.5], ['leaves', 2.6, [0xb5482e, 0xd8803a, 0xe0a848, 0x8c3a2c], .5, 9, .7, 1.5], ['fern', .7, [0x5a5236, 0xa8824a], 1, 11, .8, 1.5], ['pebble', .8, [0x746c70], .6, 7, .12, .5]],
  cedar: [['tuft', 2.6, [0x274e48, 0x62907c], .6, 9, .8, 1.5], ['fern', 1.9, [0x23504a, 0x5a8f74], .8, 12, .8, 1.8], ['pebble', .9, [0x5f6c74], .6, 7, .12, .55]],
  mist: [['tuft', 2.8, [0x3c5c54, 0x84a596], .6, 9, .8, 1.6], ['fern', 1.5, [0x37584e, 0x76987f], .8, 12, .8, 1.7], ['pebble', .8, [0x6c7a80], .6, 7, .12, .5]],
  rain: [['tuft', 2.8, [0x244640, 0x5c8474], .6, 9, .8, 1.6], ['fern', 1.6, [0x21473f, 0x4e7e68], .8, 12, .8, 1.7], ['pebble', .9, [0x56626e], .6, 7, .12, .5]],
  dawn: [['tuft', 2.8, [0x5c5650, 0xb89a78], .6, 9, .8, 1.6], ['leaves', 1.5, [0xc87a3c, 0xe2a350, 0x9a5038], .5, 8, .7, 1.4], ['flower', .5, [0x5c5e4c, 0x8c8a60, 0xe8c4a0], .8, 7, .9, 1.4], ['pebble', .8, [0x7a7078], .6, 7, .12, .5]],
  snow: [['drift', 1.7, [0x90a8d0, 0xbccbe6], 2.6, 14, .4, 1.7], ['shard', .5, [0x7fa4da, 0xc4dcf8], 2.8, 9, .5, 1.3], ['tuft', .8, [0x6c7488, 0xb8b8b4], 2.6, 8, .6, 1.1]],
};
const FAR = { tuft: 52, reed: 80, fern: 62, flower: 48, pebble: 40, leaves: 42, drift: 90, shard: 70, marker: 130 };

/** Seeded scenery close to the road. Nothing here can be driven into: every copy is checked against the whole road and stays outside the rails. */
export function* besideSteps(course, theme, height, land) {
  const { n, x, z, y, h, w, def } = course, rand = rng(def.seed * 1543 + 7), out = [], c = new THREE.Color();
  const clear = (X, Z, more) => { for (let i = 0; i < n; i += 2) { const a = x[i] - X, b = z[i] - Z, r = w[i] / 2 + SHOULDER + more; if (a * a + b * b < r * r) return false; } return true; };
  const list = BESIDE[theme];
  for (const [kind, per, cols, near, wide, s0, s1] of list) {
    yield; const items = [], want = Math.round(per * n), low = kind === 'leaves' || kind === 'pebble';
    for (let q = 0; q < want; q++) {
      // copies gather in clumps along the road, thicker near its edge
      const s = Math.min(n - 1, Math.max(0, Math.floor((rand() * n + Math.sin(rand() * 6.3 + q) * 3)))), sd = rand() < .5 ? 1 : -1, d = sd * (w[s] / 2 + SHOULDER + near + (wide - near) * rand() ** 1.7), X = x[s] + Math.cos(h[s]) * d, Z = z[s] - Math.sin(h[s]) * d, turn = rand() * 6.3, size = lerp(s0, s1, rand() ** 1.4), tall = .8 + rand() * .45, tint = .74 + rand() * .5, warm = (rand() - .5) * .14, lean = (rand() - .5) * .25;
      if (!clear(X, Z, near - .02 + (kind === 'drift' ? size * .5 : 0))) continue; const Y = height(X, Z); if (!land(X, Y)) continue;
      items.push([X, Y, Z, turn, size, size * tall, tint * (1 + warm), tint, tint * (1 - warm), low ? 0 : lean]);
    }
    const plant = !['pebble', 'drift', 'shard'].includes(kind), geo = SHAPES[kind](cols).geo(), far = { value: FAR[kind] }; if (plant) { const N = geo.attributes.normal; for (let i = 0; i < N.count; i++) N.setXYZ(i, 0, 1, 0); }
    out.push(new Field(geo, plant ? lit({ side: THREE.DoubleSide, up: 'position.y', wind: low ? 0 : kind === 'reed' ? .075 : .05, far, shiny: false, frag: `n=vec3(0.,1.,0.); alb*=${low ? '.95' : '.62+.62*min(vUp,1.)'};` }) : lit({ attr: 'attribute float aMat;', varying: 'varying float vM;', vert: 'vM=aMat;', layer: 'vM', scale: .7, far }), items, { reach: FAR[kind], far, extra: true, name: kind }));
  }
  yield; { // markers: evenly spaced just outside the rail, so the next bend shows in the headlamps
    const items = [], snow = theme === 'snow'; for (let s = 16; s < n - 6; s += 14) for (const sd of [1, -1]) { const d = sd * (w[s] / 2 + SHOULDER + (snow ? 2.3 : .62)), X = x[s] + Math.cos(h[s]) * d, Z = z[s] - Math.sin(h[s]) * d; if (clear(X, Z, snow ? 2.2 : .55)) items.push([X, y[s] - .05, Z, h[s], 1, snow ? 1.45 : 1, 1, 1, 1, 0]); }
    const far = { value: FAR.marker }; out.push(new Field(SHAPES.marker(POST).geo(), lit({ attr: 'attribute float aMat;', varying: 'varying float vM;', vert: 'vM=aMat;', layer: 'vM>8.?0.:vM', far, frag: 'if(vM>8.){ vec3 e=vP-uCar; float f=dot(e,uCarF), q=length(e-uCarF*f), k=smoothstep(.7,.1,q/(f+2.))*smoothstep(2.,8.,f)*smoothstep(110.,30.,f)*uHead; add+=vec3(.95,.93,.80)*k*.9; emi=k*.45; }' }), items, { reach: FAR.marker, far, extra: true, mirror: true, name: 'marker' }));
  }
  return out;
}
