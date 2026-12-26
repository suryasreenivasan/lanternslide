// The mirror picture: the scene seen from under a flat plane, drawn small, then read by wet road and water.
// Only things on layer 1 are in it. Plants, stones, smoke, sparks and rain are left out.
import { THREE, U, V3 } from './kit.js';
const N = new V3(), P = new V3(), F = new V3(), T = new V3(), R = new V3(), pl = new THREE.Plane(), c4 = new THREE.Vector4(), q4 = new THREE.Vector4(), bias = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1);
const flip = (v, n, d) => v.addScaledVector(n, -2 * (v.dot(n) + d));

/** Which kind of mirror a road has: 'road' when it is wet, 'sea', 'step' for flooded terraces, or none. */
export const mirrorKind = T => T.wet ? 'road' : T.sea === 0 ? 'sea' : T.step ? 'step' : '';
export class Mirror {
  constructor() { this.cam = new THREE.PerspectiveCamera(); this.cam.layers.set(1); this.slope = null; this.on = false; this.lev = this.seen = this.kind = null; this.fade = 0; this.n = 0; this.at = new V3(); }
  size(w, h) { this.target?.dispose(); this.target = w ? new THREE.WebGLRenderTarget(w, h, { minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true }) : null; }
  /** The terrace level with the most water close in front of the camera and below it, or null. Looks again a few times a second. */
  pool(cam, world, step) {
    const at = this.at; if (this.n++ % 12 && this.kind === world && at.distanceToSquared(cam.position) < 100) return this.seen; this.kind = world; at.copy(cam.position); const e = cam.matrixWorld.elements, x = cam.position.x, z = cam.position.z, a = Math.atan2(-e[8], -e[10]), votes = {}; let best = null;
    for (let v = -3; v < 4; v++) for (let d = 7; d < 75; d *= 1.35) { const h = world.height(x + Math.sin(a + v * .16) * d, z + Math.cos(a + v * .16) * d) / step + .02, l = Math.floor(h); if (h - l > .1 || l * step > cam.position.y - .4) continue; votes[l] = (votes[l] || 0) + 1 / d; if (best === null || votes[l] > votes[best]) best = l; }
    return this.seen = best;
  }
  /** Draws the mirror picture for this frame, or switches it off. */
  draw(rd, scene, cam, view, run, X, Y, Z, dt) {
    const T_ = view.world.theme, kind = this.target ? mirrorKind(T_) : '', on = U.uMirOn.value; on.set(0, 0); this.on = false; if (!kind) return;
    let k = 1;
    if (kind === 'road') { // the plane follows the slope of the stretch of road in view
      const C = run.course, i = run.pos.i, back = view.mode === 'back', j = Math.max(0, Math.min(C.n - 1, i + (back ? -14 : 14))), s = j === i ? 0 : (C.y[j] - C.y[i]) / (j - i); this.slope = this.slope === null || view.fresh ? s : this.slope + (s - this.slope) * Math.min(1, dt * 5);
      const h = C.h[i]; N.set(-this.slope * Math.sin(h), 1, -this.slope * Math.cos(h)).normalize(); P.set(X, Y + .02, Z);
    } else if (kind === 'sea') { N.set(0, 1, 0); P.set(0, 0, 0); }
    else { // terraces hold water at many heights: use the one that fills most of the view, and fade when that changes
      const want = this.pool(cam, view.world, T_.step); if (view.fresh || view.mode === 'poster') { this.lev = want; this.fade = 1; } else if (want !== this.lev) { this.fade = Math.max(0, this.fade - dt * 4); if (!this.fade) this.lev = want; } else this.fade = Math.min(1, this.fade + dt * 4);
      k = this.lev === null ? 0 : this.fade; N.set(0, 1, 0); P.set(0, (this.lev || 0) * T_.step + .1, 0); }
    const d = -P.dot(N); if (cam.position.dot(N) + d < .15 || k <= 0) return;
    const m = this.cam, e = cam.matrixWorld.elements; F.set(-e[8], -e[9], -e[10]); T.copy(cam.position).add(F); R.copy(cam.position); flip(R, N, d); flip(T, N, d); m.up.set(e[4], e[5], e[6]); m.up.addScaledVector(N, -2 * m.up.dot(N)); m.position.copy(R); m.lookAt(T); m.updateMatrixWorld(); m.matrixWorldInverse.copy(m.matrixWorld).invert();
    m.projectionMatrix.copy(cam.projectionMatrix); U.uMirM.value.copy(bias).multiply(m.projectionMatrix).multiply(m.matrixWorldInverse); U.uMirP.value.set(N.x, N.y, N.z, d);
    // cut away everything under the plane, by tilting the near side of the view onto it
    pl.set(N, d + .25).applyMatrix4(m.matrixWorldInverse); const p = m.projectionMatrix.elements; c4.set(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant); q4.set((Math.sign(c4.x) + p[8]) / p[0], (Math.sign(c4.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]); c4.multiplyScalar(2 / c4.dot(q4)); p[2] = c4.x; p[6] = c4.y; p[10] = c4.z + 1; p[14] = c4.w; m.projectionMatrixInverse.copy(m.projectionMatrix).invert();
    const pbr = U.uPbr.value; U.uPbr.value = 0; U.uMir.value = null; rd.setRenderTarget(this.target); rd.setClearColor(0, 0); rd.clear(); const W = view.world, land = W.land.visible; W.land.visible = kind !== 'road'; for (const f of W.fields) if (f.mirror) f.mesh.count = f.close; rd.render(scene, m); for (const f of W.fields) f.mesh.count = f.shown; W.land.visible = land; U.uPbr.value = pbr; U.uMir.value = this.target.texture;
    on.set(kind === 'road' ? 1 : 0, kind === 'road' ? 0 : k); this.on = true;
  }
}
