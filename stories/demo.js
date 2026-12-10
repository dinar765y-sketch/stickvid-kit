// ============================================================================
//  DEMO — skit pos parkir. Copy file ini jadi stories/ceritamu.js lalu ubah-ubah.
//  Semua waktu dalam DETIK. Urutkan perintah per-karakter dari waktu kecil ke besar.
// ============================================================================
import * as W from '../engine/world.js';
import { fromText } from '../engine/captions.js';

export const config = {
  width: 720, height: 1280, fps: 30,
  // duration: 14.4,   // kosongkan = otomatis (akhir kamera / caption + 0.4s)
  fonts: [{ family: 'Montserrat', url: 'fonts/Montserrat.ttf' }],
};

export async function build(V) {
  // ------------------------------------------------------------------ DUNIA
  V.sky('#5aa9f0', '#dff1ff'); V.fog(0xdff1ff, 22, 60);
  V.lights({ sun: [5, 9, 7], shadowSize: 11, target: [0, 0, -1] });

  V.add(W.ground({ size: 90, tex: W.asphaltTexture(), rep: 22 }));
  V.add(W.box(16, 0.12, 3.6, 0xcfcabd, [0, 0.06, -4.3]));                 // trotoar depan toko
  V.add(W.shopfront({ x: 0, z: -5.6, w: 12, name: 'TOKO HARIAN', sub: 'SEMBAKO - MINUMAN' }));
  V.add(W.booth(V, { x: -1.0, z: -1.5, signText: 'PARKIR\nRp2.000' }));
  V.add(W.parkingLines(5, { x: 2.7, z: -1.6, gap: 1.15, len: 2.4 }));
  V.add(W.moto({ x: 2.1, z: -2.0, rot: 0.05, color: 0xd23a2c }));
  V.add(W.moto({ x: 3.25, z: -2.0, rot: -0.04, color: 0x2b66c9, cargo: 0x1c9a55 }));
  V.add(W.tree({ x: 6.5, z: -3.2, s: 1.2 }));
  V.add(W.tree({ x: -6.8, z: -3.4, s: 1.0, leaf: 0x4aa655 }));

  // ------------------------------------------------------------------ KARAKTER
  const joko = V.actor('joko', {            // tukang parkir (berdiri di dalam pos, lantai pos y=0.1)
    pos: [-1.0, -2.0], y: 0.1, shirt: 0xff7a1a, stripe: 0xeeeeee,
    hat: { type: 'cap', color: 0x2f55c8, color2: 0xe9eefc },
  });
  const budi = V.actor('budi', { pos: [2.8, 0.2], shirt: 0x2e8b6e });

  // karcis (dipegang tangan kanan joko, hanya tampil 3.2–5.6 dtk)
  const karcis = W.sign('KARCIS\nNo. 0001', 0.34, 0.24, { bg: '#fff3b0', fg: '#b00', px: 256, border: '#333', thickness: 0.01 });
  karcis.rotation.set(1.45, 0, 0); karcis.position.set(0, -0.02, 0.12);   // rotasi menyeimbangkan sudut lengan → karcis menghadap kamera
  joko.hold(karcis, 'R'); V.vis(karcis, 3.2, 5.6);

  // ------------------------------------------------------------------ ADEGAN (aksi)
  // 0 – 2.9  Budi datang, Joko melambai
  budi.move(0.2, 2.5, [0.7, 0.2]).face(2.6, joko).expr(2.6, 'smirk');
  joko.face(0, 'front').pose(0.4, 'wave').expr(0.4, 'happy').pose(1.9, 'idle').expr(2.3, 'neutral');

  // 2.9 – 5.6  Joko serahkan karcis, ekspresi datar
  joko.pose(2.9, 'holdR').expr(2.9, 'deadpan');
  budi.pose(3.0, 'idle').expr(3.0, 'neutral');

  // 5.6 – 8.4  Budi angkat bahu
  budi.pose(6.0, 'shrug').expr(5.9, 'worried').hop(6.0, 0.12);
  joko.pose(5.6, 'idle');

  // 8.4 – 11  Joko curiga
  joko.pose(8.5, 'crossed').expr(8.5, 'sus');
  budi.pose(8.8, 'idle').expr(8.8, 'smirk');

  // 11 – 14.4  Budi pergi, Joko kaget & menunjuk
  budi.move(11.0, 13.8, [2.4, -3.3]);
  joko.face(11.2, budi).pose(11.4, 'point').expr(11.4, 'shock');

  // ------------------------------------------------------------------ KAMERA
  V.shot(0.0, 2.9, { from: { pos: [1.4, 1.9, 7.2], look: [-0.1, 1.2, -1.2], fov: 52 }, to: { pos: [0.6, 1.8, 6.4] } });
  V.shot(2.9, 5.6, { pos: [-1.55, 1.6, 1.0], look: { actor: joko, off: [0.05, -0.2, 0] }, fov: 36, push: 0.1, shake: 0.006 });
  V.shot(5.6, 8.4, { pos: [2.4, 1.55, 3.0], look: { actor: budi, off: [0, -0.2, 0] }, fov: 36, push: 0.1 });
  V.shot(8.4, 11.0, { pos: [-1.6, 1.6, 0.7], look: { actor: joko, off: [0, -0.1, 0] }, fov: 31, roll: 2.5, push: 0.1, shake: 0.006 });
  V.shot(11.0, 14.4, { from: { pos: [0.8, 1.7, 7.4], look: [-0.3, 1.2, -1.8], fov: 54 }, to: { pos: [1.8, 1.8, 6.6], look: [0.3, 1.2, -2.0] } });

  // ------------------------------------------------------------------ CAPTION (narasi, tanpa suara)
  // Ganti dengan fromWhisper(json) kalau punya voice-over — lihat README.
  V.captions([
    ...fromText('Setiap pagi, Budi selalu bayar parkir.', { start: 0.3, wps: 3.0 }),
    ...fromText('Dua ribu rupiah. Tiap hari.', { start: 3.0, wps: 2.6 }),
    ...fromText('Padahal dia nggak pernah bawa motor.', { start: 5.7, wps: 2.8 }),
    ...fromText('Pak Joko mulai curiga...', { start: 8.6, wps: 2.4 }),
    ...fromText('Dan ternyata alasannya...', { start: 11.3, wps: 2.4 }),
  ], { emphasis: ['dua', 'ribu', 'nggak', 'curiga', 'ternyata'] });

  V.text(0.0, 2.8, 'Kenapa orang ini\nbayar parkir tiap hari?');
  V.fade(13.6, 14.4, 'out');
}
