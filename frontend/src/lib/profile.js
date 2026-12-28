// Profil wysokości do rysowania: wygładzanie, skala osi, nachylenie — bez Reacta.
// To sama prezentacja: odczyt i szczyt biorą wartości z oryginalnych danych.
// Profil: [[dystans_m, wysokość_m, …], …], dystans rośnie.
import { GRADE_BANDS, nearestIndex } from "./routes";

const POINT_PX    = 2.5;    // jeden punkt linii na tyle pikseli
const WINDOW_PX   = 6;      // okno średniej: najmniejsze, przy którym schodki co 10 m nie robią „płotu”
const PEAK_GAP_PX = 8;      // o tyle najwyżej linia może przejść pod prawdziwym szczytem
const PEAK_GROW   = 2.5;    // jak szybko okno rośnie z odległością od szczytu (metry okna na metr)
const MIN_SPAN_M  = 150;    // oś Y: płaska trasa ma wyglądać na płaską

// Średnia wysokości na odcinku [a, b] (ważona dystansem), z sum narastających
function averager(profile) {
  const last = profile.length - 1;
  const area = [0];
  for (let i = 1; i <= last; i++) {
    area.push(area[i - 1] + (profile[i][0] - profile[i - 1][0]) * (profile[i][1] + profile[i - 1][1]) / 2);
  }
  function at(d) {
    let lo = 0, hi = last;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (profile[mid][0] <= d) lo = mid; else hi = mid;
    }
    const [d0, e0] = profile[lo], [d1, e1] = profile[hi];
    const e = d1 > d0 ? e0 + ((e1 - e0) * (d - d0)) / (d1 - d0) : e0;
    return { e, area: area[lo] + ((d - d0) * (e0 + e)) / 2 };
  }
  return (a, b) => (b - a < 1e-6 ? at(a).e : (at(b).area - at(a).area) / (b - a));
}

// Najwyższy punkt; na płaskim wierzchołku — jego środek, a nie brzeg
export function summitIndex(profile) {
  let top = 0;
  profile.forEach((p, i) => { if (p[1] > profile[top][1]) top = i; });
  let end = top;
  while (end + 1 < profile.length && profile[top][1] - profile[end + 1][1] < 0.5) end++;
  return nearestIndex(profile, (profile[top][0] + profile[end][0]) / 2);
}

// Linia do narysowania. metersPerPx — skala pozioma, pxPerMeter — pionowa,
// maxEle — prawdziwy szczyt (statystyka trasy; profil z API bywa od niego trochę niższy).
// Wokół szczytu okno się zwęża, aż linia dojdzie do niego na peakGapPx. Okno rośnie z odległością
// od szczytu płynnie, więc linia pokazuje tam prawdziwy kształt, a nie dostawioną szpilkę.
// Zwraca { points: [[dystans, wysokość], …], top: indeks szczytu w points }.
export function smoothProfile(profile, { metersPerPx, pxPerMeter, maxEle, windowPx = WINDOW_PX, peakGapPx = PEAK_GAP_PX }) {
  const start = profile[0][0], end = profile[profile.length - 1][0];
  const mean = averager(profile);
  // Przy końcach okno zwęża się symetrycznie — start i meta zostają na swojej wysokości
  const smoothed = (d, window) => {
    const half = Math.max(0, Math.min(window / 2, d - start, end - d));
    return mean(d - half, d + half);
  };

  const summit = profile[summitIndex(profile)];
  const wide = windowPx * metersPerPx;
  const goal = Math.min(summit[1], (maxEle ?? summit[1]) - peakGapPx / pxPerMeter);
  let narrow = wide;
  while (narrow > metersPerPx / 4 && smoothed(summit[0], narrow) < goal) narrow *= 0.85;

  const count = Math.max(2, Math.min(profile.length, Math.round((end - start) / metersPerPx / POINT_PX) + 1));
  const distances = Array.from({ length: count }, (_, i) => start + ((end - start) * i) / (count - 1));
  // Przy zwężonym oknie punkty wokół szczytu są gęstsze (co 1 px) — widać jego zbocza, a nie samą igłę
  if (narrow < wide) {
    for (let px = 1; px <= windowPx; px++) {
      for (const d of [summit[0] - px * metersPerPx, summit[0] + px * metersPerPx]) {
        if (d > start && d < end) distances.push(d);
      }
    }
  }
  if (!distances.includes(summit[0])) distances.push(summit[0]);
  distances.sort((a, b) => a - b);
  const top = distances.indexOf(summit[0]);

  const points = distances.map(d => {
    const window = narrow < wide ? Math.min(wide, Math.max(narrow, PEAK_GROW * Math.abs(d - summit[0]))) : wide;
    return [d, smoothed(d, window)];
  });
  return { points, top };
}

// Oś Y: zakres ≥ 150 m i 3–4 okrągłe podziałki
export function elevationScale(lo, hi) {
  let min, max;
  if (hi - lo < MIN_SPAN_M) {
    min = Math.floor(lo / 50) * 50;
    max = Math.max(min + MIN_SPAN_M, hi);
  } else {
    min = lo - (hi - lo) * 0.05;
    if (lo >= 0) min = Math.max(0, min);
    max = hi;
  }
  const inside = step => {
    const out = [];
    for (let k = Math.ceil(min / step - 1e-9); k * step <= max + 1e-9; k++) out.push(k * step + 0);   // + 0: bez „-0”
    return out;
  };
  let ticks = [], step = 50;
  for (let mag = 10; ticks.length === 0 || ticks.length > 4; mag *= 10) {
    for (const s of [5, 10, 20, 25]) {
      step = s * mag;
      ticks = inside(step);
      if (ticks.length <= 4) break;
    }
  }
  while (ticks.length < 3) { max = ticks.length ? ticks[ticks.length - 1] + step : Math.ceil(max / step) * step; ticks = inside(step); }
  return { min, max, ticks };
}

// ── Nachylenie ─────────────────────────────────────────────────────

const GRADE_WINDOW_MIN_M = 300;
const GRADE_WINDOW_MAX_M = 1000;
const CLIMB_GRADE = GRADE_BANDS[0].max;   // od tylu % odcinek dostaje kolor
const ELE_STEP_M  = 10;                   // wysokości z poziomic (co 10 m, między nimi płasko)
const STEP_SHARE  = 0.25;                 // taki udział równych dziesiątek = dane schodkowe
const MIN_STEPS   = 5;                    // w danych schodkowych podjazd musi mieć tyle schodków

// Nachylenie (%) w każdym punkcie profilu: różnica średnich wysokości z obu połówek okna.
// Okno nie zależy od szerokości wykresu — telefon i komputer pokazują to samo.
export function routeGrades(profile) {
  const start = profile[0][0], end = profile[profile.length - 1][0];
  const half = Math.min(GRADE_WINDOW_MAX_M, Math.max(GRADE_WINDOW_MIN_M, (end - start) * 0.03)) / 2;
  const mean = averager(profile);
  return profile.map(([d]) => {
    const a = Math.max(start, d - half), b = Math.min(end, d + half);
    return b > a ? ((mean(d, b) - mean(a, d)) / ((b - a) / 2)) * 100 : 0;
  });
}

// Czy wysokości są schodkami co 10 m: duży udział równych dziesiątek na kilku różnych poziomach
function isStepped(profile) {
  const flat = profile.filter(p => Math.abs(p[1] - Math.round(p[1] / ELE_STEP_M) * ELE_STEP_M) < 0.06);
  return flat.length / profile.length >= STEP_SHARE && new Set(flat.map(p => Math.round(p[1]))).size >= 3;
}

// Nachylenie do kolorów. W danych schodkowych kilka poziomic blisko siebie udaje podjazd,
// więc odcinek ≥ 3% o przewyższeniu do 5 schodków nie dostaje koloru.
export function climbGrades(profile, grades = routeGrades(profile)) {
  if (!isStepped(profile)) return grades;
  const out = [...grades];
  for (let i = 0; i < out.length; i++) {
    if (grades[i] < CLIMB_GRADE) continue;
    let j = i;
    while (j + 1 < grades.length && grades[j + 1] >= CLIMB_GRADE) j++;
    const from = profile[Math.max(0, i - 1)][1], to = profile[Math.min(profile.length - 1, j + 1)][1];
    if (to - from < MIN_STEPS * ELE_STEP_M) out.fill(0, i, j + 1);
    i = j;
  }
  return out;
}

const MIN_RUN_PX = 4;   // najwęższy kolorowy odcinek

// Odcinki jednego progu nachylenia: [{ band, from, to }] (dystans w metrach), z dokładnością do 1 px.
// Krótki podjazd na długiej trasie jest poszerzony do MIN_RUN_PX, żeby nie zniknął, a krótkie przerwy
// między kolorami są wypełnione, żeby nie robić „pasków”. Pusta lista, gdy nie ma odcinka ≥ 3%.
export function gradeRuns(profile, grades, metersPerPx) {
  const total = profile[profile.length - 1][0];
  const cells = new Array(Math.max(1, Math.ceil(total / metersPerPx - 1e-6))).fill(-1);
  profile.forEach(([d], i) => {
    const c = Math.min(cells.length - 1, Math.floor(d / metersPerPx));
    cells[c] = Math.max(cells[c], GRADE_BANDS.findIndex(b => grades[i] < b.max));
  });
  cells.forEach((band, i) => { if (band < 0) cells[i] = cells[i - 1] ?? 0; });   // brak punktu danych w tym pikselu

  for (let band = GRADE_BANDS.length - 1; band > 0; band--) {
    let gapFrom = null;   // koniec poprzedniego odcinka
    for (let i = 0; i < cells.length; i++) {
      if (cells[i] < band) continue;
      let end = i;
      while (end < cells.length && cells[end] >= band) end++;
      const missing = Math.max(0, MIN_RUN_PX - (end - i));
      let from = Math.max(0, i - Math.floor(missing / 2));
      const to = Math.min(cells.length, end + Math.ceil(missing / 2));
      if (band === 1 && gapFrom != null && from - gapFrom < MIN_RUN_PX) from = gapFrom;
      for (let c = from; c < to; c++) cells[c] = Math.max(cells[c], band);
      gapFrom = to;
      i = to - 1;
    }
  }
  if (cells.every(band => band === 0)) return [];

  const runs = [];
  cells.forEach((band, i) => {
    const prev = runs[runs.length - 1];
    const to = Math.min(total, (i + 1) * metersPerPx);
    if (prev?.band === band) prev.to = to; else runs.push({ band, from: i * metersPerPx, to });
  });
  return runs;
}
