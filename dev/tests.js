// Scripted-driver checks. Nothing here draws: it is the same car and the same rules the game uses.
import * as P from '../js/physics.js';
import { COURSES, buildCourse, closest } from '../js/course.js';
import { makeRun, stepRun, resetRun } from '../js/run.js';
import { makeDriver, drive } from '../js/driver.js';
const { DT, makeCar, placeCar, stepCar } = P, deg = r => r * 180 / Math.PI;
const out = []; const ok = (name, pass, note = '') => out.push([!!pass, name, String(note)]);
const flat = (assist = 1) => ({ grip: [1, 1, 1, 1], slope: [0, 0], assist, dragOff: 0 });
/** Drive on an endless flat car park. fn(t, car) returns the controls. */
export function park(secs, fn, assist = 1, v0 = 14) {
  const c = placeCar(makeCar(), 0, 0, 0, v0), e = flat(assist), log = [];
  for (let i = 0; i < secs / DT; i++) { const t = i * DT; stepCar(c, { steer: 0, throttle: 0, brake: 0, hand: 0, ...fn(t, c) }, e); if (i % 24 === 0) log.push({ t, b: deg(c.beta), v: c.speed, r: deg(c.r), h: c.h, x: c.x, z: c.z }); }
  return { c, log };
}
// What a beginner does: steer, tap the handbrake, keep the throttle down, keep holding the same key.
export const beginner = side => t => ({ steer: side, throttle: 1, hand: t > .5 && t < .95 ? 1 : 0 });
export function course(id, o = {}) {
  const def = COURSES.find(c => c.id === id), run = makeRun(buildCourse(def), o), D = makeDriver(o), ev = {}, log = []; run.onEvent = (t, d) => { ev[t] = (ev[t] || 0) + 1; if (o.log) log.push([+run.t.toFixed(1), Math.round(run.pos.s), t, JSON.stringify(d).slice(0, 60)]); };
  let hash = 0, n = 0; while (!run.done && run.t < 200 && n++ < 240 * 210) { stepRun(run, drive(D, run, DT)); if (o.trace && n % 60 === 0) log.push([+run.t.toFixed(2), Math.round(run.pos.s), 'v' + run.car.speed.toFixed(1), 'b' + deg(run.car.beta).toFixed(0), 'd' + run.pos.d.toFixed(1), 'st' + D.inp.steer.toFixed(2), 'h' + run.heat.toFixed(2), 'k' + (run.course.k[run.pos.i] * 100).toFixed(1)].join(' ')); }
  const c = run.car; hash = [c.x, c.z, c.h, run.score].join();
  return { id, done: run.done, t: +run.t.toFixed(1), score: run.score, medal: run.medal, lit: run.litCount, of: run.course.lanterns.length, bestMult: run.bestMult, blown: run.blown, hits: run.hits, chain: +run.bestChainT.toFixed(1), len: run.course.n, ev, hash, log };
}
window.T = { P, park, beginner, course, COURSES, buildCourse, closest, deg };

export function all() {
  out.length = 0; const max = (a, f) => Math.max(...a.map(f)), min = (a, f) => Math.min(...a.map(f));
  // tyre
  const g = s => P.grip(s, .17, 1.42);
  ok('tyre grip peaks at its peak slip', g(.17) > .999 && g(.08) < .95 && g(.17) > g(.3), [g(.08), g(.17), g(.3)].map(x => x.toFixed(2)));
  ok('tyre grip falls off when it slides', g(1) < .92 && g(1) > .55, g(1).toFixed(2));
  // weight transfer
  let r = park(1.2, () => ({ brake: 1 }), 1, 25); ok('braking loads the front tyres', r.c.load[0] > r.c.load[2] * 1.25, r.c.load.map(Math.round));
  r = park(1.2, () => ({ steer: .5, throttle: .4 }), 1, 16); ok('turning left loads the right side', r.c.load[1] > r.c.load[0] * 1.2, r.c.load.map(Math.round));
  r = park(8, () => ({ throttle: 1 }), 1, 0); ok('drives straight and quickly', Math.abs(r.c.x) < .01 && r.c.speed > 24, r.c.speed.toFixed(1) + ' m/s after 8 s');
  // beginner drift
  for (const side of [1, -1]) {
    r = park(9, beginner(side)); const late = r.log.filter(l => l.t > 2.5);
    ok(`one held key and a handbrake tap holds a slide (${side > 0 ? 'left' : 'right'})`, min(late, l => Math.abs(l.b)) > 15 && max(late, l => Math.abs(l.b)) < 62, `angle ${min(late, l => Math.abs(l.b)).toFixed(0)} to ${max(late, l => Math.abs(l.b)).toFixed(0)} deg, speed ${late.at(-1).v.toFixed(1)}`);
    const spread = max(late.filter(l => l.t > 5), l => Math.abs(l.b)) - min(late.filter(l => l.t > 5), l => Math.abs(l.b)); ok('  and it is steady', spread < 8, spread.toFixed(1) + ' deg of wander');
  }
  const t0 = park(4, beginner(1)).log.find(l => Math.abs(l.b) > 15); ok('sliding within a second of the tap', t0 && t0.t < 1.9, t0 && t0.t.toFixed(2) + ' s');
  for (const v of [10, 20, 28]) { const l = park(2, t => ({ steer: 1, throttle: 1, hand: t < .6 ? 1 : 0 }), 1, v).log.find(l => Math.abs(l.b) > 12); ok(`handbrake at ${Math.round(v * 3.6)} km/h swings the tail out at once`, l && l.t <= .6, l && l.t.toFixed(1) + ' s'); }
  // throttle steering
  const thr = th => park(6, t => t < 2.5 ? beginner(1)(t) : { steer: 1, throttle: th }).log.at(-1); const a = thr(1), b = thr(.35);
  ok('more throttle, more angle', Math.abs(a.b) > Math.abs(b.b) + 4, `${a.b.toFixed(0)} deg at full, ${b.b.toFixed(0)} at a third`);
  // recovery
  r = park(6, t => t < 2.8 ? beginner(1)(t) : { throttle: .5 }); let l = r.log.at(-1); const back = r.log.find(q => q.t > 2.8 && Math.abs(q.b) < 6); ok('let go of the wheel and it straightens out', Math.abs(l.b) < 4 && back && back.t < 4.6, `${back && (back.t - 2.8).toFixed(1)} s`);
  let spins = 0, n = 0; for (const v of [11, 15, 19, 23]) for (const hb of [.3, .5, .8]) { n++; r = park(6, t => ({ steer: t < 2 ? 1 : 0, throttle: t < 2 ? 1 : .4, hand: t > .4 && t < .4 + hb ? 1 : 0 }), 1, v); if (max(r.log, q => Math.abs(q.b)) > 100) spins++; }
  ok('clumsy handbrake pulls are caught, not spun', spins <= 1, `${spins} spins in ${n}`);
  r = park(6, t => ({ steer: 1, throttle: 1, hand: t > .4 && t < 2.6 ? 1 : 0 }), 0, 22); ok('but the car can be spun if you ask for it (help off)', max(r.log, q => Math.abs(q.b)) > 80, max(r.log, q => Math.abs(q.b)).toFixed(0) + ' deg');
  // linking
  r = park(12, t => { const p = t < 1 ? 0 : Math.floor((t - 1) / 2.2), s = p % 2 ? -1 : 1; return { steer: s, throttle: 1, hand: t > .4 && t < .8 ? 1 : 0 }; });
  const signs = []; for (const q of r.log) if (Math.abs(q.b) > 14 && Math.sign(q.b) !== signs.at(-1)) signs.push(Math.sign(q.b)); ok('swinging the wheel links left to right with no handbrake', signs.length >= 4 && max(r.log, q => Math.abs(q.b)) < 75, `${signs.length} slides linked, max ${max(r.log, q => Math.abs(q.b)).toFixed(0)} deg`);
  // same inputs, same run
  const h1 = course('yard').hash, h2 = course('yard').hash; ok('same inputs give exactly the same run', h1 === h2, h1);
  // courses
  for (const d of COURSES) {
    const c = buildCourse(d), m = closest(c); ok(`${d.name}: the road never runs into itself`, m[0] > 7, `closest ${m[0].toFixed(1)} m, ${c.n} m long, ${c.lanterns.length} lanterns`);
    const e = course(d.id); ok(`${d.name}: a sliding driver finishes`, e.done && e.medal >= 1, `${e.t} s, ${e.score} points, medal ${e.medal}, ${e.lit}/${e.of} lit, x${e.bestMult}, ${e.blown} blown out, ${e.hits} touches`);
    const q = course(d.id, { keys: true }); ok(`${d.name}: so does one using only on-off keys`, q.done && q.blown <= 3, `${q.t} s, ${q.score} points, medal ${q.medal}, ${q.lit} lit, ${q.blown} blown out, ${q.hits} touches`);
    const s = course(d.id, { keys: true, delay: .25 }); ok(`${d.name}: and one who reacts a quarter of a second late`, s.done, `${s.t} s, ${s.score} points, medal ${s.medal}, ${s.lit} lit, ${s.blown} blown out, ${s.hits} touches`);
    const u = course(d.id, { keys: true, assist: 0 }); ok(`${d.name}: it can be finished with the driving help off`, u.done, `${u.t} s, ${u.score} points, medal ${u.medal}, ${u.blown} blown out, ${u.ev.rescue || 0} rescues`);
    const f = course(d.id, { grip: true }); ok(`${d.name}: careful driving finishes but wins nothing`, f.done && f.score < d.medals[0], `${f.t} s, ${f.score} points`);
  }
  return out;
}
window.runAll = all; window.ready = true;
