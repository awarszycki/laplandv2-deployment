import { useId, useRef } from "react";
import useStage from "./useStage";
import { DETAILED, VIEW } from "../lib/logo";
import { K, E, B } from "../lib/motion";

// Duże logo na ekranie wyboru wypraw. Czasy i wzory 1:1 z zatwierdzonego wzorca, kształty: lib/logo.js.
// JSX opisuje ostatnią klatkę; ruch robi drawFrame na atrybutach SVG.
const END = 2300;
const WORD = [..."Lapplanner"];
const { dot: DOT, lineWidth, cragWidth } = DETAILED;
const SUMMIT_Y = 15;   // koniec linii; kropka unosi się stąd do DOT.y
const BASE = 80;       // dolna krawędź odsłaniania jasnych stron

function dash(path, length, k) {
  path.style.strokeDasharray = k < 1 ? `${length} ${length + 9}` : "none";
  path.style.strokeDashoffset = k < 1 ? length * (1 - k) : 0;
  path.style.visibility = k ? "visible" : "hidden";
}

function prepare({ line, rest, rise, crag, tent, ring, dot, word, tagline }) {
  const length = line.getTotalLength(), restLength = rest.getTotalLength();
  const letters = [...word.children];

  return function drawFrame(t) {
    // 0–1200: kropka rysuje świerk i góry, na szczycie unosi się nad linię; 1150–1600: zbocze za szczytem
    const u = E(K(t, 0, 1200));
    const { x, y } = line.getPointAtLength(length * u);
    dash(line, length, u);
    dash(rest, restLength, E(K(t, 1150, 1600)));
    dot.setAttribute("transform", `translate(${x} ${y - E(K(t, 1050, 1300)) * (SUMMIT_Y - DOT.y)})`);

    // 1200–1750: rozbłysk; 1300–1750: jasne strony wypełniają się od dołu
    const k = K(t, 1200, 1750);
    ring.setAttribute("r", 5 + k * 17);
    ring.setAttribute("opacity", k > 0 && k < 1 ? 1 - k : 0);
    rise.setAttribute("y", BASE - BASE * E(K(t, 1300, 1750)));

    // 1700–2050: wyskakuje namiot i pojawiają się rysy na skałach
    const n = K(t, 1700, 2050);
    crag.setAttribute("opacity", n);
    tent.setAttribute("transform", `translate(82 71.5) scale(${Math.max(.01, B(n))}) translate(-82 -71.5)`);
    tent.setAttribute("opacity", n ? 1 : 0);

    // Litery po kolei, na końcu hasło
    letters.forEach((letter, i) => {
      const z = E(K(t, 900 + i * 70, 1250 + i * 70));
      letter.style.opacity = z;
      letter.style.transform = z < 1 ? `translateY(${(1 - z) * 10}px)` : "none";
    });
    tagline.style.opacity = E(K(t, 1600, 2000));
  };
}

export default function LogoHero() {
  const clipId = `logo-hero-${useId().replace(/[^\w-]/g, "")}`;
  const line = useRef(null), rest = useRef(null), rise = useRef(null), crag = useRef(null), tent = useRef(null);
  const ring = useRef(null), dot = useRef(null), word = useRef(null), tagline = useRef(null);

  const [ref, replay] = useStage(stage => stage.run(prepare({
    line: line.current, rest: rest.current, rise: rise.current, crag: crag.current, tent: tent.current,
    ring: ring.current, dot: dot.current, word: word.current, tagline: tagline.current,
  }), END));

  return (
    <button ref={ref} type="button" className="logo-hero" onClick={replay} aria-label="Lapplanner" title="Odtwórz animację">
      <svg className="logo-hero-mark" viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.width} ${VIEW.height}`} aria-hidden="true">
        <defs><clipPath id={clipId}><rect ref={rise} x="0" y="0" width={VIEW.width} height={BASE} /></clipPath></defs>
        <g clipPath={`url(#${clipId})`}>{DETAILED.lit.map(d => <path key={d} className="logo-solid" d={d} />)}</g>
        <g ref={crag}>{DETAILED.crag.map(d => <path key={d} className="logo-line" strokeWidth={cragWidth} d={d} />)}</g>
        <path ref={line} className="logo-line" strokeWidth={lineWidth} d={DETAILED.line} />
        <path ref={rest} className="logo-line" strokeWidth={lineWidth} d={DETAILED.rest} />
        <g ref={tent}>{DETAILED.tent.map(d => <path key={d} className="logo-solid" d={d} />)}</g>
        <circle ref={ring} className="logo-ring" cx={DOT.x} cy={DOT.y} r="22" strokeWidth="1.8" opacity="0" />
        <circle ref={dot} className="logo-dot" r={DOT.r} transform={`translate(${DOT.x} ${DOT.y})`} />
      </svg>
      <span ref={word} className="logo-word" aria-hidden="true">
        {WORD.map((letter, i) => <span key={i}>{letter}</span>)}
      </span>
      <span ref={tagline} className="logo-tagline" aria-hidden="true">Plan · Trasa · Ekipa</span>
    </button>
  );
}
