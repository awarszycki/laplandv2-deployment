import { useEffect, useRef, useState } from "react";
import useStage from "./useStage";
import StageNumber from "./StageNumber";

// Rysunek 1:1 w pikselach (108 × 112), bo clip-path: path() się nie skaluje. BODY jest też w App.css (.pack-body).
const W = 108, H = 112, CX = 54, CY = 60;
const BODY = "M22 38 C22 20 36 13 54 13 C72 13 86 20 86 38 V94 Q86 106 74 106 H34 Q22 106 22 94 Z";
const TOP = 13, BOTTOM = 106;
const DETAILS = "M43 14 V9 Q43 4 48 4 H60 Q65 4 65 9 V14 M22 62 H17 Q12 62 12 67 V89 Q12 96 19 96 H22 "
  + "M86 62 H91 Q96 62 96 67 V89 Q96 96 89 96 H86 M34 46 H74 M34 70 H74 V88 Q74 95 67 95 H41 Q34 95 34 88 Z";

const OUTLINE = { duration: 850 };
const FILL = { duration: 850, delay: 850 };

const levelY = pct => BOTTOM - ((BOTTOM - TOP) * pct) / 100;

// Prawa krawędź plecaka na wysokości y (łuk u góry i zaokrąglony róg na dole)
function edgeX(y) {
  const solve = (yAt, xAt) => {
    let lo = 0, hi = 1;
    for (let i = 0; i < 24; i++) { const t = (lo + hi) / 2; if (yAt(t) < y) lo = t; else hi = t; }
    return xAt(lo);
  };
  if (y < 38) return solve(
    t => 13 * (1 - t) ** 3 + 39 * (1 - t) ** 2 * t + 60 * (1 - t) * t * t + 38 * t ** 3,
    t => 54 * (1 - t) ** 3 + 216 * (1 - t) ** 2 * t + 258 * (1 - t) * t * t + 86 * t ** 3);
  if (y > 94) return solve(
    t => 94 * (1 - t) ** 2 + 212 * (1 - t) * t + 106 * t * t,
    t => 86 * (1 - t) ** 2 + 172 * (1 - t) * t + 74 * t * t);
  return 86;
}
const at = (x, y) => `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)`;
const marker = pct => at(edgeX(levelY(pct)), levelY(pct));

// Obrys: kropka obiega kontur, a klin z wierzchołkiem w środku odsłania linię dokładnie do kropki.
// Start i koniec w prawym dolnym rogu, skąd potem rośnie poziom.
const STEPS = 60, RAYS = 24, FAR = 130;
function outlineFrames(path) {
  const length = path.getTotalLength();
  const points = Array.from({ length: STEPS + 1 }, (_, i) => path.getPointAtLength((i / STEPS) * length));
  points.pop();   // ostatni = pierwszy
  let first = 0;
  points.forEach((p, i) => { if (Math.hypot(p.x - 74, p.y - 106) < Math.hypot(points[first].x - 74, points[first].y - 106)) first = i; });
  const loop = [...points.slice(first), ...points.slice(0, first), points[first]];
  const startAngle = Math.atan2(loop[0].y - CY, loop[0].x - CX);
  let turned = 0, previous = startAngle;
  const dot = [], wedge = [];
  loop.forEach((p, i) => {
    const angle = Math.atan2(p.y - CY, p.x - CX);
    let delta = angle - previous;
    if (delta > Math.PI) delta -= 2 * Math.PI;
    if (delta < -Math.PI) delta += 2 * Math.PI;
    turned += delta;
    previous = angle;
    const corners = [`${CX}px ${CY}px`];
    for (let r = 0; r <= RAYS; r++) {
      const full = (r / RAYS) * 2 * Math.PI;
      const a = startAngle + Math.min(full, turned);
      corners.push(`${(CX + FAR * Math.cos(a)).toFixed(1)}px ${(CY + FAR * Math.sin(a)).toFixed(1)}px`);
    }
    const offset = i / STEPS;
    dot.push({ offset, transform: at(p.x, p.y) });
    wedge.push({ offset, clipPath: `polygon(${corners.join(", ")})` });
  });
  return { dot, wedge };
}

// Góra Ekwipunku: ile spakowała wybrana osoba. Zmiana osoby lub odhaczenie rzeczy przesuwa poziom
// (transition), bez powtórki efektu otwarcia.
export default function BackpackGauge({ memberId, name, packed, total }) {
  const outline = useRef(null), body = useRef(null), dot = useRef(null);
  const fill = useRef(null), wave = useRef(null), number = useRef(null);

  const complete = total > 0 && packed === total;
  // 199/200 to jeszcze nie 100%
  const pct = total > 0 ? (complete ? 100 : Math.min(99, Math.round((packed / total) * 100))) : 0;

  // Dobicie do 100% raz rozbłyska; przejście na osobę już spakowaną — nie
  const before = useRef({ memberId, complete });
  const [flash, setFlash] = useState(0);
  useEffect(() => {
    if (complete && !before.current.complete && before.current.memberId === memberId) setFlash(n => n + 1);
    before.current = { memberId, complete };
  }, [complete, memberId]);

  const [ref] = useStage(stage => {
    const frames = outlineFrames(body.current);
    stage.animate(outline.current, frames.wedge, OUTLINE);
    stage.animate(dot.current, frames.dot, OUTLINE);
    if (pct === 0) return;
    // Bez fill: w czasie opóźnienia kropką steruje jeszcze obrys
    stage.animate(dot.current, Array.from({ length: 25 }, (_, i) => ({ transform: marker((pct * i) / 24) })), { ...FILL, fill: "none" });
    stage.animate(fill.current, [{ transform: "translateY(100%)" }, { transform: `translateY(${100 - pct}%)` }], FILL);
    // Fala płynie w bok i gaśnie do płaskiej powierzchni (stan bazowy: scaleY(0))
    stage.animate(wave.current, [
      { transform: "translateX(0%) scaleY(0)" },
      { transform: "translateX(-8%) scaleY(1)", offset: 0.15 },
      { transform: "translateX(-30%) scaleY(1)", offset: 0.55 },
      { transform: "translateX(-50%) scaleY(0)" },
    ], { duration: 950, delay: FILL.delay, easing: "linear" });
    stage.count(number.current, pct, v => String(Math.round(v)), FILL);
  });

  return (
    <div ref={ref} className={`pack${complete ? " done" : ""}`}>
      <div className="pack-art" style={{ width: W, height: H }} aria-hidden="true">
        {flash > 0 && <span key={flash} className="pack-flash" />}
        <div className="pack-body">
          <div ref={fill} className="pack-fill" style={{ transform: `translateY(${100 - pct}%)` }}>
            <svg ref={wave} className="pack-wave" viewBox="0 0 240 10" preserveAspectRatio="none">
              <path d="M0 10 V5 Q15 -3 30 5 T60 5 T90 5 T120 5 T150 5 T180 5 T210 5 T240 5 V10 Z" />
            </svg>
          </div>
        </div>
        <svg ref={outline} className="pack-outline" viewBox={`0 0 ${W} ${H}`}>
          <path className="pack-details" d={DETAILS} />
          <path ref={body} d={BODY} />
        </svg>
        <span ref={dot} className="pack-marker" style={{ transform: marker(pct) }}><span className="stage-dot" /></span>
      </div>
      <div className="pack-info">
        <div className="pack-name">{name ? <>Spakowane: <strong>{name}</strong></> : "Spakowane"}</div>
        {total > 0 ? (
          <>
            <div className="pack-pct"><StageNumber ref={number} text={String(pct)} /><span className="pack-pct-sign">%</span></div>
            <div className="pack-count">{packed} z {total} rzeczy</div>
          </>
        ) : (
          <>
            <div className="pack-pct muted">—</div>
            <div className="pack-count">{name ? "Lista jest pusta" : "Najpierw dodaj uczestników w zakładce Ekipa"}</div>
          </>
        )}
      </div>
    </div>
  );
}
