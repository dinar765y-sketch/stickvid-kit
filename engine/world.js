// Helper dunia: tekstur prosedural (kayu, aspal), primitif, papan tulisan, teks "hidup", dan prefab.
import * as THREE from '../lib/three.module.js';
import { rng } from './util.js';

export const std = (color, rough = 0.8, extra = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, ...extra });

export function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const tx = new THREE.CanvasTexture(c);
  tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8;
  return tx;
}
const repeat = (tx, x, y) => { tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.repeat.set(x, y); return tx; };

// ------------------------------------------------------------ tekstur
export function woodTexture(base = [190, 120, 60], planks = 6, seed = 7) {
  return canvasTex(512, 512, (g, w, h) => {
    const r = rng(seed);
    for (let i = 0; i < planks; i++) {
      const x0 = (i * w) / planks, k = 0.82 + r() * 0.32;
      g.fillStyle = `rgb(${(base[0] * k) | 0},${(base[1] * k) | 0},${(base[2] * k) | 0})`;
      g.fillRect(x0, 0, w / planks, h);
      for (let j = 0; j < 45; j++) {
        g.strokeStyle = `rgba(70,35,10,${0.05 + r() * 0.13})`; g.lineWidth = 1 + r() * 2;
        const x = x0 + r() * (w / planks);
        g.beginPath(); g.moveTo(x, 0);
        g.bezierCurveTo(x + r() * 8 - 4, h * 0.3, x + r() * 8 - 4, h * 0.6, x + r() * 8 - 4, h); g.stroke();
      }
      g.fillStyle = 'rgba(35,15,2,.6)'; g.fillRect(x0, 0, 3, h);
    }
  });
}
export function asphaltTexture(seed = 3) {
  return canvasTex(512, 512, (g, w, h) => {
    const r = rng(seed);
    g.fillStyle = '#4a4d55'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) {
      const v = 50 + r() * 60 | 0; g.fillStyle = `rgba(${v},${v},${v + 6},${0.25 + r() * 0.4})`;
      g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2);
    }
    g.strokeStyle = 'rgba(15,15,18,.7)'; g.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      let x = r() * w, y = r() * h; g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 6; k++) { x += r() * 60 - 20; y += r() * 60 - 20; g.lineTo(x, y); }
      g.stroke();
    }
  });
}
export function skyTexture(top = '#6fb7ff', bottom = '#eaf7ff') {
  return canvasTex(8, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, top); gr.addColorStop(1, bottom);
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
}

// ------------------------------------------------------------ primitif
const shadowed = (m) => { m.castShadow = true; m.receiveShadow = true; return m; };
export function box(w, h, d, color, pos = [0, 0, 0], { rough = 0.8, rot = [0, 0, 0] } = {}) {
  const m = shadowed(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), color?.isMaterial ? color : std(color, rough)));
  m.position.set(...pos); m.rotation.set(...rot); return m;
}
export function cyl(r, h, color, pos = [0, 0, 0], { rough = 0.8, rot = [0, 0, 0], seg = 20 } = {}) {
  const m = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), color?.isMaterial ? color : std(color, rough)));
  m.position.set(...pos); m.rotation.set(...rot); return m;
}
export function ball(r, color, pos = [0, 0, 0], { rough = 0.8, scale = [1, 1, 1] } = {}) {
  const m = shadowed(new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), color?.isMaterial ? color : std(color, rough)));
  m.position.set(...pos); m.scale.set(...scale); return m;
}
export function ground({ size = 80, tex = null, color = 0x888888, rep = 20, y = 0 } = {}) {
  const mat = tex ? std(0xffffff, 0.95, { map: repeat(tex, rep, rep) }) : std(color, 0.95);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
  m.rotation.x = -Math.PI / 2; m.position.y = y; m.receiveShadow = true; return m;
}

// ------------------------------------------------------------ teks di objek 3D
function drawLines(g, w, h, lines, { fg, font, align, pad }) {
  g.fillStyle = fg; g.textBaseline = 'middle'; g.textAlign = align;
  const n = lines.length, lh = h / n;
  lines.forEach((ln, i) => {
    g.font = font.replace('{h}', Math.floor(lh * 0.62));
    const x = align === 'center' ? w / 2 : align === 'right' ? w - pad : pad;
    g.fillText(ln, x, lh * (i + 0.52));
  });
}
/** papan tulisan statis. text boleh pakai \n untuk baris baru. */
export function sign(text, w, h, { bg = '#ffe600', fg = '#d40000', border = '#111', frame = 0x222222, font = '900 {h}px Montserrat, Arial Black, sans-serif', px = 512, thickness = 0.05 } = {}) {
  const g = new THREE.Group();
  const cw = px, ch = Math.round((px * h) / w);
  const tx = canvasTex(cw, ch, (c) => {
    c.fillStyle = bg; c.fillRect(0, 0, cw, ch);
    if (border) { c.strokeStyle = border; c.lineWidth = Math.max(4, ch * 0.04); c.strokeRect(0, 0, cw, ch); }
    drawLines(c, cw, ch, String(text).split('\n'), { fg, font, align: 'center', pad: 0 });
  });
  g.add(box(w + 0.04, h + 0.04, thickness, frame));
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tx, toneMapped: false }));
  face.position.z = thickness / 2 + 0.002; g.add(face);
  return g;
}
/** teks yang berubah terhadap waktu (angka SPBU, layar HP, dsb). fn(t) → string | string[] */
export function liveText(V, w, h, fn, { bg = '#0b1d4a', fg = '#ffe94a', font = '800 {h}px Montserrat, monospace', align = 'right', px = 512, pad = 24 } = {}) {
  const cw = px, ch = Math.round((px * h) / w);
  const cvs = document.createElement('canvas'); cvs.width = cw; cvs.height = ch;
  const g = cvs.getContext('2d');
  const tx = new THREE.CanvasTexture(cvs); tx.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tx, toneMapped: false }));
  const obj = {
    last: null,
    update(t) {
      const s = fn(t); const lines = Array.isArray(s) ? s : [s]; const key = lines.join('\u0001');
      if (key === this.last) return; this.last = key;
      g.fillStyle = bg; g.fillRect(0, 0, cw, ch);
      drawLines(g, cw, ch, lines, { fg, font, align, pad }); tx.needsUpdate = true;
    },
  };
  V.live.push(obj); obj.update(0);
  return mesh;
}

// ------------------------------------------------------------ prefab
/** warung/ruko: dinding, plang merah dengan nama, jendela, pintu. Muka depan menghadap +z. */
export function shopfront({ x = 0, z = -5, w = 10, h = 3.6, name = 'TOKO HARIAN', sub = 'SEMBAKO - MINUMAN', wall = 0xf1eee6, band = 0xd3202a } = {}) {
  const g = new THREE.Group(); g.position.set(x, 0, z);
  g.add(box(w, h, 3.2, wall, [0, h / 2, -1.6]));
  g.add(box(w + 0.3, 0.55, 3.4, band, [0, h - 0.1, -1.6]));
  const nm = sign(`${name}\n${sub}`, Math.min(5.2, w * 0.55), 0.8, { bg: '#d3202a', fg: '#fff', border: null, frame: 0xd3202a, font: '900 {h}px Montserrat, Arial Black, sans-serif' });
  nm.position.set(-w * 0.18, h - 0.1, 0.12); g.add(nm);
  const win = std(0x1d2c52, 0.2, { emissive: 0x0a1230 });
  for (const wx of [-w * 0.34, w * 0.2]) {
    g.add(box(2.3, 1.5, 0.08, 0xffffff, [wx, 1.45, 0.04]));
    g.add(box(2.1, 1.3, 0.1, win, [wx, 1.45, 0.06]));
  }
  g.add(box(1.4, 2.3, 0.08, 0xffffff, [w * 0.4, 1.15, 0.04]));
  g.add(box(1.2, 2.1, 0.1, win, [w * 0.4, 1.1, 0.06]));
  return g;
}

/** pos parkir / pos jaga dari kayu. Muka depan menghadap +z. Lantai di y=0.1 (pakai actor.y = 0.1). */
export function booth(V, { x = 0, z = 0, signText = 'PARKIR\nRp2.000', roof = 0x7a3b1c } = {}) {
  const g = new THREE.Group(); g.position.set(x, 0, z);
  const wood = std(0xffffff, 0.85, { map: repeat(woodTexture(), 1.2, 1.6) });
  const wood2 = std(0xffffff, 0.85, { map: repeat(woodTexture([160, 98, 48], 8, 11), 1, 1) });
  g.add(box(1.8, 0.1, 1.5, wood2, [0, 0.05, 0]));
  g.add(box(1.7, 2.2, 0.08, wood, [0, 1.2, -0.7]));
  g.add(box(0.08, 2.2, 1.45, wood, [-0.85, 1.2, 0]));
  g.add(box(0.08, 2.2, 1.45, wood, [0.85, 1.2, 0]));
  g.add(box(2.1, 0.12, 1.9, roof, [0, 2.36, 0.05]));
  g.add(box(1.7, 0.06, 0.55, wood2, [0, 1.05, 0.5]));        // meja
  g.add(box(1.7, 0.95, 0.06, wood, [0, 0.55, 0.76]));        // papan depan meja
  const s = sign(signText, 1.7, 0.55, { bg: '#ffe600', fg: '#d40000', border: '#111' });
  s.position.set(0, 2.78, 0.95); g.add(s);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), new THREE.MeshBasicMaterial({ color: 0xfff1b0 }));
  bulb.position.set(0, 2.1, 0.2); g.add(bulb);
  const pl = new THREE.PointLight(0xffd9a0, 5, 4.5, 2); pl.position.set(0, 2.0, 0.2); g.add(pl);
  return g;
}

/** pompa SPBU. return {group, display} — display adalah liveText (isi lewat fn(t)). */
export function pump(V, { x = 0, z = 0, text = () => ['Rp 0', 'LITER 0,00'] } = {}) {
  const g = new THREE.Group(); g.position.set(x, 0, z);
  g.add(box(1.2, 0.12, 0.9, 0xd9d4c4, [0, 0.06, 0]));
  g.add(box(0.74, 1.5, 0.46, 0xf4f1e6, [0, 0.87, 0]));
  g.add(box(0.84, 0.4, 0.52, 0xf2c200, [0, 1.82, 0]));
  g.add(box(0.7, 0.34, 0.04, 0x16224a, [0, 1.42, 0.235]));
  const disp = liveText(V, 0.6, 0.3, text, { px: 512, align: 'right', font: '800 {h}px Montserrat, monospace' });
  disp.position.set(0, 1.42, 0.262); g.add(disp);
  g.add(box(0.2, 0.4, 0.1, 0x222222, [0.45, 1.0, 0.1]));
  g.add(cyl(0.025, 1.2, 0x111111, [0.5, 0.6, 0.18], { rot: [0, 0, 0.1] }));
  return { group: g, display: disp };
}

/** motor sederhana. Menghadap +z. box = boks ojol opsional. */
export function moto({ x = 0, z = 0, rot = 0, color = 0xd23a2c, cargo = null } = {}) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rot;
  const tyre = std(0x151515, 0.9), metal = std(0x9a9a9a, 0.4);
  for (const wz of [0.62, -0.62]) {
    g.add(cyl(0.3, 0.12, tyre, [0, 0.3, wz], { rot: [0, 0, Math.PI / 2], seg: 24 }));
    g.add(cyl(0.12, 0.14, metal, [0, 0.3, wz], { rot: [0, 0, Math.PI / 2] }));
  }
  g.add(box(0.26, 0.42, 1.0, color, [0, 0.55, 0.0], { rough: 0.45 }));
  g.add(box(0.3, 0.11, 0.55, 0x1c1c1c, [0, 0.82, -0.18]));
  g.add(box(0.22, 0.32, 0.3, color, [0, 0.62, 0.52], { rough: 0.45 }));
  g.add(cyl(0.02, 0.5, 0x222222, [0, 0.62, 0.66], { rot: [0.25, 0, 0] }));
  g.add(cyl(0.02, 0.62, 0x222222, [0, 1.0, 0.62], { rot: [0, 0, Math.PI / 2] }));
  g.add(ball(0.07, 0xfff4c2, [0, 0.9, 0.72]));
  if (cargo != null) g.add(box(0.5, 0.45, 0.45, cargo, [0, 1.05, -0.5]));
  return g;
}

export function tree({ x = 0, z = 0, s = 1, leaf = 0x3f9a4a } = {}) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s);
  g.add(cyl(0.14, 1.6, 0x6a4326, [0, 0.8, 0]));
  g.add(ball(0.9, leaf, [0, 2.1, 0])); g.add(ball(0.65, leaf, [0.5, 1.8, 0.2])); g.add(ball(0.6, leaf, [-0.5, 2.0, -0.1]));
  return g;
}

/** garis parkir putih di aspal. */
export function parkingLines(n = 6, { x = 0, z = 0, gap = 1.1, len = 2.2 } = {}) {
  const g = new THREE.Group(); g.position.set(x, 0.006, z);
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.1, len), new THREE.MeshBasicMaterial({ color: 0xeeeeee, toneMapped: false }));
    m.rotation.x = -Math.PI / 2; m.position.x = (i - (n - 1) / 2) * gap; g.add(m);
  }
  return g;
}
