// Ikony nagłówków sekcji — jedyne źródło kształtów, bez Reacta (rysuje je SectionIcon.jsx).
// Styl: viewBox 32 × 32, białe linie 2,2 i dokładnie jeden kolorowy element.
// Pierwsze osiem pochodzi 1:1 z zatwierdzonego wzorca — nie zmieniaj ich bez pytania.
const TEAL = "var(--brand-3)", ORANGE = "var(--highlight)", BLUE = "var(--accent)", PURPLE = "var(--c-4)",
  GREEN = "var(--c-3)", YELLOW = "var(--c-5)", PINK = "var(--c-6)";

// Kolorowy element: kształt, kreska albo koło
const fill = d => ({ d });
const line = (d, width = 2.6) => ({ d, width });
const dot = (cx, cy, r) => ({ cx, cy, r });

export const SECTION_ICONS = {
  summary: { color: BLUE, accent: fill("M12 3.5 L20 6.5 L12 9.5 Z"),
    lines: ["M3 27 L12 13 L17 20 L21 15 L29 27 Z", "M12 13 V4"] },
  members: { color: GREEN, accent: dot(22.5, 11.5, 3.4),
    lines: ["M4 26 Q4 17.5 11 17.5 Q18 17.5 18 26 Z", "M11 6 A4 4 0 1 1 10.9 6", "M22 18 Q28.5 18.5 28.5 26 H22.5"] },
  transfers: { color: TEAL, accent: dot(16, 16, 4.6),
    lines: ["M5 14 A11.5 11.5 0 0 1 25.5 9.5 M26 4 V10 H20", "M27 18 A11.5 11.5 0 0 1 6.5 22.5 M6 28 V22 H12"] },
  expenses: { color: ORANGE, accent: line("M12 20 H20", 3.2),
    lines: ["M8 4 H24 V28 L21.3 25.8 L18.7 28 L16 25.8 L13.3 28 L10.7 25.8 L8 28 Z", "M12 10 H20 M12 14.5 H17"] },
  sharedGear: { color: YELLOW,
    accent: fill("M10.8 30.5 Q8.5 26 12 23.3 Q12.5 26 14 26 Q13.8 23.5 16.5 21.8 Q17 25 19 25.5 Q20 24.5 19.8 23.3 Q23.5 27 21.2 30.5 Z"),
    lines: ["M6.5 12 H25.5 V16 Q25.5 20.5 21 20.5 H11 Q6.5 20.5 6.5 16 Z", "M9 12 Q9 4 16 4 Q23 4 23 12"] },
  addFile: { color: PURPLE, accent: line("M16 12 V20 M12 16 H20"),
    lines: ["M4 8.5 H28 V13.2 A2.8 2.8 0 0 0 28 18.8 V23.5 H4 V18.8 A2.8 2.8 0 0 0 4 13.2 Z"] },
  files: { color: PINK, accent: fill("M10 15 H22 V21.5 H10 Z"),
    lines: ["M4 26 V7 H12 L15 10.5 H28 V26 Z"] },
  routes: { color: ORANGE, accent: dot(23.5, 7.7, 3.8),
    lines: ["M6 26.5 H19 A4.7 4.7 0 0 0 19 17.1 H13 A4.7 4.7 0 0 1 13 7.7 H19"] },

  // Spoza wzorca, w tym samym stylu
  balance: { color: GREEN, accent: fill("M20.3 18.5 H29.7 A4.7 4.7 0 0 1 20.3 18.5 Z"),
    lines: ["M16 4.5 V27 M10.5 27 H21.5", "M7 9 H25 M21 18.5 L25 9 L29 18.5", "M11 18.5 A4 4 0 0 1 3 18.5 Z L7 9 L11 18.5"] },
  chosenRoutes: { color: TEAL, accent: line("M19.5 9 L23 12.5 L28.5 5.5", 3),
    lines: ["M5 27 H18 A4.5 4.5 0 0 0 18 18 H11 A4.5 4.5 0 0 1 11 9 H14"] },
  addRoute: { color: ORANGE, accent: line("M16 8.5 V16.5 M12 12.5 H20"),
    lines: ["M16 29 Q6 18.5 6 12.5 A10 10 0 0 1 26 12.5 Q26 18.5 16 29 Z"] },
  changeRoute: { color: PURPLE, accent: fill("M16.5 15.5 L17.5 11 L25.5 3 L29 6.5 L21 14.5 Z"),
    lines: ["M5 27 H19 A4 4 0 0 0 19 19 H9.5 A4.5 4.5 0 0 1 9.5 10 H12.5"] },
  versions: { color: PURPLE, accent: dot(23.5, 8, 3.8),
    lines: ["M9 4.5 A3.2 3.2 0 1 1 8.9 4.5", "M9 10.9 V21.1", "M9 21.1 A3.2 3.2 0 1 1 8.9 21.1", "M9 19 Q9.5 16 15 16 Q22.5 16 23.3 12"] },
  decision: { color: GREEN, accent: line("M12.6 10.3 L15.2 12.9 L19.6 7.8"),
    lines: ["M4 17.5 H28 V27.5 H4 Z", "M9 17.5 V4 H23 V17.5"] },
  profile: { color: ORANGE, accent: dot(20.5, 8, 3.4),
    lines: ["M4 5 V27 H28", "M8.5 22 L13 15 L16 18.5 L20.5 11.5 L27 21.5"] },
  comments: { color: BLUE, accent: line("M10.5 14 H10.6 M16 14 H16.1 M21.5 14 H21.6", 3.4),
    lines: ["M4 6 H28 V22 H15 L9 27.5 V22 H4 Z"] },
  compare: { color: ORANGE, accent: line("M4 8 Q10 8 16 16 Q22 24 28 24"),
    lines: ["M4 24 Q10 24 16 16 Q22 8 28 8"] },
  memberCosts: { color: TEAL, accent: dot(24, 21, 4.6),
    lines: ["M12 5 A4.5 4.5 0 1 1 11.9 5", "M16 27 H4 Q4 18 12 18 Q14.5 18 16.2 18.9"] },
  warning: { color: ORANGE, accent: line("M16 12.5 V18.5 M16 22.8 V22.9", 3),
    lines: ["M16 4.5 L29 27 H3 Z"] },
  editProject: { color: YELLOW, accent: fill("M13 19.5 L14.2 14.7 L24.5 4.4 L28.1 8 L17.8 18.3 Z"),
    lines: ["M26 17 V27.5 H5 V6 H15.5"] },
  remove: { color: PINK, accent: line("M13.3 15.2 L18.7 21.2 M18.7 15.2 L13.3 21.2"),
    lines: ["M5.5 9 H26.5 M12 9 V4.5 H20 V9", "M8 9 L9.5 27.5 H22.5 L24 9"] },
};
