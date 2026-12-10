import { Video } from './video.js';

const qs = new URLSearchParams(location.search);
const storyUrl = qs.get('story') || './stories/demo.js';

function mountPreview(V) {
  document.body.insertAdjacentHTML('beforeend', `
    <div id="wrap"><div id="stage"></div>
      <div id="bar"><button id="pp">⏸</button>
        <input id="sl" type="range" min="0" max="${V.duration}" step="${1 / V.fps}" value="0">
        <span id="tm">0.00 / ${V.duration.toFixed(2)}s</span></div>
      <div id="hint">Spasi = play/pause · ← → = geser 1 frame · edit story lalu refresh (F5)</div></div>`);
  V.out.style.cssText = 'height:84vh;aspect-ratio:9/16;box-shadow:0 0 40px #000;background:#000';
  document.getElementById('stage').appendChild(V.out);
  const sl = document.getElementById('sl'), tm = document.getElementById('tm'), pp = document.getElementById('pp');
  let playing = true, t0 = performance.now(), t = 0;
  const show = () => { V.renderAt(t); sl.value = t; tm.textContent = `${t.toFixed(2)} / ${V.duration.toFixed(2)}s`; };
  const loop = (now) => {
    if (playing) { t = ((now - t0) / 1000) % V.duration; show(); }
    requestAnimationFrame(loop);
  };
  const toggle = () => { playing = !playing; pp.textContent = playing ? '⏸' : '▶'; t0 = performance.now() - t * 1000; };
  pp.onclick = toggle;
  sl.oninput = () => { playing = false; pp.textContent = '▶'; t = +sl.value; show(); };
  addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); toggle(); }
    if (e.code === 'ArrowRight') { playing = false; t = Math.min(V.duration, t + 1 / V.fps); show(); }
    if (e.code === 'ArrowLeft') { playing = false; t = Math.max(0, t - 1 / V.fps); show(); }
  });
  requestAnimationFrame(loop);
}

async function main() {
  const story = await import(new URL(storyUrl, location.href).href);
  const cfg = { ...(story.config || {}) };
  if (qs.get('scale')) cfg.scale = +qs.get('scale');
  if (qs.get('duration')) cfg.duration = +qs.get('duration');
  const V = new Video(cfg);
  await V.loadFonts();
  await story.build(V);
  V.finish();
  window.__video = { W: V.W, H: V.H, fps: V.fps, duration: V.duration, frameBase64: (i, f, q) => V.frameBase64(i, f, q), V };
  if (!qs.get('render')) mountPreview(V);
  window.__ready = true;
}

main().catch((e) => {
  window.__error = String(e.stack || e);
  const pre = document.createElement('pre');
  pre.style.cssText = 'color:#ff9a9a;padding:16px;white-space:pre-wrap;font:13px monospace';
  pre.textContent = window.__error; document.body.appendChild(pre);
});
