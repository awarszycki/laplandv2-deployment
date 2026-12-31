import { useRef } from "react";
import useStage from "./useStage";

// Powrót do listy wypraw. Rysunek i ruch igły 1:1 z zatwierdzonego wzorca.
const END = 2600;
const REST = 24;   // stopnie, na których igła staje

// Wygaszane wahanie, jak w prawdziwym kompasie
const angle = t => (t >= END ? REST : REST + 230 * Math.exp(-t / 520) * Math.cos(t / 150));

// Igła waha się po wejściu w wyprawę (zamontowanie nagłówka) i od chwili naciśnięcia.
// Przejście do listy jest na click i nie czeka na animację.
export default function CompassButton({ onClick }) {
  const needle = useRef(null);
  const [ref, swing] = useStage(stage => stage.run(
    t => needle.current?.setAttribute("transform", `rotate(${angle(t).toFixed(2)} 14 14)`), END));

  return (
    <button ref={ref} type="button" className="compass-btn" aria-label="Wróć do listy wypraw"
      onPointerDown={swing} onClick={onClick}>
      <svg viewBox="0 0 28 28" aria-hidden="true">
        <circle cx="14" cy="14" r="11.5" strokeWidth="1.8" />
        <path d="M14 4.6v1.6M14 21.8v1.6M4.6 14h1.6M21.8 14h1.6" strokeWidth="1.4" opacity=".7" />
        <g ref={needle} transform={`rotate(${REST} 14 14)`}>
          <path className="compass-north" d="M14 6.8 L17 14 H11 Z" />
          <path className="compass-south" d="M14 21.2 L17 14 H11 Z" />
        </g>
      </svg>
      Wyprawy
    </button>
  );
}
