// Grań sceny z prawdziwego profilu trasy — czysta logika, bez Reacta i rysowania.
import { isSelected } from "../lib/routes";

const SAMPLES = 480;
const HYSTERESIS_M = 5;        // jak w backend/gpx.py
export const BURST_AT = 0.75;  // przewinięcie, przy którym kropka jest na szczycie
export const PULL_AT  = 0.85;  // od tego miejsca kamera odjeżdża, światło biegnie do mety

export const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export function smooth(a, b, v) {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
}

// Powtarzalny generator liczb: scena wygląda tak samo przy każdym wejściu
export function makeRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Wybrana trasa z największym podejściem; gdy żadnej nie wybrano — propozycja z największym podejściem
export function pickSceneRoute(routes) {
  const chosen = routes.filter(isSelected);
  const pool = chosen.length ? chosen : routes;
  return pool.reduce((best, r) => (!best || (r.ascent_m ?? -1) > (best.ascent_m ?? -1) ? r : best), null);
}

const FALLBACK = [[0, 0.04], [0.1, 0.16], [0.2, 0.42], [0.27, 0.36], [0.42, 0.74], [0.5, 0.66], [0.66, 1], [0.76, 0.62], [0.84, 0.54], [1, 0.08]];

function resample(points) {
  const out = new Float32Array(SAMPLES);
  const total = points[points.length - 1][0];
  let j = 0;
  for (let i = 0; i < SAMPLES; i++) {
    const d = (i / (SAMPLES - 1)) * total;
    while (j < points.length - 2 && points[j + 1][0] < d) j++;
    const [d0, e0] = points[j], [d1, e1] = points[j + 1];
    out[i] = d1 > d0 ? lerp(e0, e1, clamp01((d - d0) / (d1 - d0))) : e0;
  }
  return out;
}

const at = (arr, x) => {
  const f = clamp01(x) * (arr.length - 1), i = Math.min(arr.length - 2, Math.floor(f));
  return lerp(arr[i], arr[i + 1], f - i);
};

// stats = null: grań zastępcza, liczników nie pokazujemy (nie ma prawdziwych liczb)
export function buildRidge(route, track) {
  const profile = track?.profile ?? [];
  const total = profile.length > 1 ? profile[profile.length - 1][0] : 0;
  const hasEle = total > 0 && profile.every(p => p[1] != null);
  const ele = resample(hasEle ? profile : FALLBACK);

  let min = Infinity, max = -Infinity, top = 0;
  ele.forEach((e, i) => {
    if (e < min) min = e;
    if (e > max) { max = e; top = i; }
  });
  // Płaskie trasy też dostają wyraźną grań: wysokość zawsze skalowana do 0–1
  const heights = ele.map(e => (max > min ? (e - min) / (max - min) : 0));

  let stats = null;
  if (total > 0 && route) {
    stats = { distance: route.distance_m ?? total, climbed: null, highest: null };
    if (hasEle) {
      const climbed = new Float32Array(SAMPLES), highest = new Float32Array(SAMPLES);
      let ref = ele[0], sum = 0, peak = ele[0];
      for (let i = 0; i < SAMPLES; i++) {
        const diff = ele[i] - ref;
        if (diff >= HYSTERESIS_M) { sum += diff; ref = ele[i]; }
        else if (diff <= -HYSTERESIS_M) ref = ele[i];
        climbed[i] = sum;
        peak = Math.max(peak, ele[i]);
        highest[i] = peak;
      }
      // Na mecie dokładnie te same liczby co w szczegółach trasy
      const scale = sum > 0 ? (route.ascent_m ?? sum) / sum : 0;
      const shift = (route.max_ele_m ?? peak) - peak;
      stats.climbed = climbed.map(v => v * scale);
      stats.highest = highest.map(v => v + shift);
    }
  }

  const summit = top / (SAMPLES - 1);
  // Szczyt tuż przy starcie (trasa w dół): rozbłysk dopiero na mecie
  const burstX = summit < 0.08 ? 1 : summit;
  return {
    heights, burstX, stats,
    heightAt: x => at(heights, x),
    counters: x => stats && {
      distance: stats.distance * clamp01(x),
      climbed: stats.climbed && at(stats.climbed, x),
      highest: stats.highest && at(stats.highest, x),
    },
  };
}

// Przewinięcie 0–1 → położenie kropki i siła poszczególnych faz
export function timeline(p, ridge) {
  const climb = clamp01(p / BURST_AT);
  const eased = climb * climb * (3 - 2 * climb) * 0.35 + climb * 0.65;
  const run = smooth(PULL_AT, 0.985, p);
  return {
    x: p <= PULL_AT ? eased * ridge.burstX : lerp(ridge.burstX, 1, run),
    zoomIn: smooth(0.0, 0.2, p),
    burst: clamp01((p - BURST_AT) / (1 - BURST_AT)),
    flash: p < BURST_AT ? smooth(BURST_AT - 0.012, BURST_AT, p) : 1 - smooth(BURST_AT, BURST_AT + 0.075, p),
    pull: smooth(PULL_AT - 0.03, 0.99, p),
  };
}
