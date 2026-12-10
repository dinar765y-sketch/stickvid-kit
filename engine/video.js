// Pembungkus utama: scene, lampu, aktor, kamera, caption → satu fungsi renderAt(t) yang deterministik.
import * as THREE from '../lib/three.module.js';
import { clamp } from './util.js';
import { Actor } from './stickman.js';
import { CamRig } from './camera.js';
import { skyTexture } from './world.js';
import { CAPTION_DEFAULT, drawCaption } from './captions.js';

export class Video {
  constructor(cfg = {}) {
    const sc = cfg.scale ?? 1;
    this.cfg = { width: 720, height: 1280, fps: 30, duration: null, vignette: 0.22, ...cfg };
    this.W = Math.round((this.cfg.width * sc) / 2) * 2;
    this.H = Math.round((this.cfg.height * sc) / 2) * 2;
    this.fps = this.cfg.fps;
    this.duration = this.cfg.duration;

    this.scene = new THREE.Scene();
    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(this.W, this.H, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = this.cfg.exposure ?? 1.0;

    this.out = document.createElement('canvas'); this.out.width = this.W; this.out.height = this.H;
    this.g = this.out.getContext('2d');

    this.THREE = THREE;
    this.cam = new CamRig(this);
    this.actors = []; this.live = []; this.anims = []; this.visWin = new Map();
    this.words = []; this.capStyle = { ...CAPTION_DEFAULT };
    this.texts = []; this.fades = [];
    this.sky(); this.lights();
  }

  // ---------------------------------------------------------------- setup
  async loadFonts() {
    for (const f of this.cfg.fonts || []) {
      try {
        const ff = new FontFace(f.family, `url(${new URL(f.url, location.href).href})`, f.descriptors || { weight: '100 900' });
        await ff.load(); document.fonts.add(ff);
      } catch (e) { console.warn('font gagal dimuat:', f.url, e); }
    }
  }
  sky(top = '#6fb7ff', bottom = '#eaf7ff') { this.scene.background = skyTexture(top, bottom); return this; }
  fog(color = 0xdfeeff, near = 25, far = 70) { this.scene.fog = new THREE.Fog(color, near, far); return this; }
  lights({ sun = [6, 10, 7], sunColor = 0xfff0d2, sunI = 2.8, hemiSky = 0xbfe0ff, hemiGround = 0x8a7a66, hemiI = 1.0, shadowSize = 12, target = [0, 0, 0] } = {}) {
    if (this._lights) this._lights.forEach((l) => this.scene.remove(l));
    const hemi = new THREE.HemisphereLight(hemiSky, hemiGround, hemiI);
    const d = new THREE.DirectionalLight(sunColor, sunI);
    d.position.set(...sun); d.target.position.set(...target);
    d.castShadow = true; d.shadow.mapSize.set(2048, 2048);
    Object.assign(d.shadow.camera, { left: -shadowSize, right: shadowSize, top: shadowSize, bottom: -shadowSize, near: 0.5, far: 60 });
    d.shadow.bias = -0.0003; d.shadow.normalBias = 0.03; d.shadow.radius = 3;
    this.scene.add(hemi, d, d.target);
    this._lights = [hemi, d, d.target];
    return this;
  }

  add(...objs) { objs.forEach((o) => this.scene.add(o)); return objs[0]; }
  actor(name, opts) { const a = new Actor(this, name, opts); this.actors.push(a); return a; }
  shot(t0, t1, spec) { this.cam.shot(t0, t1, spec); return this; }
  /** obj hanya tampil di rentang [t0,t1]; bisa dipanggil berkali-kali untuk beberapa rentang */
  vis(obj, t0, t1) { (this.visWin.get(obj) || this.visWin.set(obj, []).get(obj)).push([t0, t1]); return obj; }
  /** hook animasi bebas: fn(t) dipanggil tiap frame (putar roda, gerakkan objek, dll.) */
  anim(fn) { this.anims.push(fn); return this; }
  /** caption kata-per-kata. words: [{w,t0,t1}] (lihat fromText / fromWhisper) */
  captions(words, style = {}) { this.words.push(...words); this.words.sort((a, b) => a.t0 - b.t0); Object.assign(this.capStyle, style); return this; }
  /** teks overlay (judul/hook di atas layar) */
  text(t0, t1, str, o = {}) { this.texts.push({ t0, t1, str, y: 0.13, size: 0.062, color: '#fff', bg: 'rgba(0,0,0,.55)', weight: 800, ...o }); return this; }
  fade(t0, t1, dir = 'out', color = '#000') { this.fades.push({ t0, t1, dir, color }); return this; }

  finish() {
    if (this.duration == null) {
      const last = Math.max(this.cam.end, ...this.words.map((w) => w.t1), 1);
      this.duration = Math.round((last + 0.4) * 100) / 100;
    }
    this.actors.forEach((a) => a.prepare(this.duration));
  }

  // ---------------------------------------------------------------- render
  renderAt(t) {
    t = clamp(t, 0, this.duration ?? t);
    for (const [obj, wins] of this.visWin) obj.visible = wins.some(([a, b]) => t >= a && t < b);
    this.actors.forEach((a) => a.update(t));
    this.live.forEach((l) => l.update(t));
    this.anims.forEach((f) => f(t));
    this.cam.update(t);
    this.renderer.render(this.scene, this.cam.camera);

    const { g, W, H } = this;
    g.clearRect(0, 0, W, H);
    g.drawImage(this.renderer.domElement, 0, 0, W, H);
    if (this.cfg.vignette > 0) {
      const gr = g.createRadialGradient(W / 2, H / 2, H * 0.28, W / 2, H / 2, H * 0.78);
      gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, `rgba(0,0,0,${this.cfg.vignette})`);
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
    }
    for (const x of this.texts) if (t >= x.t0 && t < x.t1) this._drawText(x);
    drawCaption(g, this.words, t, W, H, this.capStyle);
    for (const f of this.fades) {
      const u = clamp((t - f.t0) / Math.max(1e-6, f.t1 - f.t0));
      const a = f.dir === 'out' ? u : 1 - u;
      if (a > 0) { g.fillStyle = f.color; g.globalAlpha = a; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
    }
  }
  _drawText(x) {
    const { g, W, H } = this;
    const lines = x.str.split('\n'), fs = W * x.size, lh = fs * 1.25;
    g.save(); g.font = `${x.weight} ${fs}px Montserrat, "Arial Black", sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const mw = Math.max(...lines.map((l) => g.measureText(l).width)), padX = fs * 0.55, padY = fs * 0.35;
    const bw = mw + padX * 2, bh = lh * lines.length + padY * 2, bx = W / 2 - bw / 2, by = H * x.y - bh / 2;
    if (x.bg) { g.fillStyle = x.bg; g.beginPath(); g.roundRect(bx, by, bw, bh, fs * 0.4); g.fill(); }
    g.fillStyle = x.color;
    lines.forEach((l, i) => g.fillText(l, W / 2, by + padY + lh * (i + 0.5)));
    g.restore();
  }
  frameBase64(i, fmt = 'jpeg', q = 0.95) {
    this.renderAt(i / this.fps);
    return this.out.toDataURL(`image/${fmt}`, q).split(',')[1];
  }
}
