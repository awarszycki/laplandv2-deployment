import { createContext, useContext, useState } from "react";
import { SECTION_ICONS } from "../lib/sectionIcons";
import useEnterOnce from "./useEnterOnce";

// Pamięć „już narysowane” na jedno otwarcie zakładki: Dashboard daje nowy Set przy każdej zmianie zakładki.
// Poza zakładkami (okna, ekran wyboru) pamięci nie ma, więc rysowanie zaczyna się przy każdym zamontowaniu.
const OpeningScope = createContext(null);
export const OpeningScopeProvider = OpeningScope.Provider;

// Dla animacji „raz na otwarcie”: pamięć zakładki albo własna, na czas życia komponentu
export function useOpeningMemory() {
  const shared = useContext(OpeningScope);
  const [own] = useState(() => new Set());
  return shared ?? own;
}

// Ikona nagłówka sekcji. Stan bazowy = gotowy rysunek; linie i kolorowy element animuje CSS (.icon-run).
export default function SectionIcon({ name }) {
  const { color, lines, accent } = SECTION_ICONS[name];
  const [el, setEl] = useState(null);
  useEnterOnce(el, {
    id: `icon:${name}`, memory: useOpeningMemory(), minRatio: 0.9, rootMargin: "0px 0px -48px 0px",
    waitClass: "icon-wait", runClass: "icon-run", endAnimation: "iconPop", endTarget: ".icon-accent",
  });

  return (
    <span ref={setEl} className="section-icon" style={{ "--icon": color }} aria-hidden="true">
      <svg viewBox="0 0 32 32">
        {lines.map(d => <path key={d} className="icon-line" pathLength="1" d={d} />)}
        {accent.r
          ? <circle className="icon-accent" cx={accent.cx} cy={accent.cy} r={accent.r} />
          : <path className={`icon-accent${accent.width ? " stroked" : ""}`} strokeWidth={accent.width} d={accent.d} />}
      </svg>
    </span>
  );
}
