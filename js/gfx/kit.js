// Shared pieces for everything drawn: one light model, small geometry helpers, value noise.
// Colours are worked in display space (no tone mapping), which keeps the flat printed look and costs one small render target.
import * as THREE from '../../vendor/three/three.module.min.js';
export { THREE };
export const V3 = THREE.Vector3;
export const col = h => { const c = new THREE.Color(); c.setRGB((h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255); return c; };
export const clamp = (x, a, b) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t, smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };

const hash = (i, j, s) => { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(s, 2147483647 / 7 | 0) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
export function noise(x, y, s = 1) { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return lerp(lerp(hash(i, j, s), hash(i + 1, j, s), a), lerp(hash(i, j + 1, s), hash(i + 1, j + 1, s), a), b); }
export const fbm = (x, y, s = 1) => noise(x, y, s) * .55 + noise(x * 2.1, y * 2.1, s + 1) * .3 + noise(x * 4.3, y * 4.3, s + 2) * .15;

export const U = {                        // uniforms every material shares
  uTime: { value: 0 }, uLight: { value: null }, uBox: { value: new THREE.Vector4(0, 0, 1, 1) },
  uMoon: { value: new V3(.4, .5, .6).normalize() }, uMoonCol: { value: col(0x8fb0e0) }, uSky: { value: col(0x4a6799) }, uGround: { value: col(0x1b2544) },
  uFog: { value: col(0x33507d) }, uFogGlow: { value: col(0x7e9cc6) }, uFogD: { value: .0045 }, uMistY: { value: new THREE.Vector2(0, 1) },
  uCar: { value: new V3() }, uCarF: { value: new V3(0, 0, 1) }, uHead: { value: 1 }, uFlame: { value: new THREE.Vector4(0, 0, 0, 0) },
  uEmber: { value: col(0xff9a3c) },
  uTex: { value: null }, uPbr: { value: 1 },                                                                     // surfaces (surface.js) and whether to use them
  uMir: { value: null }, uMirM: { value: new THREE.Matrix4() }, uMirP: { value: new THREE.Vector4(0, 1, 0, 0) }, uMirOn: { value: new THREE.Vector2(0, 0) },   // the mirror picture, how to look things up in it, its plane, and what it is for: x road, y sea
  uHalo: { value: 1 },
};
/** Blending that also keeps count of what glows. The picture's alpha holds the glow, and only that feeds the bloom. */
export const blend = (src, dst, srcA, dstA) => ({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: src, blendDst: dst, blendSrcAlpha: srcA, blendDstAlpha: dstA });
export const VEIL = blend(THREE.SrcAlphaFactor, THREE.OneMinusSrcAlphaFactor, THREE.ZeroFactor, THREE.OneMinusSrcAlphaFactor), GLOW = blend(THREE.OneFactor, THREE.OneFactor, THREE.OneFactor, THREE.OneFactor);
export const LIGHT = /* glsl */`
uniform sampler2D uLight; uniform vec4 uBox; uniform vec3 uMoon,uMoonCol,uSky,uGround,uFog,uFogGlow,uCar,uCarF,uEmber; uniform float uFogD,uHead,uTime; uniform vec2 uMistY; uniform vec4 uFlame; uniform float uPbr;
vec3 gH,gE,gHd,gEd; float gFog;   // what lightAt worked out, kept for specAt: headlamp and flame, strength and direction
vec3 lampAt(vec3 p){ return vec3(1.,.54,.21)*(.82*(1.-exp(-3.2*min(texture2D(uLight,(p.xz-uBox.xy)*uBox.zw).r,1.)))); }
vec3 lightAt(vec3 p, vec3 n, float up){
  vec3 L = mix(uGround,uSky,n.y*.5+.5)*.84 + uMoonCol*max(dot(n,uMoon),0.)*.9;
  L += lampAt(p)*(.62+.38*n.y)*exp(-up*.16)*2.;
  vec3 d = p-uCar; float f = dot(d,uCarF); vec2 q = vec2(length(d-uCarF*f), f);
  float cone = smoothstep(.66,.10,q.x/(q.y*1.05+1.2))*smoothstep(.6,3.,f)*(.22*smoothstep(95.,40.,f)+.78*smoothstep(62.,10.,f));
  cone += .24*smoothstep(1.5,.2,q.x/(q.y+1.5))*smoothstep(.5,4.,f)*smoothstep(48.,8.,f);   // the wide spill, so a sliding car still lights where it is going
  gHd=-normalize(d); gH=vec3(.98,1.04,1.06)*cone*uHead; L += gH*(.5+.5*max(dot(n,gHd),0.));
  vec3 e = uFlame.xyz-p; float r = dot(e,e); gEd=e/sqrt(r+.01); gE=uEmber*uFlame.w*9./(r+7.); L += gE*(.35+.65*max(dot(n,gEd),0.));
  return L; }
// Cook-Torrance highlight: GGX spread, Schlick fresnel, with the shadowing folded into one term
float shine(vec3 n,vec3 V,vec3 l,float a2,float k,float nv){ float nl=max(dot(n,l),0.); if(nl<=0.) return 0.; vec3 h=normalize(V+l); float nh=max(dot(n,h),0.), d=nh*nh*(a2-1.)+1.; return min(a2/(3.1416*d*d)*nl/(4.*(nv*(1.-k)+k)*(nl*(1.-k)+k)),6.); }
vec3 specAt(vec3 n,vec3 V,float rough,vec3 f0){
  float a=max(rough*rough,.03), a2=a*a, k=(rough+1.)*(rough+1.)*.125, nv=max(dot(n,V),.04); vec3 F=f0+(max(vec3(1.-rough),f0)-f0)*pow(1.-nv,5.); vec3 R=reflect(-V,n);
  vec3 s=uMoonCol*1.5*min(shine(n,V,uMoon,a2,k,nv),1.6)+gH*2.4*shine(n,V,gHd,a2,k,nv)+gE*2.6*shine(n,V,gEd,a2,k,nv);
  return F*(s+mix(uFog*.7,uSky*.9,smoothstep(-.2,.6,R.y))*(1.-rough*.85)); }
vec3 fogged(vec3 c, vec3 p){
  vec3 v = p-cameraPosition; float d = length(v), g = pow(max(dot(v/d,uMoon)*.5+.5,0.),5.);
  float a = 1.-exp(-d*uFogD*(1.+.8*smoothstep(uMistY.y,uMistY.x,p.y)));
  gFog=clamp(a,0.,1.); return mix(c, mix(uFog,uFogGlow,g*.8), gFog); }
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
`;
/** The one solid material. `frag` may change `alb` (colour), `n` (normal), `rough`, `metal`, add to `add` (light of its own) and set `emi` (how much of it glows, 0 to 1).
 *  layer: which surface of surface.js covers it (a number or GLSL), `scale` tiles a metre, `bump` how deep. local: the surface moves with the thing. shiny: false for leaves and grass. far: a uniform; copies shrink away at that distance. */
export function lit({ vert = '', frag = '', varying = '', attr = '', side, uniforms = {}, up = '0.', wind = 0, pre = '', pose = '', layer = null, scale = .5, bump = 1, local = false, shiny = true, far = null } = {}) {
  const tex = layer !== null; if (tex) varying += ' varying vec3 vQ,vQn;';
  return new THREE.ShaderMaterial({ side: side ?? THREE.FrontSide, uniforms: { ...U, ...uniforms, ...(far ? { uFar: far } : {}) },
    vertexShader: `attribute vec3 color; ${far ? 'uniform float uFar;' : ''} ${attr} varying vec3 vC,vN,vP; varying float vUp; uniform float uTime; ${varying}
void main(){ vec3 p=position, nn=normal; ${pose} vC=color; vUp=${up};
#ifdef USE_INSTANCING
  mat4 m=modelMatrix*instanceMatrix; ${far ? 'p*=smoothstep(uFar,uFar*.82,distance(m[3].xyz,cameraPosition));' : ''}
#ifdef USE_INSTANCING_COLOR
  vC*=instanceColor;
#endif
#else
  mat4 m=modelMatrix;
#endif
  vec4 w=m*vec4(p,1.); ${wind ? `w.xz+=vec2(sin(uTime*1.7+w.x*.25+w.z*.2),cos(uTime*1.3+w.x*.2))*position.y*${wind.toFixed(4)};` : ''}
  vN=normalize(mat3(m)*nn); vP=w.xyz; ${tex ? local ? 'vQ=position; vQn=normal;' : 'vQ=vP; vQn=vN;' : ''} ${vert} gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `varying vec3 vC,vN,vP; varying float vUp; ${varying} ${tex ? 'uniform highp sampler2DArray uTex;' : ''} ${LIGHT} ${pre}
void main(){ vec3 n=normalize(vN)${side === THREE.DoubleSide ? '*(gl_FrontFacing?1.:-1.)' : ''}, alb=vC, add=vec3(0.); vec3 V=normalize(cameraPosition-vP); float emi=0., rough=.8, metal=0.; vec4 tx=vec4(.5,.5,.8,.5);
${tex ? `if(uPbr>.5){ vec3 an=abs(vQn); bool ty=an.y>.62, ts=an.x>an.z; tx=texture(uTex,vec3((ty?vQ.xz:ts?vQ.zy:vQ.xy)*${scale.toFixed(3)},${layer})); vec2 b=(tx.rg*2.-1.)*${bump.toFixed(2)}; n=normalize(n+${local ? 'vec3(b.x,b.y,-b.x)*.5' : '(ty?vec3(b.x,0.,b.y):ts?vec3(0.,b.y,b.x):vec3(b.x,b.y,0.))'}); alb*=.4+1.2*tx.a; rough=tx.b; }` : ''}
${frag}
  vec3 c=alb*(1.-.45*metal)*lightAt(vP,n,vUp)+add; ${shiny ? 'if(uPbr>.5) c+=specAt(n,V,rough,mix(vec3(.04),alb,metal));' : ''} c=fogged(c,vP); gl_FragColor=vec4(c,emi*(1.-gFog*.7)); }` });
}

/** Collects coloured triangles and boxes into one flat-shaded geometry. */
export class Mesher {
  constructor() { this.p = []; this.c = []; this.n = []; this.a = []; }
  tri(a, b, c, k, m = 0) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    for (const q of [a, b, c]) { this.p.push(q[0], q[1], q[2]); this.n.push(nx, ny, nz); this.c.push(k.r, k.g, k.b); this.a.push(m); }
  }
  quad(a, b, c, d, k, m) { this.tri(a, b, c, k, m); this.tri(a, c, d, k, m); }
  /** Box from centre and size; `t` tapers the top (x,z factors), `f` moves points. */
  box(cx, cy, cz, sx, sy, sz, k, m = 0, t = [1, 1], f = q => q) {
    const v = []; for (const y of [0, 1]) for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) v.push(f([cx + x * sx / 2 * (y ? t[0] : 1), cy + (y - .5) * sy, cz + z * sz / 2 * (y ? t[1] : 1)]));
    const q = (a, b, c, d) => this.quad(v[a], v[b], v[c], v[d], k, m);
    q(4, 7, 6, 5); q(0, 1, 2, 3); q(0, 4, 5, 1); q(1, 5, 6, 2); q(2, 6, 7, 3); q(3, 7, 4, 0); return this;
  }
  /** Ring stack around y: [[radius, y, colour, mat], ...] */
  lathe(rings, seg, cx = 0, cz = 0, turn = 0) {
    for (let i = 0; i + 1 < rings.length; i++) for (let j = 0; j < seg; j++) {
      const A = j / seg * 6.28318 + turn, B = (j + 1) / seg * 6.28318 + turn, [r0, y0, k, m] = rings[i], [r1, y1] = rings[i + 1];
      const P = (r, y, a) => [cx + Math.sin(a) * r, y, cz + Math.cos(a) * r];
      if (r0 > 1e-4) this.tri(P(r0, y0, A), P(r0, y0, B), P(r1, y1, B), k, m); if (r1 > 1e-4) this.tri(P(r0, y0, A), P(r1, y1, B), P(r1, y1, A), k, m);
    } return this;
  }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aMat', new THREE.Float32BufferAttribute(this.a, 1)); return g; }
}
export const quadGeo = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };
/** Quad drawn many times with extra per-copy attributes. spec: {name: size} */
export function sprites(n, spec) {
  const g = new THREE.InstancedBufferGeometry(), q = quadGeo(); g.index = q.index; g.setAttribute('position', q.attributes.position); const A = {};
  for (const k in spec) { A[k] = new THREE.InstancedBufferAttribute(new Float32Array(n * spec[k]), spec[k]); A[k].setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, A[k]); }
  g.instanceCount = n; return { g, A };
}
