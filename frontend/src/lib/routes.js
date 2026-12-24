// Trasy GPX: rodzaje, szacowanie czasu, formatowanie — bez Reacta.
// Statystyki (dystans, podejścia, wysokości) liczy backend przy wgraniu.

export const ROUTE_KINDS = [
  { id: "hike", label: "Pieszo" },
  { id: "bike", label: "Rower" },
];

export const MAX_ROUTE_BYTES    = 5 * 1024 * 1024;   // jak MAX_ROUTE_BYTES w backendzie
export const DEFAULT_BIKE_SPEED = 18;                // km/h, gdy trasa nie ma własnej
export const MAX_DAY            = 30;                // jak w backendzie

// Nachylenie podjazdu — progi i kolory (jeden odcień, jaśniej = stromiej)
export const GRADE_BANDS = [
  { max: 3,        color: "#8a4515", label: "< 3%" },
  { max: 6,        color: "#c2611c", label: "3–6%" },
  { max: 10,       color: "#f08a3c", label: "6–10%" },
  { max: Infinity, color: "#fdc28a", label: "> 10%" },
];
const GRADE_WINDOW_M = 100;   // jak maks. nachylenie w backendzie

export const kindLabel = id => ROUTE_KINDS.find(k => k.id === id)?.label ?? id;

export const hasRouteExtension = name => /\.gpx$/i.test(name);

export const trackUrl = route => `/api/routes/${route.id}/track`;
export const gpxUrl   = route => `/api/routes/${route.id}/gpx`;

export function bikeSpeed(route) {
  return Number(route.avg_speed_kmh) || DEFAULT_BIKE_SPEED;
}

// Szacowany czas w minutach.
// Pieszo: norma DIN 33466 — 4 km/h w poziomie, 300 m/h w górę, 500 m/h w dół;
// do większej z wartości dodaje się połowę mniejszej. Rower: dystans / średnia prędkość.
export function estimateMinutes(route) {
  const km = route.distance_m / 1000;
  if (route.kind === "bike") return (km / bikeSpeed(route)) * 60;
  const horizontal = km / 4;
  const vertical   = (route.ascent_m ?? 0) / 300 + (route.descent_m ?? 0) / 500;
  return (Math.max(horizontal, vertical) + Math.min(horizontal, vertical) / 2) * 60;
}

const decimal = (value, digits) =>
  value.toLocaleString("pl-PL", { minimumFractionDigits: digits, maximumFractionDigits: digits });

export function formatDistance(meters) {
  const km = meters / 1000;
  return `${decimal(km, km < 10 ? 2 : 1)} km`;
}

export function formatDuration(minutes) {
  const total = Math.round(minutes / 5) * 5 || Math.round(minutes);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

export const formatMeters = value => value == null ? "—" : `${Math.round(value).toLocaleString("pl-PL")} m`;

export const formatGrade = value => value == null ? "—" : `${decimal(Number(value), 1)}%`;

export function gradeColor(grade) {
  return GRADE_BANDS.find(b => grade < b.max).color;
}

// Nachylenie dla każdego punktu profilu [dystans_m, wysokość, lat, lon],
// liczone na odcinku ~100 m wokół punktu, żeby nie skakało między próbkami.
export function profileGrades(profile, windowM = GRADE_WINDOW_M) {
  const out = new Array(profile.length).fill(0);
  if (profile[0]?.[1] == null) return out;
  let lo = 0, hi = 0;
  for (let i = 0; i < profile.length; i++) {
    const d = profile[i][0];
    while (lo < i && d - profile[lo][0] > windowM / 2) lo++;
    while (hi < profile.length - 1 && profile[hi][0] - d < windowM / 2) hi++;
    const run = profile[hi][0] - profile[lo][0];
    out[i] = run > 0 ? ((profile[hi][1] - profile[lo][1]) / run) * 100 : 0;
  }
  return out;
}

// Indeks punktu profilu najbliższego podanemu dystansowi (profil rośnie po dystansie)
export function nearestIndex(profile, distance) {
  let lo = 0, hi = profile.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (profile[mid][0] < distance) lo = mid + 1; else hi = mid;
  }
  if (lo > 0 && distance - profile[lo - 1][0] < profile[lo][0] - distance) return lo - 1;
  return lo;
}

// ── Wersje i porównanie ────────────────────────────────────────────

// Kolory porównywanych tras (sprawdzone walidatorem palety na ciemnym tle);
// trasa B ma dodatkowo linię przerywaną, żeby nie rozróżniać ich tylko kolorem
export const COMPARE_COLORS = ["#3f87d8", "#d9711f"];

export const isVersion = route => route.parent_id != null;

// Trasa główna i jej wersje (od najstarszej); wersje są zawsze podpięte pod trasę główną
export function routeGroup(routes, route) {
  const rootId = route.parent_id ?? route.id;
  const root = routes.find(r => r.id === rootId);
  const versions = routes.filter(r => r.parent_id === rootId).sort((a, b) => a.id - b.id);
  return root ? [root, ...versions] : versions;
}

export function versionsLabel(count) {
  if (count === 1) return "1 wersja";
  const last = count % 10, lastTwo = count % 100;
  return `${count} ${last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14) ? "wersje" : "wersji"}`;
}

// Różnica ze znakiem: „+1,2 km”, „−80 m”, „±0 m”
export function formatDelta(diff, format) {
  if (diff == null || Number.isNaN(diff)) return "—";
  if (Math.abs(diff) < 1e-9) return `±${format(0)}`;
  return `${diff > 0 ? "+" : "−"}${format(Math.abs(diff))}`;
}

// ── Głosy i wybór (jeden wybrany wariant na dzień/etap) ───────────

export const isSelected = route => route.selected_at != null;
export const voteCount  = route => route.vote_member_ids?.length ?? 0;

// Wybrane warianty w kolejności dni (bez dnia — na końcu)
export function selectedRoutes(routes) {
  return routes.filter(isSelected).sort((a, b) =>
    (a.day_number ?? Infinity) - (b.day_number ?? Infinity) || a.id - b.id);
}
