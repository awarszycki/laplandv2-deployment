// Kafelki mapy: Mapy.com (REST API, klucz VITE_MAPY_API_KEY wpisywany przy buildzie)
// z automatycznym przejściem na OpenTopoMap, gdy klucza brak albo Mapy.com zwraca błąd.

const MAPY_KEY = import.meta.env.VITE_MAPY_API_KEY || "";

const MAPY_ATTRIBUTION =
  '<a href="https://api.mapy.com/copyright" target="_blank" rel="noreferrer">&copy; Seznam.cz a.s. a další</a>';

// Wymagane warunkami Mapy.com: klikalne logo prowadzące na mapy.com, min. 30 px wysokości
export const MAPY_LOGO = {
  href: "https://mapy.com/",
  src:  "https://api.mapy.com/img/api/logo.svg",
};

// {r} Leaflet zamienia na „@2x” na ekranach retina — tylko mapset outdoor ma wersję retina
export const MAPY_LAYERS = [
  {
    id: "outdoor", label: "Turystyczna",
    url: `https://api.mapy.com/v1/maptiles/outdoor/256{r}/{z}/{x}/{y}?apikey=${MAPY_KEY}`,
    maxZoom: 18, attribution: MAPY_ATTRIBUTION,
  },
  {
    id: "winter", label: "Zimowa",
    url: `https://api.mapy.com/v1/maptiles/winter/256/{z}/{x}/{y}?apikey=${MAPY_KEY}`,
    maxZoom: 18, attribution: MAPY_ATTRIBUTION,
  },
];

export const FALLBACK_LAYER = {
  id: "opentopomap", label: "OpenTopoMap",
  url: "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png",
  subdomains: "abc",
  maxZoom: 17,
  attribution:
    'Dane: &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>, SRTM' +
    ' | Mapa: &copy; <a href="https://opentopomap.org" target="_blank" rel="noreferrer">OpenTopoMap</a>' +
    ' (<a href="https://creativecommons.org/licenses/by-sa/3.0/" target="_blank" rel="noreferrer">CC-BY-SA</a>)',
};

let probe = null;

// Czy kafelki Mapy.com działają? Przy złym kluczu lub wyczerpanym limicie API zwraca
// błąd HTTP z obrazkiem PNG — Leaflet by go wyświetlił, więc sprawdzamy status sami.
// Jedno sprawdzenie na sesję (1 kafelek = 1 kredyt).
export function checkMapy() {
  if (!MAPY_KEY) return Promise.resolve(false);
  if (!probe) {
    probe = fetch(MAPY_LAYERS[0].url.replace("{r}", "").replace("{z}/{x}/{y}", "0/0/0"))
      .then(res => res.ok)
      .catch(() => false);
  }
  return probe;
}
