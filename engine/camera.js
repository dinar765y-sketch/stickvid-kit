// Kamera ala video pendek: potongan (cut) cepat antar shot, tiap shot boleh zoom-in pelan / goyang / miring.
import * as THREE from '../lib/three.module.js';
import { clamp, lerp, EASE } from './util.js';

const A = new THREE.Vector3(), B = new THREE.Vector3(), L1 = new THREE.Vector3(), L2 = new THREE.Vector3(), T = new THREE.Vector3();

// pos/look bisa: [x,y,z] | actor (→ posisi kepalanya) | {actor, off:[x,y,z]}
function resolve(v, t, out) {
  if (Array.isArray(v)) return out.set(v[0], v[1], v[2]);
  if (v && v.isVector3) return out.copy(v);
  if (v && typeof v.headPos === 'function') return out.copy(v.headPos(t));
  if (v && v.actor) { out.copy(v.actor.headPos(t)); const o = v.off || [0, 0, 0]; return out.add(T.set(o[0], o[1], o[2])); }
  throw new Error('kamera: pos/look harus [x,y,z], actor, atau {actor, off:[x,y,z]}');
}

export class CamRig {
  constructor(V) {
    this.V = V; this.shots = [];
    this.camera = new THREE.PerspectiveCamera(40, V.W / V.H, 0.1, 300);
    this.camera.position.set(0, 1.6, 6);
  }
  /**
   * shot(t0, t1, { pos, look, fov, push, shake, roll, ease })        → kamera diam + zoom pelan (push, default .05)
   * shot(t0, t1, { from:{pos,look,fov}, to:{pos,look,fov}, ... })    → kamera bergerak dari→ke
   * shake: meter (0.01–0.03 = handheld), roll: derajat (miring)
   */
  shot(t0, t1, s) {
    const base = { pos: s.pos, look: s.look, fov: s.fov ?? 40 };
    const from = { ...base, ...(s.from || {}) };
    const to = { ...from, ...(s.to || {}) };
    const moving = !!(s.from || s.to);
    this.shots.push({
      t0, t1, from, to, ease: s.ease || 'smooth', shake: s.shake || 0, roll: s.roll || 0,
      push: moving ? 0 : (s.push ?? 0.05),
    });
    this.shots.sort((a, b) => a.t0 - b.t0);
  }
  get end() { return this.shots.reduce((m, s) => Math.max(m, s.t1), 0); }

  update(t) {
    const cam = this.camera;
    if (!this.shots.length) { cam.position.set(0, 1.6, 6); cam.lookAt(0, 1.3, 0); return; }
    let sh = this.shots[0];
    for (const s of this.shots) { if (s.t0 <= t) sh = s; else break; }
    const u = EASE[sh.ease](clamp((t - sh.t0) / Math.max(1e-6, sh.t1 - sh.t0)));

    resolve(sh.from.pos, t, A); resolve(sh.to.pos, t, B); A.lerp(B, u);
    resolve(sh.from.look, t, L1); resolve(sh.to.look, t, L2); L1.lerp(L2, u);
    if (sh.push) A.lerp(L1, sh.push * u);

    if (sh.shake) {
      const a = sh.shake;
      A.x += a * (Math.sin(t * 2.3) + 0.6 * Math.sin(t * 5.1 + 1.2));
      A.y += a * (Math.sin(t * 2.9 + 0.5) + 0.6 * Math.sin(t * 6.3));
      A.z += a * 0.4 * Math.sin(t * 1.7);
    }
    cam.position.copy(A); cam.lookAt(L1);
    if (sh.roll) cam.rotateZ(THREE.MathUtils.degToRad(sh.roll));
    cam.fov = lerp(sh.from.fov, sh.to.fov, u); cam.updateProjectionMatrix();
  }
}
