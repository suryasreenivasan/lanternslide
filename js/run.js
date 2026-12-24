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
  wake: 4, catch: 3.4, lost: 46,         // the chase: seconds before it wakes, metres at which it has you, and the furthest it ever falls behind
  bump: 1.6, walls: 3, pounce: 48,       // a hit this hard counts (brushing past does not), this many and it comes for you, at this speed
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
    mult: 1, links: 0, chainLit: 0, pot: 0, score: 0, bestChain: 0, bestMult: 1, bestAngle: 0, chainT: 0, bestChainT: 0, lost: 0, blown: 0, hook: 0, hookT: 0, beast: null, caught: false, gap: 9, gapSide: 0, scrape: 0, hits: 0, walls: 0, wallT: 0, pounce: false, wrongT: 0, stuck: 0 });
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
  const inp = run.done ? { steer: input.steer, throttle: 0, brake: .5, hand: 0 } : input;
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
      if (hit > RULES.bump && run.wallT <= 0 && run.hunt && c.def.pace && run.going && !run.done && !run.pounce && (run.beast || !c.def.wakes)) { run.walls++; run.pounce = run.walls >= RULES.walls; emit(run, 'wall', { n: run.walls, left: RULES.walls - run.walls }); }
      if (hit > .5) run.wallT = .8;
      if (hit > RULES.blow) blowOut(run, 'wall'); else if (hit > 1 && run.alive) run.heat = Math.max(.05, run.heat - hit * .025);
    }
  }
  run.scrape = Math.max(0, run.scrape - DT); run.wallT = Math.max(0, run.wallT - DT);

  if (run.done || !run.going) { run.sliding = false; return; }
  rules(run); chase(run); if (run.done) return;
  // never leave anyone stuck against a wall or facing the wrong way
  run.stuck = input.throttle > .3 && car.speed < 1.6 || run.wrongT > 1.4 ? run.stuck + DT : 0;
  if (run.stuck > 1.6) { run.stuck = 0; rescue(run); emit(run, 'rescue'); }
}

/** Rattlejaw follows the road at a set pace. It never quite loses you and it closes on anyone slow. The flame bothers it: while you slide it holds back. Hit the walls too often and it stops playing. */
function chase(run) {
  const c = run.course, pace = c.def.pace; if (!pace || !run.hunt || run.done) return;
  if (!run.beast) { if (!run.pounce && (c.def.wakes ? run.pos.s < c.def.wakes : run.t < RULES.wake)) return; run.beast = { s: run.pos.s - 44, v: 0, d: 0, gap: 44, near: 44, walked: 0 }; emit(run, 'wake'); }
  const b = run.beast, gap = run.pos.s - b.s, want = run.pounce ? RULES.pounce : pace * (gap > 32 ? 1.5 : gap > 18 ? 1.15 : gap > 9 ? 1 : .86) * (run.alive && run.sliding ? .87 : 1);
  b.v += (want - b.v) * Math.min(1, DT * (run.pounce ? 5 : 1.6)); const go = Math.max(b.v * DT, gap - RULES.lost); b.s += go; b.walked += b.v * DT; b.gap = run.pos.s - b.s; b.near = Math.min(b.near, b.gap);
  b.d += (run.pos.d * Math.max(0, 1 - b.gap / 30) - b.d) * DT * 1.5;
  if (b.gap < RULES.catch) { if (run.alive) blowOut(run, 'caught'); run.caught = run.done = true; run.time = run.t; run.litCount = 0; for (const v of run.lit) if (v === 2) run.litCount++; run.medal = 0; run.score = Math.round(run.score); emit(run, 'caught'); }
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
      run.lit[i] = 1; run.chainLit++; const close = l.kind === 2 ? 1.5 : 1 + clamp((4.2 - d) / 2.6, 0, 1), pts = 120 * (1 + l.kind * .5) * close * run.mult;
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
    run.score = Math.round(run.score); run.medal = medalFor(c.def, run.score); emit(run, 'finish', { score: run.score });
  }
}
export const medalFor = (def, score) => { let m = 0; def.medals.forEach((v, i) => { if (score >= v) m = i + 1; }); return m; };

/** Put a stuck or turned-around car back on the road where it was. Costs the flame and the time it takes. */
export function rescue(run) {
  if (run.done) return; if (run.alive) blowOut(run, 'rescue');
  const c = run.course, i = clamp(Math.floor(run.pos.i) - 2, c.start, c.n - 40); placeCar(run.car, c.x[i], c.z[i], c.h[i], 4); run.wrongT = 0; locate(c, run.car.x, run.car.z, i, run.pos);
}
