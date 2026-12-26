// What Rattlejaw throws: a wooden crate and a milepost, built from numbers. run.js decides where they land; this draws the flight, the landing and the smash.
import { THREE, Mesher, lit, col } from './kit.js';
import { RULES } from '../run.js';
const WOOD = col(0xb9824a), PLANK = col(0x7d5230), WHITE = col(0xf2efe4), RED = col(0xd8402c), POST = col(0x8a93a6), DARK = col(0x20263a);
function crate() { const m = new Mesher(); m.box(0, .6, 0, 1.1, 1.1, 1.1, WOOD, 3); for (const y of [.09, 1.11]) for (const s of [1, -1]) { m.box(0, y, .55 * s, 1.24, .16, .12, PLANK, 3); m.box(.55 * s, y, 0, .12, .16, 1.24, PLANK, 3); } for (const x of [1, -1]) for (const z of [1, -1]) m.box(.56 * x, .6, .56 * z, .14, 1.16, .14, PLANK, 3); return m; }
function sign() { const m = new Mesher(); m.box(0, .9, 0, .12, 1.8, .12, POST, 5); m.box(0, 1.75, -.09, 1.35, .9, .06, WHITE, 5); for (const y of [1.33, 2.17]) m.box(0, y, -.1, 1.35, .09, .08, RED); for (const x of [-.65, .65]) m.box(x, 1.75, -.1, .08, .9, .08, RED);
  // a number on the side you see: 13
  const n = (x, y, w, h) => m.box(x, y, -.135, w, h, .03, DARK); n(.26, 1.75, .09, .5); for (const y of [1.96, 1.75, 1.54]) n(-.17, y, .3, .085); n(-.29, 1.75, .09, .5); return m; }
export class Things {
  constructor() { this.group = new THREE.Group(); const mat = lit({ side: THREE.DoubleSide, attr: 'attribute float aMat;', varying: 'varying float vM;', vert: 'vM=aMat;', layer: 'vM', scale: .9, local: true, frag: 'add+=alb*.22; if(vM>4.5) metal=.25;' }); this.pool = {}; for (const [k, f] of [['crate', crate], ['sign', sign]]) { const g = f().geo(); this.pool[k] = [0, 1].map(() => { const o = new THREE.Mesh(g, mat); o.visible = false; o.frustumCulled = false; this.group.add(o); return o; }); } }
  /** Puts every thrown object where it is now. */
  update(list) {
    const n = { crate: 0, sign: 0 }; for (const k in this.pool) for (const o of this.pool[k]) o.visible = false;
    for (const t of list) { const o = this.pool[t.kind][n[t.kind]++]; if (!o) continue; o.visible = true; o.rotation.set(0, t.h, 0);
      if (t.hit) { const q = t.t - t.hit; o.position.set(t.x + t.vx * 1.1 * q, t.y + 5.5 * q - 6 * q * q, t.z + t.vz * 1.1 * q); o.rotation.x = q * 9; o.rotation.z = q * 5; if (o.position.y < t.y - 1) o.visible = false; }
      else if (t.t < RULES.fly) { const q = t.t / RULES.fly, f = t.from; o.position.set(f[0] + (t.x - f[0]) * q, f[1] + (t.y - f[1]) * q + 4 * 5.5 * q * (1 - q), f[2] + (t.z - f[2]) * q); o.rotation.x = (1 - q) * 11; o.rotation.z = (1 - q) * 4; }
      else { const q = t.t - RULES.fly; o.position.set(t.x, t.y, t.z); o.rotation.z = Math.exp(-q * 5) * Math.sin(q * 22) * .22 + (t.kind === 'sign' ? .09 : 0); } }
  }
}
