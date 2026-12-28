import { useEffect, useId, useMemo, useRef, useState } from "react";
import { LuArrowUp } from "react-icons/lu";
import { GRADE_BANDS, nearestIndex, formatDistance, formatMeters, formatGrade } from "../lib/routes";
import { smoothProfile, elevationScale, routeGrades, climbGrades, gradeRuns } from "../lib/profile";
import { useDrawOnce } from "./useEnterOnce";
import ProfileDot, { rideToSummit } from "./ProfileDot";

const PHONE = "(max-width: 640px)";   // jak .card w App.css: wykres od krawędzi do krawędzi karty
const EDGE = 16;                      // margines podpisów na telefonie = padding karty
const TOP = 30, BOTTOM = 24;          // miejsce na podpis szczytu i na oś X
const LABEL_SHIFT = 100;              // najdalsze przesunięcie podpisu osi Y od krawędzi (telefon)
const DRAG_PX = 5;                    // od tylu px ruch palca w poziomie przesuwa odczyt

function niceStep(range, target) {
  const raw = range / target;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / mag;
  return (norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10) * mag;
}

function kmTicks(total, innerW) {
  const km = total / 1000;
  const step = niceStep(km, Math.max(2, Math.floor(innerW / 90)));
  return Array.from({ length: Math.floor(km / step + 1e-9) + 1 }, (_, i) => i * step * 1000);
}

const pathOf = pts => "M" + pts.map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join("L");

// Wysokość linii w dowolnym x (interpolacja między punktami)
function lineY(pts, x) {
  const i = Math.max(1, pts.findIndex(p => p[0] >= x));
  const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
  return x1 > x0 ? y0 + ((y1 - y0) * Math.min(1, Math.max(0, (x - x0) / (x1 - x0)))) : y1;
}

// Podpisy osi Y na telefonie stoją na wykresie, nad liniami siatki. Wybiera stronę (dla wszystkich
// tę samą), gdzie nie przecina ich linia profilu; gdy to nie wystarcza, podpis przesuwa się
// wzdłuż siatki do pierwszego wolnego miejsca.
function placeLabels(ys, lines, width) {
  const crossed = (x1, x2, y1, y2) => {
    for (let x = x1; x <= x2; x += 2) {
      for (const { pts } of lines) {
        if (x < pts[0][0] || x > pts[pts.length - 1][0]) continue;
        const y = lineY(pts, x);
        if (y > y1 && y < y2) return 1;
      }
    }
    return 0;
  };
  const sides = ["start", "end"].map(anchor => {
    const place = y => {
      for (let shift = 0; shift <= LABEL_SHIFT; shift += 4) {
        const x = anchor === "start" ? EDGE + shift : width - EDGE - shift;
        const [x1, x2] = anchor === "start" ? [x - 2, x + 38] : [x - 38, x + 2];
        if (!crossed(x1, x2, y - 17, y - 2)) return { x, y: y - 5, anchor, cost: shift };
      }
      return { x: anchor === "start" ? EDGE : width - EDGE, y: y - 5, anchor, cost: 2 * LABEL_SHIFT };
    };
    const labels = ys.map(place);
    return { labels, cost: labels.reduce((sum, l) => sum + l.cost, 0) };
  });
  return (sides[1].cost < sides[0].cost ? sides[1] : sides[0]).labels;
}

// Profil wysokości: oś X = dystans, oś Y = wysokość. Linia jest wygładzona do szerokości wykresu
// (lib/profile.js), a wiersz odczytu nad wykresem pokazuje wartości z oryginalnych danych.
// series: [{ profile: [[dystans_m, wysokość_m, lat, lon], …], stats: trasa z API, color?, dashed?, label? }]
// — jedna trasa albo dwie w porównaniu (wspólne osie). onActive(dystans|null) synchronizuje punkty na mapie.
// drawId: klucz jednorazowego rysowania od startu do mety (bez niego profil jest od razu gotowy).
export default function ElevationProfile({ series, kind, activeDistance, onActive, drawId }) {
  const [wrap, setWrap] = useState(null);
  const [plot, setPlot] = useState(null);
  const [{ width, phone }, setSize] = useState({ width: 600, phone: false });
  const gradientId = `profil${useId().replace(/:/g, "")}`;
  const single = series.length === 1;

  useEffect(() => {
    if (!plot) return;
    const ro = new ResizeObserver(([entry]) =>
      setSize({ width: Math.max(240, entry.contentRect.width), phone: window.matchMedia(PHONE).matches }));
    ro.observe(plot);
    return () => ro.disconnect();
  }, [plot]);

  const height = phone ? 200 : 220;
  const left = phone ? 0 : 58, right = phone ? 0 : 12;

  const grades = useMemo(() => (single ? routeGrades(series[0].profile) : null), [series, single]);

  const geo = useMemo(() => {
    const total = Math.max(...series.map(s => s.profile[s.profile.length - 1][0])) || 1;
    const eles = series.flatMap(s => s.profile.map(p => p[1]));
    const lo = Math.min(...eles);
    const hi = Math.max(...eles, ...series.map(s => s.stats?.max_ele_m ?? -Infinity));
    const { min, max, ticks } = elevationScale(lo, hi);
    const innerW = width - left - right;
    const innerH = height - TOP - BOTTOM;
    const base = TOP + innerH;
    const x = d => left + (d / total) * innerW;
    const y = e => TOP + (1 - (e - min) / (max - min)) * innerH;

    const lines = series.map(s => {
      const { points, top } = smoothProfile(s.profile, {
        metersPerPx: total / innerW, pxPerMeter: innerH / (max - min), maxEle: s.stats?.max_ele_m,
      });
      const pts = points.map(p => [x(p[0]), y(p[1])]);
      return { pts, top, d: pathOf(pts) };
    });

    // Linia między x1 a x2 i obszar pod nią
    const part = (pts, x1, x2) =>
      [[x1, lineY(pts, x1)], ...pts.filter(p => p[0] > x1 && p[0] < x2), [x2, lineY(pts, x2)]];
    const area = (pts, x1, x2) => `${pathOf([[x1, base], ...part(pts, x1, x2), [x2, base]])}Z`;

    // Rower (pojedyncza trasa): kolory nachylenia, tylko gdy trasa ma odcinki od 3%
    let fills = [];
    if (single) {
      const { profile } = series[0];
      const { pts } = lines[0];
      const runs = kind === "bike" ? gradeRuns(profile, climbGrades(profile, grades), total / innerW) : [];
      fills = runs.length
        ? runs.map(r => ({
          band: r.band, d: area(pts, x(r.from), x(r.to)),
          line: r.band > 0 ? pathOf(part(pts, x(r.from), x(r.to))) : null,   // sama linia też w kolorze progu
        }))
        : [{ band: null, d: area(pts, x(0), x(total)) }];
    }
    const labels = phone
      ? placeLabels(ticks.map(y), lines, width)
      : ticks.map(t => ({ x: left - 8, y: y(t), anchor: "end" }));
    const peakY = Math.min(...lines.flatMap(l => l.pts.map(p => p[1])));   // gradient zaczyna się przy szczycie linii
    const bands = GRADE_BANDS.map((b, i) => ({ ...b, i })).filter(b => fills.some(f => f.band === b.i));
    return { total, lo, hi, x, y, base, innerW, yTicks: ticks, xTicks: kmTicks(total, innerW), lines, fills, bands, labels, peakY };
  }, [series, single, kind, grades, width, height, left, right, phone]);

  // Start, gdy widać już sporą część wykresu — na telefonie profil jest pod mapą.
  // Kropka tylko przy jednej trasie: w porównaniu pomarańczowy oznacza trasę B.
  const dot = useRef(null);
  const main = geo.lines[0];
  useDrawOnce(wrap, drawId, { minRatio: 0.4, onRun: () => rideToSummit(dot.current, main.pts, main.top, width, height) });

  function pick(e) {
    const rect = e.currentTarget.getBoundingClientRect();
    const d = ((e.clientX - rect.left - left) / geo.innerW) * geo.total;
    onActive(Math.min(geo.total, Math.max(0, d)));
  }

  // Dotyk: w pionie strona przewija się jak zwykle (touch-action: pan-y) i odczyt się nie zmienia,
  // ruch w poziomie przesuwa odczyt, stuknięcie go ustawia. Mysz działa od razu.
  const touch = useRef(null);
  const handlers = {
    onPointerDown: e => {
      if (e.pointerType === "mouse") pick(e);
      else touch.current = { x: e.clientX, y: e.clientY, dragging: false };
    },
    onPointerMove: e => {
      if (e.pointerType === "mouse") { pick(e); return; }
      const t = touch.current;
      if (!t) return;
      const dx = Math.abs(e.clientX - t.x), dy = Math.abs(e.clientY - t.y);
      if (!t.dragging && dx > DRAG_PX && dx > dy) t.dragging = true;
      if (t.dragging) pick(e);
    },
    onPointerUp: e => {
      const t = touch.current;
      touch.current = null;
      if (t && !t.dragging && Math.hypot(e.clientX - t.x, e.clientY - t.y) <= DRAG_PX * 2) pick(e);
    },
    onPointerCancel: () => { touch.current = null; },   // przeglądarka przejęła gest: przewijanie
    onPointerLeave: e => { if (e.pointerType === "mouse") onActive(null); },
  };

  // Punkt każdej serii w aktywnym dystansie (seria krótsza niż ten dystans — brak punktu)
  const isActive = activeDistance != null;
  const ax = isActive ? geo.x(Math.min(activeDistance, geo.total)) : 0;
  const active = series.map(s => {
    if (!isActive || activeDistance > s.profile[s.profile.length - 1][0] + 1) return null;
    return nearestIndex(s.profile, activeDistance);
  });

  const summitX = main.pts[main.top][0];
  const labelEdge = phone ? 52 : 40;   // pół szerokości podpisu + margines, żeby nie wyszedł poza kartę

  return (
    <div className="elevation" ref={setWrap}>
      <div className="elevation-readout">
        {series.map((s, i) => (
          <div key={i} className="elevation-readout-row">
            {!single && <span className="elevation-readout-name"><i style={{ background: s.color }} />{s.label}</span>}
            {!isActive ? (
              <>
                <strong>{formatDistance(s.stats.distance_m)}</strong>
                <span><LuArrowUp size={14} aria-label="podejścia" /> {formatMeters(s.stats.ascent_m)}</span>
                <span>maks. {formatMeters(s.stats.max_ele_m)}</span>
              </>
            ) : active[i] == null ? <span>poza trasą</span> : (
              <>
                <strong>{formatDistance(activeDistance)}</strong>
                <span>{formatMeters(s.profile[active[i]][1])}</span>
                {grades && <span>nachylenie {formatGrade(grades[active[i]])}</span>}
              </>
            )}
          </div>
        ))}
      </div>

      <div className="elevation-plot" ref={setPlot}>
        <svg
          className="elevation-svg"
          viewBox={`0 0 ${width} ${height}`}
          width="100%" height={height}
          role="img"
          aria-label={`Profil wysokości: ${formatDistance(geo.total)}, od ${formatMeters(geo.lo)} do ${formatMeters(geo.hi)}`}
          {...handlers}
        >
          <defs>
            {geo.fills.length > 0 && (geo.bands.length ? geo.bands : [{ i: "area" }]).map(b => (
              <linearGradient key={b.i} id={`${gradientId}-${b.i}`} gradientUnits="userSpaceOnUse"
                x1="0" x2="0" y1={geo.peakY} y2={geo.base}
                className={b.color ? "elevation-fade band" : "elevation-fade"} style={b.color ? { color: b.color } : undefined}>
                <stop offset="0" /><stop offset="1" />
              </linearGradient>
            ))}
          </defs>

          {geo.yTicks.map(t => (
            <line key={t} className="elevation-grid" x1={left} x2={width - right} y1={geo.y(t)} y2={geo.y(t)} />
          ))}
          {geo.xTicks.map(t => {
            const x = geo.x(t);
            const atEnd = x > width - 24;
            return (
              <text key={t} className="elevation-tick" y={height - 6}
                x={t === 0 ? Math.max(x, phone ? EDGE : 0) : atEnd ? width - (phone ? EDGE : 0) : x}
                textAnchor={t === 0 ? "start" : atEnd ? "end" : "middle"}>
                {(t / 1000).toLocaleString("pl-PL")}{t === 0 ? " km" : ""}
              </text>
            );
          })}

          {/* Grupa wypełnienia także w porównaniu (pusta): koniec jej animacji kończy rysowanie */}
          <g className="draw-fill">
            {geo.fills.map((f, i) => <path key={i} d={f.d} fill={`url(#${gradientId}-${f.band ?? "area"})`} />)}
          </g>
          {/* Na telefonie podpisy osi stoją na wykresie, nad liniami siatki; linia profilu przechodzi nad nimi */}
          {geo.yTicks.map((t, i) => (
            <text key={t} className="elevation-tick on-plot"
              x={geo.labels[i].x} y={geo.labels[i].y} textAnchor={geo.labels[i].anchor}
              dominantBaseline={phone ? "auto" : "middle"}>
              {formatMeters(t)}
            </text>
          ))}
          <g className="draw-line">
            {geo.lines.map((l, i) => (
              <path key={i} className="elevation-line" d={l.d}
                style={series[i].color ? { stroke: series[i].color } : undefined}
                strokeDasharray={series[i].dashed ? "7 5" : undefined} />
            ))}
            {geo.fills.map((f, i) => f.line && (
              <path key={`g${i}`} className="elevation-line steep" d={f.line} style={{ stroke: GRADE_BANDS[f.band].color }} />
            ))}
          </g>

          {single && (
            <g className="draw-fill">
              <text className="elevation-summit" textAnchor="middle"
                x={Math.min(width - labelEdge, Math.max(labelEdge, summitX))} y={main.pts[main.top][1] - 11}>
                maks. {formatMeters(series[0].stats?.max_ele_m ?? geo.hi)}
              </text>
            </g>
          )}

          {isActive && (
            <g className="elevation-cursor">
              <line x1={ax} x2={ax} y1={TOP} y2={geo.base} />
              {geo.lines.map((l, i) => active[i] != null && (
                <circle key={i} cx={ax} cy={lineY(l.pts, ax)} r={5}
                  style={series[i].color ? { fill: series[i].color } : undefined} />
              ))}
            </g>
          )}
        </svg>
        {single && <ProfileDot ref={dot} pts={main.pts} top={main.top} width={width} height={height} />}
      </div>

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

      {geo.bands.length > 0 && (
        <div className="elevation-legend" aria-label="Nachylenie">
          <span className="elevation-legend-title">Nachylenie podjazdu</span>
          {geo.bands.map(b => (
            <span key={b.label} className="elevation-legend-item">
              <i style={{ background: b.color }} />{b.label}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
