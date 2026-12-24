// The car. Four tyres on a flat body, a sprung chassis on top, 240 steps a second. No rendering, no randomness.
// Axes: heading h, forward = (sin h, cos h) in x,z. Left is positive for sideways speed, steering and yaw.
export const DT = 1 / 240;
export const CAR = {
  mass: 1180, inertia: 1750, a: 1.22, b: 1.3, track: 1.5, cg: 0.5, R: 0.31, wheelI: 2.6,
  length: 4.2, width: 1.76,
  power: 205e3, torque: 4300, brake: 5200, hand: 5200,
  muF: 1.24, muR: 1.16, peakF: 0.15, peakR: 0.17, fallF: 1.34, fallR: 1.42,
  drag: 0.55, roll: 90, lock: 0.95,
};
export const TUNE = { ease: .9, e0: .2, e1: .5, capK: 1.5, cap0: 4.2, kick: 9000 };
const G = 9.81, clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export const wrap = a => { a = (a + Math.PI) % (2 * Math.PI); return a < 0 ? a + Math.PI : a - Math.PI; };

/** Grip against slip: 1 at the peak (slip = peak), then it falls away as the tyre slides. `fall` sets how far. */
export const grip = (slip, peak, fall) => Math.sin(fall * Math.atan(Math.tan(Math.PI / 2 / fall) * slip / peak));

export function makeCar() {
  return { x: 0, z: 0, h: 0, u: 0, v: 0, r: 0, w: 0, wf: 0, steer: 0, delta: 0, throttle: 0,
    pitch: 0, pitchV: 0, roll: 0, rollV: 0, ax: 0, ay: 0, gear: 1, rpm: 1000, shift: 0,
    slipR: 0, slipF: 0, load: [0, 0, 0, 0], wheelSlip: [0, 0, 0, 0], beta: 0, speed: 0 };
}
export function placeCar(c, x, z, h, speed = 0) {
  Object.assign(c, makeCar()); c.x = x; c.z = z; c.h = h; c.u = speed; c.w = c.wf = speed / CAR.R; return c;
}

/** input: steer -1..1 (left is +), throttle 0..1, brake 0..1, hand 0..1.
 *  env: grip (4 numbers), slope (forward, left), assist 0..1 */
export function stepCar(c, inp, env, dt = DT) {
  const K = c.K || CAR, A = env.assist, quick = K.quick || 1;   // K: this car's own numbers, see garage.js
  // A key is on or off, so the hands on the wheel are given a human speed.
  const want = clamp(inp.steer, -1, 1), rate = (want * c.steer < 0 ? 9 : Math.abs(want) < Math.abs(c.steer) ? 6.5 : 4.6) * quick * dt;
  c.steer += clamp(want - c.steer, -rate, rate);
  c.throttle += clamp(inp.throttle - c.throttle, -9 * dt, 6 * dt);
  const sp = Math.hypot(c.u, c.v);
  // Castor: let go of the wheel in a slide and the front tyres swing to point where the car is going. This is countersteer.
  const travel = c.u > 1.5 ? Math.atan2(c.v + K.a * c.r, c.u) : 0;
  const hold = (0.84 + 0.14 * A) * clamp((sp - 2) / 5, 0, 1);
  const reach = 0.42 - 0.2 * clamp((sp - 6) / 26, 0, 1);
  // Already sliding the way you steer? Then the wheel needs less and less, so a held key settles at an angle instead of winding up.
  const into = -c.beta * Math.sign(c.steer), ease = 1 - TUNE.ease * clamp((into - TUNE.e0) / TUNE.e1, 0, 1);
  const target = clamp(travel * hold + c.steer * reach * ease, -K.lock, K.lock);
  c.delta += clamp(target - c.delta, -11 * quick * dt, 11 * quick * dt);

  // Weight moves: forward under braking, outward in a turn. The springs make it late, and that lateness is the feint.
  const W = K.mass * G, L = K.a + K.b;
  const dLong = clamp(K.mass * c.pitch * K.cg / L, -W * 0.3, W * 0.3), dLat = clamp(K.mass * c.roll * K.cg / K.track, -W * 0.42, W * 0.42);
  const Ff = W * K.b / L - dLong, Fr = W * K.a / L + dLong;
  const N = c.load;                       // front left, front right, rear left, rear right
  N[0] = Math.max(Ff / 2 - dLat * 0.52, 60); N[1] = Math.max(Ff / 2 + dLat * 0.52, 60);
  N[2] = Math.max(Fr / 2 - dLat * 0.48, 60); N[3] = Math.max(Fr / 2 + dLat * 0.48, 60);

  let X = 0, Y = 0, M = 0, backR = 0, backF = 0, sR = 0, sF = 0;
  const cd = Math.cos(c.delta), sd = Math.sin(c.delta);
  for (let i = 0; i < 4; i++) {
    const front = i < 2, y = i % 2 ? -K.track / 2 : K.track / 2, px = front ? K.a : -K.b;
    const vx = c.u - c.r * y, vy = c.v + c.r * px;
    const lx = front ? vx * cd + vy * sd : vx, ly = front ? vy * cd - vx * sd : vy;
    const ws = (front ? c.wf : c.w) * K.R, den = Math.max(Math.abs(lx), Math.abs(ws), 2.5);
    const sx = (ws - lx) / den, sy = -ly / den, s = Math.hypot(sx, sy);
    // Heavier tyres grip more, but not in proportion, so moving weight about always costs a little grip.
    const nominal = W / 4, mu = (front ? K.muF : K.muR) * env.grip[i] * (1 - 0.06 * (N[i] / nominal - 1));
    const f = s < 1e-6 ? 0 : mu * N[i] * grip(s, front ? K.peakF : K.peakR, front ? K.fallF : K.fallR) / s;
    const fx = f * sx, fy = f * sy;
    c.wheelSlip[i] = s * den;             // metres a second of rubber sliding over road: smoke, marks and squeal use this
    if (front) { X += fx * cd - fy * sd; const yy = fx * sd + fy * cd; Y += yy; M += yy * px - (fx * cd - fy * sd) * y; backF += fx; sF = Math.max(sF, c.wheelSlip[i]); }
    else { X += fx; Y += fy; M += fy * px - fx * y; backR += fx; sR = Math.max(sR, c.wheelSlip[i]); }
  }
  c.slipF = sF; c.slipR = sR;

  // Rear axle: engine against tyre. The gearbox cuts the engine before the wheels run wild.
  const spin = c.w * K.R, cap = Math.max(sp * (TUNE.capK - 0.12 * A) + TUNE.cap0, 8);
  let T = c.throttle * Math.min(K.torque, K.power / Math.max(Math.abs(c.w), 8)) * clamp((cap - spin) / 2.2, 0, 1) * (K.top ? clamp((K.top - sp) / 3, 0, 1) : 1);
  let rev = 0;
  if (inp.brake > 0 && c.u < 1.5 && inp.throttle < 0.1) { rev = 1; T = -inp.brake * 1500 * clamp((c.u + 7) / 2, 0, 1); }
  const engineDrag = 60 * Math.sign(c.w) * (1 - c.throttle);
  c.w += (T - backR * K.R - engineDrag) / K.wheelI * dt;
  c.wf += (-backF * K.R) / (K.wheelI * 0.8) * dt;
  const slow = (w, tq, I) => { const d = tq / I * dt; return Math.abs(w) <= d ? 0 : w - Math.sign(w) * d; };
  if (!rev) { c.w = slow(c.w, inp.brake * K.brake * 0.34, K.wheelI); c.wf = slow(c.wf, inp.brake * K.brake * 0.66, K.wheelI * 0.8); }
  c.w = slow(c.w, inp.hand * K.hand, K.wheelI);

  X -= K.drag * c.u * Math.abs(c.u) + K.roll * clamp(c.u, -1, 1) * (1 + env.dragOff * 14) + W * env.slope[0];
  Y -= K.drag * 1.6 * c.v * Math.abs(c.v) + W * env.slope[1] - (env.hook || 0) * W;

  // Help: past a big angle a push back towards the direction of travel, and a little damping, so a slide is easier to catch than to lose.
  const beta = sp > 2 ? Math.atan2(c.v, c.u) : 0, over = Math.abs(beta) - (0.86 + 0.06 * (1 - A));
  if (sp > 4) {
    if (over > 0) M += Math.sign(beta) * Math.min(over, 0.5) * 26000 * A;
    M -= c.r * (420 + 900 * A);
  }
  // A handbrake pull with the wheel turned throws the tail out at any speed, until the slide is well open.
  if (inp.hand > 0 && sp > 5) M += c.steer * inp.hand * TUNE.kick * (0.5 + 0.5 * A) * clamp((0.62 - into) / 0.3, 0, 1);
  c.r += M / K.inertia * dt;
  const ax = X / K.mass, ay = Y / K.mass;
  const du = ax + c.r * c.v, dv = ay - c.r * c.u;
  c.u += du * dt; c.v += dv * dt;
  if (sp < 0.6 && inp.throttle < 0.05 && !rev) { c.u *= 1 - 6 * dt; c.v *= 1 - 6 * dt; c.r *= 1 - 6 * dt; }
  c.h = wrap(c.h + c.r * dt);
  const sh = Math.sin(c.h), ch = Math.cos(c.h);
  c.x += (c.u * sh + c.v * ch) * dt; c.z += (c.u * ch - c.v * sh) * dt;

  // Chassis springs: pitch and roll chase the forces. They hold accelerations (m/s2), so the picture and the tyre loads agree.
  c.pitchV += ((ax - c.pitch) * 170 - c.pitchV * 15) * dt; c.pitch += c.pitchV * dt;
  c.rollV += ((ay - c.roll) * 150 - c.rollV * 13) * dt; c.roll += c.rollV * dt;
  c.ax = ax; c.ay = ay; c.speed = Math.hypot(c.u, c.v); c.beta = c.speed > 2 ? Math.atan2(c.v, c.u) : 0;

  // Gears are for the ears: revs follow the rear wheels.
  const top = [0, 13, 20, 28, 37, 60], ws = Math.abs(c.w) * K.R;
  c.shift = Math.max(0, c.shift - dt);
  if (!c.shift) { if (c.gear < 5 && ws > top[c.gear]) { c.gear++; c.shift = 0.22; } else if (c.gear > 1 && ws < top[c.gear - 1] * 0.62) { c.gear--; c.shift = 0.22; } }
  const rpm = clamp(1000 + 6400 * ws / top[c.gear], 1000, 7600);
  c.rpm += (rpm - c.rpm) * Math.min(1, dt * 22);
}
