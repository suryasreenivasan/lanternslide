// The cars. Shapes come from Blender (dev/car/car.py); this file puts one together, paints it and turns its wheels.
// look: the choices in garage.js. rank: which of the six bodies, E (0) to S (5).
import { THREE, LIGHT, U, VEIL, blend, col } from './kit.js';
import { PAINTS, TRIMS, RIMCOLS, CARS } from '../garage.js';
// what a point is made of, the same numbers as in car.py
const DULL = 0, PAINT = 1, GLASS = 2, HEAD = 3, TAIL = 4, METAL = 5, GLOSS = 6, LENS = 7, CABIN = 8, TRIM = 9, BRASS = 10, REDLENS = 11, RIM = 12, TYRE = 13, CHROME = 14, AMBER = 15;
const CLEAR = new Set([GLASS, LENS, REDLENS]), AXLES = [[.79, 1.22], [-.79, 1.22], [.79, -1.3], [-.79, -1.3]];
let parts = null;
/** Reads assets/cars.bin: bodies, wings, wheels and the lantern cradle. Halves are mirrored here. */
export async function loadCars(url = 'assets/cars.bin') {
  const r = await fetch(url); if (!r.ok) throw new Error('cars ' + r.status);
  const buf = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), pad = q => q + (-q & 3); let o = 4 + n; parts = {};
  for (const h of head) {
    const N = h.verts, T = h.tris, P = new Int16Array(buf, o, N * 3); o += pad(N * 6); const Q = new Int8Array(buf, o, N * 4); o += N * 4; const A = new Uint8Array(buf, o, N); o += pad(N); const I = new Uint16Array(buf, o, T * 3); o += pad(T * 6);
    const k = h.half ? 2 : 1, p = new Float32Array(N * 3 * k), q = new Int8Array(N * 4 * k), m = new Uint8Array(N * k), x = new Uint32Array(T * 3 * k);
    for (let s = 0; s < k; s++) { const f = s ? -1 : 1; for (let i = 0; i < N; i++) { const a = (s * N + i) * 3, b = (s * N + i) * 4; p[a] = P[i * 3] / 8000 * f; p[a + 1] = P[i * 3 + 1] / 8000; p[a + 2] = P[i * 3 + 2] / 8000; q[b] = Q[i * 4] * f; q[b + 1] = Q[i * 4 + 1]; q[b + 2] = Q[i * 4 + 2]; q[b + 3] = A[i] >> 1; m[s * N + i] = Q[i * 4 + 3]; }
      for (let i = 0; i < T * 3; i += 3) { const a = (s * T * 3) + i; x[a] = I[i] + s * N; x[a + 1] = I[i + (s ? 2 : 1)] + s * N; x[a + 2] = I[i + (s ? 1 : 2)] + s * N; } }
    parts[h.name] = { ...h, p, q, m, x };
  }
}
/** Joins pieces into one geometry, and returns it twice: what is solid, and what you can see through. Each piece: [part, x, y, z]. */
function join(list) {
  let N = 0; const solid = [], clear = []; for (const [g] of list) N += g.m.length; const p = new Float32Array(N * 3), q = new Int8Array(N * 4), m = new Float32Array(N); let o = 0;
  for (const [g, x = 0, y = 0, z = 0] of list) { p.set(g.p, o * 3); q.set(g.q, o * 4); m.set(g.m, o); if (x || y || z) for (let i = o; i < o + g.m.length; i++) { p[i * 3] += x; p[i * 3 + 1] += y; p[i * 3 + 2] += z; } for (let i = 0; i < g.x.length; i += 3) (CLEAR.has(g.m[g.x[i]]) ? clear : solid).push(g.x[i] + o, g.x[i + 1] + o, g.x[i + 2] + o); o += g.m.length; }
  const A = { position: new THREE.BufferAttribute(p, 3), aN: new THREE.BufferAttribute(q, 4, true), aMat: new THREE.BufferAttribute(m, 1) };
  return [solid, clear].map(ix => { const g = new THREE.BufferGeometry(); for (const k in A) g.setAttribute(k, A[k]); g.setIndex(new THREE.BufferAttribute(new Uint32Array(ix), 1)); return g; });
}
const VERT = `attribute vec4 aN; attribute float aMat; uniform vec3 uCol[16]; uniform vec4 uMat[16]; varying vec3 vN,vP,vL,vK; varying vec4 vS; varying float vM,vA;
  void main(){ vec4 w=modelMatrix*vec4(position,1.); int i=int(aMat+.5); vL=position; vM=aMat; vA=aN.w; vK=uCol[i]; vS=uMat[i]; vN=mat3(modelMatrix)*aN.xyz; vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;
// uMat: how rough, how metallic, how strong the clear coat is, how see-through (1 is solid)
const FRAG = clear => `varying vec3 vN,vP,vL,vK; varying vec4 vS; varying float vM,vA; uniform float uBrake,uRip,uBelt,uStyle,uEnvOn; uniform vec3 uTrim; uniform samplerCube uEnv; ${LIGHT}
  /* what a ray leaving the car sees: the live picture of the surroundings, or a guess from the sky and the lanterns */
  vec3 around(vec3 R,float rough){
    vec3 g=mix(uFog*.55,uSky*1.05,smoothstep(-.05,.65,R.y)); g+=uFogGlow*pow(max(dot(R,uMoon),0.),40.)*1.3*(1.-rough);
    if(uEnvOn<.5){ float a=0.; for(int i=1;i<4;i++) a+=dot(lampAt(vP+R*float(i*i)*1.3),vec3(.5)); return mix(uGround*.35,g,smoothstep(-.18,.06,R.y))+vec3(1.,.55,.22)*a*.34*smoothstep(.75,.0,abs(R.y)); }
    vec4 c=textureLod(uEnv,R,rough*6.); return c.rgb*(1.+3.*c.a); }
  void main(){
    float M=floor(vM+.5); bool paint=M==1.;
    if(uRip>.5){ bool top=vL.y>uBelt+.07+.035*sin(vL.x*31.+vL.z*23.)&&abs(vL.x)<.70&&vL.z>-1.45&&vL.z<.62; if(top==(uRip<1.5)) discard; }
    vec3 n=normalize(vN), V=normalize(cameraPosition-vP), k=vK; if(dot(n,V)<0.) n=normalize(n-V*dot(n,V)*1.02); float rough=vS.x, metal=vS.y, coat=vS.z, emi=0.; vec3 add=vec3(0.);
    if(paint){ float e=fwidth(vL.x)+fwidth(vL.y); 
      if(uStyle<.5) k=mix(uTrim,k,smoothstep(.0,e,vL.y-.47-.018*vL.z)); else if(uStyle<1.5) k=mix(k,uTrim,step(.72,vL.z)*step(vL.z,2.3)*smoothstep(.0,e,.66-abs(vL.x))*step(.52,vL.y)*step(.35,n.y)); else if(uStyle<2.5) k=mix(k,uTrim,smoothstep(.0,e,.075-abs(abs(vL.x)-.20))*step(.52,vL.y)*smoothstep(-.35,-.2,n.y));
      vec3 c=floor(vL*260.); float fl=h21(c.xy+c.z*17.3); n=normalize(n+(vec3(fl,h21(c.yz+3.1),h21(c.zx+7.7))-.5)*.05); }   // flakes in the paint
    if(M==13.){ float r=length(vL.yz); if(r>.300){ float a=atan(vL.y,vL.z)*26., b=abs(vL.x); k*=1.-.7*step(.82,sin(a+b*60.))*step(.022,b)-.75*step(abs(b-.032),.005)-.75*step(abs(b-.074),.004); } else k*=.9+.5*step(.262,r)*step(r,.266); }
    float nv=max(dot(n,V),0.), ao=mix(1.,vA*vA*(3.-2.*vA),.95), F=pow(1.-nv,5.); vec3 R=reflect(-V,n), L=lightAt(vP,n,0.);
    if(uEnvOn>.5){ vec4 q=textureLod(uEnv,n,5.5); L=mix(L*.62,q.rgb*1.5+uMoonCol*max(dot(n,uMoon),0.)*.55+gE*(.3+.7*max(dot(n,gEd),0.))*.8+gH*.3,.72); }
    float seen=ao*smoothstep(-.55,.15,R.y+.35);
    vec3 c=k*(paint?k*.55+.30:vec3(1.))*(1.-.82*metal)*L*ao, f0=mix(vec3(.04),k,metal);
    c+=specAt(n,V,max(rough,.16),f0)*ao*(paint?.8:1.);
    c+=(f0*(1.-.5*rough)+(1.-rough)*F*.6)*around(R,rough)*seen*mix(.5,1.15,metal);          // the base layer, blurred by its roughness
    if(coat>0.){ vec3 r=around(reflect(-V,normalize(vN)),0.); c*=1.-.3*F; c+=(.20+.80*F)*r*seen*coat*1.9; c+=specAt(normalize(vN),V,.14,vec3(.05))*ao*coat*.9; }   // the clear coat, sharp
    if(M==3.){ c=vec3(1.,.99,.95); emi=1.; } if(M==4.){ c=mix(vec3(1.,.16,.09),vec3(1.,.55,.42),uBrake); emi=.62+.38*uBrake; } if(M==15.) c+=vec3(.16,.06,.0);
    ${clear ? `float a=vS.w; vec3 sh=(.05+.9*F)*around(R,0.)*(.4+.6*vA)*(M==2.?1.1:.8); gl_FragColor=vec4(k*L*a*.8+sh+(M==11.?vec3(.40,.016,.012)*(.8+1.5*uBrake):vec3(0.)),min(1.,a+F*.5));` : 'c=fogged(c,vP); gl_FragColor=vec4(c,emi*(1.-gFog*.7));'} }`;
const flat = (l, rank) => {
  const C = Array.from({ length: 16 }, () => new THREE.Color()), S = Array.from({ length: 16 }, () => new THREE.Vector4(.6, 0, 0, 1)), set = (i, c, ...s) => { C[i].copy(c.isColor ? c : col(c)); S[i].set(...s); }, soot = l.paint === 7;
  set(DULL, 0x0b0d13, .85, 0, 0, 1); set(PAINT, PAINTS[l.paint].c, soot ? .3 : .42, .3, 1, 1); set(GLASS, 0x0a0f18, .05, 0, 0, .62); set(HEAD, 0xffffff, .2, 0, 0, 1); set(TAIL, 0xff2a18, .2, 0, 0, 1); set(METAL, 0x6d7482, .38, 1, 0, 1); set(GLOSS, 0x0c0e15, .16, 0, .7, 1); set(LENS, 0x9fb0c4, .03, 0, 0, .10); set(CABIN, 0x1b1e28, .8, 0, 0, 1);
  set(TRIM, TRIMS[l.trim].c, .34, .1, .6, 1); set(BRASS, rank > 4 ? 0xf0c052 : 0xc8954a, .26, .9, 0, 1); set(REDLENS, 0x5c0a0a, .03, 0, 0, .24); set(RIM, RIMCOLS[l.rimc].c, l.rimc === 3 ? .3 : .2, .8, .35, 1); set(TYRE, 0x12141a, .82, 0, 0, 1); set(CHROME, 0xe4e9f2, .06, 1, 0, 1); set(AMBER, 0xd9852a, .3, 0, 0, 1); return { uCol: { value: C }, uMat: { value: S } };
};
export const ENV = { uEnv: { value: null }, uEnvOn: { value: 0 } };
export function makeCarModel(ghost = false, look = CARS[0].look, rank = 0) {
  const B = parts['car' + rank], wing = look.wing && parts['wing' + look.wing], [solid, clear] = join([[B], ...(wing ? [[wing, 0, B.anchor[0], B.anchor[1]]] : []), [parts.lantern, 0, 1.322, -.4], [parts.steer, .34, B.belt - .01, .2]]);
  const uniforms = { ...flat(look, rank), ...ENV, uBrake: { value: 0 }, uRip: { value: 0 }, uBelt: { value: B.belt }, uStyle: { value: look.style }, uTrim: { value: col(TRIMS[look.trim].c) } };   // uRip: 1 leaves the roof out, 2 draws only the roof
  const make = (un, see) => new THREE.ShaderMaterial({ uniforms: { ...U, ...un }, vertexShader: VERT, fragmentShader: FRAG(see), ...(see ? blend(THREE.OneFactor, THREE.OneMinusSrcAlphaFactor, THREE.ZeroFactor, THREE.OneMinusSrcAlphaFactor) : {}) });
  const mat = ghost ? new THREE.ShaderMaterial({ ...VEIL, uniforms: { ...U, uA: { value: .3 } }, vertexShader: 'attribute vec4 aN; varying vec3 vN,vP; void main(){ vec4 w=modelMatrix*vec4(position,1.); vN=mat3(modelMatrix)*aN.xyz; vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: 'varying vec3 vN,vP; uniform float uA; void main(){ float f=1.-abs(dot(normalize(vN),normalize(cameraPosition-vP))); gl_FragColor=vec4(vec3(.62,.84,1.),uA*(.10+f*f*.9)); }' }) : make(uniforms, false);
  const root = new THREE.Group(), shell = new THREE.Group(), own = []; root.add(shell); const put = (to, g, m, order = 0) => { const o = new THREE.Mesh(g, m); o.renderOrder = order; to.add(o); return o; }; own.push(mat); put(shell, solid, mat);
  let roof = null; if (!ghost) { const glass = make(uniforms, true), un = { ...uniforms, uRip: { value: 2 } }, r1 = make(un, false), r2 = make(un, true); own.push(glass, r1, r2); put(shell, clear, glass, 4); roof = new THREE.Mesh(solid, r1); put(roof, clear, r2, 4); roof.matrixAutoUpdate = roof.frustumCulled = roof.visible = false; roof.children[0].frustumCulled = false; }
  const [wg] = join([[parts.tyre], [parts['rim' + look.rims]]]), [cg] = join([[parts.caliper]]), wheels = AXLES.map(([x, z]) => { const h = new THREE.Group(), turn = new THREE.Group(); h.position.set(x, .31, z); if (x < 0) turn.rotation.y = Math.PI; h.add(turn); const m = put(turn, wg, mat); if (!ghost) put(turn, cg, mat); root.add(h); return { h, m, s: x < 0 ? -1 : 1 }; });
  let spinF = 0, spinR = 0;
  return { root, shell, roof, uniforms, mat, info: B, dispose() { for (const g of [solid, clear, wg, cg]) g.dispose(); own.forEach(m => m.dispose()); }, setMotion(c, dt) {
    shell.rotation.set(-c.pitch * .0085, 0, c.roll * .0135, 'YXZ'); shell.position.y = -Math.abs(c.roll) * .002;
    // a wheel turning faster than about a fifth of a spoke gap a picture would seem to stand still or run backwards
    const turn = w => Math.max(-.45, Math.min(.45, w * dt)); spinF += turn(c.wf); spinR += turn(c.w); wheels.forEach((w, i) => { const f = i < 2; w.h.rotation.y = f ? c.delta : 0; w.m.rotation.x = (f ? spinF : spinR) * w.s; w.h.position.y = .31 + (i % 2 ? 1 : -1) * c.roll * .0012; });
  } };
}
/** The live picture of the surroundings that the paint reflects: one side of a small cube is drawn each frame. */
export class Around {
  constructor() { this.n = 0; this.size = 0; }
  resize(s) { if (s === this.size) return; this.target?.dispose(); this.target = s ? new THREE.WebGLCubeRenderTarget(s, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }) : null; this.size = s; this.cube = s ? new THREE.CubeCamera(.4, 900, this.target) : null; this.fresh = true; ENV.uEnv.value = null; ENV.uEnvOn.value = 0; }
  draw(rd, scene, view, x, y, z) {
    if (!this.target || (view.mirror.on && !view.fresh && !this.fresh && (this.odd = !this.odd))) return;   // a road with a mirror picture of its own gets every other frame
    const C = this.cube, W = view.world, hide = [view.car.root, view.ghost.root, view.shadow, view.tail, view.flames.mesh, view.car.roof], was = hide.map(o => o.visible), pbr = U.uPbr.value, mir = U.uMir.value, on = U.uMirOn.value.toArray();
    if (C.coordinateSystem !== rd.coordinateSystem) { C.coordinateSystem = rd.coordinateSystem; C.updateCoordinateSystem(); for (const c of C.children) c.layers.set(1); }
    C.position.set(x, y + .95, z); C.updateMatrixWorld(); hide.forEach(o => { o.visible = false; }); U.uPbr.value = 0; U.uMir.value = null; U.uMirOn.value.set(0, 0); ENV.uEnv.value = null; ENV.uEnvOn.value = 0;
    for (const f of W.fields) if (f.mirror) f.mesh.count = f.close;
    for (let k = view.fresh || this.fresh ? 6 : 1; k--;) { rd.setRenderTarget(this.target, this.n); rd.clear(); rd.render(scene, C.children[this.n]); this.n = (this.n + 1) % 6; }
    for (const f of W.fields) f.mesh.count = f.shown; this.fresh = false; hide.forEach((o, i) => { o.visible = was[i]; }); U.uPbr.value = pbr; U.uMir.value = mir; U.uMirOn.value.fromArray(on); ENV.uEnv.value = this.target.texture; ENV.uEnvOn.value = 1; rd.setRenderTarget(null);
  }
}
