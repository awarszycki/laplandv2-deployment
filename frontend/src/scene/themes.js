// Motywy sceny: wszystko, co zależy od pory roku. Rysowanie (sceneCanvas.js, sceneWebgl.js)
// bierze kolory i rodzaj cząstek wyłącznie stąd. Letni motyw (słońce o północy) dojdzie później.
export const THEMES = {
  winterNight: {
    id: "winterNight",
    accent: "#ff8a3d",          // --highlight: kropka, smuga, rozbłysk
    accentHot: "#ffe2c4",       // środek kropki i rozbłysku
    // Niebo od góry do horyzontu
    sky: ["#03050f", "#081236", "#12357f", "#1c8f9c"],
    stars: { color: "#e8f0ff", density: 1 },
    // Zorza od dolnej krawędzi wstęgi do góry; null = bez zorzy
    aurora: { low: "#b6ffd9", mid: "#1fe0a6", high: "#7a4dff", strength: 1 },
    // Pasma gór od najdalszego do najbliższego
    layers: ["#1c5f86", "#174a78", "#123463", "#0d2349"],
    ridge: { top: "#16295a", bottom: "#050812", snow: "#cfe6ff", rock: "#0a1230" },
    foreground: "#03050b",      // świerki
    haze: "#2a9fae",            // mgła w dolinach
    // Rodzaj cząstek; null = brak
    particles: { type: "snow", color: "#ffffff", count: 1 },
  },
};

export const DEFAULT_THEME = THEMES.winterNight;

export function rgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}
export function rgba(hex, alpha) {
  return `rgba(${rgb(hex).join(",")},${alpha})`;
}
export const unit = hex => rgb(hex).map(v => v / 255);
