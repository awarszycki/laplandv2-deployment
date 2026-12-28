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
