import { useState, useMemo, useEffect, useLayoutEffect, useRef } from "react";
import { LuRoute, LuPlus, LuArrowUp, LuClock, LuGitBranch, LuThumbsUp, LuMessageSquare, LuCircleCheck } from "react-icons/lu";
import RouteDetail from "./RouteDetail";
import RouteCompare from "./RouteCompare";
import RouteForm from "./RouteForm";
import GpxMap from "./GpxMap";
import { KindBadge, dayLabel } from "./RouteBadges";
import {
  ROUTE_KINDS, estimateMinutes, formatDistance, formatDuration, formatMeters, versionsLabel,
  isSelected, voteCount,
} from "../lib/routes";
import { elevationScale, smoothProfile } from "../lib/profile";
import Reveal from "./Reveal";
import { useDrawOnce } from "./useEnterOnce";
import ProfileDot, { rideToSummit } from "./ProfileDot";
import { FreshSweep } from "./LightSweep";
import SectionIcon from "./SectionIcon";

const NO_DAY = "none";   // filtr „bez dnia”

const SPARK_W = 120, SPARK_H = 36;

// Ta sama skala (min. 150 m) i to samo wygładzanie co w dużym profilu
function sparkLine(route) {
  const values = route.profile_preview;
  if (!(values?.length > 1)) return null;
  const { min, max } = elevationScale(Math.min(...values), Math.max(...values, route.max_ele_m));
  const metersPerPx = route.distance_m / SPARK_W;
  const pxPerMeter = (SPARK_H - 6) / (max - min);
  const profile = values.map((v, i) => [(i / (values.length - 1)) * route.distance_m, v]);
  const { points, top } = smoothProfile(profile, { metersPerPx, pxPerMeter, maxEle: route.max_ele_m, peakGapPx: 2 });
  return { top, pts: points.map(([d, e]) => [d / metersPerPx, SPARK_H - 2 - (e - min) * pxPerMeter]) };
}

// Miniatura profilu wysokości na karcie (z ~60 wartości zapisanych w bazie)
function Sparkline({ route, drawId }) {
  const [el, setEl] = useState(null);
  const dot = useRef(null);
  const spark = useMemo(() => sparkLine(route), [route]);
  useDrawOnce(el, drawId, { onRun: () => rideToSummit(dot.current, spark.pts, spark.top, SPARK_W, SPARK_H) });
  if (!spark) return <div className="route-spark route-spark-empty">brak wysokości</div>;
  const line = "M" + spark.pts.map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join("L");
  return (
    <span ref={setEl} className="route-spark" aria-hidden="true">
      <svg viewBox={`0 0 ${SPARK_W} ${SPARK_H}`} preserveAspectRatio="none">
        <path className="route-spark-area draw-fill" d={`${line}L${SPARK_W},${SPARK_H}L0,${SPARK_H}Z`} />
        <path className="route-spark-line draw-line" d={line} />
      </svg>
      <ProfileDot ref={dot} pts={spark.pts} top={spark.top} width={SPARK_W} height={SPARK_H} />
    </span>
  );
}

// Wybrane warianty przypięte na górze, potem po dniu, najnowsze pierwsze
function sortRoutes(a, b) {
  if (isSelected(a) !== isSelected(b)) return isSelected(a) ? -1 : 1;
  const da = a.day_number ?? Infinity, db = b.day_number ?? Infinity;
  if (da !== db) return da - db;
  return b.id - a.id;
}

// Karta grupy tras: pokazuje wybrany wariant (jeśli wybrano wersję) albo trasę główną
function RouteCard({ route, root, versions, members, onOpen }) {
  const author = members.find(m => m.id === route.created_by_id)?.name;
  const selected = isSelected(route);
  return (
    <li>
      <button type="button" className={`route-card ${selected ? "selected" : ""}`} onClick={() => onOpen(route.id)}>
        <FreshSweep id={`route:${root.id}`} />
        {selected && (
          <span className="route-card-selected">
            <LuCircleCheck size={14} /> Wybrana{route.id !== root.id ? " wersja" : ""}
          </span>
        )}
        <div className="route-card-head">
          <span className="route-card-name">
            {route.name}
            {route.id !== root.id && <span className="route-card-parent">wersja trasy {root.name}</span>}
          </span>
          <span className="route-card-badges">
            <KindBadge kind={route.kind} />
            {route.day_number && <span className="badge badge-outline">{dayLabel(route.day_number)}</span>}
          </span>
        </div>
        <div className="route-card-body">
          <div className="route-card-stats">
            <span className="route-card-stat"><strong>{formatDistance(route.distance_m)}</strong></span>
            <span className="route-card-stat"><LuArrowUp size={14} /> {formatMeters(route.ascent_m)}</span>
            <span className="route-card-stat"><LuClock size={14} /> {formatDuration(estimateMinutes(route))}</span>
          </div>
          <Sparkline route={route} drawId={`spark:${route.id}`} />
        </div>
        <div className="route-card-meta">
          <span>{author ? `proponuje ${author}` : ""}</span>
          <span className="route-card-counters">
            {versions > 0 && <span className="route-card-versions"><LuGitBranch size={13} /> {versionsLabel(versions)}</span>}
            <span className="route-card-count" title="Głosy"><LuThumbsUp size={13} /> {voteCount(route)}</span>
            <span className="route-card-count" title="Komentarze"><LuMessageSquare size={13} /> {route.comment_count ?? 0}</span>
          </span>
        </div>
      </button>
    </li>
  );
}

// Widoki zakładki: lista → szczegóły trasy → porównanie dwóch wariantów / nowa wersja
export default function Trasy({
  projectId, members, routes, onAddRoute, onPatchRoute, onDeleteRoute,
  onVoteRoute, onSelectRoute, onAddComment, onDeleteComment, openRouteId, onRouteOpened,
}) {
  // null = lista; { type, … }. Trasa z Ekipy otwiera się od razu, bez mignięcia listy
  const [view, setView]           = useState(() => (openRouteId == null ? null : { type: "detail", id: openRouteId }));
  const [showForm, setShowForm]   = useState(false);
  const [filterKind, setFilterKind] = useState(null);
  const [filterDay, setFilterDay]   = useState(null);
  const returning  = useRef(openRouteId != null);   // lista pokaże się jako powrót: bez animacji, w tym samym miejscu
  const listScroll = useRef(0);

  // Otwarcie trasy z karty „Wybrane trasy” w Ekipie
  useEffect(() => {
    if (openRouteId == null) return;
    setView({ type: "detail", id: openRouteId });
    onRouteOpened();
  }, [openRouteId, onRouteOpened]);

  const roots = useMemo(() => routes.filter(r => r.parent_id == null), [routes]);
  // Dla każdej trasy głównej: wariant pokazywany na liście (wybrana wersja albo ona sama)
  const shown = useMemo(() => {
    const out = {};
    roots.forEach(r => { out[r.id] = r; });
    routes.forEach(r => { if (r.parent_id != null && isSelected(r)) out[r.parent_id] = r; });
    return out;
  }, [routes, roots]);
  const versionCount = useMemo(() => {
    const out = {};
    routes.forEach(r => { if (r.parent_id != null) out[r.parent_id] = (out[r.parent_id] || 0) + 1; });
    return out;
  }, [routes]);
  const days = useMemo(
    () => [...new Set(roots.map(r => r.day_number).filter(Boolean))].sort((a, b) => a - b),
    [roots],
  );
  const hasNoDay = roots.some(r => !r.day_number);
  const byId = id => routes.find(r => r.id === id);

  function go(next) {
    if (next) {
      if (!view) listScroll.current = window.scrollY;
      returning.current = true;
      window.scrollTo({ top: 0 });
    }
    setView(next);
  }

  // Powrót do listy: przewinięcie dopiero, gdy lista jest w DOM, przed malowaniem
  useLayoutEffect(() => {
    if (!view && returning.current) window.scrollTo({ top: listScroll.current });
  }, [view]);

  if (view?.type === "detail" && byId(view.id)) {
    const route = byId(view.id);
    return (
      <RouteDetail
        route={route}
        routes={routes}
        members={members}
        onBack={() => go(route.parent_id ? { type: "detail", id: route.parent_id } : null)}
        onOpen={id => go({ type: "detail", id })}
        onCompare={(a, b) => go({ type: "compare", a, b })}
        onPropose={() => go({ type: "propose", parentId: route.parent_id ?? route.id })}
        onPatch={data => onPatchRoute(route.id, data)}
        onVote={(memberId, vote) => onVoteRoute(route.id, memberId, vote)}
        onSelect={selected => onSelectRoute(route.id, selected)}
        onAddComment={(memberId, body) => onAddComment(route.id, memberId, body)}
        onDeleteComment={commentId => onDeleteComment(route.id, commentId)}
        projectId={projectId}
        onDelete={async () => {
          await onDeleteRoute(route.id);
          go(route.parent_id ? { type: "detail", id: route.parent_id } : null);
        }}
      />
    );
  }

  if (view?.type === "compare" && byId(view.a) && byId(view.b)) {
    return (
      <RouteCompare
        routes={routes}
        aId={view.a}
        bId={view.b}
        onChange={(a, b) => setView({ type: "compare", a, b })}
        onBack={() => go({ type: "detail", id: view.b })}
      />
    );
  }

  if (view?.type === "propose" && byId(view.parentId)) {
    const parent = byId(view.parentId);
    return (
      <RouteForm
        projectId={projectId}
        members={members}
        parent={parent}
        onAdd={onAddRoute}
        onClose={() => go({ type: "detail", id: parent.id })}
      />
    );
  }

  const filtered = roots
    .filter(r => (filterKind == null || r.kind === filterKind)
      && (filterDay == null || (filterDay === NO_DAY ? !r.day_number : r.day_number === filterDay)))
    .sort((a, b) => sortRoutes(shown[a.id], shown[b.id]));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
      {/* Pusty stan jest tylko tutaj: bez tras nie ma ani drugiego przycisku, ani pustej listy */}
      <GpxMap count={roots.length} auto={!returning.current}>
        {roots.length === 0 && !showForm && (
          <>
            <div>Nikt jeszcze nie zaproponował trasy</div>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowForm(true)}>
              <LuPlus size={16} /> Zaproponuj trasę
            </button>
          </>
        )}
      </GpxMap>

      {showForm ? (
        <RouteForm projectId={projectId} members={members} onAdd={onAddRoute} onClose={() => setShowForm(false)} />
      ) : roots.length > 0 && (
        <button className="btn btn-primary route-add-btn" onClick={() => setShowForm(true)}>
          <LuPlus size={18} /> Zaproponuj trasę
        </button>
      )}

      {roots.length > 0 && <Reveal id="trasy-lista" className="card">
        <div className="card-title">
          <SectionIcon name="routes" /> Trasy wyprawy ({roots.length})
        </div>

        <div className="filter-panel attachment-filters">
          <div className="payer-select-wrap">
            <button className={`chip chip-sm ${filterKind == null ? "active" : ""}`} onClick={() => setFilterKind(null)}>Wszystkie</button>
            {ROUTE_KINDS.map(k => (
              <button key={k.id} className={`chip chip-sm ${filterKind === k.id ? "active" : ""}`}
                onClick={() => setFilterKind(k.id)}>{k.label}</button>
            ))}
          </div>
          {(days.length > 0) && (
            <div className="payer-select-wrap">
              <button className={`chip chip-sm ${filterDay == null ? "active" : ""}`} onClick={() => setFilterDay(null)}>Każdy dzień</button>
              {days.map(d => (
                <button key={d} className={`chip chip-sm ${filterDay === d ? "active" : ""}`}
                  onClick={() => setFilterDay(d)}>{dayLabel(d)}</button>
              ))}
              {hasNoDay && (
                <button className={`chip chip-sm ${filterDay === NO_DAY ? "active" : ""}`}
                  onClick={() => setFilterDay(NO_DAY)}>Bez dnia</button>
              )}
            </div>
          )}
        </div>

        {filtered.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon"><LuRoute size={30} /></div>
            <div>Brak tras dla wybranych filtrów</div>
          </div>
        ) : (
          <ul className="route-list">
            {filtered.map(r => (
              <RouteCard key={r.id} route={shown[r.id]} root={r} versions={versionCount[r.id] || 0} members={members}
                onOpen={id => go({ type: "detail", id })} />
            ))}
          </ul>
        )}
      </Reveal>}
    </div>
  );
}
