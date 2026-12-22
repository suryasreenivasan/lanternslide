// A scripted driver. It only uses the four controls a player has. skill 0..1: how early it sets the car up and how tidy it is.
import { wrap } from './physics.js';
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export function makeDriver(o = {}) { return { skill: o.skill ?? 1, g: o.g ?? 8.5, keys: !!o.keys, line: o.line ?? .3, lean: o.lean ?? .5, fix: o.fix ?? 4, grip: !!o.grip, delay: o.delay || 0, hand: 0, cool: 0, steer: 0, inp: { steer: 0, throttle: 1, brake: 0, hand: 0 } }; }
/** delay: seconds between seeing and doing, for a stand-in that reacts like a person. */
export function drive(D, run, dt) {
  if (!D.delay) return think(D, run, dt);
  const q = D.queue ??= []; q.push({ ...think(D, run, dt) }); return q.length > D.delay / dt ? q.shift() : q[0];
}
function think(D, run, dt) {
  const c = run.course, car = run.car, p = run.pos, I = D.inp, at = s => clamp(Math.round(s), 0, c.n - 1);
  const v = Math.max(car.speed, 4), look = clamp(v * .62 + 3.5, 6, 22), i = at(p.s + look);
  // racing line: inside of the bend ahead
  const kk = c.k[at(p.s + look * .8)], line = clamp(kk * 60, -1, 1) * (c.w[i] / 2 - 2.6) * D.line;
  const tx = c.x[i] + Math.cos(c.h[i]) * line, tz = c.z[i] - Math.sin(c.h[i]) * line;
  const going = car.speed > 3 ? car.h + car.beta : car.h, err = wrap(Math.atan2(tx - car.x, tz - car.z) - going);
  // the fastest speed that still leaves room to slow for every bend in sight
  let safe = 40; for (let q = 0; q < 60; q += 3) { const k = Math.abs(c.k[at(p.s + q)]); if (k > .004) safe = Math.min(safe, Math.sqrt((D.grip ? 6.6 : D.g) / k + 2 * 5.5 * Math.max(0, q - 4))); }
  I.throttle = 1; I.brake = 0; I.hand = 0;
  const ang = car.beta;
  let st = err * 3;
  if (!D.grip) {
    // slide like a person does: lean on the wheel into the bend, then trim the path with small corrections
    const kn = c.k[at(p.s + v * .5)], turn = Math.abs(kn) > .009 ? Math.sign(kn) : 0;
    if (turn) st = turn * D.lean + err * D.fix;
    D.cool -= dt;
    if (turn && ang * -turn < .16 && v > 8 && D.cool <= 0 && D.hand <= 0) { D.hand = .3; D.cool = 1.1; }
    if (D.hand > 0) { D.hand -= dt; I.hand = 1; I.throttle = .3; st = turn || st; }
    if (Math.abs(ang) > .85) I.throttle = .45;
  }
  if (v > safe * 1.06) { I.throttle = Math.min(I.throttle, .2); if (v > safe * 1.15) I.brake = .7; } else if (v > safe) I.throttle = Math.min(I.throttle, .6);
  if (car.speed < 5) { I.brake = 0; I.throttle = 1; }
  if (D.keys) { I.steer = D.steer = st > (D.steer > 0 ? .22 : .5) ? 1 : st < (D.steer < 0 ? -.22 : -.5) ? -1 : 0; I.throttle = I.throttle > .5 ? 1 : 0; I.brake = I.brake ? 1 : 0; return I; }   // a keyboard: every control fully on or off
  D.steer += clamp(clamp(st, -1, 1) - D.steer, -8 * dt, 8 * dt); I.steer = D.steer;
  return I;
}
