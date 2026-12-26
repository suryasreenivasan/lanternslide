// Rattlejaw, the thing on the road behind you. Shape and movement come from Blender (dev/monster/rattlejaw.py); this file only plays them.
// Two clips: `run`, and `eat`, the catch, which is measured from the middle of the player's car.
import { THREE, U, lit } from './kit.js';
/** Reads assets/rattlejaw.bin: a small header, then baked piece positions per frame, then the triangles. */
export async function loadBeast(url = 'assets/rattlejaw.bin') {
  const r = await fetch(url); if (!r.ok) throw new Error('rattlejaw ' + r.status); return new Beast(await r.arrayBuffer());
}
export class Beast {
  constructor(buf) {
    const n = new DataView(buf).getUint32(0, true), H = this.info = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))); let o = 4 + n; this.clips = {};
    for (const c of H.clips) { const len = c.frames * H.bones * 12; this.clips[c.name] = { n: c.frames, m: new Float32Array(buf, o, len) }; o += len * 4; }
    const N = H.verts, P = new Int16Array(buf, o, N * 3); o += N * 6 + N * 6 % 4; const C = new Uint8Array(buf, o, N * 4), I = new Uint8Array(buf, o + N * 4, N);
    const pos = Float32Array.from(P, v => v / 2000), nor = new Float32Array(N * 3), col = new Float32Array(N * 3), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    for (let i = 0; i < N; i += 3) { a.fromArray(pos, i * 3); b.fromArray(pos, i * 3 + 3).sub(a); c.fromArray(pos, i * 3 + 6).sub(a); b.cross(c).normalize(); for (let q = 0; q < 3; q++) b.toArray(nor, (i + q) * 3); }
    for (let i = 0; i < N; i++) for (let q = 0; q < 3; q++) col[i * 3 + q] = C[i * 4 + q] / 255;
    const g = new THREE.BufferGeometry(); for (const [k, v] of [['position', pos], ['normal', nor], ['color', col]]) g.setAttribute(k, new THREE.BufferAttribute(v, 3));
    g.setAttribute('aB', new THREE.BufferAttribute(Float32Array.from(I), 1)); g.setAttribute('aMat', new THREE.BufferAttribute(Float32Array.from({ length: N }, (_, i) => C[i * 4 + 3]), 1));
    this.bones = new Float32Array(H.bones * 12); this.uniforms = { uB: { value: this.bones }, uRage: { value: 0 } };
    this.mesh = new THREE.Mesh(g, lit({ side: THREE.DoubleSide, attr: `attribute float aB; attribute float aMat; uniform vec3 uB[${H.bones * 4}];`, varying: 'varying float vM;', uniforms: this.uniforms, layer: 5, scale: .8, bump: 1.2, local: true, pre: 'uniform float uRage;',
      pose: 'int q=int(aB+.5)*4; mat3 bm=mat3(uB[q],uB[q+1],uB[q+2]); p=bm*p+uB[q+3]; nn=bm*nn;', vert: 'vM=aMat;', frag: `alb*=uPbr>.5?.95:.8+.35*vn(vP.xz*7.+vP.y*5.); if(vM<1.5) metal=.5; vec3 R=reflect(-V,n); if(vM>.5&&vM<1.5) add+=(uSky*.25+uFogGlow*pow(max(dot(R,uMoon),0.),12.)*.5)*.6;
      add+=vec3(.5,.09,.03)*pow(1.-max(dot(n,V),0.),3.)*.35; if(vM>1.5&&vM<2.5) { add+=vec3(1.,.13,.04)*(.7+.5*uRage); emi=.55+.3*uRage; } if(vM>2.5){ add+=vec3(1.,.80,.42)*1.1; emi=1.; }` }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.phase = 0;
    // where the two headlights are: the middle of their glowing pieces, on whichever bone carries them
    this.eyes = [1, -1].map(s => { const q = new THREE.Vector3(); let k = 0, b = 0; for (let i = 0; i < N; i++) if (C[i * 4 + 3] === 3 && pos[i * 3] * s > 0) { q.x += pos[i * 3]; q.y += pos[i * 3 + 1]; q.z += pos[i * 3 + 2]; k++; b = I[i]; } return { b, p: q.multiplyScalar(1 / (k || 1)) }; });
  }
  /** Place it, and set the pieces between two baked frames. `at` counts loops for the run, 0 to 1 for the catch. */
  bone(i, m) { const b = this.bones, o = i * 12; return m.set(b[o], b[o + 3], b[o + 6], b[o + 9], b[o + 1], b[o + 4], b[o + 7], b[o + 10], b[o + 2], b[o + 5], b[o + 8], b[o + 11], 0, 0, 0, 1); }
  /** World place of headlight 0 or 1. */
  eye(i, v, m) { const e = this.eyes[i]; return v.copy(e.p).applyMatrix4(this.bone(e.b, m)).applyMatrix4(this.mesh.matrixWorld); }
  set(name, at, x, y, z, h, slope = 0, rage = 0) {
    const c = this.clips[name], f = (name === 'run' ? at - Math.floor(at) : Math.min(.9999, Math.max(0, at))) * (c.n - 1), i = Math.floor(f), u = f - i, n = this.bones.length, A = i * n, B = A + n, m = c.m; for (let q = 0; q < n; q++) this.bones[q] = m[A + q] + (m[B + q] - m[A + q]) * u;
    this.mesh.position.set(x, y, z); this.mesh.rotation.set(-Math.atan(slope), h, 0, 'YXZ'); this.uniforms.uRage.value = rage; this.mesh.visible = true;
  }
}
