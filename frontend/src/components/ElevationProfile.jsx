import { useEffect, useMemo, useRef, useState } from "react";
import {
  GRADE_BANDS, gradeColor, profileGrades, nearestIndex, formatDistance, formatMeters, formatGrade,
} from "../lib/routes";

const HEIGHT = 180;
const BAND_WINDOW_M = 500;   // pasma kolorów: nachylenie uśrednione na dłuższym odcinku
const PAD = { top: 12, right: 12, bottom: 24, left: 46 };

function niceStep(range, target) {
  const raw = range / target;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / mag;
  return (norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10) * mag;
}

function ticks(min, max, target) {
  const step = niceStep(max - min || 1, target);
  const out = [];
  for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) out.push(v);
  return out;
}

// Profil wysokości: oś X = dystans, oś Y = wysokość (wygładzona przez backend).
// profile: [[dystans_m, wysokość_m, lat, lon], …]; onActive(index|null) synchronizuje punkt na mapie.
export default function ElevationProfile({ profile, kind, activeIndex, onActive }) {
  const wrapRef = useRef(null);
  const [width, setWidth] = useState(600);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.max(240, entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const geo = useMemo(() => {
    const total = profile[profile.length - 1][0] || 1;
    const eles = profile.map(p => p[1]);
    const lo = Math.min(...eles), hi = Math.max(...eles);
    const margin = Math.max(10, (hi - lo) * 0.1);
    const yTicks = ticks(lo - margin, hi + margin, 3);
    const yMin = Math.min(yTicks[0], lo), yMax = Math.max(yTicks[yTicks.length - 1], hi);
    const innerW = width - PAD.left - PAD.right;
    const innerH = HEIGHT - PAD.top - PAD.bottom;
    const x = d => PAD.left + (d / total) * innerW;
    const y = e => PAD.top + (1 - (e - yMin) / (yMax - yMin || 1)) * innerH;
    const base = PAD.top + innerH;
    const pts = profile.map(p => [x(p[0]), y(p[1])]);
    const line = "M" + pts.map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join("L");

    // Rower: obszar pod profilem pocięty na odcinki tego samego progu nachylenia
    let bands = null;
    if (kind === "bike") {
      const colors = profileGrades(profile, BAND_WINDOW_M).map(gradeColor);
      // Odcinki tego samego koloru; krótsze niż ~1% trasy doklejamy do poprzedniego,
      // żeby wahania przy progu nie robiły „pasków”
      const runs = [];
      for (let i = 0; i < colors.length; i++) {
        const last = runs[runs.length - 1];
        if (last && last.color === colors[i]) last.end = i;
        else runs.push({ color: colors[i], start: i, end: i });
      }
      const minRun = Math.max(BAND_WINDOW_M, total * 0.01);
      const merged = [];
      for (const r of runs) {
        const prev = merged[merged.length - 1];
        if (prev && (profile[r.end][0] - profile[r.start][0] < minRun || prev.color === r.color)) prev.end = r.end;
        else merged.push({ ...r });
      }
      bands = merged.map(r => {
        const seg = pts.slice(r.start, Math.min(r.end + 2, pts.length));
        return {
          color: r.color,
          d: `M${seg[0][0]},${base}L` + seg.map(p => `${p[0]},${p[1]}`).join("L")
            + `L${seg[seg.length - 1][0]},${base}Z`,
        };
      });
    }
    const area = `${line}L${pts[pts.length - 1][0]},${base}L${pts[0][0]},${base}Z`;
    const kmStep = niceStep(total / 1000, Math.max(2, Math.floor(innerW / 90)));
    const xTicks = ticks(0, total / 1000, total / 1000 / kmStep).map(k => k * 1000);
    return { total, x, y, yTicks, xTicks, line, area, bands, base, innerW };
  }, [profile, kind, width]);

  const grades = useMemo(() => (kind === "bike" ? profileGrades(profile) : null), [profile, kind]);

  function pick(e) {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * width;
    const d = ((px - PAD.left) / geo.innerW) * geo.total;
    onActive(nearestIndex(profile, Math.min(geo.total, Math.max(0, d))));
  }

  const active = activeIndex != null ? profile[activeIndex] : null;
  const ax = active ? geo.x(active[0]) : 0;
  const ay = active ? geo.y(active[1]) : 0;

  return (
    <div className="elevation" ref={wrapRef}>
      <svg
        className="elevation-svg"
        viewBox={`0 0 ${width} ${HEIGHT}`}
        width="100%" height={HEIGHT}
        role="img"
        aria-label={`Profil wysokości: ${formatDistance(geo.total)}, od ${formatMeters(Math.min(...profile.map(p => p[1])))} do ${formatMeters(Math.max(...profile.map(p => p[1])))}`}
        onPointerDown={pick}
        onPointerMove={e => { if (e.pointerType === "mouse" || e.buttons) pick(e); }}
        onPointerLeave={e => { if (e.pointerType === "mouse") onActive(null); }}
      >
        {geo.yTicks.map(t => (
          <g key={t}>
            <line className="elevation-grid" x1={PAD.left} x2={width - PAD.right} y1={geo.y(t)} y2={geo.y(t)} />
            <text className="elevation-tick" x={PAD.left - 8} y={geo.y(t)} textAnchor="end" dominantBaseline="middle">
              {Math.round(t).toLocaleString("pl-PL")}
            </text>
          </g>
        ))}
        {geo.xTicks.map(t => (
          <text key={t} className="elevation-tick" x={geo.x(t)} y={HEIGHT - 6}
            textAnchor={t === 0 ? "start" : "middle"}>
            {(t / 1000).toLocaleString("pl-PL")}{t === 0 ? " km" : ""}
          </text>
        ))}

        {geo.bands
          ? geo.bands.map((b, i) => <path key={i} d={b.d} fill={b.color} stroke={b.color} strokeWidth={0.75} />)
          : <path className="elevation-area" d={geo.area} />}
        <path className={`elevation-line ${geo.bands ? "on-bands" : ""}`} d={geo.line} />

        {active && (
          <g className="elevation-cursor">
            <line x1={ax} x2={ax} y1={PAD.top} y2={geo.base} />
            <circle cx={ax} cy={ay} r={5} />
          </g>
        )}
      </svg>

      {active && (
        <div className="elevation-tooltip"
          style={{ left: `${(ax / width) * 100}%`, transform: `translateX(${ax / width > 0.6 ? "-105%" : "5%"})` }}>
          <strong>{formatDistance(active[0])}</strong>
          <span>{formatMeters(active[1])}</span>
          {grades && <span>{formatGrade(grades[activeIndex])}</span>}
        </div>
      )}

      {kind === "bike" && (
        <div className="elevation-legend" aria-label="Nachylenie">
          <span className="elevation-legend-title">Nachylenie podjazdu</span>
          {GRADE_BANDS.map(b => (
            <span key={b.label} className="elevation-legend-item">
              <i style={{ background: b.color }} />{b.label}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
