// Utilitas kecil: matematika, easing, interpolasi.
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, u) => a + (b - a) * u;
export const smooth = (u) => u * u * (3 - 2 * u);

export const EASE = {
  linear: (u) => u,
  smooth,
  in: (u) => u * u,
  out: (u) => 1 - (1 - u) * (1 - u),
  inout: smooth,
  // sedikit "overshoot" — enak buat gerakan lucu/kartun
  back: (u) => {
    const c = 1.70158;
    return 1 + (c + 1) * Math.pow(u - 1, 3) + c * Math.pow(u - 1, 2);
  },
};

export function lerpObj(a, b, u) {
  const o = {};
  for (const k in b) o[k] = lerp(a[k] ?? b[k], b[k], u);
  return o;
}

// RNG deterministik (supaya tekstur prosedural selalu sama tiap render)
export function rng(seed = 1) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
