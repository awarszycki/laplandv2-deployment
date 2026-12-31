// Znak Lapplannera: świerk, góry i namiot jedną linią, kropka nad szczytem. Bez Reacta.
// Jedyne miejsce z kształtami: korzystają z niego Logo.jsx, LogoHero.jsx i scripts/generate-icons.mjs.
// Ścieżki 1:1 z zatwierdzonego wzorca; po zmianie uruchom `npm run icons`.
export const VIEW = { x: 0, y: -6, width: 120, height: 80 };

// Szczegółowa: ekran wyboru wypraw (animowana), ikony 512 i 192
export const DETAILED = {
  lit: [   // jasne strony gór
    "M43.300 70 L74 15 L70.500 32 L75 41 L66 51 L69.500 59 L60 70 Z",
    "M29 70 L45 35 L43 47 L46.500 53 L38 61 L39.500 70 Z",
  ],
  crag: ["M82 34 L86 41 L84 46", "M92 49 L97 57"],   // rysy na skałach
  cragWidth: 1.8,
  // Od pnia świerka do szczytu, potem zbocze za szczytem
  line: "M2 70 L12.7 70 L12.7 65.5 L3.5 65.5 Q11.7 61.7 12.2 56.9 L6.7 56.9 Q12.7 53 13.2 48 L9.8 48 Q14.5 43.6 15 38 Q15.5 43.6 20.2 48 L16.8 48 Q17.3 53 23.3 56.9 L17.8 56.9 Q18.3 61.7 26.5 65.5 L17.3 65.5 L17.3 70 L29 70 L45 35 L55 49 L74 15",
  rest: "M74 15 L109 70 H117",
  lineWidth: 2.2,
  tent: [
    "M66 71.500 L76.500 52 L87 71.500 H80.500 L76.500 61.500 L72.500 71.500 Z",
    "M79 52.300 L91.500 55.500 L99 71.500 H89.300 Z",
  ],
  dot: { x: 74, y: 4.5, r: 6 },
};

// Prosta: belka i ikona 180. Mini (same góry i kropka): favicon. Grubość linii i promień kropki
// zależą od rozmiaru, dlatego podaje je miejsce użycia (poniżej).
const DOT = { x: 74, y: 4 };
export const SIMPLE = {
  fill: ["M42.6 70 L74 15 L62 70 Z", "M68 71.8 L80 51 L92 71.8 H84.5 L80 62 L75.5 71.8 Z"],
  line: "M2 70 L12.4 70 L12.4 64 L4 64 Q12.5 59 13 52.7 L8.2 52.7 Q14.5 47.1 15 40 Q15.5 47.1 21.8 52.7 L17 52.7 Q17.5 59 26 64 L17.6 64 L17.6 70 L29 70 L44 36 L54.5 50 L74 15 L108 70 H116",
  dot: DOT,
};
export const MINI = {
  fill: ["M41 70 L74 17 L62 70 Z"],
  line: "M7 70 L40 36 L53 50 L74 17 L112 70",
  dot: DOT,
};

export const HEADER = { line: 3.4, r: 7 };
export const ICON = { line: 3.2, r: 7 };
export const FAVICON = { line: 7, r: 9.5 };
