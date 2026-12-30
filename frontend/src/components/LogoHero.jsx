import { useRef } from "react";
import useStage from "./useStage";
import StageDot from "./StageDot";

// Duże logo na ekranie wyboru wypraw. Ta sama grań co w Logo.jsx, kadr viewBox bez pustych marginesów.
const W = 64, H = 46, Y0 = 8;
const RIDGE = [[4, 50], [14, 41], [22, 45], [32, 23], [40, 31], [48, 18], [60, 50]];
const SUMMIT = 5;
const LINE = "M" + RIDGE.map(p => p.join(" ")).join(" L");
const PTS = RIDGE.map(([x, y]) => [x, y - Y0]);
const WORD = [..."Lapplanner"];

const RIDGE_MS = 1150;
const SUMMIT_MS = RIDGE_MS * 0.48;   // --ease-in-out dochodzi do 75% szerokości (szczyt) po 48% czasu

export default function LogoHero() {
  const line = useRef(null), fill = useRef(null), dot = useRef(null), flare = useRef(null);
  const word = useRef(null), tagline = useRef(null);

  const [ref, replay] = useStage(stage => {
    const ridge = { duration: RIDGE_MS };
    stage.draw(line.current, ridge);
    // W stanie końcowym samej linii nie widać: zastępuje ją wypełniona góra
    stage.animate(line.current, [{ opacity: 1 }, { opacity: 1, offset: 0.9 }, { opacity: 0 }], { duration: 1550, easing: "linear" });
    stage.ride(dot.current, { pts: PTS, end: SUMMIT, width: W, height: H, from: 0, to: W }, ridge);
    stage.flare(flare.current, SUMMIT_MS);
    stage.animate(fill.current, [{ clipPath: "inset(100% 0 0 0)" }, { clipPath: "inset(0)" }], { duration: 600, delay: 900 });
    [...word.current.children].forEach((letter, i) => stage.animate(letter,
      [{ opacity: 0, transform: "translateY(60%)" }, { opacity: 1, transform: "none" }],
      { duration: 420, delay: 1120 + i * 48, easing: stage.easeOut }));
    stage.animate(tagline.current, [{ opacity: 0 }, { opacity: 1 }], { duration: 400, delay: 1600 });
  });

  return (
    <button ref={ref} type="button" className="logo-hero" onClick={replay} aria-label="Lapplanner" title="Odtwórz animację">
      <span className="logo-hero-mark" aria-hidden="true">
        <svg ref={fill} viewBox={`0 ${Y0} ${W} ${H}`}><path className="logo-hero-fill" d={`${LINE}Z`} /></svg>
        <svg ref={line} className="logo-hero-ridge" viewBox={`0 ${Y0} ${W} ${H}`}><path d={LINE} /></svg>
        <StageDot ref={dot} flareRef={flare} left={(PTS[SUMMIT][0] / W) * 100} top={(PTS[SUMMIT][1] / H) * 100} />
      </span>
      <span ref={word} className="logo-word" aria-hidden="true">
        {WORD.map((letter, i) => <span key={i}>{letter}</span>)}
      </span>
      <span ref={tagline} className="logo-tagline" aria-hidden="true">Plan · Trasa · Ekipa</span>
    </button>
  );
}
