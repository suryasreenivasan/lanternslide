// Everything that stands still: land, road, rails, lanterns, trees, sea and sky. Built once per course.
import { THREE, U, LIGHT, GLOW, VEIL, lit, Mesher, sprites, quadGeo, col, clamp, lerp, smooth, noise, fbm } from './kit.js';
import { SHOULDER, rng } from '../course.js';
import { LAYER } from './surface.js';
import { Field, besideSteps } from './scatter.js';
import { firs, maples, treeMaterial } from './trees.js';

const THEMES = {
  harbour: { sky0: 0x10204a, sky1: 0x5b83b4, glow: 0xa9c6e2, fog: 0x3d5f90, fogD: .0036, ground: 0x47607a, high: 0x58708a, cut: 0x6d7c92, road: 0x4c5874, rail: 0xcfd6dd, rail2: 0x3a4d80, amb: 0x5c7cb0, low: 0x232f58, sea: 0, mist: [0, 6], moon: [.55, .3, .75], trees: 150, grass: 1900, houses: 34, boats: 12, base: (n, m) => -9 + 42 * n * n + 6 * m },
  terrace: { sky0: 0x15224a, sky1: 0x6d8fae, glow: 0xc6d6d6, fog: 0x45668a, fogD: .0036, ground: 0x43695f, high: 0x3d6156, cut: 0x5d6d6c, road: 0x505a70, rail: 0x99a3a8, rail2: 0x7b858d, amb: 0x6484a8, low: 0x243355, step: 3.4, mist: [-6, 14], moon: [-.5, .34, .6], trees: 210, grass: 2100, houses: 16, base: (n, m, y) => y - 16 + 40 * n + 8 * m },
  cedar: { sky0: 0x0d1a3c, sky1: 0x3f6a8e, glow: 0x9fc4d0, fog: 0x2f5170, fogD: .0052, ground: 0x2f4d4c, high: 0x375650, cut: 0x55606a, road: 0x474f66, rail: 0x8d7a66, rail2: 0x5d5148, amb: 0x54789e, low: 0x1c2a4c, mist: [0, 34], moon: [.3, .42, -.7], trees: 900, grass: 2100, houses: 5, base: (n, m, y) => y - 22 + 58 * n + 8 * m },
  snow: { day: .34, sky0: 0x0c1638, sky1: 0x6f93c4, glow: 0xdbe6f5, fog: 0x6a8cbc, fogD: .0030, ground: 0x8299c4, high: 0x9fb4d8, cut: 0x5f6d8b, road: 0x5e6b8a, rail: 0xa3b7d8, rail2: 0x8fa5cb, amb: 0x7896c8, low: 0x3a4d82, cloud: 1, mist: [8, 34], moon: [-.6, .3, -.55], trees: 280, grass: 0, houses: 3, base: (n, m, y) => y - 34 + 46 * n + 10 * m },
  maple: { sky0: 0x1a1a44, sky1: 0x7d6f9e, glow: 0xe8c0a8, fog: 0x51507c, fogD: .0044, ground: 0x4c4648, high: 0x5f5148, cut: 0x625c66, road: 0x4e5068, rail: 0xb9b3b4, rail2: 0x8b4a40, amb: 0x7c78a8, low: 0x2a264c, leaf: [[0x8f3a2c, 0xd8703a], [0xa8662c, 0xe8b04a]], mist: [0, 30], moon: [-.45, .38, .7], trees: 760, grass: 1900, houses: 8, base: (n, m, y) => y - 22 + 56 * n + 8 * m },
  mist: { dull: 1, day: .5, sky0: 0x3c5068, sky1: 0x7d95a8, glow: 0xb4c8d2, fog: 0x687f94, fogD: .0135, ground: 0x3c5450, high: 0x486258, cut: 0x5c6670, road: 0x505a6c, rail: 0xc4ccd2, rail2: 0x64748c, amb: 0x7f98b0, low: 0x33445c, mist: [0, 60], moon: [.4, .5, .5], trees: 820, grass: 1900, houses: 6, base: (n, m, y) => y - 22 + 54 * n + 8 * m },
  rain: { dull: 1, sky0: 0x0e1628, sky1: 0x34485e, glow: 0x6c8298, fog: 0x2c3e54, fogD: .0072, ground: 0x2c4444, high: 0x344e4a, cut: 0x4a5462, road: 0x363e54, rail: 0xaab4bf, rail2: 0x465474, amb: 0x50688a, low: 0x1c2840, mist: [0, 40], moon: [.3, .5, -.6], trees: 700, grass: 1900, houses: 12, base: (n, m, y) => y - 22 + 54 * n + 8 * m },
  dawn: { dull: 1, day: .6, sky0: 0x2a2c66, sky1: 0xd88a8c, glow: 0xffc890, fog: 0x8a6c92, fogD: .0032, ground: 0x4c5460, high: 0x6c6468, cut: 0x6e6474, road: 0x585870, rail: 0xd6cfd2, rail2: 0xa05048, amb: 0x9c8cb4, low: 0x3a3464, leaf: [[0x38585c, 0x6c8a7c], [0x9a5a3c, 0xe09a58]], mist: [0, 40], moon: [.75, .2, .5], trees: 700, grass: 1900, houses: 14, base: (n, m, y) => y - 26 + 60 * n + 9 * m },
};

const MIRROR = `uniform sampler2D uMir; uniform mat4 uMirM; uniform vec4 uMirP; uniform vec2 uMirOn;
// what the mirror picture shows at p: colour, and how far to trust it (the mirror is flat, the road is not)
vec4 mirAt(vec3 p,vec2 wob,float lod){ float dh=dot(uMirP.xyz,p)+uMirP.w; vec4 m=uMirM*vec4(p-uMirP.xyz*dh,1.); dh=abs(dh); return vec4(textureLod(uMir,m.xy/m.w+wob,lod+min(dh*.8,2.5)).rgb,exp(-dh*.55)); }`;
/** Builds a road's world in small steps, so a loading screen can keep painting. Yields between steps and returns the finished world. */
export function* worldSteps(course, quality = 2) {
  const T = { ...THEMES[course.def.theme], gutter: course.def.gutter, wet: course.def.wet }, S = course.def.seed, rand = rng(S * 977), root = new THREE.Group(), { n, x, y, z, h, w, k } = course, B = course.box;
  // how dark the night is: the moon only hints at the shapes, so the road ahead belongs to the headlamps and lanterns
  const day = T.day ?? .42, dim = (h, k) => col(h).multiplyScalar(k), skyK = .25 + day * .75;
  U.uFog.value.copy(dim(T.fog, day)); U.uFogGlow.value.copy(dim(T.glow, day * .9)); U.uFogD.value = T.fogD; U.uSky.value.copy(dim(T.amb, day)); U.uGround.value.copy(dim(T.low, day)); U.uMoonCol.value.copy(dim(0x8fb0e0, day * .8)); U.uMoon.value.set(...T.moon).normalize(); U.uMistY.value.set(...T.mist);
  let ground; const fields = [], seen = m => (m.layers.enable(1), m);   // seen: also drawn in the mirror picture
  const add = (m, order) => { m.frustumCulled = m.frustumCulled && order === undefined; if (order !== undefined) m.renderOrder = order; root.add(m); return m; };

  // ---- land ----
  const M = 150, gx = B.x0 - M, gz = B.z0 - M, sx = B.x1 - B.x0 + 2 * M, sz = B.z1 - B.z0 + 2 * M, cell = Math.max(4, Math.sqrt(sx * sz / 26000)), nx = Math.ceil(sx / cell) + 1, nz = Math.ceil(sz / cell) + 1;
  const H = new Float32Array(nx * nz), D = new Float32Array(nx * nz), pts = []; for (let i = 0; i < n; i += 4) pts.push(i);
  let yMin = 1e9; for (let i = 0; i < n; i++) yMin = Math.min(yMin, y[i]);
  for (let j = 0; j < nz; j++) { yield; for (let i = 0; i < nx; i++) {
    const X = gx + i * cell, Z = gz + j * cell; let best = 1e9, bi = 0, sw = 0, sy = 0;
    for (const p of pts) { const dx = x[p] - X, dz = z[p] - Z, q = dx * dx + dz * dz; if (q < best) { best = q; bi = p; } const ww = 1 / (q * q + 40); sw += ww; sy += ww * y[p]; }
    const d = Math.max(0, Math.sqrt(best) - w[bi] / 2 - SHOULDER), ry = sy / sw, big = fbm(X / 130 + 9, Z / 130 + 3, S), small = fbm(X / 31, Z / 31, S + 7) - .5;
    let hh = T.base(big, small, ry); const edge = Math.max(0, Math.max(B.x0 - 60 - X, X - B.x1 - 60, B.z0 - 60 - Z, Z - B.z1 - 60)); if (!T.sea && T.sea !== 0) hh += edge * .22 * (big - .25);
    const near = y[bi] - .35, t = smooth(cell * .75 + .5, cell * .75 + 26, d); let v = lerp(lerp(near, ry - .35, smooth(3, 18, d)), hh, t);
    if (T.step && d > 6) { const q = v / T.step, f = q - Math.floor(q); v = lerp(v, (Math.floor(q) + smooth(.5, 1, f)) * T.step, smooth(6, 18, d)); }
    H[j * nx + i] = v; D[j * nx + i] = d;
  } }
  const height = (X, Z) => { const u = clamp((X - gx) / cell, 0, nx - 1.001), v = clamp((Z - gz) / cell, 0, nz - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, q = j * nx + i; return a + b < 1 ? H[q] + (H[q + 1] - H[q]) * a + (H[q + nx] - H[q]) * b : H[q + nx + 1] + (H[q + nx] - H[q + nx + 1]) * (1 - a) + (H[q + 1] - H[q + nx + 1]) * (1 - b); };
  const dist = (X, Z) => D[clamp(Math.round((Z - gz) / cell), 0, nz - 1) * nx + clamp(Math.round((X - gx) / cell), 0, nx - 1)];
  { const P = new Float32Array(nx * nz * 3), N = new Float32Array(nx * nz * 3), C = new Float32Array(nx * nz * 3), W = new Float32Array(nx * nz), idx = [], g0 = col(T.ground), g1 = col(T.high), g2 = col(T.cut), c = new THREE.Color();
    for (let j = 0; j < nz; j++) { yield; for (let i = 0; i < nx; i++) { const q = j * nx + i, X = gx + i * cell, Z = gz + j * cell; P.set([X, H[q], Z], q * 3);
      const dx = H[q + (i < nx - 1 ? 1 : 0)] - H[q - (i ? 1 : 0)], dz = H[q + (j < nz - 1 ? nx : 0)] - H[q - (j ? nx : 0)], v = [-dx, 2 * cell, -dz], l = Math.hypot(...v); N.set(v.map(e => e / l), q * 3);
      const st = v[1] / l; c.copy(g0).lerp(g1, noise(X / 22, Z / 22, S)).lerp(g2, smooth(.86, .7, st)).multiplyScalar(.82 + .36 * noise(X / 6, Z / 6, S + 3)); C.set([c.r, c.g, c.b], q * 3); W[q] = T.step ? smooth(9, 16, D[q]) : 0;
      if (i < nx - 1 && j < nz - 1) idx.push(q, q + nx, q + 1, q + 1, q + nx, q + nx + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('aW', new THREE.BufferAttribute(W, 1)); g.setIndex(idx);
    ground = seen(add(new THREE.Mesh(g, lit({ attr: 'attribute float aW;', varying: 'varying float vW;', vert: 'vW=aW;', pre: T.step ? MIRROR : '', layer: T.cloud ? LAYER.snow : LAYER.rock, scale: T.cloud ? .22 : .3, bump: T.cloud ? .7 : .9, frag: `
      alb*=uPbr>.5?1.:.86+.28*vn(vP.xz*1.7); ${T.cloud ? 'alb+=.12*smoothstep(.985,1.,h21(floor(vP.xz*9.)))*smoothstep(40.,8.,length(vP-cameraPosition));' : ''}
      ${T.step ? `float ty=fract(vP.y/${T.step.toFixed(1)}+.02); float wt=smoothstep(.45,.6,vW)*smoothstep(.115,.085,ty+.03*vn(vP.xz*.6)); if(wt>0.){ vec3 R=reflect(-V,normalize(vec3(sin(vP.x*1.9+uTime*.7)*.012,1.,cos(vP.z*1.7+uTime*.6)*.012))); vec3 sky=mix(uFogGlow*.75,uSky*.9,smoothstep(0.,.55,R.y))+vec3(.9,.95,1.)*pow(max(dot(R,uMoon),0.),260.)*1.3; float rows=smoothstep(.35,.1,abs(fract(vP.x*.9+vn(vP.xz*.3))-.5))*.25*smoothstep(60.,20.,length(vP-cameraPosition)); if(uMirOn.y>.01){ vec4 mr=mirAt(vP,vec2(sin(vP.x*1.9+vP.z*.7+uTime*.7),cos(vP.z*1.7+uTime*.6))*.006,1.); sky=mix(sky,mr.rgb*1.15,mr.a*uMirOn.y); } alb=mix(alb,vec3(.10,.17,.25),wt*(1.-rows)); add+=sky*wt*(.35+.5*pow(1.-max(V.y,0.),3.))*(1.-rows)+lampAt(vP-normalize(vec3(V.x,0.,V.z))*3.)*.35*wt; rough=mix(rough,.06,wt*(1.-rows)); n=normalize(mix(n,vec3(0.,1.,0.),wt)); }` : ''}` })))); }

  yield;
  // ---- road ----
  { const P = [], A = [], N = [], C = [], idx = [], cr = col(T.road), J = T.gutter ? 15 : 9;
    for (let i = 0; i < n; i++) { const e = w[i] / 2 + SHOULDER + .3, c = Math.cos(h[i]), s = Math.sin(h[i]); const q0 = w[i] / 2, across = T.gutter ? [e, q0 + .86, q0 + .74, q0 + .28, q0 + .16, q0 * .66, q0 * .33] : null; for (let j = 0; j < J; j++) { const d = across ? (j === 7 ? 0 : j < 7 ? -across[j] : across[14 - j]) : (j / (J - 1) * 2 - 1) * e, dip = across && (j === 2 || j === 3 || j === 11 || j === 12) ? .24 : 0; P.push(x[i] + c * d, y[i] + .015 * (1 - Math.abs(d) / e) - dip, z[i] - s * d); A.push(d, w[i] / 2, i); N.push(0, 1, 0); C.push(cr.r, cr.g, cr.b); if (i < n - 1 && j < J - 1) { const q = i * J + j; idx.push(q, q + J, q + 1, q + 1, q + J, q + J + 1); } } }
    const g = new THREE.BufferGeometry(); for (const [nme, a] of [['position', P], ['aR', A], ['normal', N], ['color', C]]) g.setAttribute(nme, new THREE.Float32BufferAttribute(a, 3)); g.setIndex(idx);
    add(new THREE.Mesh(g, lit({ attr: 'attribute vec3 aR;', varying: 'varying vec3 vR;', vert: 'vR=aR;', layer: LAYER.asphalt, scale: 1.45, bump: .42, pre: 'uniform vec2 uFin;' + MIRROR, uniforms: { uFin: { value: new THREE.Vector2(course.start + 4, course.finish) } }, frag: `
      float d=abs(vR.x), e=vR.y, far=length(vP-cameraPosition); float g1=uPbr>.5?clamp(tx.a*1.5-.25,0.,1.):vn(vP.xz*14.), g2=vn(vP.xz*.45), g3=vn(vec2(vR.x*2.2,vR.z*.09));
      alb*=.74+.20*g1*smoothstep(26.,5.,far)+.26*g2+.16*g3;
      float lane=e*.5, worn=smoothstep(.55,.0,abs(abs(d-lane)-.78))*smoothstep(e,e-.8,d); alb*=1.-.13*worn; rough-=.10*worn;              // where wheels run, the stone is polished
      vec2 pc=vec2(floor((vR.x+30.)/3.1),floor(vR.z/7.3)), pf=vec2(fract((vR.x+30.)/3.1),fract(vR.z/7.3)); float mend=step(.90,h21(pc+.7))*step(.12,pf.x)*step(pf.x,.9)*step(.15,pf.y)*step(pf.y,.8); alb*=1.-.22*mend;
      float cr=abs(fract(vR.z*.031+vn(vec2(vR.x*.55,vR.z*.35))*.16+vR.x*.011*step(.5,vn(vP.xz*.03)))-.5), seal=smoothstep(.0016,.0006,cr)*step(.35,vn(vP.xz*.21+9.))*smoothstep(45.,12.,far); alb*=1.-.5*seal; rough=mix(rough,.35,seal);
      float sh=smoothstep(e-.05,e+.12,d); alb=mix(alb,${T.cloud ? 'vec3(.56,.65,.82)' : 'vec3(.36,.39,.45)'}*(.7+.5*vn(vP.xz*5.)),sh);
      ${T.gutter ? 'float gd=d-e; float lip=smoothstep(.02,.06,gd)*smoothstep(1.02,.98,gd); float ditch=smoothstep(.17,.25,gd)*smoothstep(.85,.77,gd); alb=mix(alb,vec3(.50,.52,.56)*(.75+.4*g1)*(.55+.45*step(.03,fract(vR.z/2.))),lip); alb*=1.-.72*ditch;' : ''}
      float wob=(vn(vP.xz*3.)-.5)*.07, line=smoothstep(.10,.06,abs(d-e+.34+wob)); float dash=smoothstep(.075,.045,abs(vR.x+wob*.5))*step(fract(vR.z/9.),.42);
      alb=mix(alb,vec3(.80,.85,.90)*(.75+.35*g1),max(line,dash*.8)*(.75+.25*g2));
      vec2 fq=vec2(floor((vR.x+20.)/.8),floor((vR.z-uFin.y)/.8)); float fin=step(abs(vR.z-uFin.y-.8),.8)*step(d,e); alb=mix(alb,mix(vec3(.12,.15,.26),vec3(.9),mod(fq.x+fq.y,2.)),fin); alb=mix(alb,vec3(.88),step(abs(vR.z-uFin.x),.22)*step(d,e));
      float wet=${T.wet ? '1.5*' : ''}(.35+.65*smoothstep(${T.wet ? '.05,.35' : '.35,.7'},g2))*(1.-sh*.8); vec3 nn=normalize(vec3((g1-.5)*.10,1.,uPbr>.5?tx.g*.2-.1:(vn(vP.zx*14.+7.)-.5)*.10)); vec3 R=reflect(-V,nn);
      float pud=clamp(wet,0.,1.)*(1.-fin)${T.wet ? '' : '*.55'}; rough=mix(rough,${T.wet ? '.12' : '.34'},pud*.9); n=normalize(mix(n,vec3(n.x*.12,1.,n.z*.12),pud));
      float fr=pow(1.-max(V.y,0.),4.); vec3 sk=mix(uFogGlow*.8,uSky*.6,smoothstep(0.,.5,R.y))*fr*wet*.55;
      if(uMirOn.x>.5){ float k=pud*(.20+.75*pow(1.-max(V.y,0.),2.5))*smoothstep(130.,50.,far); vec2 wb=uPbr>.5?(tx.rg-.5)*.05:vec2(g1-.5)*.02; ${T.wet ? 'vec2 rp=vP.xz*2.6, ri=floor(rp), rf=fract(rp)-.5; float rt=fract(uTime*1.3+h21(ri)), rr=length(rf); wb+=normalize(rf+.001)*sin((rr-rt*.5)*42.)*smoothstep(.12,0.,abs(rr-rt*.5))*(1.-rt)*.018*smoothstep(28.,8.,far);' : ''} vec4 mr=mirAt(vP,wb/(1.+far*.05),.3+rough*2.2); alb*=1.-.6*k; sk=mix(sk,mr.rgb*k*1.45,mr.a); }
      add+=sk+vec3(.75,.85,1.)*pow(max(dot(R,uMoon),0.),90.)*wet*(uPbr>.5?.12:.6);
      vec3 dv=-normalize(vec3(V.x,0.,V.z)); add+=(lampAt(vP+dv*4.5)+lampAt(vP+dv*9.)*.7)*fr*wet*1.1;` }))); }

  yield;
  // ---- rails: one continuous profile each side ----
  { const m = new Mesher(), c1 = col(T.rail), c2 = col(T.rail2), snow = T.cloud, prof = snow ? [[0, -.3], [.12, .42], [.5, .74], [1.15, .62], [1.9, -.4]] : [[0, -.3], [.03, .56], [.0, .6], [.0, .74], [.34, .74], [.34, -.6]];
    const step = 2; for (const sd of [1, -1]) for (let i = 0; i + step < n; i += step) { const bend = Math.abs(k[i]) > .012 && Math.sign(k[i]) !== sd, stripe = bend && !snow && (i >> 2) % 2;
      const P = (q, [o, up]) => { const d = sd * (w[q] / 2 + SHOULDER + .02 + o), jag = snow ? (noise(q / 3, sd * 9, S) - .5) * .3 * (up > 0 ? 1 : 0) : 0; return [x[q] + Math.cos(h[q]) * d, y[q] + up + jag, z[q] - Math.sin(h[q]) * d]; };
      for (let j = 0; j + 1 < prof.length; j++) { const a = P(i, prof[j]), b = P(i + step, prof[j]), c = P(i + step, prof[j + 1]), d = P(i, prof[j + 1]), kc = j === 0 && stripe ? c2 : j >= 2 && !snow ? (bend ? c1 : c2) : c1; sd > 0 ? m.quad(a, b, c, d, kc) : m.quad(a, d, c, b, kc); } }
    seen(add(new THREE.Mesh(m.geo(), lit({ side: THREE.DoubleSide, layer: snow ? LAYER.snow : course.def.theme === 'cedar' ? LAYER.wood : LAYER.stone, scale: .55, frag: `alb*=uPbr>.5?.95:.8+.3*vn(vP.xz*4.+vP.y*3.);` })))); }

  yield;
  // ---- lanterns ----
  const LN = course.lanterns, litA = new THREE.InstancedBufferAttribute(new Float32Array(LN.length), 1), mtx = new THREE.Matrix4(), e = new THREE.Euler(), qt = new THREE.Quaternion(), v3 = (a, b, c) => new THREE.Vector3(a, b, c);
  litA.setUsage(THREE.DynamicDrawUsage);
  { const wood = col(0x3b3f5c), stone = col(0x7d8aa6), posts = new Mesher();
    for (const l of LN) { l.R = l.kind === 1 ? .46 : l.kind === 2 ? .52 : .36; l.ly = l.y + l.top - (l.kind === 1 ? .7 : 0); l.lx = l.x; l.lz = l.z;
      if (l.kind === 0) { posts.box(l.x, l.y + .5, l.z, .2, 1.4, .2, stone, 4, [.8, .8]); posts.box(l.x, l.y + 1.14, l.z, .52, .08, .52, stone, 4); }
      if (l.kind === 1) { const s = Math.sign(l.d), c = Math.cos(l.h), sn = Math.sin(l.h); posts.box(l.x, l.y + 2.4, l.z, .17, 5.6, .17, wood, 3); l.lx = l.x - c * s * 1.25; l.lz = l.z + sn * s * 1.25; for (let q = 0; q < 5; q++) posts.box(l.x - c * s * q * .3, l.y + 5.1 + .02 * q, l.z + sn * s * q * .3, .34, .1, .34, wood, 3); }
    }
    for (const st of course.strings) { const i = st.s, c = Math.cos(h[i]), s = Math.sin(h[i]); let prev; for (const sd of [1, -1]) { posts.box(x[i] + c * sd * st.hw, y[i] + 2.8, z[i] - s * sd * st.hw, .2, 6.2, .2, wood, 3); }
      for (let q = 0; q <= 14; q++) { const f = q / 14 * 2 - 1, p = [x[i] + c * f * st.hw, y[i] + 5.75 - .75 * (1 - f * f), z[i] - s * f * st.hw]; if (prev) { const u = [p[0], p[1] + .05, p[2]], o = [prev[0], prev[1] + .05, prev[2]]; posts.quad(prev, p, u, o, wood); posts.quad(p, prev, o, u, wood); } prev = p; } }
    const F = course.finish + 1, gate = (i, tall, kc) => { const c = Math.cos(h[i]), s = Math.sin(h[i]), hw = w[i] / 2 + 1.9; for (const sd of [1, -1]) { posts.lathe([[.42, y[i] - .8, kc, kc === wood ? 3 : 4], [.34, y[i] + tall, kc, 4], [.62, y[i] + tall + .15, stone, 4], [.7, y[i] + tall + .5, stone, 4], [.0, y[i] + tall + .42, wood, 0]], 8, x[i] + c * sd * hw, z[i] - s * sd * hw); } return [1, -1].map(sd => ({ x: x[i] + c * sd * hw, y: y[i] + tall + .7, z: z[i] - s * sd * hw })); };
    course.gates.forEach(g => g.bowls = gate(g.s, 2.1, stone)); course.finishBowls = gate(F, 3.4, wood);
    seen(add(new THREE.Mesh(posts.geo(), lit({ up: '0.', attr: 'attribute float aMat;', varying: 'varying float vM;', vert: 'vM=aMat;', layer: 'vM', scale: .8 }))));
    const m = new Mesher(), pa = col(0xf2e2c4), dk = col(0x2a2433), rings = [[.42, -.98, dk, 0], [.46, -.88, pa, 1]]; for (let i = 1; i < 8; i++) { const t = i / 8; rings.push([.5 + .5 * Math.sin(Math.PI * t) ** .8 * 1 - (i % 2 ? 0 : .05), -.88 + 1.76 * t, pa, 1]); } rings.push([.46, .88, dk, 0], [.4, 1.0, dk, 0], [0, 1.02, dk, 0]);
    m.lathe(rings, 10); const g = m.geo(); g.setAttribute('aLit', litA);
    const im = new THREE.InstancedMesh(g, lit({ attr: 'attribute float aMat; attribute float aLit;', varying: 'varying float vM,vL; varying float vy;', vert: 'vM=aMat; vL=aLit; vy=position.y;', frag: `if(vM>.5){ float t=1.-abs(vy)*.55; float nv=max(dot(n,V),0.); alb*=.62; add+=vL*mix(vec3(1.,.36,.10),vec3(1.,.86,.52),t*(.35+.65*nv))*1.05-vL*alb*.2; emi=vL*(.45+.55*t); rough=.6; }` }), LN.length);
    LN.forEach((l, i) => im.setMatrixAt(i, mtx.compose(v3(l.lx, l.ly, l.lz), qt.setFromEuler(e.set(0, i * 1.3, 0)), v3(l.R, l.R * (l.kind ? 1.15 : 1.1), l.R)))); im.frustumCulled = false; seen(add(im));
  }
  // halos: soft light around each lit lantern
  const halo = sprites(LN.length, { iP: 4 }); halo.g.setAttribute('aLit', litA); LN.forEach((l, i) => halo.A.iP.setXYZW(i, l.lx, l.ly, l.lz, l.R * 7.5));
  seen(add(new THREE.Mesh(halo.g, new THREE.ShaderMaterial({ ...GLOW, uniforms: U, vertexShader: `attribute vec4 iP; attribute float aLit; varying vec2 q; varying float a; void main(){ q=position.xy; vec4 v=viewMatrix*vec4(iP.xyz,1.); a=aLit*(.75+.25*smoothstep(260.,30.,-v.z)); v.xy+=q*iP.w*(1.+smoothstep(20.,160.,-v.z)*.8+max(0.,-v.z-160.)*.007)*step(.01,aLit); v.z+=.6; gl_Position=projectionMatrix*v; }`,
    fragmentShader: `uniform float uHalo; varying vec2 q; varying float a; void main(){ float r=length(q); float g=max(0.,1.-r); gl_FragColor=vec4(vec3(1.,.52,.20)*(g*g*g*.55+g*.05)*a*uHalo,0.); }` })), 8)).frustumCulled = false;

  yield;
  // ---- light map: a top-down picture of lantern light that every surface reads ----
  const LM = new THREE.WebGLRenderTarget(quality > 1 ? 768 : 512, quality > 1 ? 768 : 512, { depthBuffer: false, type: THREE.HalfFloatType }), lmScene = new THREE.Scene(), lmCam = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1), bx = gx + 60, bz = gz + 60, bw = sx - 120, bh = sz - 120;
  U.uLight.value = LM.texture; U.uBox.value.set(bx, bz, 1 / bw, 1 / bh);
  const extra = 2 + course.gates.length * 2, sp = sprites(LN.length + extra, { iP: 4, iL: 1 }); LN.forEach((l, i) => sp.A.iP.setXYZW(i, l.lx, l.lz, l.kind ? 21 : 17, l.ly));
  const bowls = [...course.gates.flatMap(g => g.bowls), ...course.finishBowls]; bowls.forEach((b, i) => sp.A.iP.setXYZW(LN.length + i, b.x, b.z, 16, b.y));
  const lm = new THREE.Mesh(sp.g, new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide, uniforms: { b: U.uBox }, vertexShader: `uniform vec4 b; attribute vec4 iP; attribute float iL; varying vec2 q; varying float l,ht; void main(){ q=position.xy; l=iL; ht=iP.w; vec2 p=(iP.xy+q*iP.z-b.xy)*b.zw*2.-1.; gl_Position=vec4(p,0.,1.); }`, fragmentShader: `varying vec2 q; varying float l,ht; void main(){ float r=length(q), g=max(0.,1.-r), v=g*g*.3*l; gl_FragColor=vec4(v,v*ht,g*g*g*g*g*g*l,1.); }` })); lm.frustumCulled = false; lmScene.add(lm);

  yield;
  // ---- things that grow and things people built ----
  const place = (count, min, max, test) => { const o = []; for (let q = 0; q < count * 14 && o.length < count; q++) { const X = gx + 12 + rand() * (sx - 24), Z = gz + 12 + rand() * (sz - 24), d = dist(X, Z); if (d < min || d > max) continue; const Y = height(X, Z); if (test && !test(X, Y, Z, d)) continue; o.push([X, Y, Z, d]); } return o; };
  const land = (X, Y) => T.sea !== 0 || Y > 1.6;
  // copies: the turn, size and tint of each come from the road's seed
  const inst = (geo, mat, list, fn, opt) => { if (!list.length) return; const f = new Field(geo, mat, list.map((p, i) => { const [ry, s, sy, tint] = fn(p, i); return [p[0], p[1], p[2], ry, s, sy, tint, tint, tint]; }), opt); fields.push(f); add(f.mesh); return f; };
  { const mat = treeMaterial(T.cloud), pairs = T.leaf?.map(q => q.map(col)), dark = col(T.cloud ? 0x3c5478 : 0x1c3630), tip = col(T.cloud ? 0x7f9cc4 : 0x3d6450), full = pairs ? maples(pairs) : firs(dark, tip), plain = pairs ? maples(pairs, true) : firs(dark, tip, true), CLOSE = 64;
    const near = place(Math.round(T.trees * .55), 4.5, 26, land), far = place(Math.round(T.trees * .45), 26, 140, land), all = [...near, ...far].map(p => { const s = .75 + rand() * .75; return [p, [rand() * 6.3, s, s * (.85 + rand() * .5), .8 + rand() * .4]]; });
    // close to the camera every bough is there; farther off a plainer tree stands in the same place
    full.forEach((g, i) => { const own = all.filter((_, j) => j % full.length === i), list = own.map(q => q[0]), fn = (_, k) => own[k][1]; inst(g, mat, list, fn, { reach: CLOSE - 6, detail: true, mirror: true, name: 'tree' }); inst(plain[i], mat, list, fn, { from: CLOSE, mirror: true, name: 'tree' }); }); }
  { const m = new Mesher(), c = col(T.cloud ? 0x8fa5c8 : 0x66748c); const rockFar = { value: 220 }; m.lathe([[.9, -.5, c, 0], [1.1, .3, c, 0], [.62, .95, c, 0], [0, 1.15, c, 0]], 6); inst(m.geo(), lit({ layer: LAYER.rock, scale: .45, far: rockFar }), place(150, 1.6, 60, land), () => { const s = .35 + rand() * rand() * 2; return [rand() * 6.3, s, s * (.6 + rand() * .7), .75 + rand() * .4]; }, { reach: 220, far: rockFar, name: 'rock' }); }
  const grassFar = { value: 95 }; if (T.grass) { const m = new Mesher(), a = col(0x3a6260), b = col(0x7fa890); for (let i = 0; i < 6; i++) { const t = i * 1.05, r = .12 + .1 * (i % 3), X = Math.sin(t) * r, Z = Math.cos(t) * r, hh = .55 + .22 * (i % 3), lx = Math.sin(t) * .28, lz = Math.cos(t) * .28, ox = Math.cos(t) * .05, oz = -Math.sin(t) * .05; m.tri([X - ox, -.2, Z - oz], [X + ox, -.2, Z + oz], [X + lx, hh, Z + lz], i % 2 ? a : b); }
    const p = m.geo(); for (let i = 0; i < p.attributes.normal.count; i++) p.attributes.normal.setXYZ(i, 0, 1, 0); inst(p, lit({ side: THREE.DoubleSide, up: 'position.y', wind: .06, far: grassFar, shiny: false, frag: 'n=vec3(0.,1.,0.); alb*=.6+.7*vUp;' }), place(Math.round(T.grass * (quality ? 1 : .4)), 1.1, 15, land), () => { const s = .8 + rand() * .9; return [rand() * 6.3, s, s, .75 + rand() * .5]; }, { reach: 95, far: grassFar, name: 'grass' }); }
  if (T.houses) { const m = new Mesher(), wl = col(0x8996b2), rf = col(0x2c3860), wn = col(0x1c2748), wd = col(0x4a4a64), snow = col(0xd2e0f4); m.box(0, .6, 0, 6, 4.4, 5, wl); m.box(0, 2.0, 0, 6.06, .14, 5.06, wd); for (const q of [-2.9, 0, 2.9]) m.box(q, .7, 0, .16, 4.4, 5.08, wd);
    const r = T.cloud ? snow : rf, A = [-3.7, 2.6, -3.3], Bq = [3.7, 2.6, -3.3], C = [3.7, 2.6, 3.3], Dq = [-3.7, 2.6, 3.3], P = [-3.1, 4.7, 0], Q = [3.1, 4.7, 0]; m.quad(Dq, C, Q, P, r); m.quad(Bq, A, P, Q, r); m.tri(C, Bq, Q, rf); m.tri(A, Dq, P, rf); m.quad(A, Bq, C, Dq, rf); m.box(0, 4.75, 0, 6.6, .22, .35, rf);
    for (const s of [1, -1]) for (const q of [-1.5, 1.5]) m.box(q, .9, 2.52 * s, 1.3, 1.1, .06, wn, 1);
    inst(m.geo(), lit({ up: 'position.y*.4', attr: 'attribute float aMat;', varying: 'varying float vM; varying vec2 vI;', vert: 'vM=aMat; vI=m[3].xz+floor(position.xz*.5+.5)*3.7;', layer: LAYER.wood, scale: .3, bump: .7, frag: 'alb*=.8+.3*vn(vP.xz*1.3+vP.y*2.); if(vM>.5){ float on=step(.62,h21(floor(vI*3.)*.013+.31)); alb*=1.-.6*on; add+=vec3(1.,.66,.32)*on*.5; emi=on*.35; rough=.15; }' }), place(T.houses, 8, 30, (X, Y, Z) => land(X, Y) && Math.abs(height(X + 4, Z) - Y) < 2.4 && Math.abs(height(X, Z + 4) - Y) < 2.4), ([X, , Z]) => { let b = 0, bd = 1e9; for (let i = 0; i < n; i += 5) { const d = (x[i] - X) ** 2 + (z[i] - Z) ** 2; if (d < bd) { bd = d; b = i; } } const s = .85 + rand() * .4; return [h[b] + Math.PI / 2 + (rand() - .5) * .3, s, s, .85 + rand() * .3]; }, { mirror: true, name: 'house' }); }

  // ---- plants, stones and markers close to the road ----
  for (const f of yield* besideSteps(course, course.def.theme, height, land)) { fields.push(f); add(f.mesh); }

  // rain: streaks in a box that travels with the camera
  if (T.wet) { const N = quality ? 900 : 400, r = sprites(N, { iP: 3 }); for (let i = 0; i < N; i++) r.A.iP.setXYZ(i, rand(), rand(), rand());
    add(new THREE.Mesh(r.g, new THREE.ShaderMaterial({ ...VEIL, side: THREE.DoubleSide, uniforms: U, vertexShader: `attribute vec3 iP; uniform float uTime; varying float a; void main(){ vec3 b=vec3(26.,14.,26.), p=iP*b+vec3(uTime*2.,-uTime*17.*(.85+.3*iP.x),0.); p=mod(p-cameraPosition,b)-b*.5; a=smoothstep(13.,5.,length(p.xz))*smoothstep(.8,2.5,length(p.xz)); vec4 v=viewMatrix*vec4(p+cameraPosition+vec3(-.05,.42,0.)*position.y,1.); v.x+=position.x*.006; gl_Position=projectionMatrix*v; }`, fragmentShader: 'varying float a; void main(){ gl_FragColor=vec4(.72,.82,.95,a*.34); }' })), 9); }

  yield;
  // ---- sea, or a floor of cloud ----
  if (T.sea === 0 || T.cloud) {
    const g = new THREE.PlaneGeometry(2600, 2600, 1, 1); g.rotateX(-Math.PI / 2); g.translate((B.x0 + B.x1) / 2, T.cloud ? yMin - 26 : 0, (B.z0 + B.z1) / 2); g.setAttribute('color', new THREE.Float32BufferAttribute([1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], 3));
    add(new THREE.Mesh(g, lit({ pre: MIRROR, shiny: false, frag: T.cloud ? `float cc=vn(vP.xz*.012+uTime*.01)*.6+vn(vP.xz*.035-uTime*.012)*.4; alb=mix(vec3(.42,.55,.78),vec3(.80,.88,.98),smoothstep(.25,.8,cc)); n=normalize(vec3(vn(vP.xz*.03)-.5,.6,vn(vP.zx*.03+4.)-.5));`
      : `float t=uTime; vec2 q=vP.xz; vec2 s=vec2(vn(q*.22+t*.25)+vn(q*.7-t*.4)*.5,vn(q.yx*.24-t*.22)+vn(q.yx*.8+t*.35)*.5)-.75; float far=length(vP-cameraPosition); vec3 nn=normalize(vec3(s.x*.16,1.,s.y*.16)); vec3 R=reflect(-V,nn); alb=vec3(.07,.13,.24); float fr=.12+.88*pow(1.-max(dot(V,nn),0.),4.);
        vec3 sk=mix(uFogGlow*.85,uSky*.75,smoothstep(0.,.5,R.y)); if(uMirOn.y>.01){ vec4 mr=mirAt(vP,s*.05/(1.+far*.05),.6); sk=mix(sk,mr.rgb*1.1,mr.a*uMirOn.y); }
        add+=sk*fr*.8+vec3(1.,.97,.88)*smoothstep(.985,.998,dot(R,uMoon))*.8; add+=vec3(.5,.62,.75)*smoothstep(.62,.70,s.x*.8+s.y*.8+.0)*.25*smoothstep(150.,20.,far); add+=lampAt(vP-normalize(vec3(V.x,0.,V.z))*6.)*.5;` })));
    if (T.boats) { const m = new Mesher(), hl = col(0x7f8cab), dk = col(0x2b3558), F = q => [q[0] * (1 - .55 * Math.max(0, q[2] / 3) ** 2), q[1] + .35 * (q[2] / 3) ** 2, q[2]]; m.box(0, .25, 0, 1.7, .7, 6, hl, 0, [1.2, 1.05], F); m.box(0, .62, 0, 1.5, .1, 5.4, dk, 0, [1, 1], F); m.box(0, 1.1, -1, 1.1, .9, 1.6, hl); m.box(0, 1.6, -1, 1.4, .1, 2, dk); m.box(0, 1.9, .6, .09, 2.8, .09, dk);
      const pts2 = place(T.boats, 18, 130, (X, Y) => Y < -2).map(p => [p[0], .05, p[2]]); inst(m.geo(), lit({ layer: LAYER.wood, scale: .5 }), pts2, () => [rand() * 6.3, 1.1, 1.1, .8 + rand() * .4], { mirror: true, name: 'boat' }); }
  }

  yield;
  // ---- sky: moon, stars, banded cloud and rows of far hills, all in one shader ----
  { const g = new THREE.SphereGeometry(1500, 32, 20); const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { ...U, s0: { value: dim(T.sky0, skyK) }, s1: { value: dim(T.sky1, day * 1.05) } }, vertexShader: 'varying vec3 d; void main(){ d=position; vec4 p=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.); gl_Position=p.xyww; }',
    fragmentShader: `varying vec3 d; uniform vec3 s0,s1; ${LIGHT} float a,a2,aw; float sn(float k,float o,float y){ if(aw<=0.) return vn(vec2(a*k+o,y)); return mix(vn(vec2(a*k+o,y)),vn(vec2(a2*k+o+50.,y)),aw); } void main(){ vec3 v=normalize(d); float e=v.y; a=atan(v.x,v.z); a2=atan(-v.x,-v.z); aw=smoothstep(2.5,3.,abs(a)); vec3 c=mix(s1,s0,smoothstep(-.02,.62,e)); float m=dot(v,uMoon); c+=uFogGlow*(pow(max(m,0.),6.)*.16+pow(max(m,0.),60.)*.22);
      vec2 sp=vec2(a*70.,asin(e)*70.); vec2 id=floor(sp); float r=h21(id); vec2 o=fract(sp)-.5-(vec2(h21(id+3.),h21(id+9.))-.5)*.7; c+=step(.93,r)*smoothstep(.09,.0,length(o))*smoothstep(.12,.45,e)*(.5+.5*sin(uTime*(1.+r*2.)+r*90.))*${T.dull ? '0.' : '.9'};
      float disc=${T.dull ? '0.' : 'smoothstep(.99835,.99855,m)'}; vec2 mq=v.xz*40.; c=mix(c,vec3(.74,.75,.74)*(.93+.09*vn(mq*1.5)),disc); float shown=disc;
      if(e>.04&&e<.5){ float cl=sn(3.,uTime*.004,e*26.)*.65+sn(9.,-uTime*.006,e*60.)*.35; float band=smoothstep(.56,.60,cl)*smoothstep(.04,.12,e)*smoothstep(.5,.2,e); c=mix(c,mix(s1,uFogGlow,.35+.4*pow(max(m,0.),8.)),band*.42); }
      if(e<.18&&e>-.06) for(int i=0;i<3;i++){ float f=float(i); float hh=(.115-.035*f)*(.45+.8*sn(3.+f*2.,f*7.+${S}.,1.)+.35*sn(11.+f*5.,0.,f+3.))-.012; float in_=smoothstep(.0015,-.0015,e-hh); vec3 hc=mix(uFog,s0,.18+.16*f)*1.02; hc=mix(hc,uFog*1.08,smoothstep(hh,hh-.09,e)); c=mix(c,hc,in_); }
      c=mix(c,mix(uFog,uFogGlow,pow(max(m*.5+.5,0.),5.)*.8),smoothstep(.015,-.05,e)); gl_FragColor=vec4(c,shown*.45*smoothstep(.0,.1,e)); }` }); const s = new THREE.Mesh(g, m); s.frustumCulled = false; s.renderOrder = 5; root.add(seen(s)); }

  // ---- lantern state ----
  const cur = new Float32Array(LN.length), bowl = new Float32Array(bowls.length); let dirty = true;
  const cv = { x: 1e9, z: 0, a: 0, key: '' };
  return { root, land: ground, height, bowls, fields, theme: T, lights: cur, target: LM, scene2: lmScene, cam2: lmCam,
    /** lit: 0 dark, 1 alight but at risk (it flickers), 2 kept */
    update(rd, lit, dt, t, gate, fin, calm) {
      let ch = dirty; dirty = false;
      for (let i = 0; i < cur.length; i++) { const L = lit[i], goal = L === 2 ? 1 : L ? .62 + (calm ? 0 : .13 * Math.sin(t * 11 + i * 2.1) * Math.sin(t * 7.3 + i)) : 0; const o = cur[i]; if (o === goal) continue; cur[i] = Math.abs(goal - o) < .004 ? goal : o + (goal - o) * Math.min(1, dt * (goal > o ? 9 : 5)); litA.array[i] = cur[i]; sp.A.iL.array[i] = cur[i]; ch = true; }
      for (let i = 0; i < bowl.length; i++) { const isF = i >= bowl.length - 2, goal = isF ? (fin ? 1.3 : .25) : (i >> 1) < gate ? 1.1 : .3; if (Math.abs(goal - bowl[i]) > .004) { bowl[i] += (goal - bowl[i]) * Math.min(1, dt * 5); sp.A.iL.array[LN.length + i] = bowl[i]; ch = true; } }
      if (ch) { litA.needsUpdate = true; sp.A.iL.needsUpdate = true; const old = rd.getRenderTarget(); rd.setRenderTarget(LM); rd.setClearColor(0, 1); rd.clear(); const ac = rd.autoClear; rd.autoClear = false; rd.render(lmScene, lmCam); rd.autoClear = ac; rd.setRenderTarget(old); }
    }, bowl,
    /** Sends the graphics card only the copies the camera can see. It looks again after every few metres or a turn of the head. level: share of the extra scenery and of the grass. */
    cull(cam, all, share, grass) {
      const m = cam.matrixWorld.elements, x = cam.position.x, z = cam.position.z, l = Math.hypot(m[8], m[10]) || 1, dx = -m[8] / l, dz = -m[10] / l, a = Math.atan2(dx, dz), key = `${all} ${share} ${grass}`; let t = Math.abs(a - cv.a); t = Math.min(t, 6.2832 - t);
      if (key === cv.key && (all || (x - cv.x) ** 2 + (z - cv.z) ** 2 < 25 && t < .2)) return; Object.assign(cv, { x, z, a, key });
      for (const f of fields) { const every = all && !f.extra && !f.detail && f.name !== 'grass', R = every ? 1e6 : f.reach; if (f.far) f.far.value = every ? 1e7 : f.reach; f.pick(x, z, all ? 0 : dx, all ? 0 : dz, R + 6, f.extra ? share : f.name === 'grass' ? grass : 1); }
    },
    dispose() { root.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); sp.g.dispose(); lm.material.dispose(); LM.dispose(); } };
}
export function buildWorld(course, quality) { const g = worldSteps(course, quality); let q; while (!(q = g.next()).done); return q.value; }
