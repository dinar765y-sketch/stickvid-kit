// Caption satu-kata-per-kata (gaya Shorts/Reels): putih tebal + outline hitam, pop kecil tiap kata baru.
const clean = (w) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/** Bagi durasi ke tiap kata dari teks. wps = kata per detik (≈2.6–3.2 untuk narasi cepat). */
export function fromText(text, { start = 0, wps = 2.8 } = {}) {
  const toks = text.trim().split(/\s+/).filter(Boolean);
  const weight = (w) => 2 + clean(w).length;
  const avg = toks.reduce((s, w) => s + weight(w), 0) / Math.max(1, toks.length);
  let t = start; const out = [];
  for (const w of toks) {
    const d = weight(w) / avg / wps;
    out.push({ w, t0: t, t1: t + d });
    t += d;
    if (/[.!?…]$/.test(w)) t += 0.28; else if (/[,;:]$/.test(w)) t += 0.12;
  }
  return out;
}

/** Terima hasil Whisper (word_timestamps) atau array [{word|text|w, start|t0, end|t1}]. */
export function fromWhisper(data, { offset = 0 } = {}) {
  let arr = [];
  if (Array.isArray(data)) arr = data;
  else if (data.words) arr = data.words;
  else if (data.segments) arr = data.segments.flatMap((s) => s.words || []);
  else throw new Error('format JSON kata-berwaktu tidak dikenali');
  return arr.map((x) => ({
    w: String(x.word ?? x.text ?? x.w).trim(),
    t0: (x.start ?? x.t0) + offset,
    t1: (x.end ?? x.t1) + offset,
  })).filter((x) => x.w);
}

export const CAPTION_DEFAULT = {
  family: 'Montserrat, "Arial Black", Impact, sans-serif', weight: 900,
  size: 0.118,       // × lebar video
  stroke: 0.024,     // × lebar video
  y: 0.74,           // posisi vertikal (0 atas – 1 bawah)
  maxWidth: 0.92,
  fill: '#ffffff', emphasisFill: '#ffe23a', emphasis: [],
  pop: 0.16, upper: false, hold: 0.25,
};

export function currentWord(words, t, hold = 0.25) {
  let cur = null;
  for (const w of words) { if (w.t0 <= t) cur = w; else break; }
  if (!cur) return null;
  const nxt = words[words.indexOf(cur) + 1];
  const until = nxt ? Math.min(nxt.t0, cur.t1 + hold) : cur.t1 + hold;
  return t < until ? cur : null;
}

export function drawCaption(g, words, t, W, H, st) {
  const w = currentWord(words, t, st.hold);
  if (!w) return;
  const age = t - w.t0;
  const pop = 1 + st.pop * Math.max(0, 1 - age / 0.1);
  let text = st.upper ? w.w.toUpperCase() : w.w;
  const size = W * st.size;
  g.save();
  g.translate(W / 2, H * st.y); g.scale(pop, pop);
  g.font = `${st.weight} ${size}px ${st.family}`;
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.miterLimit = 2;
  const mw = g.measureText(text).width;
  const fit = Math.min(1, (W * st.maxWidth) / Math.max(1, mw));
  g.scale(fit, fit);
  g.lineWidth = W * st.stroke; g.strokeStyle = '#000';
  g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = W * 0.012; g.shadowOffsetY = W * 0.006;
  g.strokeText(text, 0, 0);
  g.shadowColor = 'transparent';
  g.fillStyle = st.emphasis.includes(clean(w.w)) ? st.emphasisFill : st.fill;
  g.fillText(text, 0, 0);
  g.restore();
}
