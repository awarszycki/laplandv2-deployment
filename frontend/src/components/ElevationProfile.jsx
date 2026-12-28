import { useEffect, useMemo, useRef, useState } from "react";
import {
  GRADE_BANDS, gradeColor, profileGrades, nearestIndex, formatDistance, formatMeters, formatGrade,
} from "../lib/routes";
import { useDrawOnce } from "./useEnterOnce";
import ProfileDot, { rideToSummit } from "./ProfileDot";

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
// series: [{ profile: [[dystans_m, wysokość_m, lat, lon], …], color?, dashed?, label? }] — jedna trasa
// albo dwie w porównaniu (wspólne osie). onActive(dystans|null) synchronizuje punkty na mapie.
// drawId: klucz jednorazowego rysowania od startu do mety (bez niego profil jest od razu gotowy).
export default function ElevationProfile({ series, kind, activeDistance, onActive, drawId }) {
  const [wrap, setWrap] = useState(null);
  const [width, setWidth] = useState(600);
  const single = series.length === 1;

  useEffect(() => {
    if (!wrap) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.max(240, entry.contentRect.width)));
    ro.observe(wrap);
    return () => ro.disconnect();
  }, [wrap]);

  const geo = useMemo(() => {
    const total = Math.max(...series.map(s => s.profile[s.profile.length - 1][0])) || 1;
    const eles = series.flatMap(s => s.profile.map(p => p[1]));
    const lo = Math.min(...eles), hi = Math.max(...eles);
    const margin = Math.max(10, (hi - lo) * 0.1);
    const yTicks = ticks(lo - margin, hi + margin, 3);
    const yMin = Math.min(yTicks[0], lo), yMax = Math.max(yTicks[yTicks.length - 1], hi);
    const innerW = width - PAD.left - PAD.right;
    const innerH = HEIGHT - PAD.top - PAD.bottom;
    const x = d => PAD.left + (d / total) * innerW;
    const y = e => PAD.top + (1 - (e - yMin) / (yMax - yMin || 1)) * innerH;
    const base = PAD.top + innerH;

    const paths = series.map(s => {
      const pts = s.profile.map(p => [x(p[0]), y(p[1])]);
      const line = "M" + pts.map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join("L");
      const area = `${line}L${pts[pts.length - 1][0]},${base}L${pts[0][0]},${base}Z`;
      return { pts, line, area };
    });

    // Rower (pojedyncza trasa): obszar pod profilem pocięty na odcinki tego samego progu nachylenia
    let bands = null;
    if (single && kind === "bike") {
      const profile = series[0].profile;
      const pts = paths[0].pts;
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
    const kmStep = niceStep(total / 1000, Math.max(2, Math.floor(innerW / 90)));
    const xTicks = ticks(0, total / 1000, total / 1000 / kmStep).map(k => k * 1000);
    return { total, lo, hi, x, y, yTicks, xTicks, paths, bands, base, innerW };
  }, [series, single, kind, width]);

  // Start, gdy widać już sporą część wykresu — na telefonie profil jest pod mapą.
  // Kropka tylko przy jednej trasie: w porównaniu pomarańczowy oznacza trasę B.
  const dot = useRef(null);
  useDrawOnce(wrap, drawId, { minRatio: 0.4, onRun: () => rideToSummit(dot.current, geo.paths[0].pts, width, HEIGHT) });

  const grades = useMemo(
    () => (single && kind === "bike" ? profileGrades(series[0].profile) : null),
    [series, single, kind],
  );

  function pick(e) {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * width;
    const d = ((px - PAD.left) / geo.innerW) * geo.total;
    onActive(Math.min(geo.total, Math.max(0, d)));
  }

  // Punkt każdej serii w aktywnym dystansie (seria krótsza niż ten dystans — brak punktu)
  const active = activeDistance == null ? [] : series.map(s => {
    const last = s.profile[s.profile.length - 1][0];
    if (activeDistance > last + 1) return null;
    const i = nearestIndex(s.profile, activeDistance);
    return { i, point: s.profile[i] };
  });
  const ax = activeDistance == null ? 0 : geo.x(Math.min(activeDistance, geo.total));

  return (
    <div className="elevation" ref={setWrap}>
      <div className="elevation-plot">
        <svg
          className="elevation-svg"
          viewBox={`0 0 ${width} ${HEIGHT}`}
          width="100%" height={HEIGHT}
          role="img"
          aria-label={`Profil wysokości: ${formatDistance(geo.total)}, od ${formatMeters(geo.lo)} do ${formatMeters(geo.hi)}`}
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

          {/* Grupa wypełnienia także w porównaniu (pusta): koniec jej animacji kończy rysowanie */}
          <g className="draw-fill">
            {geo.bands
              ? geo.bands.map((b, i) => <path key={i} d={b.d} fill={b.color} stroke={b.color} strokeWidth={0.75} />)
              : single && <path className="elevation-area" d={geo.paths[0].area} />}
          </g>
          <g className="draw-line">
            {geo.paths.map((p, i) => (
              <path key={i} className={`elevation-line ${geo.bands ? "on-bands" : ""}`} d={p.line}
                style={series[i].color ? { stroke: series[i].color } : undefined}
                strokeDasharray={series[i].dashed ? "7 5" : undefined} />
            ))}
          </g>

          {activeDistance != null && (
            <g className="elevation-cursor">
              <line x1={ax} x2={ax} y1={PAD.top} y2={geo.base} />
              {active.map((a, i) => a && (
                <circle key={i} cx={geo.x(a.point[0])} cy={geo.y(a.point[1])} r={5}
                  style={series[i].color ? { fill: series[i].color } : undefined} />
              ))}
            </g>
          )}
        </svg>
        {single && <ProfileDot ref={dot} pts={geo.paths[0].pts} width={width} height={HEIGHT} />}
      </div>

      {activeDistance != null && (
        <div className="elevation-tooltip"
          style={{ left: `${(ax / width) * 100}%`, transform: `translateX(${ax / width > 0.6 ? "-105%" : "5%"})` }}>
          <strong>{formatDistance(activeDistance)}</strong>
          {active.map((a, i) => a && (
            <span key={i} className="elevation-tooltip-value">
              {!single && <i style={{ background: series[i].color }} />}
              {!single && series[i].label ? `${series[i].label} ` : ""}{formatMeters(a.point[1])}
            </span>
          ))}
          {grades && active[0] && <span>{formatGrade(grades[active[0].i])}</span>}
        </div>
      )}

      {!single && (
        <div className="elevation-legend" aria-label="Trasy">
          {series.map((s, i) => (
            <span key={i} className="elevation-legend-item">
              <svg width="22" height="8" aria-hidden="true">
                <line x1="1" x2="21" y1="4" y2="4" stroke={s.color} strokeWidth="3"
                  strokeDasharray={s.dashed ? "5 3" : undefined} />
              </svg>
              {s.legend || s.label}
            </span>
          ))}
        </div>
      )}

      {single && kind === "bike" && (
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
