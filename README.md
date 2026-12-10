# stickvid — kit video stickman 3D dari kode

Video vertikal 9:16 gaya Shorts/Reels: karakter stickman bulat, kamera cut cepat, caption satu-kata-per-kata.
Dirender pakai **Three.js** di Chromium (headless), tiap frame diambil lalu disambung **ffmpeg** jadi `.mp4`.
Semua animasi = fungsi dari waktu `t`, jadi hasil render selalu sama persis.

## Setup (sekali saja)

Butuh: **Node 18+** dan **ffmpeg** (ada di PATH).

```bash
npm install
npx playwright install chromium
```

## Pakai

```bash
npm run preview                       # buka http://127.0.0.1:5173 — live preview, spasi = play/pause, ←/→ = per frame
node render.mjs stories/demo.js       # render → out/demo.mp4
node render.mjs stories/demo.js --still 4.2          # simpan 1 frame PNG di detik 4.2 (cek cepat)
node render.mjs stories/demo.js --scale 0.5          # draft cepat (360x640)
node render.mjs stories/demo.js --audio narasi.mp3   # tempel voice-over
node render.mjs stories/demo.js --audio narasi.mp3 --fit-audio   # durasi video = durasi audio
node render.mjs stories/demo.js --from 5 --to 9      # render potongan saja
```

Opsi lain: `--fps 60`, `--crf 14` (kualitas, makin kecil makin bagus), `--png` (frame lossless, lebih lambat),
`--out file.mp4`, `--software` (paksa render software kalau GPU rewel), `--headful` (lihat browsernya).
Kecepatan render sangat tergantung GPU. Tanpa GPU (software) kira-kira 3–4 fps di 360x640.

## Bikin video baru

Copy `stories/demo.js` → `stories/ceritaku.js`, ubah, lalu `node render.mjs stories/ceritaku.js`.
Kerangka minimal:

```js
import * as W from '../engine/world.js';
import { fromText } from '../engine/captions.js';

export const config = { width: 720, height: 1280, fps: 30,
  fonts: [{ family: 'Montserrat', url: 'fonts/Montserrat.ttf' }] };

export async function build(V) {
  V.sky('#5aa9f0', '#dff1ff');
  V.add(W.ground({ tex: W.asphaltTexture(), rep: 22 }));

  const a = V.actor('andi', { pos: [3, 0], shirt: 0x2e8b6e, hat: { type: 'cap', color: 0xc22 } });
  a.move(0.2, 2.5, [0, 0]).face(2.6, 'front').pose(2.6, 'wave').expr(2.6, 'happy');

  V.shot(0, 3, { pos: [0, 1.7, 6], look: a, fov: 50 });
  V.captions(fromText('Ini Andi. Dia baru datang.', { start: 0.3 }));
}
```

### Aturan penting
- **Waktu dalam detik.** Perintah per karakter ditulis **berurutan dari waktu kecil ke besar** (`move`, `face`, `pose`, `expr`).
- **Koordinat:** x = kanan, y = atas, z = ke arah kamera. Posisi karakter `[x, z]`. Karakter default menghadap +z (ke kamera utama).
- **Layar portrait itu sempit.** Dengan FOV 40 dari jarak 5 m, lebar yang kelihatan cuma ±1,1 m. Untuk shot lebar pakai FOV 50–55 dan jarak 6–7 m, dan tata adegan tetap kompak (lihat demo).
- Kamera tidak boleh nembus dinding. Pos parkir di demo terbuka di depan (+z) — intip dari sana.

### Karakter — `V.actor(nama, opsi)`
Opsi: `skin shirt stripe pants shoe scale y pos rot mustache glasses hat:{type,color,color2}`
(`type`: `cap` `beanie` `tophat` `helmet`). `y` dipakai kalau berdiri di atas sesuatu (lantai pos = 0.1).

| Perintah | Fungsi |
|---|---|
| `.move(t0, t1, [x,z], {ease})` | jalan/geser (animasi kaki otomatis, otomatis menghadap arah jalan) |
| `.face(t, target, blend)` | hadap ke `[x,z]` / actor lain / `'front'` / sudut radian |
| `.pose(t, nama, blend)` | `idle point pointL wave shrug panic cheer hips crossed hold holdR think lookDown lean sideEye` — atau objek `{armR_f, armR_o, lean, nod, tilt, turn, ...}` |
| `.expr(t, nama, blend)` | `neutral sus deadpan smirk happy laugh shock angry sad worried` — atau objek `{eye, wide, browA, browY, mouthOpen, curve, mouthW}` |
| `.speak(t0, t1)` | mulut komat-kamit |
| `.hop(t, tinggi, durasi)` | loncat kecil |
| `.hold(obj3d, 'R'/'L')` | pegang objek di tangan |
| `.between(t0, t1)` | karakter hanya muncul di rentang itu |

### Kamera — `V.shot(t0, t1, spec)`
Tiap shot = potongan baru di `t0`. `look` / `pos` boleh `[x,y,z]`, sebuah actor, atau `{actor, off:[x,y,z]}`.
- Diam + zoom pelan: `{ pos, look, fov, push: 0.08 }`
- Bergerak: `{ from:{pos,look,fov}, to:{pos,look,fov}, ease }`
- Ekstra: `shake: 0.006` (handheld), `roll: 2.5` (miring, derajat)

### Caption & teks
- `V.captions(words, style)` — `fromText('kalimat', {start, wps})` membagi waktu per kata dari panjang kata.
  Style: `{ y, size, stroke, fill, emphasis:['kata','penting'], emphasisFill, upper:true, pop }`.
- `V.text(t0, t1, 'judul\nbaris 2', {y, size, color, bg})` — teks hook di atas layar.
- `V.fade(t0, t1, 'in'|'out', warna)`.

### Dunia — `engine/world.js`
Primitif: `box cyl ball ground` · tekstur: `woodTexture asphaltTexture` ·
teks di objek: `sign('teks\nbaris2', w, h, opsi)` dan `liveText(V, w, h, t => 'teks', opsi)` (angka yang berubah, layar HP, argo SPBU) ·
prefab: `shopfront booth pump moto tree parkingLines`.
Hook bebas: `V.vis(obj, t0, t1)` (tampil hanya di rentang), `V.anim(t => { ... })` (gerakkan apa saja sebagai fungsi waktu).
Objek three.js lain tinggal `V.add(obj)`.

Contoh angka SPBU yang naik:
```js
const p = W.pump(V, { x: 1, z: -2, text: (t) => [`Rp ${Math.round(Math.min(t * 20000, 196943))}`, `LITER ${(Math.min(t * 2, 19.69)).toFixed(2).replace('.', ',')}`] });
V.add(p.group);
```

## Voice-over + caption otomatis

Kit ini **tidak membuat suara**. Buat narasi di tempat lain (rekam sendiri, ElevenLabs, edge-tts, dll.), lalu ambil timing per kata pakai Whisper:

```bash
pip install openai-whisper
whisper narasi.mp3 --language id --word_timestamps True --output_format json --output_dir .
```

Di story:
```js
import { fromWhisper } from '../engine/captions.js';
const data = await (await fetch(new URL('../narasi.json', import.meta.url))).json();
V.captions(fromWhisper(data));
```
Taruh `narasi.json` di root folder ini, lalu render dengan `--audio narasi.mp3 --fit-audio`.
Whisper kadang salah dengar; kalau ada kata yang keliru, edit langsung di JSON-nya.

## Batasan
- Tampilannya stylized-3D sederhana (lampu, bayangan, outline), bukan kualitas game engine. Aset 3D custom (GLTF) bisa dimuat sendiri lewat `GLTFLoader` dari paket `three`, lalu `V.add(...)`.
- Karakter belum bisa duduk atau punya siku; tangan berupa tongkat lurus.
- Tekstur kayu/aspal dibuat prosedural; mau foto/tekstur sendiri, pakai `THREE.TextureLoader`.

## Struktur
```
engine/   stickman.js  world.js  camera.js  captions.js  video.js  boot.js
stories/  demo.js            ← contoh, copy buat ceritamu
lib/      three.module.js    ← three.js r160 (MIT), sudah dibundel, tidak perlu internet
fonts/    Montserrat.ttf     ← font caption (SIL OFL)
render.mjs  server.mjs  index.html
```
