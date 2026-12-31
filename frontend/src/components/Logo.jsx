import { HEADER, SIMPLE, VIEW } from "../lib/logo";

// Logo w nagłówku: wersja prosta, statyczna. Kształty: lib/logo.js; duża, animowana wersja: LogoHero.jsx.
export default function Logo({ width = 56 }) {
  return (
    <span className="logo" role="img" aria-label="Lapplanner">
      <svg className="logo-mark" viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.width} ${VIEW.height}`}
        width={width} height={(width * VIEW.height) / VIEW.width} aria-hidden="true">
        {SIMPLE.fill.map(d => <path key={d} className="logo-solid" d={d} />)}
        <path className="logo-line" strokeWidth={HEADER.line} d={SIMPLE.line} />
        <circle className="logo-dot" cx={SIMPLE.dot.x} cy={SIMPLE.dot.y} r={HEADER.r} />
      </svg>
      <span className="logo-word" aria-hidden="true">Lapplanner</span>
    </span>
  );
}
