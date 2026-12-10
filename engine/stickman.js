// Karakter stickman 3D: kepala bulat besar, badan oval, tangan/kaki tongkat, outline hitam.
// Semua animasi = fungsi dari waktu t (deterministik), jadi aman buat render frame-by-frame.
import * as THREE from '../lib/three.module.js';
import { clamp, lerp, smooth, lerpObj, EASE } from './util.js';

const BLACK = 0x000000;
const std = (color, rough = 0.75) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0 });
const ink = () => new THREE.MeshBasicMaterial({ color: BLACK, side: THREE.DoubleSide });

function outlined(mesh, k = 1.08) {
  const o = new THREE.Mesh(mesh.geometry, new THREE.MeshBasicMaterial({ color: BLACK, side: THREE.BackSide }));
  o.scale.setScalar(k);
  o.userData.isOutline = true;
  mesh.add(o);
  return mesh;
}

// ---------------------------------------------------------------- POSE & EKSPRESI
// Sudut tangan dalam radian. *_f = diangkat ke depan, *_o = dibuka ke samping (2.6 ≈ lurus ke atas).
export const POSE_BASE = {
  armL_f: 0, armL_o: 0.14, armR_f: 0, armR_o: 0.14,
  flapL: 0, flapR: 0,       // amplitudo goyang tangan (buat melambai / panik)
  lean: 0, tilt: 0, nod: 0, turn: 0, // badan condong, kepala miring / angguk / noleh
};
export const POSES = {
  idle: {},
  point: { armR_f: 1.55, armR_o: 0.12 },
  pointL: { armL_f: 1.55, armL_o: 0.12 },
  wave: { armR_o: 2.6, flapR: 0.3 },
  shrug: { armL_o: 0.75, armR_o: 0.75, armL_f: 0.25, armR_f: 0.25, tilt: 0.12 },
  panic: { armL_o: 2.5, armR_o: 2.5, flapL: 0.25, flapR: 0.25, lean: -0.05 },
  cheer: { armL_o: 2.7, armR_o: 2.7, flapL: 0.15, flapR: 0.15 },
  hips: { armL_o: 0.7, armR_o: 0.7, armL_f: -0.35, armR_f: -0.35 },
  crossed: { armL_f: 1.1, armR_f: 1.1, armL_o: -0.85, armR_o: -0.85 },
  hold: { armL_f: 0.9, armR_f: 0.9, armL_o: 0.15, armR_o: 0.15 },
  holdR: { armR_f: 1.45, armR_o: 0.15 },
  think: { armR_f: 1.9, armR_o: -0.3, tilt: 0.1 },
  lookDown: { nod: 0.45, lean: 0.08 },
  lean: { lean: 0.18 },
  sideEye: { turn: 0.5 },
};

// eye: 1 = normal, <1 setengah tutup (curiga). wide: mata melotot. browA: + marah / − sedih.
// curve: + senyum / − cemberut. mouthOpen: 0..1.
export const EXPR_BASE = { eye: 1, wide: 0, browA: 0, browY: 0, mouthOpen: 0, curve: 0.06, mouthW: 1 };
export const EXPRS = {
  neutral: {},
  sus: { eye: 0.38, browA: 0.25, browY: -0.01, curve: -0.05, mouthW: 0.7 },
  deadpan: { eye: 0.7, curve: 0, mouthW: 0.6 },
  smirk: { eye: 0.6, browA: 0.1, curve: 0.55, mouthW: 0.9 },
  happy: { eye: 0.85, browY: 0.02, curve: 1, mouthOpen: 0.15, mouthW: 1.2 },
  laugh: { eye: 0.1, curve: 1, mouthOpen: 0.7, mouthW: 1.3 },
  shock: { eye: 1.15, wide: 1, browY: 0.06, curve: 0, mouthOpen: 0.9, mouthW: 0.6 },
  angry: { eye: 0.65, browA: 0.5, browY: -0.01, curve: -0.7, mouthOpen: 0.1 },
  sad: { eye: 0.8, browA: -0.45, curve: -0.8, mouthW: 0.9 },
  worried: { eye: 1, wide: 0.4, browA: -0.35, browY: 0.03, curve: -0.4, mouthOpen: 0.1 },
};

function resolveState(kind, base, table, v) {
  if (typeof v === 'string') {
    if (!(v in table)) throw new Error(`${kind} "${v}" tidak dikenal. Pilihan: ${Object.keys(table).join(', ')}`);
    return { ...base, ...table[v] };
  }
  return { ...base, ...v };
}

// ---------------------------------------------------------------- TRACK
class StateTrack {
  constructor(base) { this.base = base; this.kf = []; }
  add(t, state, blend) {
    this.kf.push({ t, state, blend });
    this.kf.sort((a, b) => a.t - b.t);
  }
  at(t) {
    let i = -1;
    for (let k = 0; k < this.kf.length; k++) { if (this.kf[k].t <= t) i = k; else break; }
    if (i < 0) return this.base;
    const kf = this.kf[i];
    const prev = i > 0 ? this.kf[i - 1].state : this.base;
    const u = kf.blend > 0 ? smooth(clamp((t - kf.t) / kf.blend)) : 1;
    return u >= 1 ? kf.state : lerpObj(prev, kf.state, u);
  }
}

class MoveTrack {
  constructor(p0) { this.p0 = p0; this.seg = []; }
  last() { const s = this.seg[this.seg.length - 1]; return s ? s.to : this.p0; }
  add(t0, t1, to, ease) { this.seg.push({ t0, t1, from: this.last(), to, ease }); }
  at(t) {
    let p = this.p0;
    for (const s of this.seg) {
      if (t >= s.t1) p = s.to;
      else if (t >= s.t0) {
        const u = EASE[s.ease](clamp((t - s.t0) / (s.t1 - s.t0)));
        return [lerp(s.from[0], s.to[0], u), lerp(s.from[1], s.to[1], u)];
      } else return p;
    }
    return p;
  }
}

// ---------------------------------------------------------------- ACTOR
export class Actor {
  /**
   * opts: skin, shirt, stripe(warna garis rompi), pants, shoe, scale, y (tinggi pijakan),
   *       pos:[x,z], rot (radian; 0 = menghadap +z / ke kamera),
   *       hat: {type:'cap'|'beanie'|'tophat'|'helmet', color, color2},
   *       mustache, glasses
   */
  constructor(V, name, opts = {}) {
    const o = this.o = {
      skin: 0xf4ead0, shirt: 0x2e8b6e, stripe: null, pants: 0x0d0d0d, shoe: 0x2b2b2b,
      scale: 1, y: 0, pos: [0, 0], rot: 0, hat: null, mustache: false, glasses: false, ...opts,
    };
    this.V = V; this.name = name; this.seed = (name.length * 0.73) % 3;

    this.pos = new MoveTrack(o.pos);
    this.faceTrack = new StateTrack({ a: o.rot }); this.faceLast = o.rot;
    this.poseTrack = new StateTrack({ ...POSE_BASE });
    this.exprTrack = new StateTrack({ ...EXPR_BASE });
    this.speaks = []; this.hops = [];
    this.dist = null;

    this.root = new THREE.Group();
    this.root.scale.setScalar(o.scale);
    this.build();
    V.scene.add(this.root);
  }

  build() {
    const o = this.o;
    const r = this.root;

    // --- kaki (pivot di pinggul)
    this.legs = [1, -1].map((s) => {
      const piv = new THREE.Group(); piv.position.set(0.1 * s, 0.75, 0);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.72, 8), std(o.pants));
      leg.position.y = -0.36; piv.add(leg);
      const shoe = outlined(new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), std(o.shoe, 0.6)), 1.12);
      shoe.scale.set(0.07, 0.04, 0.115); shoe.position.set(0, -0.74, 0.045); piv.add(shoe);
      r.add(piv); return piv;
    });

    // --- badan (pivot di pinggul, supaya bisa condong)
    this.body = new THREE.Group(); this.body.position.y = 0.75; r.add(this.body);
    const torso = outlined(new THREE.Mesh(new THREE.SphereGeometry(1, 24, 18), std(o.shirt, 0.8)), 1.07);
    torso.scale.set(0.27, 0.33, 0.2); torso.position.y = 0.27; this.body.add(torso);
    if (o.stripe != null) {
      for (const [dy, h] of [[0.1, 0.045], [-0.1, 0.045]]) {
        const band = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 28, 1, true), new THREE.MeshStandardMaterial({ color: o.stripe, roughness: 0.5, side: THREE.DoubleSide }));
        band.scale.set(0.285, h, 0.21); band.position.y = 0.27 + dy; this.body.add(band);
      }
    }

    // --- kepala
    this.head = new THREE.Group(); this.head.position.y = 0.6; this.body.add(this.head);
    const skull = outlined(new THREE.Mesh(new THREE.SphereGeometry(0.3, 32, 24), std(o.skin, 0.9)), 1.045);
    skull.position.y = 0.25; this.head.add(skull);
    this.buildFace(skull);
    if (o.hat) this.buildHat(o.hat);

    // --- tangan
    const mkArm = (s) => {
      const piv = new THREE.Group(); piv.position.set(0.26 * s, 0.45, 0);
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.62, 8), std(o.pants));
      arm.position.y = -0.31; piv.add(arm);
      const hand = new THREE.Group(); hand.position.y = -0.62; piv.add(hand);
      const palm = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), ink()); hand.add(palm);
      this.body.add(piv); piv.userData.hand = hand; return piv;
    };
    this.armL = mkArm(1);   // sisi +x (kiri karakter kalau menghadap +z)
    this.armR = mkArm(-1);

    r.traverse((m) => { if (m.isMesh && !m.userData.isOutline) { m.castShadow = true; } });
  }

  buildFace(skull) {
    const R = 0.3;
    const face = new THREE.Group(); face.position.y = 0; skull.add(face);
    const surf = (x, y, off = 0.004) => Math.sqrt(R * R - x * x - y * y) + off;
    const mkSph = (mat) => new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), mat);

    this.eyes = [1, -1].map((s) => {
      const x = 0.105 * s, y = 0.05;
      const g = new THREE.Group(); g.position.set(x, y, surf(x, y)); g.rotation.y = Math.asin(x / R);
      const white = outlined(mkSph(new THREE.MeshBasicMaterial({ color: 0xffffff })), 1.18);
      white.position.z = 0.002;
      const pupil = mkSph(ink()); pupil.position.z = 0.006;
      g.add(white, pupil); face.add(g);
      return { white, pupil };
    });

    this.brows = [1, -1].map((s) => {
      const x = 0.105 * s;
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.018, 0.008), ink());
      b.userData.s = s; b.userData.x = x;
      face.add(b); return b;
    });

    const my = -0.125;
    this.mouthArc = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.0085, 6, 18, Math.PI), ink());
    this.mouthArc.position.set(0, my, surf(0, my)); this.mouthArc.rotation.x = Math.asin(-my / R);
    this.mouthIn = mkSph(ink()); this.mouthIn.position.set(0, my - 0.012, surf(0, my - 0.012)); this.mouthIn.rotation.x = this.mouthArc.rotation.x;
    face.add(this.mouthArc, this.mouthIn);

    if (this.o.mustache) {
      for (const s of [1, -1]) {
        const m = mkSph(ink()); m.scale.set(0.065, 0.024, 0.02);
        m.position.set(0.05 * s, -0.062, surf(0.05 * s, -0.062)); m.rotation.y = Math.asin(0.05 * s / R); m.rotation.z = 0.28 * s;
        face.add(m);
      }
    }
    if (this.o.glasses) {
      for (const s of [1, -1]) {
        const x = 0.105 * s;
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.007, 6, 24), ink());
        ring.position.set(x, 0.05, surf(x, 0.05, 0.012)); ring.rotation.y = Math.asin(x / R);
        face.add(ring);
      }
    }
    this.faceGroup = face; this.R = R;
  }

  buildHat(h) {
    const type = h.type || 'cap';
    const c1 = h.color ?? 0x2f55c8, c2 = h.color2 ?? c1;
    const g = new THREE.Group(); g.position.y = 0.25; this.head.add(g);
    const dome = (r, sy = 1) => {
      const m = outlined(new THREE.Mesh(new THREE.SphereGeometry(r, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.5), std(c1, 0.7)), 1.05);
      m.scale.y = sy; return m;
    };
    if (type === 'cap') {
      const d = dome(0.318); d.rotation.x = -0.28; g.add(d);
      const brim = outlined(new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.02, 24, 1, false, -Math.PI / 2, Math.PI), std(c2, 0.7)), 1.06);
      brim.position.set(0, 0.075, 0.2); brim.rotation.x = 0.12; g.add(brim);
    } else if (type === 'beanie') {
      const d = dome(0.322, 1.1); d.rotation.x = -0.2; d.position.y = 0.01; g.add(d);
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.035, 8, 28), std(c2, 0.9));
      band.rotation.x = Math.PI / 2 - 0.2; band.position.set(0, 0.075, -0.01); g.add(band);
    } else if (type === 'tophat') {
      const cyl = outlined(new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.2, 0.3, 24), std(c1, 0.6)), 1.04);
      cyl.position.y = 0.4; g.add(cyl);
      const brim = outlined(new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.025, 28), std(c1, 0.6)), 1.04);
      brim.position.y = 0.27; g.add(brim);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.205, 0.05, 24), std(c2, 0.6)); band.position.y = 0.31; g.add(band);
      g.rotation.z = 0.07;
    } else if (type === 'helmet') {
      const d = dome(0.33); d.rotation.x = -0.1; g.add(d);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 10), new THREE.MeshBasicMaterial({ color: 0xfff2a8 }));
      lamp.position.set(0, 0.17, 0.3); g.add(lamp);
    }
    g.traverse((m) => { if (m.isMesh && !m.userData.isOutline) m.castShadow = true; });
  }

  // ------------------------------------------------------------ API (urut waktu, dari kecil ke besar)
  /** jalan/geser ke [x,z] dari t0 sampai t1. Otomatis menghadap arah gerak. */
  move(t0, t1, to, { ease = 'smooth', face = true } = {}) {
    const from = this.pos.at(t0);
    if (face && Math.hypot(to[0] - from[0], to[1] - from[1]) > 0.05) this.face(t0, to, 0.2);
    this.pos.add(t0, t1, to, ease);
    return this;
  }
  /** hadap ke: angka radian | [x,z] | actor lain | 'front' (menghadap +z = kamera utama) */
  face(t, target, blend = 0.25) {
    let a;
    if (typeof target === 'number') a = target;
    else if (target === 'front') a = 0;
    else {
      const q = Array.isArray(target) ? target : target.pos.at(t);
      const p = this.pos.at(t);
      a = Math.atan2(q[0] - p[0], q[1] - p[1]);
    }
    a = this.faceLast + Math.atan2(Math.sin(a - this.faceLast), Math.cos(a - this.faceLast));
    this.faceLast = a;
    this.faceTrack.add(t, { a }, blend);
    return this;
  }
  pose(t, name, blend = 0.2) {
    this.poseTrack.add(t, resolveState('pose', POSE_BASE, POSES, name), blend); return this;
  }
  expr(t, name, blend = 0.12) {
    this.exprTrack.add(t, resolveState('ekspresi', EXPR_BASE, EXPRS, name), blend); return this;
  }
  /** mulut komat-kamit dari t0 sampai t1 */
  speak(t0, t1) { this.speaks.push([t0, t1]); return this; }
  /** loncat kecil */
  hop(t, h = 0.25, dur = 0.35) { this.hops.push({ t, h, dur }); return this; }
  /** pegang objek three.js di tangan 'R' atau 'L' */
  hold(obj, hand = 'R') { (hand === 'R' ? this.armR : this.armL).userData.hand.add(obj); return obj; }
  /** muncul hanya di rentang waktu tertentu */
  between(t0, t1) { this.V.vis(this.root, t0, t1); return this; }

  headPos(t) {
    const p = this.pos.at(t);
    return new THREE.Vector3(p[0], this.o.y + 1.55 * this.o.scale, p[1]);
  }

  // ------------------------------------------------------------ INTERNAL
  prepare(T) {
    const dt = 1 / 60, n = Math.ceil(T / dt) + 3;
    this.dt = dt; this.dist = new Float32Array(n);
    let prev = this.pos.at(0), acc = 0;
    for (let i = 0; i < n; i++) {
      const p = this.pos.at(i * dt);
      acc += Math.hypot(p[0] - prev[0], p[1] - prev[1]); prev = p; this.dist[i] = acc;
    }
  }
  distAt(t) {
    const f = clamp(t / this.dt, 0, this.dist.length - 1.001), i = Math.floor(f);
    return lerp(this.dist[i], this.dist[i + 1], f - i);
  }

  update(t) {
    if (!this.dist) this.prepare(this.V.duration || 60);
    const o = this.o;
    const p = this.pos.at(t), P = this.poseTrack.at(t), E = this.exprTrack.at(t);

    // posisi + loncatan
    let hy = 0;
    for (const h of this.hops) { const u = (t - h.t) / h.dur; if (u > 0 && u < 1) hy += h.h * Math.sin(Math.PI * u); }
    this.root.position.set(p[0], o.y + hy, p[1]);
    this.root.rotation.y = this.faceTrack.at(t).a;

    // jalan
    const speed = (this.distAt(t + 0.04) - this.distAt(t - 0.04)) / 0.08;
    const walk = clamp(speed / 0.5);
    const ph = this.distAt(t) * 4.6;
    this.legs[0].rotation.x = Math.sin(ph) * 0.75 * walk;
    this.legs[1].rotation.x = -Math.sin(ph) * 0.75 * walk;
    const bob = Math.abs(Math.sin(ph)) * 0.04 * walk + Math.sin(t * 2.2 + this.seed) * 0.006;
    this.body.position.y = 0.75 + bob;
    this.body.rotation.x = P.lean + walk * 0.05;

    // tangan
    const sw = Math.sin(ph) * 0.55 * walk;
    this.armL.rotation.set(-(P.armL_f) - sw, 0, P.armL_o + P.flapL * Math.sin(t * 11));
    this.armR.rotation.set(-(P.armR_f) + sw, 0, -(P.armR_o + P.flapR * Math.sin(t * 11 + 1)));

    // kepala
    let speaking = false;
    for (const [a, b] of this.speaks) if (t >= a && t <= b) speaking = true;
    this.head.rotation.set(P.nod + (speaking ? 0.03 * Math.sin(t * 7) : 0), P.turn, P.tilt);

    // wajah
    let blink = 1; const bt = (t + this.seed) % 3.3; if (bt < 0.12) blink = 1 - Math.sin((bt / 0.12) * Math.PI);
    const eyeOpen = Math.max(0.04, E.eye * blink);
    for (const e of this.eyes) {
      const w = E.wide;
      e.white.scale.set(Math.max(0.0001, 0.078 * w), Math.max(0.0001, 0.09 * w), 0.02);
      const ps = w > 0.05 ? 0.03 : 0.036;
      e.pupil.scale.set(ps, Math.max(0.004, 0.047 * eyeOpen * (w > 0.05 ? 0.8 : 1)), 0.012);
    }
    const R = this.R;
    for (const b of this.brows) {
      const s = b.userData.s, x = b.userData.x, y = 0.135 + E.browY + (eyeOpen < 0.5 ? -0.01 : 0);
      b.position.set(x, y, Math.sqrt(R * R - x * x - y * y) + 0.004);
      b.rotation.set(0, Math.asin(x / R), s * E.browA);
    }
    const mo = clamp(E.mouthOpen + (speaking ? 0.25 + 0.3 * Math.abs(Math.sin(t * 15.7)) * Math.abs(Math.sin(t * 6.1 + 1)) : 0), 0, 1.2);
    this.mouthIn.scale.set(0.043 * E.mouthW, Math.max(0.0001, 0.055 * mo), 0.012);
    const ce = E.curve >= 0 ? Math.max(E.curve, 0.07) : Math.min(E.curve, -0.07);
    this.mouthArc.scale.set(E.mouthW, -ce, 1);
  }
}
