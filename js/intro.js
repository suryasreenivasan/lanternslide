// The opening picture: the car drops an inside wheel into the gutter of a mountain hairpin, time stops, and the title lights up.
import { THREE, clamp, lerp, smooth } from './gfx/kit.js';
import { makeRun } from './run.js';
import { locate } from './course.js';
const HIT = 1.7, SPEED = 17, ANGLE = .62, NAME = 'Lanternslide';
export class Intro {
  constructor(course, view, title, calm) {
    this.c = course; this.view = view; this.title = title; this.box = title.parentElement; this.run = makeRun(course); this.t = 0; this.held = 0; this.shown = 0;
    this.eye = new THREE.Vector3(); this.aim = new THREE.Vector3(); this.pick(2); view.reset();
    title.replaceChildren(...[...NAME].map((ch, i) => { const e = document.createElement('i'); e.textContent = ch; if (i > 6) e.className = 'e'; return e; })); this.box.classList.remove('lit');
    this.calm = calm;
  }
  /** Before it is first shown: draw one frame, or with calm motion the whole slide, so it opens on the finished picture. */
  *warm() { if (!this.calm) { this.frame(0, true); return; } while (this.t < HIT) { this.frame(1 / 30, true); yield; } this.held = 9; this.frame(0, true); }
  /** Which hairpin: the sharp bends of the road, in order. */
  pick(q) {
    const c = this.c, bends = []; for (let i = 1; i < c.n; i++) { const on = Math.abs(c.k[i]) > .045; if (on && !(Math.abs(c.k[i - 1]) > .045)) bends.push([i, i]); if (on) bends.at(-1)[1] = i; }
    const b = bends[q % bends.length]; this.mid = b[0] + (b[1] - b[0]) * .52; this.side = Math.sign(c.k[Math.round(this.mid)]);
    c.lanterns.forEach(l => this.run.lit[l.i] = l.s < this.mid - 4 && l.s > this.mid - 90 ? 2 : 0);
  }
  at(s, d, out) { const c = this.c, i = clamp(Math.floor(s), 0, c.n - 2), f = s - i, L = a => a[i] + (a[i + 1] - a[i]) * f, h = L(c.h); return out.set(L(c.x) + Math.cos(h) * d, L(c.y), L(c.z) - Math.sin(h) * d); }
  frame(dt, still) {
    const v = this.view, c = this.c, r = this.run, car = r.car, sd = this.side, was = this.t, slow = this.t < HIT - .12 ? 1 : .3; this.t = Math.min(HIT, this.t + dt * slow); const step = this.t - was, done = this.t >= HIT, k = this.t; if (done) this.held += dt;
    const s = this.mid - (HIT - k) * SPEED, i = Math.round(s), a = ANGLE * smooth(.1, .75, k) * sd, half = c.w[i] / 2, d = sd * lerp(-.5, half - .78, smooth(.2, HIT - .15, k)), p = this.at(s, d, this.p ??= new THREE.Vector3()), road = c.h[i] + (s - i) * c.k[i], h = road + a;
    // a car in a steady slide, posed rather than simulated
    Object.assign(car, { x: p.x, z: p.z, h, beta: -a, speed: SPEED, u: SPEED * Math.cos(a), v: -SPEED * Math.sin(a), r: c.k[i] * SPEED, delta: -a * .85, throttle: 1, roll: -sd * .045, pitch: -.01, w: 70, wf: SPEED / .31 }); car.wheelSlip = [4, 4, 17, 17].map(q => q * Math.abs(a) / ANGLE);
    locate(c, p.x, p.z, i, r.pos, 12); r.alive = r.sliding = k > .4; r.breath = 9; r.heat = .72 * smooth(.4, 1.2, k); r.scrape = k > HIT - .22 ? .1 : 0; r.gapSide = sd;
    const drop = smooth(HIT - .5, HIT - .3, k), e = done ? Math.min(1, this.held / 14) : 0, tall = clamp(1.3 - v.cam.aspect, 0, .85);
    // low, just ahead of the car on the inside, looking back up the road
    this.at(this.mid + 9.6 + tall * 6 - e * .6 - (1 - smooth(0, HIT, k)) * 2.5, sd * (half - 2.6 + e * .9 - tall), this.eye); this.eye.y += 2.7 + e * .2 + tall * .9; this.at(this.mid - .4, sd * (half - 2.9 + tall * 1.4), this.aim); this.aim.y += -.55 - tall * .7;
    if (!still) v.time += dt - step;                                                                     // the flame keeps moving while everything else stands still
    v.frame(r, { x: p.x, z: p.z, h }, step, { mode: 'poster', eye: this.eye, aim: this.aim, fov: 47 + tall * 10, frozen: done, tilt: { drop: .07 * drop, roll: sd * .085 * drop, pitch: .035 * drop } });
    if (done) { const n = Math.min(NAME.length, Math.floor(this.held / .07)); while (this.shown < n) this.title.children[this.shown++].classList.add('lit'); if (this.held > 1.1) this.box.classList.add('lit'); }
  }
}
