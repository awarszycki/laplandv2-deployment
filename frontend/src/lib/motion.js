// Ruch w interfejsie — czysta logika, bez Reacta.
// Tokeny czasu i krzywych są w App.css (--dur-*, --ease-*); tu tylko to, czego CSS nie umie.

// Użytkownik prosi o ograniczenie ruchu. Każda animacja w JS sprawdza to sama
// (w CSS globalna reguła @media (prefers-reduced-motion) wyłącza animacje i przejścia).
export function prefersReducedMotion() {
  return typeof window !== "undefined"
    && typeof window.matchMedia === "function"
    && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// Elementy, których animacja wejścia już się odbyła w tej sesji (do przeładowania strony).
// Zakładki są odmontowywane przy przełączaniu — bez tej pamięci wejście powtarzałoby się
// przy każdym kliknięciu w zakładkę i po każdym odświeżeniu danych.
const seen = new Set();

export function hasSeen(key) {
  return seen.has(key);
}

// Wywoływać dopiero przy odsłonięciu elementu, nie przy montowaniu
// (StrictMode montuje komponent dwa razy; element poza ekranem nie był jeszcze widziany).
export function markSeen(key) {
  seen.add(key);
}

// Nowo dodane pozycje: klucz → czas dodania. Oznaczają je tylko handlery dodawania w Dashboard,
// po odpowiedzi API. Światło, którego nikt nie zobaczył przez FRESH_MS, przepada.
const FRESH_MS = 30_000;
const fresh = new Map();

export function markFresh(key) {
  fresh.set(key, Date.now());
}

export function isFresh(key) {
  return fresh.has(key) && Date.now() - fresh.get(key) < FRESH_MS;
}

// Zużywa znacznik; prawda tylko, gdy był jeszcze ważny
export function takeFresh(key) {
  const valid = isFresh(key);
  fresh.delete(key);
  return valid;
}

// Klatki przejazdu po linii odsłanianej od lewej do prawej (kropka).
// Czoło odsłaniania ma x = krzywa(t) · szerokość, dlatego offset klatki to ułamek szerokości,
// krzywą ustawia się dla całej animacji (options.easing), a między klatkami zostaje linear.
// pts — punkty linii we współrzędnych viewBox width × height, x rosnąco; end — indeks punktu, na którym
// element zostaje (stan bazowy, translate 0). from / to — zakres x odsłaniania.
// Element musi mieć rozmiar wykresu: translate w % jest wtedy ułamkiem wykresu.
const MAX_FRAMES = 240;   // tyle, żeby kropka nie ścinała stromych zboczy na szerokim ekranie

export function rideFrames(pts, end, width, height, from = pts[0][0], to = pts[pts.length - 1][0]) {
  const span = to - from;
  const [ex, ey] = pts[end];
  const step = Math.max(1, Math.ceil(end / MAX_FRAMES));
  const move = ([x, y]) => `translate(${((x - ex) / width) * 100}%, ${((y - ey) / height) * 100}%)`;
  const frames = [];
  if (pts[0][0] > from) frames.push({ offset: 0, transform: move(pts[0]) });
  for (let i = 0; i < end; i += step) frames.push({ offset: (pts[i][0] - from) / span, transform: move(pts[i]) });
  frames.push({ offset: (ex - from) / span, transform: "translate(0%, 0%)" });
  if (ex < to) frames.push({ offset: 1, transform: "translate(0%, 0%)" });
  return frames;
}

// Wzory rysunków klatka po klatce (LogoHero, RideFishing, GpxMap, FerryTicket; useStage: stage.run)
export const K = (t, a, b) => Math.max(0, Math.min(1, (t - a) / (b - a)));   // postęp 0–1 między a i b ms
export const E = t => (t < .5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);        // łagodny start i koniec
export const B = t => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;              // lekkie przestrzelenie
export const mix = (a, b, k) => a + (b - a) * k;
