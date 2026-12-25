// One run of one course: the car, the road, the rails, and the rules of the flame. Pure logic, same inputs = same run.
import { DT, CAR, makeCar, placeCar, stepCar } from './physics.js';
import { locate, SHOULDER } from './course.js';
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;

export const RULES = {
  minAngle: 0.2, minSpeed: 6.5,          // what counts as sliding
  breath: 2.2,                           // seconds the flame lives without a slide
  blow: 6,                             // metres a second into a wall that blows it out
  need: [0, 0.38, 0.66],                 // flame needed for low, tall and sky lanterns
  maxMult: 8,
  wake: 4, late: 3, catch: 6.5, far: 12.5, most: 15, stall: .5, claws: 7, // the chase: seconds before it wakes, how many seconds behind the bronze time it runs, and how close behind (metres, middle to middle) it eats you; it runs far behind you and never more than most; stall is how many seconds you may be almost stopped; claws is its grip in a bend
  scare: [9, 19], close: 9.5, stay: 3.4, // now and then it rushes up this close for this long. Keep moving and it falls back; slow down and it has you
  toss: [8, 15], fly: 1.15, slow: 3,     // it throws things over you: seconds between throws, seconds in the air, seconds you are slowed for if you hit one
  gift: .3, beat: .6,                    // seconds every lantern buys you, and the share of the lanterns that finishes it off
};
/** How far the flame reaches. A bigger flame lights lanterns further away. */
export const reach = heat => 4.7 + 6.3 * heat;

export function makeRun(course, opts = {}) {
  const run = { course, car: Object.assign(makeCar(), { K: opts.spec }), assist: opts.assist ?? 1, hunt: !!opts.hunt, events: [], onEvent: null, pos: {}, q: {}, lit: new Uint8Array(course.lanterns.length) };
  resetRun(run); return run;
}
export function resetRun(run) {
  const c = run.course, s = c.start;
  placeCar(run.car, c.x[s], c.z[s], c.h[s]);
  run.lit.fill(0);                       // 0 dark, 1 lit but not kept, 2 kept
  Object.assign(run, { t: 0, step: 0, going: false, done: false, idx: s, far: s, next: 0, gate: 0, heat: 0, breath: 0, alive: false, sliding: false, side: 0, sideT: 0, slideT: 0,
    mult: 1, links: 0, chainLit: 0, pot: 0, score: 0, bestChain: 0, bestMult: 1, bestAngle: 0, chainT: 0, bestChainT: 0, lost: 0, blown: 0, hook: 0, hookT: 0, beast: null, caught: false, gap: 9, gapSide: 0, scrape: 0, hits: 0, late: 0, gift: 0, slain: false, burn: 0, truth: s, scareT: 11, tossT: 7, slowT: 0, things: [], seed: c.def.seed * 7919 % 2147483647, wrongT: 0, stuck: 0 });
  locate(c, run.car.x, run.car.z, s, run.pos, 12);
}
const emit = (run, type, data) => { if (run.onEvent) run.onEvent(type, data || {}); };

function keep(run, how) {
  const pot = Math.round(run.pot); run.score += pot;
  if (pot > run.bestChain) run.bestChain = pot;
  let n = 0; for (let i = 0; i < run.lit.length; i++) if (run.lit[i] === 1) { run.lit[i] = 2; n++; }
  run.pot = 0; emit(run, 'keep', { how, pot, n });
}
function endChain(run) { run.alive = false; run.heat = 0; run.mult = 1; run.links = 0; run.chainLit = 0; run.side = 0; run.sideT = 0; run.breath = 0; run.chainT = 0; }
export function blowOut(run, why) {
  if (!run.alive) return;
  let n = 0; for (let i = 0; i < run.lit.length; i++) if (run.lit[i] === 1) { run.lit[i] = 0; n++; }
  const pot = Math.round(run.pot); run.lost += pot; run.blown++; run.pot = 0; endChain(run); emit(run, 'out', { why, pot, n });
}

const env = { grip: [1, 1, 1, 1], slope: [0, 0], assist: 1, dragOff: 0 };
export function stepRun(run, input) {
  const c = run.course, car = run.car, K = CAR;
  if (!run.going && !run.done && (input.throttle > .05 || input.brake > .05)) { run.going = true; emit(run, 'go'); }
  const p = run.pos, rel = car.h - p.h, sh = Math.sin(car.h), ch = Math.cos(car.h);
  // ground under each tyre
  let off = 0, hook = 0; const wet = c.def.wet || 1, k = c.k[p.i];
  for (let i = 0; i < 4; i++) {
    const fx = i < 2 ? K.a : -K.b, fy = i % 2 ? -K.track / 2 : K.track / 2, d = p.d + fx * Math.sin(rel) + fy * Math.cos(rel);
    const rough = Math.abs(d) > p.half; env.grip[i] = (rough ? .8 : 1) * wet;
    // a wheel dropped in the gutter on the inside of a bend hooks there and helps pull the car round
    if (rough && c.def.gutter && d * k > 0 && Math.abs(k) > .02 && Math.abs(d) < p.half + .92) hook++; else off += rough ? .25 : 0;
  }
  hook = car.speed > 6 ? Math.min(hook, 2) / 2 : 0; run.hook += (hook - run.hook) * Math.min(1, DT * 14); env.hook = run.hook * .16 * Math.sign(k) * Math.cos(rel);
  if (hook && run.alive) { run.hookT += DT; if (run.hookT > .3 && run.hookT - DT <= .3) { const pts = 200 * run.mult; run.pot += pts; run.heat = Math.min(1, run.heat + .06); emit(run, 'gutter', { pts }); } } else run.hookT = Math.max(0, run.hookT - DT * .5);
  const g = c.g[p.i]; env.slope[0] = -g * Math.cos(rel); env.slope[1] = g * Math.sin(rel);
  env.assist = run.assist; env.dragOff = off;
  if (run.slowT > 0) input = { ...input, throttle: input.throttle * .45 };
  const inp = run.done ? { steer: input.steer, throttle: 0, brake: car.u > 1.6 ? .5 : 0, hand: car.u > 1.6 ? 0 : 1 } : input;
  stepCar(car, inp, env, DT);
  run.step++; if (run.going && !run.done) run.t = run.t + DT;

  locate(c, car.x, car.z, p.i, p);
  // rails: test the four corners of the body
  const cr = Math.cos(car.h - p.h), sr = Math.sin(car.h - p.h), lim = p.half + SHOULDER;
  let deep = 0, dx = 0, dy = 0, gapL = 9, gapR = 9;
  for (let i = 0; i < 4; i++) {
    const fx = i < 2 ? K.length / 2 : -K.length / 2, fy = i % 2 ? -K.width / 2 : K.width / 2, d = p.d + fx * sr + fy * cr;
    // the inside of a bend curves away from the car along its length, so correct for that
    const bend = -c.k[p.i] * (fx * cr - fy * sr) ** 2 / 2, dd = d + bend;
    gapL = Math.min(gapL, lim - dd); gapR = Math.min(gapR, lim + dd);
    const over = Math.abs(dd) - lim; if (over > deep) { deep = over; dx = fx; dy = fy; run._side = Math.sign(dd); }
  }
  // which end is close: the tail matters most, but either side counts
  run.gap = Math.max(0, Math.min(gapL, gapR)); run.gapSide = gapL < gapR ? 1 : -1;
  if (deep > 0) {
    const sd = run._side, nx = -sd * Math.cos(p.h), nz = sd * Math.sin(p.h);   // pushes back to the road
    car.x += nx * deep; car.z += nz * deep;
    const s2 = Math.sin(car.h), c2 = Math.cos(car.h);
    const nf = nx * s2 + nz * c2, nl = nx * c2 - nz * s2;                      // normal in car axes
    const vf = car.u - car.r * dy, vl = car.v + car.r * dx, vn = vf * nf + vl * nl;
    if (vn < 0) {
      const arm = dx * nl - dy * nf, im = 1 / K.mass + arm * arm / K.inertia, J = -(1.12) * vn / im;
      const tf = -nl, tl = nf, vt = vf * tf + vl * tl, armT = dx * tl - dy * tf, Jt = clamp(-vt / (1 / K.mass + armT * armT / K.inertia), -J * .16, J * .16);
      car.u += (J * nf + Jt * tf) / K.mass; car.v += (J * nl + Jt * tl) / K.mass; car.r += (J * arm * .55 + Jt * armT * .4) / K.inertia;
      const hit = -vn; run.scrape = .12;
      if (hit > .5) { run.hits++; emit(run, 'hit', { hit, x: car.x + dx * s2 + dy * c2, z: car.z + dx * c2 - dy * s2, side: sd }); }
      if (hit > RULES.blow) blowOut(run, 'wall'); else if (hit > 1 && run.alive) run.heat = Math.max(.05, run.heat - hit * .025);
    }
  }
  run.scrape = Math.max(0, run.scrape - DT);

  if (run.done || !run.going) { run.sliding = false; return; }
  rules(run); chase(run); if (run.done) return;
  // never leave anyone stuck against a wall or facing the wrong way
  run.stuck = input.throttle > .3 && car.speed < 1.6 || run.wrongT > 1.4 ? run.stuck + DT : 0;
  if (run.stuck > 1.6) { run.stuck = 0; rescue(run); emit(run, 'rescue'); }
}

/** How many lanterns finish Rattlejaw off on this road. */
export const needed = c => Math.ceil(c.lanterns.length * RULES.beat);
const rnd = (run, a = 0, b = 1) => { run.seed = run.seed * 48271 % 2147483647; return a + (b - a) * run.seed / 2147483647; };   // same inputs, same run
/** Rattlejaw runs three seconds behind the bronze time. If he reaches you he eats you. Every lantern you light buys time and burns him, and enough of them kill him. */
function chase(run) {
  const c = run.course; if (!c.par || run.done) return; run.slowT = Math.max(0, run.slowT - DT);
  const s = run.pos.s, i = Math.min(c.n - 2, Math.floor(s)); run.late = run.t - (c.par[i] + (c.par[i + 1] - c.par[i]) * (s - i)) - run.gift; if (!run.hunt) return;
  things(run); if (run.slain) return;
  if (!run.beast) { if (c.def.wakes ? s < c.def.wakes : run.t < RULES.wake) return; if (c.def.wakes) { run.gift += Math.max(0, run.late + 5); run.late = Math.min(run.late, -5); } run.beast = { s: s - 45, d: 0, gap: 45, near: 45, walked: 0, scare: 0, v: 20, slow: 0, here: false }; emit(run, 'wake'); }
  let lit = 0; for (const v of run.lit) if (v) lit++; run.burn = Math.max(0, run.burn - DT);
  if (lit >= needed(c)) { run.slain = true; emit(run, 'slain'); return; }
  // where he really is on the clock
  const T = run.t - run.gift - RULES.late; let q = Math.min(c.n - 2, Math.floor(run.truth)); while (q < c.n - 2 && c.par[q + 1] <= T) q++; while (q > c.start && c.par[q] > T) q--; run.truth = q + clamp((T - c.par[q]) / (c.par[q + 1] - c.par[q] || 1), 0, 1);
  const b = run.beast, late = run.truth > s - RULES.catch, prey = b.slow > RULES.stall; b.slow = b.gap < 22 && run.car.speed < 3.5 ? b.slow + DT : 0;
  // almost stopped right in front of him: he pounces
  // a rush to frighten you: right up to the bumper, then he lets go, unless you slow down
  b.scare = Math.max(0, b.scare - DT); run.scareT -= DT; if (run.scareT <= 0) { run.scareT = rnd(run, ...RULES.scare); if (s < c.finish - 60) { b.scare = RULES.stay; emit(run, 'scare'); } }
  const want = late || prey ? s : Math.max(run.truth, s - (b.scare ? RULES.close : RULES.far)), v = run.car.speed;
  // he runs as fast as you do, and a little more or less to close in or fall back. In a bend his legs only grip so well: he brakes for it and charges out of it
  const at = clamp(Math.round(b.s), 0, c.n - 4), bend = Math.max(Math.abs(c.k[at]), Math.abs(c.k[at + 3])), hold = clamp(Math.sqrt(RULES.claws / Math.max(bend, .001)), 7, 45) * (1 + Math.max(0, b.gap - RULES.far) / 5) * (late ? 1.6 : b.scare ? 1.35 : 1);
  const aim = clamp(v + (want - b.s) * 1.6, v * .75, prey ? 14 : v + (late ? 22 : 9));
  b.v += clamp(Math.min(aim, hold) - b.v, (b.here && b.gap < RULES.most ? -14 : -40) * DT, 22 * DT);   // he cannot stop as fast as you can: hit something and he gains on you
  b.here ||= b.gap < RULES.far + .7; const go = Math.max(b.v * DT, b.here ? s - RULES.most - b.s : 0);
  b.s += go; b.walked += go; b.gap = s - b.s; b.near = Math.min(b.near, b.gap); b.d += (run.pos.d * Math.max(0, 1 - b.gap / 30) - b.d) * DT * 1.5;
  run.tossT -= DT; if (run.tossT <= 0) { run.tossT = rnd(run, ...RULES.toss); toss(run); }
  if (b.gap < RULES.catch) { if (run.alive) blowOut(run, 'caught'); run.caught = run.done = true; run.time = run.t; run.litCount = 0; for (const v of run.lit) if (v === 2) run.litCount++; run.medal = 0; run.score = Math.round(run.score); emit(run, 'caught'); }
}
/** He throws a crate or a milepost over the car. It lands on the road ahead, near your line, with time to steer round it. */
function toss(run) {
  const c = run.course, s = Math.round(run.pos.s + Math.max(34, run.car.speed * 2.7)); if (s > c.finish - 25) return;
  const room = c.w[s] / 2 - 1.3, d = clamp(run.pos.d + rnd(run, -3.5, 3.5), -room, room), h = c.h[s], b = run.beast, a = Math.max(0, Math.floor(b.s)), t = { kind: rnd(run) < .5 ? 'crate' : 'sign', s, x: c.x[s] + Math.cos(h) * d, y: c.y[s], z: c.z[s] - Math.sin(h) * d, h: h + rnd(run, -.4, .4), from: [c.x[a], c.y[a] + 2.5, c.z[a]], t: 0, hit: 0 };
  run.things.push(t); emit(run, 'toss', t);
}
function things(run) {
  const car = run.car, sh = Math.sin(car.h), ch = Math.cos(car.h);
  for (const t of run.things) { t.t += DT; if (t.hit || t.t < RULES.fly) continue; const x = t.x - car.x, z = t.z - car.z;
    if (Math.abs(x * sh + z * ch) < 2.5 && Math.abs(x * ch - z * sh) < 1.35) { t.hit = t.t; t.vx = car.u * sh + car.v * ch; t.vz = car.u * ch - car.v * sh; car.u *= .72; car.v *= .72; run.slowT = RULES.slow; emit(run, 'smash', t); } }
  if (run.things.length && (run.things[0].s < run.pos.s - 25 || run.things[0].hit && run.things[0].t > run.things[0].hit + 1.6)) run.things.shift();
}

function rules(run) {
  const c = run.course, car = run.car, p = run.pos, ang = Math.abs(car.beta), dir = Math.cos(car.h - p.h);
  const sliding = run.sliding = ang > RULES.minAngle && ang < 1.75 && car.speed > RULES.minSpeed;
  const fresh = Math.max(0, p.s - run.far); if (fresh) run.far = p.s;           // only new road pays, so circles earn nothing
  if (sliding) {
    const side = Math.sign(-car.beta);                                          // + = nose points left of travel
    if (!run.alive) { run.slideT += DT; if (run.slideT > .18) { run.alive = true; run.heat = .08; run.chainT = 0; run.side = side; run.sideT = 0; emit(run, 'spark'); } }
    if (run.alive) {
      run.breath = RULES.breath;
      const A = clamp(ang / .6, .4, 1.5), V = clamp(car.speed / 15, .5, 1.6), near = run.gap < 1.3 ? 1 + (1.3 - run.gap) / 1.3 : 1;
      run.heat = Math.min(1, run.heat + DT * .115 * A * V * near);
      run.pot += fresh * 6 * A * V * near * run.mult; run.near = near;
      run.bestAngle = Math.max(run.bestAngle, ang);
      if (side !== run.side) { run.sideT += DT; if (run.sideT > .22) { run.side = side; run.sideT = 0; run.links++; run.mult = Math.min(RULES.maxMult, 1 + run.links * .5); run.bestMult = Math.max(run.bestMult, run.mult); run.heat = Math.min(1, run.heat + .08); emit(run, 'link', { mult: run.mult, links: run.links }); } } else run.sideT = 0;
    }
  } else {
    run.slideT = 0; run.near = 1;
    if (run.alive) { run.breath -= DT; run.heat = Math.max(.04, run.heat - DT * .1); if (run.breath <= 0) { keep(run, 'settle'); endChain(run); } }
  }
  if (run.alive) { run.chainT += DT; run.bestChainT = Math.max(run.bestChainT, run.chainT); }
  if (run.alive && (ang > 1.95 && car.speed > 3 || dir < -.45)) blowOut(run, 'spin');
  if (run.alive && car.speed < 2.2) blowOut(run, 'stall');

  // lanterns: only a slide lights them, measured from the tail
  const tx = car.x - Math.sin(car.h) * 1.4, tz = car.z - Math.cos(car.h) * 1.4;
  if (run.alive && sliding) for (let i = run.next; i < c.lanterns.length; i++) {
    const l = c.lanterns[i]; if (l.s > p.s + 14) break;
    if (run.lit[i] || l.s < p.s - 14 || run.heat < RULES.need[l.kind]) continue;
    const d = l.kind === 2 ? Math.abs(l.s - p.s) : Math.hypot(l.x - tx, l.z - tz) - .5, far = l.kind === 2 ? 2 : reach(run.heat);
    if (d < far) {
      run.lit[i] = 1; run.chainLit++; run.gift += RULES.gift; run.burn = .7; const close = l.kind === 2 ? 1.5 : 1 + clamp((4.2 - d) / 2.6, 0, 1), pts = 120 * (1 + l.kind * .5) * close * run.mult;
      run.pot += pts; run.heat = Math.min(1, run.heat + .015); emit(run, 'light', { i, close, pts, n: run.chainLit });
    }
  }
  while (run.next < c.lanterns.length && c.lanterns[run.next].s < p.s - 16) run.next++;
  const gt = c.gates[run.gate];
  if (gt && p.s > gt.s) { run.gate++; if (run.alive) { keep(run, 'gate'); emit(run, 'gate', { i: run.gate - 1 }); } }
  run.wrongT = dir < -.3 && car.speed > 1 && !run.alive ? run.wrongT + DT : 0;
  if (p.s >= c.finish) {
    if (run.alive) { keep(run, 'finish'); endChain(run); }
    run.done = true; run.time = run.t; run.litCount = run.lit.reduce((a, b) => a + (b === 2), 0);
    run.score = Math.round(run.score); run.medal = Math.max(medalFor(c.def, run.score), c.par && run.late <= 0 ? 1 : 0); emit(run, 'finish', { score: run.score });
  }
}
export const medalFor = (def, score) => { let m = 0; def.medals.forEach((v, i) => { if (score >= v) m = i + 1; }); return m; };

/** Put a stuck or turned-around car back on the road where it was. Costs the flame and the time it takes. */
export function rescue(run) {
  if (run.done) return; if (run.alive) blowOut(run, 'rescue');
  const c = run.course, i = clamp(Math.floor(run.pos.i) - 2, c.start, c.n - 40); placeCar(run.car, c.x[i], c.z[i], c.h[i], 4); run.wrongT = 0; locate(c, run.car.x, run.car.z, i, run.pos);
}
