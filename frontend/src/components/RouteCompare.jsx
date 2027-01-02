import { useMemo, useState } from "react";
import { LuChevronLeft, LuArrowLeftRight } from "react-icons/lu";
import RouteMap from "./RouteMap";
import ElevationProfile from "./ElevationProfile";
import SectionIcon from "./SectionIcon";
import useTrack from "./useTrack";
import {
  COMPARE_COLORS, routeGroup, estimateMinutes, nearestIndex, voteCount,
  formatDistance, formatDuration, formatMeters, formatGrade, formatDelta,
} from "../lib/routes";

const SIDES = ["A", "B"];

function optionLabel(route, rootId) {
  return route.id === rootId ? `Oryginał: ${route.name}` : route.name;
}

// Wiersze tabeli różnic; diff = B − A, sformatowane ze znakiem
function rows(a, b) {
  const out = [
    { label: "Dystans", a: a.distance_m, b: b.distance_m, format: formatDistance },
    { label: "Podejścia", a: a.ascent_m, b: b.ascent_m, format: formatMeters },
    { label: "Zejścia", a: a.descent_m, b: b.descent_m, format: formatMeters },
    { label: "Czas (szac.)", a: estimateMinutes(a), b: estimateMinutes(b), format: formatDuration },
    { label: "Maks. wysokość", a: a.max_ele_m, b: b.max_ele_m, format: formatMeters },
    { label: "Głosy", a: voteCount(a), b: voteCount(b), format: v => String(v) },
  ];
  if (a.kind === "bike") {
    out.push({ label: "Maks. nachylenie", a: Number(a.max_grade_pct), b: Number(b.max_grade_pct), format: formatGrade });
  }
  return out;
}

export default function RouteCompare({ routes, aId, bId, onChange, onBack }) {
  const a = routes.find(r => r.id === aId);
  const b = routes.find(r => r.id === bId);
  const group = useMemo(() => routeGroup(routes, a), [routes, a]);
  const rootId = group[0]?.id;
  const { track: ta, error: ea } = useTrack(a);
  const { track: tb, error: eb } = useTrack(b);
  const [active, setActive] = useState(null);   // dystans w metrach

  const pair = [{ route: a, track: ta }, { route: b, track: tb }];
  const ready = ta && tb;
  const hasElevation = ready && ta.profile[0]?.[1] != null && tb.profile[0]?.[1] != null;

  const tracks = useMemo(() => (ready ? [
    { line: ta.line, color: COMPARE_COLORS[0] },
    { line: tb.line, color: COMPARE_COLORS[1], dashed: true },
  ] : []), [ready, ta, tb]);
  const series = useMemo(() => (ready ? [
    { profile: ta.profile, stats: a, color: COMPARE_COLORS[0], label: "A", legend: `A · ${a.name}` },
    { profile: tb.profile, stats: b, color: COMPARE_COLORS[1], label: "B", legend: `B · ${b.name}`, dashed: true },
  ] : []), [ready, ta, tb, a, b]);
  const highlights = active == null || !ready ? [] : pair.flatMap(({ track }, i) => {
    const last = track.profile[track.profile.length - 1][0];
    if (active > last + 1) return [];
    return [{ pos: track.profile[nearestIndex(track.profile, active)].slice(2, 4), color: COMPARE_COLORS[i] }];
  });

  return (
    <div className="route-detail">
      <button className="btn btn-ghost btn-sm route-back" onClick={onBack}>
        <LuChevronLeft size={16} /> Wróć do trasy
      </button>

      <div className="route-detail-head">
        <h2 className="route-detail-title"><SectionIcon name="compare" /> Porównanie tras</h2>
      </div>

      <div className="card route-compare-pick">
        {pair.map(({ route }, i) => (
          <div key={SIDES[i]} className="route-compare-side">
            <label className="form-label" htmlFor={`compare-${SIDES[i]}`}>
              <svg width="22" height="8" aria-hidden="true">
                <line x1="1" x2="21" y1="4" y2="4" stroke={COMPARE_COLORS[i]} strokeWidth="3"
                  strokeDasharray={i === 1 ? "5 3" : undefined} />
              </svg>
              Trasa {SIDES[i]}
            </label>
            <select id={`compare-${SIDES[i]}`} value={route.id}
              onChange={e => {
                const id = Number(e.target.value);
                onChange(i === 0 ? id : aId, i === 1 ? id : bId);
              }}>
              {group.map(r => (
                <option key={r.id} value={r.id} disabled={r.id === pair[1 - i].route.id}>
                  {optionLabel(r, rootId)}
                </option>
              ))}
            </select>
          </div>
        ))}
        <button type="button" className="btn-icon-action route-compare-swap" title="Zamień A i B"
          onClick={() => onChange(bId, aId)}>
          <LuArrowLeftRight size={16} />
        </button>
      </div>

      <div className="route-map-wrap">
        {ready ? <RouteMap tracks={tracks} highlights={highlights} />
          : <div className="route-map route-map-placeholder">
              {ea || eb || <><div className="spinner" /> Wczytywanie tras…</>}
            </div>}
      </div>

      <div className="card">
        <table className="route-compare-table">
          <thead>
            <tr>
              <th scope="col"><span className="sr-only">Statystyka</span></th>
              <th scope="col">A</th>
              <th scope="col">B</th>
              <th scope="col">Różnica</th>
            </tr>
          </thead>
          <tbody>
            {rows(a, b).map(r => {
              const known = r.a != null && r.b != null && !Number.isNaN(r.a) && !Number.isNaN(r.b);
              return (
                <tr key={r.label}>
                  <th scope="row">{r.label}</th>
                  <td>{r.a == null || Number.isNaN(r.a) ? "—" : r.format(r.a)}</td>
                  <td>{r.b == null || Number.isNaN(r.b) ? "—" : r.format(r.b)}</td>
                  <td className="route-compare-diff">{known ? formatDelta(r.b - r.a, r.format) : "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div className="attachment-hint">Różnica = B − A. Czas pieszo wg normy DIN 33466, rowerem ze średniej prędkości trasy.</div>
      </div>

      <div className="card">
        <div className="card-title"><SectionIcon name="profile" /> Profile wysokości</div>
        {hasElevation && (
          <ElevationProfile series={series} kind={a.kind} activeDistance={active} onActive={setActive}
            drawId={`porownanie:${a.id}:${b.id}`} />
        )}
        {ready && !hasElevation && <div className="empty-state">Co najmniej jedna z tras nie ma danych wysokości</div>}
        {!ready && !(ea || eb) && <div className="empty-state">Wczytywanie…</div>}
        {hasElevation && <div className="attachment-hint">Oś pozioma to dystans od startu każdej trasy — punkty na mapie pokazują to samo miejsce na profilu.</div>}
      </div>
    </div>
  );
}
