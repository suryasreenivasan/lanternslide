// Draws a run: camera, car, effects, glow and the printed-paper finish. Picks a quality level that keeps the frame rate up.
import { THREE, U, V3, VEIL, blend, clamp, lerp, smooth, quadGeo } from './kit.js';
import { Around, makeCarModel } from './car.js';
import { buildWorld, worldSteps } from './world.js';
import { Things } from './things.js';
import { surfaces, surfaceSteps } from './surface.js';
import { Mirror } from './mirror.js';
import { beamShader, beamUniforms } from './beams.js';
import { GRADES } from './grade.js';
import { Marks, Smoke, Sparks, Flames } from './fx.js';
import { CAR, wrap } from '../physics.js';
import { reach } from '../run.js';

// pbr: surface textures and real highlights. dense: share of the extra roadside plants. grass: share of the plain grass. mirror: size of the mirror picture (0 is off). beams: steps through the air (0 is off). env: size of the live picture the car's paint reflects (0 guesses it instead).
// The colour grade is on at every level: it costs nothing extra.
export const LEVELS = [
  { name: 'Low', scale: .6, bloom: 0, aa: 0, smoke: 130, blur: 0, pbr: 0, dense: 0, grass: .4, mirror: 0, beams: 0, env: 0 }, { name: 'Medium', scale: .78, bloom: 1, aa: 0, smoke: 230, blur: 0, pbr: 1, dense: .5, grass: 1, mirror: 0, beams: 6, env: 0 },
  { name: 'High', scale: .95, bloom: 1, aa: 0, smoke: 340, blur: 1, pbr: 1, dense: .75, grass: 1, mirror: .3, beams: 8, env: 128 }, { name: 'Full', scale: 1, bloom: 1, aa: 4, smoke: 420, blur: 1, pbr: 1, dense: 1, grass: 1, mirror: .5, beams: 14, env: 256 }];
const reflected = o => o.traverse(q => q.layers.enable(1));

const mode_ = o => o.mode === 'finale' ? 1 + .45 * smooth(.4, 4, o.since || 0) : 1;
const VS = 'varying vec2 u; void main(){ u=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }';
export class View {
  constructor(canvas) {
    const rd = this.rd = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', depth: false }); rd.outputColorSpace = THREE.LinearSRGBColorSpace; rd.autoClear = false; rd.info.autoReset = false;
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(60, 1, .25, 3200); this.car = makeCarModel(); this.ghost = makeCarModel(true); this.ghost.root.visible = false;
    this.marks = new Marks(); this.smoke = new Smoke(); this.sparks = new Sparks(); this.flames = new Flames();
    this.shadow = new THREE.Mesh(quadGeo().rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ ...VEIL, side: THREE.DoubleSide, vertexShader: 'varying vec2 q; void main(){ q=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 q; void main(){ vec2 a=max(abs(q)-vec2(.45,.62),0.)/vec2(.55,.38); gl_FragColor=vec4(.02,.03,.08,.72*pow(max(0.,1.-length(a)),1.5)); }' })); this.shadow.scale.set(1.35, 1, 2.6); this.shadow.renderOrder = 3;
    // red light the tail lamps throw on the road, much stronger when braking
    this.tail = new THREE.Mesh(quadGeo().rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ ...blend(THREE.OneFactor, THREE.OneFactor, THREE.ZeroFactor, THREE.OneFactor), side: THREE.DoubleSide, uniforms: { k: { value: 0 } }, vertexShader: 'varying vec2 q; void main(){ q=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 q; uniform float k; void main(){ float r=length(q*vec2(1.,1.)), a=max(0.,1.-r); gl_FragColor=vec4(vec3(1.,.07,.03)*a*a*k,0.); }' })); this.tail.scale.set(1.9, 1, 1.9); this.tail.renderOrder = 3; this.scene.add(this.tail);
    this.scene.add(this.car.root, this.ghost.root, this.marks.mesh, this.marks.glow, this.smoke.mesh, this.sparks.mesh, this.flames.mesh, this.shadow);
    this.mirror = new Mirror(); this.around = new Around(); reflected(this.car.root); this.flames.mesh.layers.enable(1); this.grade = GRADES.harbour;
    this.level = 2; this.auto = true; this.calm = false; this.shake = 0; this.kick = 0; this.pos = new V3(); this.look = new V3(); this.dir = 0; this.time = 0; this.puffT = 0; this.punch = 0; this.w = this.h = 0; this.ft = []; this.hold = 0; this.flameSize = 0;
    // post
    const pass = (fs, un) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec2 u; ' + fs, uniforms: un, depthTest: false, depthWrite: false });
    this.q = new THREE.Mesh(quadGeo()); this.q.frustumCulled = false; this.qs = new THREE.Scene(); this.qs.add(this.q); this.qc = new THREE.Camera();
    this.mDown = pass('uniform sampler2D t; uniform vec2 px; vec3 g(vec2 o){ vec4 c=texture2D(t,u+px*o); return c.rgb*c.a; } void main(){ gl_FragColor=vec4((g(vec2(-1,-1))+g(vec2(1,-1))+g(vec2(-1,1))+g(vec2(1,1)))*.25,1.); }', { t: { value: null }, px: { value: new THREE.Vector2() } });
    this.mBlur = pass('uniform sampler2D t; uniform vec2 px; void main(){ vec3 c=texture2D(t,u).rgb*.227; c+=(texture2D(t,u+px*1.385).rgb+texture2D(t,u-px*1.385).rgb)*.316; c+=(texture2D(t,u+px*3.23).rgb+texture2D(t,u-px*3.23).rgb)*.0703; gl_FragColor=vec4(c,1.); }', { t: { value: null }, px: { value: new THREE.Vector2() } });
    this.mBeam = [0, 1, 2, 3].map(l => LEVELS[l].beams ? pass(beamShader(LEVELS[l].beams), this.beamU ??= beamUniforms()) : null);
    this.mOut = pass(`uniform sampler2D t,b1,b2,air; uniform vec3 shade,light; uniform float airK,pop,sat,bloom,speed,time,flash,fade,warm,asp,dread; float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
      void main(){ vec2 d=u-vec2(.5,.52); float r=length(d*vec2(asp>1.?1.:asp*1.2,1.)); vec3 c=texture2D(t,u).rgb; if(speed>.01){ float k=smoothstep(.22,.75,r)*speed*.028; for(int i=1;i<5;i++) c+=texture2D(t,u-d*k*float(i)).rgb; c*=.2; }
      if(airK>.01){ vec3 a=texture2D(air,u).rgb*airK; c+=a*(1.-.6*min(c,1.)); }
      if(bloom>.5) c+=texture2D(b1,u).rgb*.5+texture2D(b2,u).rgb*.95;
      c=min(c,vec3(1.)); float l=dot(c,vec3(.3,.55,.15)), dk=1.-smoothstep(0.,.42,l), hi=smoothstep(.30,.95,l), wm=smoothstep(.05,.5,c.r-c.b);
      // the grade: cool lifted shadows, warm lights, contrast, colour strength. Dread drains it towards red and black
      c=mix(vec3(l),c,sat*(1.-.28*dread)); c+=mix(shade,vec3(.035,.0,.004),dread)*dk; c*=mix(vec3(1.),light,max(hi*.55,wm)); c=clamp(c,0.,1.); c=mix(c,c*c*(3.-2.*c),pop+.12*dread); c*=1.-.42*smoothstep(.35,.95,r); c+=vec3(1.,.45,.12)*warm*.10*smoothstep(.35,.95,r);
      float dr=dread*smoothstep(.18,.85,r); c=mix(c,vec3(c.r*.5+.05,c.g*.18,c.b*.2),dr*.85);
      float g=h(floor(u*vec2(900.*asp,900.)))-.5; c+=g*.022; c=mix(c,vec3(1.,.86,.62),flash); c*=fade; gl_FragColor=vec4(c,1.); }`, { t: { value: null }, b1: { value: null }, b2: { value: null }, air: { value: null }, airK: { value: 0 }, shade: { value: new V3() }, light: { value: new V3(1, 1, 1) }, pop: { value: .35 }, sat: { value: 1.08 }, bloom: { value: 1 }, speed: { value: 0 }, time: U.uTime, flash: { value: 0 }, fade: { value: 1 }, warm: { value: 0 }, dread: { value: 0 }, asp: { value: 1 } });
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost = true; }); canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.w = 0; if (this.world) this.world.stale = true; });
  }
  /** Rebuilds the car after a change in the garage. */
  setCar(look, rank) {
    const old = this.car; this.car = makeCarModel(false, look, rank); reflected(this.car.root); this.scene.add(this.car.root, this.car.roof); this.scene.remove(old.root); this.scene.remove(old.roof);
    old.dispose();
  }
  setBeast(b) { this.beast = b; this.things = new Things(); reflected(b.mesh); this.scene.add(b.mesh, this.things.group); }
  /** setCourse without freezing the page: builds in short slices, then lets the browser prepare the shaders in the background. */
  async prepare(course, slice, tell) {
    let q, n = 0; if (!U.uTex.value) { const s = surfaceSteps(); while (!(q = s.next()).done) { tell(.1 * Math.min(1, ++n / 16)); await slice(); } U.uTex.value = q.value; this.rd.initTexture(q.value); n = 40; await slice(); }
    const g = worldSteps(course, this.level); while (!(q = g.next()).done) { tell(Math.min(.6, ++n / 420)); await slice(); }
    this.setCourse(course, q.value); this.size(); tell(.62); await slice();
    const rd = this.rd, old = rd.getRenderTarget(), W = this.world, parts = [[W.scene2, W.cam2, W.target]], warm = [], hid = []; W.root.traverse(m => m.material && parts.push([m, this.cam, this.rt, this.scene])); for (const o of this.scene.children) if (o !== W.root) parts.push([o, this.cam, this.rt, this.scene]);
    for (const m of [this.mDown, this.mBlur, ...this.mBeam.filter(Boolean), this.mOut]) parts.push([this.q, this.qc, m === this.mOut ? null : this.a1, this.qs, m]);
    for (const [o, c, t, sc, m] of parts) { if (m) o.material = m; rd.setRenderTarget(t); warm.push(rd.compileAsync(o, c, sc)); await slice(); }
    await Promise.all(warm);
    if (this.beast) this.beast.mesh.visible = true; this.car.roof.visible = true; this.things?.group.children.forEach(o => { o.visible = true; });
    // draw each thing once by itself, so the first real picture has nothing left to set up
    this.scene.traverse(o => { if (o.material && o.visible) { hid.push(o); o.visible = false; } }); let k = 0;
    for (const o of hid) { const f = o.frustumCulled; o.visible = true; o.frustumCulled = false; rd.setRenderTarget(this.rt); rd.render(this.scene, this.cam); if (this.mirror.target && o.layers.isEnabled(1)) { U.uMir.value = null; rd.setRenderTarget(this.mirror.target); rd.render(this.scene, this.mirror.cam); } o.visible = false; o.frustumCulled = f; tell(.7 + .25 * ++k / hid.length); await slice(); }
    hid.forEach(o => { o.visible = true; }); rd.setRenderTarget(old); await slice(true);
  }
  setCourse(course, world) { if (this.world) { this.scene.remove(this.world.root); this.world.dispose(); } if (!U.uTex.value) U.uTex.value = surfaces(); this.course = course; this.grade = GRADES[course.def.id] || GRADES.harbour; this.world = world || buildWorld(course, this.level); this.scene.add(this.world.root); this.reset(); this.fresh = true; }
  reset() { this.marks.clear(); this.smoke.clear(); this.sparks.clear(); this.snap = true; this.shake = this.kick = 0; }
  setLevel(l) { this.level = clamp(l, 0, 3); this.w = 0; this.smoke.limit = LEVELS[this.level].smoke; this.ft.length = 0; this.hold = 2.5; }
  size() {
    const L = LEVELS[this.level], el = this.rd.domElement, dpr = Math.min(window.devicePixelRatio || 1, 1.5), W = Math.max(2, el.clientWidth), H = Math.max(2, el.clientHeight); if (W === this.w && H === this.h && dpr === this.dpr) return; this.w = W; this.h = H; this.dpr = dpr;
    // never draw more than about a 1366x768 screen's worth of pixels at High (the trailer sets full)
    const cap = this.full ? 1 : Math.min(1, Math.sqrt(1366 * 768 * 1.15 / (W * H * dpr * dpr))), s = L.scale * dpr * cap; this.rd.setPixelRatio(dpr * cap); this.rd.setSize(W, H, false);
    const rw = Math.max(2, Math.round(W * s)), rh = Math.max(2, Math.round(H * s)); for (const k of ['rt', 'a1', 'b1', 'a2', 'b2', 'v1', 'v2']) { this[k]?.depthTexture?.dispose(); this[k]?.dispose(); this[k] = null; }
    const mk = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, ...o }); this.rt = mk(rw, rh, { depthBuffer: true, samples: L.aa, ...(L.beams ? { depthTexture: new THREE.DepthTexture(rw, rh, THREE.UnsignedIntType) } : {}) }); const q = (a, d) => Math.max(2, Math.round(a / d)); this.a1 = mk(q(rw, 4), q(rh, 4)); this.b1 = mk(q(rw, 4), q(rh, 4)); this.a2 = mk(q(rw, 12), q(rh, 12)); this.b2 = mk(q(rw, 12), q(rh, 12)); if (L.beams) { this.v1 = mk(q(rw, 4), q(rh, 4)); this.v2 = mk(q(rw, 4), q(rh, 4)); } this.mirror.size(L.mirror ? q(rw, 1 / L.mirror) : 0, q(rh, 1 / (L.mirror || 1))); this.rw = rw; this.rh = rh; this.around.resize(L.env);
    this.cam.aspect = W / H; this.cam.updateProjectionMatrix();
  }
  /** Watches real frame times and moves the quality level: down quickly, up slowly and only once per level. */
  adapt(ms) {
    if (!this.auto || document.hidden || ms > 250) return; if (this.hold > 0) { this.hold -= ms / 1000; return; }
    this.ft.push(ms); if (this.ft.length < 90) return; const s = [...this.ft].sort((a, b) => a - b), mid = s[45]; this.ft.length = 0; this.tried ??= [];
    if (mid > 19.5 && this.level > 0) { this.tried[this.level] = (this.tried[this.level] || 0) + 1; this.setLevel(this.level - 1); } else if (mid < 17.2 && s[80] < 19 && this.level < 3 && !((this.tried[this.level + 1] || 0) > 0) && (this.good = (this.good || 0) + 1) > 3) { this.good = 0; this.setLevel(this.level + 1); }
  }
  /** World place of a lantern on screen, for floating scores. */
  project(x, y, z) { const v = this._v ??= new V3(); v.set(x, y, z).project(this.cam); return v.z < 1 ? [(v.x * .5 + .5) * this.w, (-v.y * .5 + .5) * this.h] : null; }

  /** mode: 'chase' behind the car, 'orbit' for menus, 'finale' above the lit course */
  frame(run, pose, dt, o = {}) {
    if (this.lost) return; this.size(); const c = run.car, L = LEVELS[this.level], P = run.pos, calm = this.calm; this.time += dt; const t = this.time; U.uTime.value = t;
    const ry = o.y ?? P.y, X = pose.x, Z = pose.z, Hh = pose.h, sh = Math.sin(Hh), ch = Math.cos(Hh), heat = run.alive ? run.heat : 0;
    const slope = run.course.g[P.i] * Math.cos(Hh - P.h);
    this.car.root.position.set(X, ry, Z); this.car.root.rotation.set(-Math.atan(slope), Hh, 0, 'YXZ'); if (o.tilt) { this.car.root.position.y -= o.tilt.drop; this.car.root.rotation.z += o.tilt.roll; this.car.root.rotation.x += o.tilt.pitch; } this.car.setMotion(c, dt); this.car.uniforms.uBrake.value = o.brake ? 1 : 0; this.car.root.visible = !o.inside;
    this.shadow.position.set(X, ry + .03, Z); this.shadow.rotation.set(-Math.atan(slope), Hh, 0, 'YXZ'); { const T = this.tail, b = this.car.info.tail - 1.0; T.position.set(X + sh * b, ry + slope * b + .035, Z + ch * b); T.rotation.copy(this.shadow.rotation); T.material.uniforms.k.value += ((o.brake ? .62 : .17) - T.material.uniforms.k.value) * Math.min(1, dt * 14 + (this.snap ? 1 : 0)); T.visible = !o.inside; }
    U.uCar.value.set(X + sh * 1.6, ry + .8, Z + ch * 1.6); U.uCarF.value.set(sh, slope - .06, ch).normalize();
    // flame
    const want = run.alive ? .3 + heat * .62 : 0; this.flameSize += (want - this.flameSize) * Math.min(1, dt * (want > this.flameSize ? 9 : 14)); const fl = this.flameSize, bx = X - sh * .4 , bz = Z - ch * .4, by = ry + 1.42;
    const flick = calm ? 1 : .88 + .12 * Math.sin(t * 17) * Math.sin(t * 11.3), low = run.alive && !run.sliding ? .55 + .45 * clamp(run.breath / 2.2, 0, 1) : 1;
    U.uFlame.value.set(bx, by + .7, bz, fl * 1.5 * flick * low);
    this.flames.begin(); this.flames.put(bx, by, bz, fl * (.75 + .25 * low), 3); this.world.bowls.forEach((b, i) => this.flames.put(b.x, b.y - .2, b.z, this.world.bowl[i] * .95, i * 5.7 + 1)); this.flames.end();
    if (run.alive && Math.random() < dt * (6 + 40 * heat)) this.sparks.add(bx, by + .4 + fl * .5, bz, c.u * sh * .5 + (Math.random() - .5), 1 + Math.random() * 1.5, c.u * ch * .5 + (Math.random() - .5), .5 + Math.random() * .8, .018 + .014 * heat, -.6);
    // tyres: marks and smoke
    if (!o.frozen) for (let i = 0; i < 4; i++) {
      const fx = i < 2 ? CAR.a : -CAR.b, fy = (i % 2 ? -1 : 1) * CAR.track / 2, wx = X + sh * fx + ch * fy, wz = Z + ch * fx - sh * fy, sl = c.wheelSlip[i], front = i < 2, yy = ry + slope * fx;
      const a = clamp((sl - (front ? 2.2 : 1.8)) / 6, 0, 1) * (front ? .6 : 1), vd = c.h + c.beta; this.marks.lay(i, wx, yy + .045, wz, Math.cos(vd), -Math.sin(vd), a, run.alive ? heat : 0, t);
      if (!front && sl > 3) { this.puffT += dt * clamp((sl - 2.5) / 7, 0, 1.3) * (12 + this.smoke.limit * .1); while (this.puffT > 1) { this.puffT--; const off = Math.random() * dt, vX = c.u * sh + c.v * ch, vZ = c.u * ch - c.v * sh; this.smoke.puff(wx - vX * off + (Math.random() - .5) * .3, yy + .22, wz - vZ * off + (Math.random() - .5) * .3, vX * .32 - sh * 1.6 + (Math.random() - .5) * 1.8, .5 + Math.random() * .9, vZ * .32 - ch * 1.6 + (Math.random() - .5) * 1.8, .75 + Math.random() * .8 + sl * .05, clamp(sl / 19, .08, .36), 1.2 + Math.random() * 1.3, o.brake ? .5 : .12); } }
    }
    if (run.scrape > 0 && c.speed > 3) { const sd = run.gapSide, k = 5; for (let i = 0; i < k * dt * 60; i++) { const f = Math.random() * 4 - 2, wx = X + sh * f + ch * .9 * sd, wz = Z + ch * f - sh * .9 * sd; this.sparks.add(wx, ry + .3 + Math.random() * .4, wz, c.u * sh * .7 + (Math.random() - .5) * 3, 1 + Math.random() * 3, c.u * ch * .7 + (Math.random() - .5) * 3, .3 + Math.random() * .5, .025, 11, ry + .03); } }
    // ghost
    if (o.ghost) { this.ghost.root.visible = true; this.ghost.root.position.set(o.ghost.x, o.ghost.y, o.ghost.z); this.ghost.root.rotation.set(-Math.atan(run.course.g[P.i]), o.ghost.h, 0, 'YXZ'); const dd = Math.hypot(o.ghost.x - X, o.ghost.z - Z); this.ghost.mat.uniforms.uA.value = .5 * smooth(1.5, 7, dd); } else this.ghost.root.visible = false;
    // the thing behind
    const Bq = o.beast; if (this.beast) { this.beast.mesh.visible = false; if (Bq) this.beast.set(Bq.clip || 'run', Bq.at, Bq.x, Bq.y, Bq.z, Bq.h, Bq.slope, Bq.near); }
    // caught: the car's own roof comes off and follows the claws, and the light comes out of its throat
    const eat = Bq?.clip === 'eat', torn = eat && Bq.at * (this.beast.info.camera.length - 1) >= this.beast.info.cue.rip; this.car.uniforms.uRip.value = torn ? 1 : 0; this.car.roof.visible = torn;
    if (eat) { const m = this.beast.mesh, M = this.m4 ??= new THREE.Matrix4(), v = this.v3 ??= new V3(); m.updateMatrixWorld(); if (torn) { this.car.roof.matrix.multiplyMatrices(m.matrixWorld, this.beast.bone(this.beast.info.bone.roof, M)); this.car.roof.matrixWorldNeedsUpdate = true; } v.set(0, .55, 1.9).applyMatrix4(this.beast.bone(0, M)).applyMatrix4(m.matrixWorld); U.uFlame.value.set(v.x, v.y, v.z, calm ? .9 : 1 + .12 * Math.sin(t * 23)); }
    this.things?.update(run.things);
    this.world.update(this.rd, run.lit, dt, t, run.gate, run.done, calm);
    this.camera(run, X, ry, Z, Hh, dt, o); this.smoke.update(dt, this.cam.position); this.sparks.update(dt);

    // draw
    const rd = this.rd, wide = this.mode === 'finale' || this.mode === 'poster', airK = L.beams ? this.mode === 'finale' ? 1 - smooth(.4, 2.5, o.since || 0) : 1 : 0; rd.info.reset(); this.cam.updateMatrixWorld(); this.world.cull(this.cam, wide, L.dense, L.grass);
    U.uPbr.value = L.pbr; U.uHalo.value = 1 - .4 * airK; this.marks.glow.visible = !!L.bloom; this.around.draw(rd, this.scene, this, X, ry, Z); this.mirror.draw(rd, this.scene, this.cam, this, run, X, ry, Z, dt); this.fresh = false;
    rd.setRenderTarget(this.rt); rd.setClearColor(0, 0); rd.clear(); rd.render(this.scene, this.cam); this.marks.sent(); this.calls = rd.info.render.calls; this.tris = rd.info.render.triangles;
    const run1 = (m, tgt) => { this.q.material = m; rd.setRenderTarget(tgt); rd.render(this.qs, this.qc); };
    this.air = airK > .01; if (this.air) { const B = this.beamU, E = B.eye.value, M = this.m4 ??= new THREE.Matrix4(), v = this.v3 ??= new V3(), see = Bq && !eat && this.beast; B.dep.value = this.rt.depthTexture; B.from.value.copy(this.cam.position); B.iPV.value.multiplyMatrices(this.cam.projectionMatrix, this.cam.matrixWorldInverse).invert(); B.thick.value = clamp(.55 + this.world.theme.fogD * 110, .8, 1.5); if (see) { this.beast.mesh.updateMatrixWorld(); B.eyeF.value.set(Math.sin(Bq.h), (Bq.slope || 0) - .05, Math.cos(Bq.h)).normalize(); } for (const i of [0, 1]) { if (see) this.beast.eye(i, v, M); E[i].set(v.x, v.y, v.z, see ? 1 : 0); }
      run1(this.mBeam[this.level], this.v1); const S = this.mBlur.uniforms, w = this.v1.width, h = this.v1.height; S.t.value = this.v1.texture; S.px.value.set(1 / w, 0); run1(this.mBlur, this.v2); S.t.value = this.v2.texture; S.px.value.set(0, 1 / h); run1(this.mBlur, this.v1); }
    if (L.bloom) { const D = this.mDown.uniforms, Bm = this.mBlur.uniforms; D.t.value = this.rt.texture; D.px.value.set(1 / this.rw, 1 / this.rh); run1(this.mDown, this.a1); const bl = (s, d, x, y) => { Bm.t.value = s.texture; Bm.px.value.set(x / d.width, y / d.height); run1(this.mBlur, d); }; bl(this.a1, this.b1, 1, 0); bl(this.b1, this.a1, 0, 1); bl(this.a1, this.b2, 1, 0); bl(this.b2, this.a2, 0, 1); bl(this.a2, this.b2, 2, 0); bl(this.b2, this.a2, 0, 2); }
    const O = this.mOut.uniforms; O.t.value = this.rt.texture; O.b1.value = this.a1.texture; O.b2.value = this.a2.texture; O.air.value = this.v1?.texture || null; O.airK.value = airK; O.shade.value.set(...this.grade.shade); O.light.value.set(...this.grade.light); O.pop.value = this.grade.pop; O.sat.value = this.grade.sat; O.bloom.value = L.bloom; O.asp.value = this.cam.aspect; O.speed.value = L.blur && !calm && (this.mode === 'chase' || this.mode === 'bonnet') ? clamp((c.speed - 11) / 20, 0, 1) : 0; O.warm.value += ((run.alive ? heat : 0) - O.warm.value) * Math.min(1, dt * 4); this.punch *= Math.exp(-dt * 5); O.flash.value = calm ? 0 : this.punch * .25; O.dread.value += ((Bq ? Bq.near ** 2 : 0) - O.dread.value) * Math.min(1, dt * 4); O.fade.value = mode_(o) * (o.fade ?? 1); run1(this.mOut, null);
  }
  camera(run, X, Y, Z, H, dt, o) {
    const c = run.car, cam = this.cam, mode = this.mode = o.mode || 'chase', tall = clamp(1.25 - cam.aspect, 0, .75), calm = this.calm;
    if (mode === 'chase') {
      // sit between where the car points and where it is going, so a slide is seen from the side
      const going = c.speed > 3 ? H + c.beta * .62 : H; if (this.snap) this.dir = going; this.dir += wrap(going - this.dir) * (1 - Math.exp(-dt * 6.5)); this.dir = wrap(this.dir);
      const v = clamp(c.speed / 26, 0, 1.2), back = 5.5 + v * 1.1 + tall * 2.2, up = 1.92 + tall * 1.5 - v * .15, sd = Math.sin(this.dir), cd = Math.cos(this.dir), gy = run.course.g[run.pos.i];
      this.lag = this.snap ? 0 : (this.lag || 0) + (clamp(c.ax, -9, 9) * .06 - (this.lag || 0)) * Math.min(1, dt * 4); const b = back + this.lag;
      const tx = X - sd * b, tz = Z - cd * b; let ty = Y + up - gy * b * .8; ty = Math.max(ty, this.world.height(tx, tz) + .8); this.cy = this.snap || this.cy === undefined ? ty : this.cy + (ty - this.cy) * Math.min(1, dt * 9);
      this.shake *= Math.exp(-dt * 6); const s = calm ? 0 : this.shake + v * v * .012 + (run.sliding ? .006 : 0), n = this.time * 34; cam.position.set(tx + Math.sin(n) * s, this.cy + Math.sin(n * 1.31 + 1) * s, tz + Math.cos(n * .9) * s);
      const f = 5 + v * 4; this.look.set(X + sd * f, Y + .95 + gy * f * .7, Z + cd * f); cam.up.set(0, 1, 0); cam.lookAt(this.look); if (!calm) cam.rotateZ(clamp(-c.r * .022, -.05, .05));
      const fov = 55 + (calm ? 5 : 20 * v * v + this.punch * 3) + tall * 14; this.fov = this.snap ? fov : lerp(this.fov, fov, Math.min(1, dt * 5));
    } else if (mode === 'bonnet') { // just ahead of the windscreen, looking over the paint
      const B = this.car.info, sd = Math.sin(H), cd = Math.cos(H), gy = run.course.g[run.pos.i] * Math.cos(H - run.pos.h), v = clamp(c.speed / 26, 0, 1.2), f = .50, n = this.time * 34, k = calm ? 0 : this.shake * .5 + v * v * .006;
      // turn a little towards where the car is going, so the road stays in view in a slide
      const turn = c.speed > 3 ? clamp(c.beta * .55, -.5, .5) : 0; if (this.snap || this.glance === undefined) this.glance = turn; this.glance += (turn - this.glance) * (1 - Math.exp(-dt * 7)); this.dir = H; const a = H + this.glance;
      this.shake *= Math.exp(-dt * 6); cam.position.set(X + sd * f, Y + B.belt + .30 + gy * f + Math.sin(n) * k, Z + cd * f); cam.up.set(0, 1, 0); cam.lookAt(X + sd * f + Math.sin(a) * 10, Y + B.belt - .55 + gy * 10.5, Z + cd * f + Math.cos(a) * 10); if (!calm) cam.rotateZ(clamp(c.roll * .02, -.04, .04)); this.fov = 62 + (calm ? 3 : 12 * v * v) + tall * 14;
    } else if (mode === 'back') { // over the boot, looking at what follows
      const sd = Math.sin(H), cd = Math.cos(H), gy = run.course.g[run.pos.i], q = o.beast, bx = q ? q.x - X : -sd * 20, bz = q ? q.z - Z : -cd * 20, far = Math.hypot(bx, bz) || 1, w = q ? .75 : 0, ax = -sd * (1 - w) + bx / far * w, az = -cd * (1 - w) + bz / far * w;
      cam.position.set(X - sd * .75, Y + 1.72 + tall * .3, Z - cd * .75); cam.lookAt(X - sd * .75 + ax * 12, Y + .9 - gy * 12, Z - cd * .75 + az * 12); this.fov = 52 + tall * 16; this.snap = true; const n = this.time * 34, k = calm ? 0 : .008 * clamp(c.speed / 20, 0, 1); cam.position.y += Math.sin(n) * k; if (Math.abs(cam.fov - this.fov) > .02) { cam.fov = this.fov; cam.updateProjectionMatrix(); } return;
    } else if (mode === 'orbit') { const a = this.time * (calm ? .02 : .1) + 2.2, r = 6.2 + tall * 5, tx = X + Math.sin(a) * r, tz = Z + Math.cos(a) * r; cam.position.set(tx, Math.max(Y + 1.7, this.world.height(tx, tz) + 1), tz); cam.lookAt(X + (cam.aspect > 1.2 ? Math.cos(a) * -1.6 : 0), Y + .9 - tall * (o.low ? 4.1 : 1.5), Z + (cam.aspect > 1.2 ? Math.sin(a) * 1.6 : 0)); this.fov = 48; }
    else if (mode === 'poster') { cam.position.copy(o.eye); cam.lookAt(o.aim); this.fov = o.fov; }
    else { // rise from the car to a view of the whole road
      const B = run.course.box, k = smooth(.4, 5, o.since || 0), cx = (B.x0 + B.x1) / 2, cz = (B.z0 + B.z1) / 2, C_ = run.course, ex = C_.x[C_.n - 1] - C_.x[0], ez = C_.z[C_.n - 1] - C_.z[0], R = Math.max(Math.hypot(ex, ez), 160) * (cam.aspect > 1 ? .5 : .85), a = Math.atan2(ex, ez) + (cam.aspect > 1 ? Math.PI / 2 : .35) + .25 + (calm ? 0 : (o.since || 0) * .02), my = run.course.y[run.course.n >> 1]; const f = this.from ??= { p: cam.position.clone(), l: this.look.clone() };
      cam.position.lerpVectors(f.p, new V3(cx + Math.sin(a) * R, my + R * .8, cz + Math.cos(a) * R), k); const l = new V3().lerpVectors(f.l, new V3(cx + Math.sin(a) * R * .12, my, cz + Math.cos(a) * R * .12), k); cam.lookAt(l); this.fov = 60; U.uFogD.value = lerp(this.world.theme.fogD, .0009, k); }
    if (mode !== 'finale' && this.from) { this.from = null; U.uFogD.value = this.world.theme.fogD; }
    if (Math.abs(cam.fov - this.fov) > .02) { cam.fov = this.fov; cam.updateProjectionMatrix(); } this.snap = false;
  }
}
