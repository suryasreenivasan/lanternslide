// Things that move and fade: tyre marks, smoke, sparks and flames. All pools are fixed in size, so nothing is created while driving.
import { THREE, U, LIGHT, GLOW, blend, sprites, clamp } from './kit.js';

/** Four ribbons of rubber that last the whole run. Fresh marks glow; marks laid with a big flame keep a thin gold thread. */
export class Marks {
  constructor(max = 9000) {
    this.max = max; this.n = 0; this.last = [null, null, null, null]; const g = this.g = new THREE.BufferGeometry();
    this.P = new THREE.BufferAttribute(new Float32Array(max * 12), 3); this.A = new THREE.BufferAttribute(new Float32Array(max * 16), 4); for (const a of [this.P, this.A]) a.setUsage(THREE.DynamicDrawUsage);
    const idx = new Uint32Array(max * 6); for (let i = 0; i < max; i++) idx.set([0, 1, 2, 1, 3, 2].map(q => q + i * 4), i * 6);
    g.setAttribute('position', this.P); g.setAttribute('aM', this.A); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, ...blend(THREE.OneFactor, THREE.OneMinusSrcAlphaFactor, THREE.ZeroFactor, THREE.OneMinusSrcAlphaFactor), uniforms: { ...U, uGold: U.uGold ??= { value: 1 } },
      vertexShader: 'attribute vec4 aM; varying vec4 m; varying vec3 p; void main(){ m=aM; p=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec4 m; varying vec3 p; uniform float uTime,uGold; void main(){ float e=1.-abs(m.x), a=m.y*smoothstep(0.,.35,e), age=uTime-m.z; float hot=exp(-age*1.5)*m.y, thread=m.w*smoothstep(.25,.9,e)*uGold; float far=length(p-cameraPosition);
        vec3 c=vec3(1.,.42,.12)*hot*(.5+m.w)*e*1.1+vec3(1.,.60,.22)*thread*(.30+.5*smoothstep(60.,260.,far)); gl_FragColor=vec4(c+vec3(.05,.06,.11)*a*.7,a*.7); }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 2;
    // the same ribbons again, writing only how much they glow
    const M = this.mesh.material; this.glow = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, ...blend(THREE.ZeroFactor, THREE.OneFactor, THREE.OneFactor, THREE.OneFactor), uniforms: M.uniforms, vertexShader: M.vertexShader,
      fragmentShader: 'varying vec4 m; varying vec3 p; uniform float uTime,uGold; void main(){ float e=1.-abs(m.x), hot=exp(-(uTime-m.z)*1.5)*m.y*(.5+m.w)*e, thread=m.w*smoothstep(.25,.9,e)*uGold; gl_FragColor=vec4(0.,0.,0.,hot*.9+thread*(.25+.5*smoothstep(60.,260.,length(p-cameraPosition)))); }' })); this.glow.frustumCulled = false; this.glow.renderOrder = 2.5;
  }
  clear() { this.n = 0; this.last.fill(null); this.g.setDrawRange(0, 0); }
  /** wheel i at (x,y,z), sideways direction (sx,sz), strength 0..1 */
  lay(i, x, y, z, sx, sz, a, heat, t) {
    const L = this.last[i]; if (a < .04) { this.last[i] = null; return; }
    const w = .125, cur = [x + sx * w, y, z + sz * w, x - sx * w, y, z - sz * w, a, x, z, t, heat];
    if (L) { const d = Math.hypot(x - L[7], z - L[8]); if (d < .38) return; if (d < 4) {
      const q = this.n % this.max; this.P.array.set([...L.slice(0, 6), ...cur.slice(0, 6)], q * 12); this.A.array.set([1, L[6], L[9], L[10], -1, L[6], L[9], L[10], 1, a, t, heat, -1, a, t, heat], q * 16);
      this.P.addUpdateRange(q * 12, 12); this.A.addUpdateRange(q * 16, 16); this.P.needsUpdate = this.A.needsUpdate = true; this.n++; this.g.setDrawRange(0, Math.min(this.n, this.max) * 6); } }
    this.last[i] = cur;
  }
  sent() { this.P.clearUpdateRanges(); this.A.clearUpdateRanges(); }
}

export function puffTexture() {
  const s = 128, c = document.createElement('canvas'); c.width = c.height = s; const x = c.getContext('2d'); let r = 7; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 46; i++) { const a = rnd() * 6.3, d = rnd() * 30, R = 12 + rnd() * 20, X = 64 + Math.cos(a) * d, Y = 64 + Math.sin(a) * d, g = x.createRadialGradient(X, Y, 0, X, Y, R); g.addColorStop(0, 'rgba(255,255,255,.17)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, s, s); }
  const t = new THREE.CanvasTexture(c); t.generateMipmaps = true; return t;
}
export class Smoke {
  constructor(max = 420) {
    this.max = max; this.limit = max; this.i = 0; this.p = Array.from({ length: max }, () => ({ life: 0 })); const { g, A } = sprites(max, { iP: 4, iC: 4 }); this.g = g; this.A = A;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...blend(THREE.OneFactor, THREE.OneMinusSrcAlphaFactor, THREE.ZeroFactor, THREE.OneMinusSrcAlphaFactor), uniforms: { ...U, tex: { value: puffTexture() } },
      vertexShader: `attribute vec4 iP,iC; varying vec2 q; varying vec3 c; varying float a; ${LIGHT} void main(){ q=position.xy; float s=sin(iC.y),o=cos(iC.y); vec3 P=iP.xyz; vec4 v=viewMatrix*vec4(P,1.); a=iC.x*smoothstep(1.2,4.5,-v.z); v.xy+=mat2(o,s,-s,o)*q*iP.w; gl_Position=projectionMatrix*v;
        vec3 e=uFlame.xyz-P; c=uSky*.86+uMoonCol*.2+lampAt(P)*.6+uEmber*uFlame.w*2.6/(dot(e,e)+4.)+vec3(.5,.05,.03)*iC.z; c*=min(1.,.72/max(c.r,max(c.g,c.b))); q=q*.5+.5; }`,
      fragmentShader: `varying vec2 q; varying vec3 c; varying float a; uniform sampler2D tex; void main(){ vec4 t=texture2D(tex,q); float k=t.a*a; if(k<.004) discard; gl_FragColor=vec4(c*(.86+.3*t.a)*k,k); }` })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 10;
  }
  clear() { for (const p of this.p) p.life = 0; }
  puff(x, y, z, vx, vy, vz, size, a, life, red = 0) { const p = this.p[this.i++ % this.limit]; Object.assign(p, { x, y, z, vx, vy, vz, size, a, life, t: 0, r: Math.random() * 6.3, w: (Math.random() - .5) * 1.4, red }); }
  update(dt, cam) {
    const live = []; for (const p of this.p) { if (p.life <= 0) continue; p.t += dt; if (p.t >= p.life) { p.life = 0; continue; } const k = Math.exp(-dt * 1.7); p.vx *= k; p.vz *= k; p.vy = p.vy * k + dt * .35; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.r += p.w * dt; p.d = (p.x - cam.x) ** 2 + (p.y - cam.y) ** 2 + (p.z - cam.z) ** 2; live.push(p); }
    live.sort((a, b) => b.d - a.d); const { iP, iC } = this.A; live.forEach((p, i) => { const f = p.t / p.life; iP.setXYZW(i, p.x, p.y, p.z, p.size * (.35 + 1.5 * Math.sqrt(f))); iC.setXYZW(i, p.a * Math.min(1, p.t * 9) * (1 - f) ** 1.4, p.r, p.red * Math.max(0, 1 - f * 4), 0); });
    this.g.instanceCount = live.length; iP.needsUpdate = iC.needsUpdate = true; this.live = live.length;
  }
}
/** Sparks and embers: short bright streaks along their own motion. */
export class Sparks {
  constructor(max = 320) {
    this.max = max; this.i = 0; this.p = Array.from({ length: max }, () => ({ life: 0 })); const { g, A } = sprites(max, { iP: 4, iV: 4 }); this.g = g; this.A = A;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...GLOW, side: THREE.DoubleSide, vertexShader: `attribute vec4 iP,iV; varying vec2 q; varying float a; void main(){ q=position.xy; a=iV.w; vec4 v=viewMatrix*vec4(iP.xyz,1.); vec3 d=mat3(viewMatrix)*iV.xyz; vec2 u=length(d.xy)>.01?normalize(d.xy):vec2(0.,1.); v.xy+=u*q.y*(iP.w+length(d.xy)*.018)+vec2(-u.y,u.x)*q.x*iP.w; gl_Position=projectionMatrix*v; }`, fragmentShader: `varying vec2 q; varying float a; void main(){ float g=max(0.,1.-length(q)); gl_FragColor=vec4(mix(vec3(1.,.35,.08),vec3(1.,.9,.6),g)*g*a*1.6,g*a); }` })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 11;
  }
  clear() { for (const p of this.p) p.life = 0; }
  add(x, y, z, vx, vy, vz, life = .6, size = .035, g = 9, floor = -1e9) { Object.assign(this.p[this.i++ % this.max], { x, y, z, vx, vy, vz, life, size, g, floor, t: 0 }); }
  burst(x, y, z, n, v, o = {}) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.3, u = Math.random(); this.add(x, y, z, (o.vx || 0) + Math.cos(a) * v * u, (o.up ?? 1) * v * (.3 + Math.random() * .7), (o.vz || 0) + Math.sin(a) * v * u, (o.life || .6) * (.5 + Math.random() * .7), o.size || .035, o.g ?? 9, o.floor ?? -1e9); } }
  update(dt) { let n = 0; const { iP, iV } = this.A; for (const p of this.p) { if (p.life <= 0) continue; p.t += dt; if (p.t >= p.life) { p.life = 0; continue; } p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < p.floor) { p.y = p.floor; p.vy *= -.4; } iP.setXYZW(n, p.x, p.y, p.z, p.size); iV.setXYZW(n, p.vx, p.vy, p.vz, 1 - p.t / p.life); n++; } this.g.instanceCount = n; iP.needsUpdate = iV.needsUpdate = true; }
}
/** Flames: the one on the car's roof, and the braziers. */
export class Flames {
  constructor(max = 12) { const { g, A } = sprites(max, { iP: 4, iF: 2 }); this.g = g; this.A = A; this.n = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: U, vertexShader: `attribute vec4 iP; attribute vec2 iF; varying vec2 q; varying vec2 f; uniform vec3 uCar; void main(){ q=position.xy; f=iF; vec4 v=viewMatrix*vec4(iP.xyz,1.); v.xy+=vec2(q.x*.75,q.y+.62)*iP.w; gl_Position=projectionMatrix*v; }`,
      fragmentShader: `varying vec2 q,f; ${LIGHT} void main(){ float y=q.y*.5+.5; float t=uTime*2.6+f.y; vec2 p=vec2(q.x+(vn(vec2(q.y*2.-t*2.2,f.y))-.5)*.9*y,y); float w=mix(.58,.04,pow(y,.8))*smoothstep(0.,.14,y); float n=vn(vec2(p.x*3.+f.y,y*2.6-t*2.))*.42; float d=abs(p.x)/max(w,.01)+n*(.5+y); float body=smoothstep(1.05,.75,d)*smoothstep(1.,.75,y+n*.5); float core=smoothstep(.75,.2,d+y*.55);
        vec3 c=mix(vec3(1.,.30,.07),vec3(1.,.60,.16),smoothstep(1.,.45,d+y*.3)); c=mix(c,vec3(1.,.97,.80),core); float glow=max(0.,1.-length(q*vec2(1.,.8)+vec2(0.,.2))); gl_FragColor=vec4(c*body+vec3(1.,.42,.12)*glow*glow*.4*f.x,body*.9); }` })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 12; }
  begin() { this.n = 0; } put(x, y, z, s, seed) { if (s > .02) { this.A.iP.setXYZW(this.n, x, y, z, s); this.A.iF.setXY(this.n++, 1, seed); } }
  end() { this.g.instanceCount = this.n; this.A.iP.needsUpdate = this.A.iF.needsUpdate = true; }
}
