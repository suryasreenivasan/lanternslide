// The car: an invented little wedge coupe with a lantern basket on its roof. Built from numbers, no model file.
// look: the choices in garage.js. rank: adds body parts as the car goes from E (0) to S (5).
import { THREE, Mesher, lit, col, U, VEIL } from './kit.js';
import { PAINTS, TRIMS, RIMCOLS, CARS } from '../garage.js';
const DARK = col(0x161a2a), GLASS = col(0x1a2b47), GREY = col(0x59627a), LAMP = col(0xeaf3ff), TAIL = col(0xff2a18);
// aMat: 0 dull, 1 paint, 2 glass, 3 headlamp, 4 tail lamp
const paint = uniforms => lit({ attr: 'attribute float aMat;', varying: 'varying float vM; varying vec3 vL;', vert: 'vM=aMat; vL=position;', uniforms, layer: 'vM<.5?0.:vM<1.5?6.:0.', scale: 1.5, bump: .5, local: true, pre: 'uniform float uBrake,uRip;', frag: `
    if(uRip>.5){ bool top=vL.y>.93+.05*sin(vL.x*31.+vL.z*23.)&&abs(vL.x)<.8&&vL.z>-1.36&&vL.z<.78; if(top==(uRip<1.5)) discard; }
    vec3 R=reflect(-V,n); float fr=pow(1.-max(dot(n,V),0.),3.); 
    if(vM>.5&&vM<2.5){ vec3 sky=mix(uFog,uSky*1.1,smoothstep(-.1,.7,R.y))+uFogGlow*pow(max(dot(R,uMoon),0.),24.)*1.6+lampAt(vP+R*5.)*1.4*smoothstep(-.3,.5,R.y); add+=sky*(vM<1.5?.1+.5*fr:.28+.6*fr); }
    if(vM>1.5&&vM<2.5) rough=.08; if(vM>2.5&&vM<3.5){ add+=vec3(.9,.95,1.); emi=1.; } if(vM>3.5){ add+=vec3(.5,.05,.03)+vec3(.6,.25,.15)*uBrake; emi=.4+.6*uBrake; }` });
export function makeCarModel(ghost = false, look = CARS[0].look, rank = 0) {
  const body = new Mesher(), RED = col(PAINTS[look.paint].c), CREAM = col(TRIMS[look.trim].c), RIM = col(RIMCOLS[look.rimc].c), BRASS = col(rank > 4 ? 0xf0c052 : 0xb98a45), two = look.style === 0, hood = look.style === 1, wide = rank > 1 ? .035 : 0;
  // lower body, nose to tail: z, half width, underside, shoulder height, middle height
  const st = [[2.1, .62, .34, .5, .52], [2.02, .76, .24, .56, .59], [1.72, .84, .2, .64, .69], [1.0, .87, .2, .72, .79], [.62, .87, .2, .76, .85], [-.9, .87, .2, .8, .88], [-1.35, .88, .2, .83, .9], [-1.9, .84, .24, .82, .87], [-2.08, .78, .32, .76, .8]];
  const ring = ([z, w, y0, y1, y2]) => [[0, y0, z], [w * .92, y0, z], [w, y0 + (y1 - y0) * .42, z], [w * .985, y0 + (y1 - y0) * .58, z], [w * .9, y1, z], [w * .55, y2, z], [0, y2 + .005, z]];
  for (let i = 0; i + 1 < st.length; i++) {
    const A = ring(st[i]), B = ring(st[i + 1]);
    for (let j = 0; j + 1 < A.length; j++) {
      const k = j === 0 ? DARK : j === 1 && (two || hood) || j === 2 && two || j === 5 && i < 4 && hood ? CREAM : RED, m = j ? 1 : 0;
      body.quad(A[j], B[j], B[j + 1], A[j + 1], k, m);
      const f = q => [-q[0], q[1], q[2]]; body.quad(f(A[j]), f(A[j + 1]), f(B[j + 1]), f(B[j]), k, m);
    }
  }
  for (const [s, d] of [[st[0], 1], [st.at(-1), -1]]) { const r = ring(s), f = r.map(q => [-q[0], q[1], q[2]]).reverse(), all = [...r, ...f]; for (let i = 1; i + 1 < all.length; i++) d < 0 ? body.tri(all[0], all[i + 1], all[i], DARK, 0) : body.tri(all[0], all[i], all[i + 1], DARK, 0); }
  // cabin: glass frustum, roof, pillars
  const g0 = [[-.74, .84, .72], [.74, .84, .72], [.76, .87, -1.3], [-.76, .87, -1.3]], g1 = [[-.55, 1.24, -.02], [.55, 1.24, -.02], [.57, 1.25, -.78], [-.57, 1.25, -.78]];
  body.quad(g0[1], g1[1], g1[0], g0[0], GLASS, 2); body.quad(g0[2], g1[2], g1[1], g0[1], GLASS, 2); body.quad(g0[3], g1[3], g1[2], g0[2], GLASS, 2); body.quad(g0[0], g1[0], g1[3], g0[3], GLASS, 2);
  body.box(0, 1.265, -.4, 1.16, .05, .82, RED, 1, [.94, .94]);
  const bar = (a, b, w) => { for (const s of [1, -1]) { const A = [a[0] * s, a[1], a[2]], B = [b[0] * s, b[1], b[2]], o = [.012 * s, .012, 0]; const q = [[A[0] + o[0], A[1] + o[1], A[2] - w], [A[0] + o[0], A[1] + o[1], A[2] + w], [B[0] + o[0], B[1] + o[1], B[2] + w * .8], [B[0] + o[0], B[1] + o[1], B[2] - w * .8]]; s > 0 ? body.quad(q[0], q[3], q[2], q[1], RED, 1) : body.quad(q[0], q[1], q[2], q[3], RED, 1); } };
  bar([.75, .85, .68], [.56, 1.25, -.02], .05); bar([.76, .86, -.35], [.57, 1.25, -.42], .06); bar([.77, .87, -1.18], [.58, 1.25, -.74], .13);
  // wheel arches, skirts, lip, wing, mirrors
  for (const s of [1, -1]) for (const z of [1.22, -1.3]) for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI, b = (i + 1) / 7 * Math.PI, r0 = .37, r1 = .46 + wide * .6, X = (.9 + wide) * s, x2 = .8 * s, P = (r, t, x) => [x, .31 + Math.sin(t) * r, z + Math.cos(t) * r]; const q = [P(r0, a, X), P(r1, a, X * .985), P(r1, b, X * .985), P(r0, b, X)], c = [P(r1, a, X * .985), P(r1, a, x2), P(r1, b, x2), P(r1, b, X * .985)]; if (s > 0) { body.quad(...q, RED, 1); body.quad(...c, RED, 1); } else { body.quad(q[0], q[3], q[2], q[1], RED, 1); body.quad(c[0], c[3], c[2], c[1], RED, 1); }
    if (!i) { const d = []; for (let j = 0; j <= 10; j++) { const t = j / 10 * Math.PI; d.push([s * (.885 + wide), .31 + Math.sin(t) * .38, z + Math.cos(t) * .38]); } for (let j = 1; j < 10; j++) s > 0 ? body.tri(d[0], d[j], d[j + 1], DARK) : body.tri(d[0], d[j + 1], d[j], DARK); } }
  body.box(0, .23, 2.02, 1.56, .05, .3, DARK); body.box(0, .4, 2.09, 1.1, .1, .06, DARK);
  for (const s of [1, -1]) { body.box(.89 * s, .23, -.04, .08, .1, 1.7, DARK); body.box(.86 * s, .92, .42, .2, .11, .12, RED, 1);
    body.box(.55 * s, .74, 1.72, .3, .15, .16, RED, 1); body.box(.55 * s, .745, 1.805, .24, .105, .02, LAMP, 3); body.box(.5 * s, .68, -2.07, .44, .12, .04, TAIL, 4); body.box(.34 * s, .26, -2.1, .11, .09, .1, GREY); }
  // wing
  const wing = look.wing, plate = (y, z, sx, k) => body.box(0, y, z, sx, .035, .32, k, 1), stand = (y0, y1, z) => { for (const s of [1, -1]) body.box(.5 * s, (y0 + y1) / 2, z, .045, y1 - y0, .14, DARK); };
  if (wing === 1) body.box(0, .925, -1.97, 1.5, .07, .2, RED, 1, [1, .5]);
  if (wing === 2) { plate(1.08, -1.88, 1.5, RED); stand(.85, 1.08, -1.86); }
  if (wing > 2) { plate(1.3, -1.98, 1.62, wing === 4 ? RED : CREAM); stand(.85, 1.3, -1.9); if (wing === 4) plate(1.12, -1.92, 1.5, CREAM); for (const s of [1, -1]) body.box(.82 * s, wing === 4 ? 1.21 : 1.29, -1.96, .03, wing === 4 ? .34 : .2, .4, RED, 1); }
  // what each rank adds: D a front lip and deeper skirts, C wide arches (above), B bonnet vents, A canards and a diffuser, S twin pipes and a gold basket
  if (rank > 0) { body.box(0, .27, 2.03, 1.56, .07, .22, CREAM, 1); for (const s of [1, -1]) body.box(.93 * s, .19, -.04, .07, .06, 1.72, CREAM, 1); }
  if (rank > 2) for (const s of [1, -1]) for (const z of [1.12, 1.28, 1.44]) body.box(.3 * s, .775 - (z - 1.12) * .22, z, .32, .03, .06, DARK);
  if (rank > 3) { for (const s of [1, -1]) for (const y of [.36, .47]) body.box(.8 * s, y, 1.76, .24, .02, .2, CREAM, 1); for (const q of [-.45, -.15, .15, .45]) body.box(q, .3, -1.98, .03, .14, .26, DARK); }
  if (rank > 4) for (const q of [.24, .44]) body.box(q, .3, -2.17, .11, .1, .12, BRASS, 1);
  if (look.style === 2) { for (const s of [1, -1]) { body.box(.2 * s, 1.292, -.4, .16, .012, .78, CREAM, 1); for (let i = 1; i < 4; i++) { const [z0, , , , h0] = st[i], [z1, , , , h1] = st[i + 1], P = (x, y, z) => [x, y + .012, z], q = [P(.2 * s - .08, h0, z0), P(.2 * s + .08, h0, z0), P(.2 * s + .08, h1, z1), P(.2 * s - .08, h1, z1)]; body.quad(q[0], q[1], q[2], q[3], CREAM, 1); body.quad(q[0], q[3], q[2], q[1], CREAM, 1); } } }
  body.box(0, .33, -2.05, 1.4, .16, .1, DARK);
  // lantern basket
  for (const s of [1, -1]) { body.box(.3 * s, 1.33, -.4, .035, .1, .5, BRASS); for (const z of [-.62, -.18]) body.box(.24 * s, 1.5, z + .0, .025, .34, .025, BRASS); }
  body.box(0, 1.36, -.4, .56, .03, .56, BRASS); body.lathe([[.3, 1.67, BRASS, 0], [.24, 1.74, BRASS, 0], [.0, 1.84, BRASS, 0]], 8, 0, -.4);
  // each rank has its own proportions
  const C = CARS[rank]; for (let i = 0; i < body.p.length; i += 3) { const y = body.p[i + 1], z = body.p[i + 2]; if (y > .86) body.p[i + 1] = .86 + (y - .86) * C.roof; if (z > 1.72) body.p[i + 2] = 1.72 + (z - 1.72) * C.nose; if (z < -1.75) body.p[i + 2] = -1.75 + (z + 1.75) * C.tail; }
  const uniforms = { uBrake: { value: 0 }, uLampOn: { value: 1 }, uRip: { value: 0 } };   // uRip: 1 leaves the roof out, 2 draws only the roof
  const mat = ghost ? new THREE.ShaderMaterial({ ...VEIL, uniforms: { ...U, uA: { value: .3 } }, vertexShader: 'varying vec3 vN,vP; void main(){ vec4 w=modelMatrix*vec4(position,1.); vN=mat3(modelMatrix)*normal; vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: 'varying vec3 vN,vP; uniform float uA; void main(){ float f=1.-abs(dot(normalize(vN),normalize(cameraPosition-vP))); gl_FragColor=vec4(vec3(.62,.84,1.),uA*(.25+f*1.1)); }' })
    : paint(uniforms);
  const root = new THREE.Group(), shell = new THREE.Group(), geo = body.geo(); root.add(shell); shell.add(new THREE.Mesh(geo, mat));
  const roof = ghost ? null : new THREE.Mesh(geo, paint({ ...uniforms, uRip: { value: 2 } })); if (roof) { roof.matrixAutoUpdate = roof.frustumCulled = roof.visible = false; }
  // wheels
  const w = new Mesher(), W = .115, turn = q => q; { const N = 16, P = (r, i, x) => { const a = i / N * 6.28318; return [x, Math.cos(a) * r, Math.sin(a) * r]; };
    for (let i = 0; i < N; i++) { w.quad(P(.31, i, -W), P(.31, i + 1, -W), P(.31, i + 1, W), P(.31, i, W), DARK); for (const s of [1, -1]) { const q = [P(.31, i, W * s), P(.31, i + 1, W * s), P(.21, i + 1, W * s * 1.02), P(.21, i, W * s * 1.02)], sp = look.rims === 2 || (look.rims ? i % 2 === 0 : i % 4 < 2), r = [P(.21, i, W * s * 1.02), P(.21, i + 1, W * s * 1.02), [W * s * .7, 0, 0]]; if (s > 0) { w.quad(...q, DARK); w.tri(...r, sp ? RIM : DARK, sp ? 1 : 0); } else { w.quad(q[0], q[3], q[2], q[1], DARK); w.tri(r[0], r[2], r[1], sp ? RIM : DARK, sp ? 1 : 0); } } } }
  const wg = w.geo(), wheels = [[.79, 1.22], [-.79, 1.22], [.79, -1.3], [-.79, -1.3]].map(([x, z]) => { const h = new THREE.Group(), m = new THREE.Mesh(wg, mat); h.position.set(x, .31, z); h.add(m); root.add(h); return { h, m }; });
  let spinF = 0, spinR = 0;
  return { root, shell, roof, uniforms, mat, setMotion(c, dt) {
    shell.rotation.set(-c.pitch * .0085, 0, c.roll * .0135, 'YXZ'); shell.position.y = -Math.abs(c.roll) * .002;
    spinF += c.wf * dt; spinR += c.w * dt; for (let i = 0; i < 4; i++) { const f = i < 2; wheels[i].h.rotation.y = f ? c.delta : 0; wheels[i].m.rotation.x = f ? spinF : spinR; wheels[i].h.position.y = .31 + (i % 2 ? 1 : -1) * c.roll * .0012; }
  } };
}
