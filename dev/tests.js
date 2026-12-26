// Scripted-driver checks. Nothing here draws: it is the same car and the same rules the game uses.
import * as P from '../js/physics.js';
import { COURSES, buildCourse, closest } from '../js/course.js';
import { makeRun, stepRun, resetRun } from '../js/run.js';
import { makeDriver, drive } from '../js/driver.js';
import { CARS, GRADES, LOOKS, carFor, checked, specOf } from '../js/garage.js';
const { DT, makeCar, placeCar, stepCar } = P, deg = r => r * 180 / Math.PI;
const out = []; const ok = (name, pass, note = '') => out.push([!!pass, name, String(note)]);
const flat = (assist = 1) => ({ grip: [1, 1, 1, 1], slope: [0, 0], assist, dragOff: 0 });
/** Drive on an endless flat car park. fn(t, car) returns the controls. */
export function park(secs, fn, assist = 1, v0 = 14, K) {
  const c = Object.assign(placeCar(makeCar(), 0, 0, 0, v0), { K }), e = flat(assist), log = [];
  for (let i = 0; i < secs / DT; i++) { const t = i * DT; stepCar(c, { steer: 0, throttle: 0, brake: 0, hand: 0, ...fn(t, c) }, e); if (i % 24 === 0) log.push({ t, b: deg(c.beta), v: c.speed, r: deg(c.r), h: c.h, x: c.x, z: c.z }); }
  return { c, log };
}
// What a beginner does: steer, tap the handbrake, keep the throttle down, keep holding the same key.
export const beginner = side => t => ({ steer: side, throttle: 1, hand: t > .5 && t < .95 ? 1 : 0 });
export function course(id, o = {}) {
  const def = COURSES.find(c => c.id === id), run = makeRun(buildCourse(def), o), D = makeDriver(o), ev = {}, log = []; run.onEvent = (t, d) => { ev[t] = (ev[t] || 0) + 1; if (o.log) log.push([+run.t.toFixed(1), Math.round(run.pos.s), t, JSON.stringify(d).slice(0, 60)]); };
  let hash = 0, n = 0; while (!run.done && run.t < 200 && n++ < 240 * 210) { stepRun(run, drive(D, run, DT)); if (o.trace && n % 60 === 0) log.push([+run.t.toFixed(2), Math.round(run.pos.s), 'v' + run.car.speed.toFixed(1), 'b' + deg(run.car.beta).toFixed(0), 'd' + run.pos.d.toFixed(1), 'st' + D.inp.steer.toFixed(2), 'h' + run.heat.toFixed(2), 'k' + (run.course.k[run.pos.i] * 100).toFixed(1)].join(' ')); }
  const c = run.car; hash = [c.x, c.z, c.h, run.score].join();
  return { id, done: run.done, t: +run.t.toFixed(1), score: run.score, medal: run.medal, lit: run.litCount, of: run.course.lanterns.length, bestMult: run.bestMult, blown: run.blown, hits: run.hits, late: +run.late.toFixed(1), smash: ev.smash || 0, slain: run.slain, chain: +run.bestChainT.toFixed(1), len: run.course.n, caught: run.caught, near: run.beast && Math.round(run.beast.near), ev, hash, log };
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
  // the six cars
  const line = K => park(16, () => ({ throttle: 1 }), 1, 0, K).log, quick = GRADES.map((_, n) => line(specOf(n)).find(l => l.v > 25).t), fast = GRADES.map((_, n) => Math.round(line(specOf(n)).at(-1).v * 3.6)), up = a => a.every((v, i) => !i || v > a[i - 1]);
  ok('every rank accelerates harder than the last', quick.every((v, i) => !i || v <= quick[i - 1]) && quick[0] > quick[5] + .8, quick.map(v => v.toFixed(1)).join(' ') + ' s to 90 km/h'); ok('every rank has a higher top speed', up(fast), fast.join(' ') + ' km/h');
  const held = GRADES.map((_, n) => park(9, beginner(1), 1, 14, specOf(n))), an = held.map(h => h.log.filter(l => l.t > 2.5).map(l => Math.abs(l.b))); ok('every rank holds a slide from one key', an.every(q => Math.min(...q) > 15 && Math.max(...q) < 62), an.map(q => Math.round(Math.max(...q))).join(' ') + ' deg'); ok('and slides faster in a bend', up(held.map(h => h.c.speed)), held.map(h => h.c.speed.toFixed(1)).join(' ') + ' m/s');
  ok('one road each for E, D, C, B and A, and the rest are S', COURSES.map(c => GRADES[c.rank]).join('') === 'EDCBASSSSS'); ok('you may take a worse car, never a better one', carFor({ rank: 3 }) === 3 && carFor({ rank: 3 }, 1) === 1 && carFor({ rank: 1 }, 4) === 1 && carFor({ rank: 3 }, 'x') === 3); const bad = checked([{ paint: 99, wing: 'x', trim: 2 }, null]); ok('damaged saved looks are repaired', bad.length === 6 && bad[0].paint === CARS[0].look.paint && bad[0].trim === 2 && bad.every(o => LOOKS.every(([k, , l]) => l[o[k]])));
  // the chase
  const still = makeRun(buildCourse(COURSES[1]), { hunt: true }); for (let i = 0; i < 240 * 40 && !still.done; i++) stepRun(still, { steer: 0, throttle: i < 480 ? .6 : 0, brake: 0, hand: 0 }); ok('stop on the road and Rattlejaw gets you', still.caught && still.t > 8 && still.medal === 0, still.t.toFixed(1) + ' s');
  const calm = makeRun(buildCourse(COURSES[1])); for (let i = 0; i < 240 * 40; i++) stepRun(calm, { steer: 0, throttle: i < 480 ? .6 : 0, brake: 0, hand: 0 }); ok('but not with the chase turned off', !calm.caught && !calm.beast && !calm.things.length);
  // walls never kill, however many: only the clock does
  const sit = (hunt, set = () => { }) => { const r = makeRun(buildCourse(COURSES[1]), { hunt, spec: specOf(1) }), ev = {}; let when = 0; r.onEvent = e => { ev[e] = (ev[e] || 0) + 1; }; for (let i = 0; i < 240 * 60 && !r.done; i++) { stepRun(r, { steer: 0, throttle: i < 480 ? .8 : 0, brake: 0, hand: 0 }); if (!when && r.late > 2.5) when = r.t; set(r, i); } return { r, ev, when }; };
  const slow = sit(true, r => { r.gift = 500; }); ok('sit still and he does not wait for the clock', slow.r.caught && slow.r.t < 16, `caught at ${slow.r.t.toFixed(1)} s with the clock held far ahead`);
  const race = halt => { const r = makeRun(buildCourse(COURSES[5]), { hunt: true, spec: specOf(5) }), D = makeDriver({ grip: true }); let n = 0, near = 99, t = 0; r.onEvent = e => { if (e === 'scare') n++; }; while (!r.done && r.t < 90) { r.gift = 500; if (halt && n && r.beast.gap < 16) t = t || r.t; stepRun(r, t ? { steer: 0, throttle: 0, brake: r.car.u > 1 ? 1 : 0, hand: 0 } : drive(D, r, DT)); if (r.beast) near = r.beast.near; } return { r, n, near, t }; };
  const run1 = race(false), run2 = race(true); ok('keep moving and his rushes never reach you', !run1.r.caught && run1.n > 0 && run1.near < 16 && run1.near > 7, `${run1.n} rushes, closest ${run1.near.toFixed(1)} m`);
  ok('stop while he is right behind you and he eats you, however far ahead of bronze', run2.t > 0 && run2.r.caught && run2.r.t - run2.t < 5, `${(run2.r.t - run2.t).toFixed(1)} s after braking`);
  const lamps = sit(true, (r, i) => { if (i > 240 * 4 && i % 5 === 0) { const q = r.lit.findIndex(v => !v); if (q >= 0) r.lit[q] = 1; } }); ok('enough lanterns kill him', lamps.r.slain && lamps.ev.slain === 1 && !lamps.r.caught);
  const over = sit(true, r => { r.gift = -900; }); ok('far too late still catches you cleanly', over.r.caught && Number.isFinite(over.r.beast.s) && Number.isFinite(over.r.truth));
  const run3 = makeRun(buildCourse(COURSES[5]), { hunt: true, spec: specOf(5) }), D3 = makeDriver({ grip: true }); let slowest = 99, trail = 0, mine = 0, his = 0; const paces = [[0, 0], [0, 0]]; while (!run3.done && run3.t < 90) { run3.gift = 500; const a = run3.beast?.walked, p = run3.pos.s; stepRun(run3, drive(D3, run3, DT)); if (run3.beast && run3.beast.here && !run3.done) { const w = (run3.beast.walked - a) / DT; slowest = Math.min(slowest, w); trail = Math.max(trail, run3.beast.gap); his += w * DT; const kk = Math.abs(run3.course.k[Math.round(run3.beast.s)]), z = kk > .03 ? 0 : kk < .008 ? 1 : 2; if (z < 2) { paces[z][0] += w; paces[z][1]++; } mine += run3.pos.s - p; } }
  ok('he runs as fast as you do and is never more than 15 metres back', slowest > 4 && trail <= 15.1 && his > mine * .85, `slowest ${(slowest * 3.6).toFixed(0)} km/h, furthest back ${trail.toFixed(0)} m`);
  const [tb, st] = paces.map(f => f[0] / Math.max(1, f[1]) * 3.6); ok('he slows down for bends and charges on the straights', paces[0][1] > 100 && paces[1][1] > 100 && tb < st * .9, `${tb.toFixed(0)} km/h in tight bends, ${st.toFixed(0)} on straights`);
  // lift off or brake on a straight: he keeps coming. On every road, from the first straight after he has caught up
  const lift = brake => COURSES.slice(1).map(d => { const c = buildCourse(d), r = makeRun(c, { hunt: true, spec: specOf(d.rank) }), D = makeDriver({ grip: true }); let t = 0, his = 0, low = 99, mine = 0, bend = 0;
    while (!r.done && r.t < 90) { r.gift = 500; r.tossT = 9; r.scareT = 9; const s = Math.round(r.pos.s); let clear = s + 35 < c.finish; for (let q = s - 3; q < s + 35 && clear; q++) clear = Math.abs(c.k[q]) < .008; if (!t && clear && r.beast?.here && r.car.speed > 11) { t = r.t; his = r.beast.v; mine = r.car.speed; }
      stepRun(r, t ? { steer: 0, throttle: 0, brake, hand: 0 } : drive(D, r, DT)); if (t) { if (r.beast.v < low) low = r.beast.v; if (r.t > t + 10) break; } } return { id: d.id, t, caught: r.caught, took: r.t - t, keeps: low / his, slowed: r.car.speed / mine }; }).filter(q => q.t);
  const lifts = lift(0), stops = lift(.6), say = a => a.map(q => `${q.id} ${q.caught ? q.took.toFixed(1) + ' s' : 'away'} ${Math.round(q.keeps * 100)}%`).join(', ');
  ok('brake on a straight and he does not slow down with you: he has you in moments', stops.length >= 4 && stops.every(q => q.caught && q.took < 2.5 && q.keeps > .5), say(stops)); ok('coasting until you are slow gets you caught too', lifts.length >= 4 && lifts.every(q => q.caught || q.slowed > .8), say(lifts));
  // what he throws
  const th = makeRun(buildCourse(COURSES[1]), { hunt: true, spec: specOf(1) }), evs = {}; let v0 = 0, v1 = 0; th.onEvent = (e, d) => { evs[e] = (evs[e] || 0) + 1; if (e === 'smash') v1 = Math.hypot(th.car.u, th.car.v); }; const Dt = makeDriver({ grip: true }); for (let i = 0; i < 240 * 40 && !th.done && !v1; i++) { const q = th.things[0]; if (q && q.t > 1.2 && !q.hit) { q.x = th.car.x + Math.sin(th.car.h) * 2; q.z = th.car.z + Math.cos(th.car.h) * 2; } v0 = th.car.speed; stepRun(th, drive(Dt, th, DT)); }
  ok('hitting a crate or sign slows you for a while', evs.toss > 0 && evs.smash === 1 && v1 < v0 * .8 && th.slowT > 2.9, `${(v0 * 3.6).toFixed(0)} to ${(v1 * 3.6).toFixed(0)} km/h`);
  // keys read 30 times a second, as in the game, and seven slightly different steady drivers; then two who react a fifth and a quarter of a second late
  const chased = (hz, o, d, c) => { const r = makeRun(c, { hunt: true, spec: specOf(d.rank) }), D = makeDriver({ keys: true, ...o }); let i; for (let n = 0; !r.done && r.t < 150; n++) { if (n % hz === 0) i = { ...drive(D, r, hz * DT) }; stepRun(r, i); } return r.caught; };
  const roads = COURSES.map(d => [d, buildCourse(d)]), eaten = kinds => roads.map(([d, c]) => kinds.filter(([hz, o]) => chased(hz, o, d, c)).length), sum = a => a.reduce((x, y) => x + y, 0);
  const fair = eaten([[8, {}], [4, {}], [8, { lean: .6 }], [8, { fix: 3.5 }], [8, { line: .2 }], [8, { g: 8 }], [8, { delay: .05 }]]), late = eaten([[8, { delay: .2 }], [8, { delay: .25 }]]);
  ok('steady drivers of all kinds nearly always get away', sum(fair) <= 7 && Math.max(...fair) <= 3, `${sum(fair)} of 70 caught, by road ${fair.join(' ')}`); ok('hesitant ones hardly ever do', sum(late) >= 14, `${sum(late)} of 20 caught`);
  // same inputs, same run
  const h1 = course('yard').hash, h2 = course('yard').hash; ok('same inputs give exactly the same run', h1 === h2, h1);
  // courses
  for (const d of COURSES) {
    const c = buildCourse(d), m = closest(c); ok(`${d.name}: the road never runs into itself`, m[0] > 7, `closest ${m[0].toFixed(1)} m, ${c.n} m long, ${c.lanterns.length} lanterns`);
    const e = course(d.id); ok(`${d.name}: a sliding driver finishes`, e.done && e.medal >= 1, `${e.t} s, ${e.score} points, medal ${e.medal}, ${e.lit}/${e.of} lit, x${e.bestMult}, ${e.blown} blown out, ${e.hits} touches`);
    const q = course(d.id, { keys: true }); ok(`${d.name}: so does one using only on-off keys`, q.done && q.blown <= 3, `${q.t} s, ${q.score} points, medal ${q.medal}, ${q.lit} lit, ${q.blown} blown out, ${q.hits} touches`);
    const b = course(d.id, { keys: true, hunt: true, spec: specOf(d.rank || 0) }); ok(`${d.name}: a steady driver in the right car gets away from Rattlejaw`, b.done && !b.caught && b.medal >= 1, `${b.t} s, medal ${b.medal}, closest ${b.near} m`);
    const s = course(d.id, { keys: true, delay: .25 }); ok(`${d.name}: and one who reacts a quarter of a second late`, s.done, `${s.t} s, ${s.score} points, medal ${s.medal}, ${s.lit} lit, ${s.blown} blown out, ${s.hits} touches`);
    const u = course(d.id, { keys: true, assist: 0 }); ok(`${d.name}: it can be finished with the driving help off`, u.done, `${u.t} s, ${u.score} points, medal ${u.medal}, ${u.blown} blown out, ${u.ev.rescue || 0} rescues`);
    const f = course(d.id, { grip: true }); ok(`${d.name}: careful driving finishes but is worth bronze at most`, f.done && f.score < d.medals[0] && f.medal < 2, `${f.t} s, ${f.score} points`);
  }
  return out;
}
window.runAll = all; window.ready = true;
