#!/usr/bin/env node
// Render story → mp4. Contoh:
//   node render.mjs stories/demo.js                       → out/demo.mp4
//   node render.mjs stories/demo.js --audio narasi.mp3    → ditempel audio
//   node render.mjs stories/demo.js --still 3.5           → simpan 1 frame PNG (cek cepat)
//   node render.mjs stories/demo.js --scale 0.5           → draft cepat (360x640)
import { chromium } from 'playwright';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { startServer } from './server.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const opt = { story: 'stories/demo.js', out: null, audio: null, scale: 1, fps: null, from: 0, to: null, duration: null,
  still: null, png: false, quality: 0.95, crf: 17, fitAudio: false, software: false, headful: false };
for (let i = 0; i < argv.length; i++) {
  const a = argv[i], nxt = () => argv[++i];
  if (!a.startsWith('--')) opt.story = a;
  else if (a === '--out') opt.out = nxt();
  else if (a === '--audio') opt.audio = nxt();
  else if (a === '--scale') opt.scale = +nxt();
  else if (a === '--fps') opt.fps = +nxt();
  else if (a === '--from') opt.from = +nxt();
  else if (a === '--to') opt.to = +nxt();
  else if (a === '--duration') opt.duration = +nxt();
  else if (a === '--still') opt.still = +nxt();
  else if (a === '--crf') opt.crf = +nxt();
  else if (a === '--quality') opt.quality = +nxt();
  else if (a === '--png') opt.png = true;
  else if (a === '--fit-audio') opt.fitAudio = true;
  else if (a === '--software') opt.software = true;
  else if (a === '--headful') opt.headful = true;
  else { console.error('opsi tidak dikenal:', a); process.exit(1); }
}

const ffmpeg = process.env.FFMPEG || 'ffmpeg';
if (!opt.still && spawnSync(ffmpeg, ['-version']).status !== 0) {
  console.error('ffmpeg tidak ditemukan. Install ffmpeg dulu (atau set env FFMPEG=/path/ke/ffmpeg).'); process.exit(1);
}
if (opt.audio && opt.fitAudio) {
  const r = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', opt.audio]);
  const d = parseFloat(String(r.stdout)); if (d > 0) opt.duration = Math.round((d + 0.3) * 100) / 100;
}

const name = path.basename(opt.story, '.js');
const outFile = opt.out || (opt.still != null ? `out/${name}_still.png` : `out/${name}.mp4`);
fs.mkdirSync(path.dirname(path.resolve(outFile)), { recursive: true });

const { server, port } = await startServer(root);
const browser = await chromium.launch({
  headless: !opt.headful,
  args: ['--ignore-gpu-blocklist', '--enable-webgl', '--enable-unsafe-swiftshader', ...(opt.software ? ['--use-angle=swiftshader'] : [])],
});
const page = await browser.newPage({ viewport: { width: 800, height: 1400 } });
page.on('console', (m) => { const x = m.text(); if (m.type() === 'error' || (m.type() === 'warning' && !/GPU stall|GL Driver/.test(x))) console.log('[browser]', x); });
page.on('pageerror', (e) => console.log('[browser error]', e.message));

const q = new URLSearchParams({ story: './' + opt.story.replace(/^\.\//, ''), render: '1', scale: String(opt.scale) });
if (opt.duration) q.set('duration', String(opt.duration));
await page.goto(`http://127.0.0.1:${port}/index.html?${q}`);
await page.waitForFunction(() => window.__ready || window.__error, null, { timeout: 60000 });
const err = await page.evaluate(() => window.__error);
if (err) { console.error('\nError di story:\n' + err); await browser.close(); server.close(); process.exit(1); }

const meta = await page.evaluate(() => ({ W: __video.W, H: __video.H, fps: __video.fps, duration: __video.duration }));
const fps = opt.fps || meta.fps;

async function grab(i, fmt, qual) {
  return Buffer.from(await page.evaluate(([i, f, q]) => __video.frameBase64(i, f, q), [i, fmt, qual]), 'base64');
}

if (opt.still != null) {
  fs.writeFileSync(outFile, await grab(Math.round(opt.still * meta.fps), 'png', 1));
  console.log('frame disimpan →', outFile);
} else {
  const t1 = Math.min(opt.to ?? meta.duration, meta.duration);
  const n0 = Math.round(opt.from * fps), n1 = Math.round(t1 * fps);
  const fmt = opt.png ? 'png' : 'jpeg';
  const args = ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', opt.png ? 'png' : 'mjpeg', '-i', '-'];
  if (opt.audio) args.push('-ss', String(opt.from), '-i', opt.audio);
  args.push('-c:v', 'libx264', '-preset', 'medium', '-crf', String(opt.crf), '-pix_fmt', 'yuv420p', '-r', String(fps));
  if (opt.audio) args.push('-c:a', 'aac', '-b:a', '192k', '-shortest');
  args.push('-movflags', '+faststart', outFile);
  const ff = spawn(ffmpeg, args, { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise((res) => ff.on('close', res));
  console.log(`Render ${meta.W}x${meta.H} @${fps}fps, ${(t1 - opt.from).toFixed(2)}s (${n1 - n0} frame) → ${outFile}`);
  const t0 = Date.now();
  for (let i = n0; i < n1; i++) {
    const buf = await grab(i, fmt, opt.quality);
    if (!ff.stdin.write(buf)) await once(ff.stdin, 'drain');
    if ((i - n0) % 15 === 0 || i === n1 - 1) {
      const k = i - n0 + 1, el = (Date.now() - t0) / 1000;
      process.stdout.write(`\r  ${k}/${n1 - n0}  (${(k / el).toFixed(1)} fps, sisa ~${(((n1 - n0 - k) / (k / el)) | 0)}s)   `);
    }
  }
  ff.stdin.end(); await done; console.log('\nSelesai →', outFile);
}
await browser.close(); server.close();
