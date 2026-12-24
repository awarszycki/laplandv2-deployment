import { useState, useRef, useMemo } from "react";
import { LuRoute, LuFolderOpen, LuX, LuPlus, LuArrowUp, LuClock } from "react-icons/lu";
import RouteDetail from "./RouteDetail";
import { KindBadge, KIND_ICON, dayLabel } from "./RouteBadges";
import { formatSize } from "../lib/attachments";
import { loadCurrentMember, saveCurrentMember } from "../lib/identity";
import {
  ROUTE_KINDS, MAX_ROUTE_BYTES, MAX_DAY, DEFAULT_BIKE_SPEED, hasRouteExtension,
  estimateMinutes, formatDistance, formatDuration, formatMeters,
} from "../lib/routes";

const NO_DAY = "none";   // filtr „bez dnia”

// Miniatura profilu wysokości na karcie (z ~60 wartości zapisanych w bazie)
function Sparkline({ values }) {
  if (!values || values.length < 2) return <div className="route-spark route-spark-empty">brak wysokości</div>;
  const w = 120, h = 36;
  const lo = Math.min(...values), hi = Math.max(...values);
  const span = Math.max(hi - lo, 20);
  const pts = values.map((v, i) => [
    (i / (values.length - 1)) * w,
    h - 2 - ((v - lo) / span) * (h - 4),
  ]);
  const line = "M" + pts.map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join("L");
  return (
    <svg className="route-spark" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true">
      <path className="route-spark-area" d={`${line}L${w},${h}L0,${h}Z`} />
      <path className="route-spark-line" d={line} />
    </svg>
  );
}

function sortRoutes(a, b) {
  const da = a.day_number ?? Infinity, db = b.day_number ?? Infinity;
  if (da !== db) return da - db;
  return b.id - a.id;
}

function AddRouteForm({ projectId, members, onAdd, onClose }) {
  const [name, setName]               = useState("");
  const [kind, setKind]               = useState("hike");
  const [day, setDay]                 = useState("");
  const [description, setDescription] = useState("");
  const [speed, setSpeed]             = useState(String(DEFAULT_BIKE_SPEED));
  const [authorId, setAuthorId]       = useState(() => loadCurrentMember(projectId, members));
  const [file, setFile]               = useState(null);
  const [error, setError]             = useState("");
  const [saving, setSaving]           = useState(false);
  const fileInput = useRef(null);

  function pickFile(e) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (!hasRouteExtension(f.name)) { setFile(null); setError("Wybierz plik GPX (.gpx)"); return; }
    if (f.size > MAX_ROUTE_BYTES) { setFile(null); setError(`Plik ma ${formatSize(f.size)} — limit to 5 MB`); return; }
    setError("");
    setFile(f);
    if (!name.trim()) setName(f.name.replace(/\.gpx$/i, "").replace(/[_-]+/g, " ").trim());
  }

  function changeAuthor(id) {
    setAuthorId(id);
    saveCurrentMember(projectId, id);
  }

  async function submit() {
    if (!file || !name.trim()) return;
    const data = new FormData();
    data.append("project_id", projectId);
    data.append("name", name.trim());
    data.append("kind", kind);
    data.append("day_number", day);
    data.append("description", description.trim());
    data.append("avg_speed_kmh", kind === "bike" ? speed : "");
    data.append("created_by_id", authorId);
    data.append("file", file);
    setSaving(true);
    setError("");
    try {
      await onAdd(data);
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="card">
      <div className="card-title route-form-title">
        <span><LuRoute size={16} /></span> Zaproponuj trasę
        <button type="button" className="btn-icon-action" title="Zamknij" onClick={onClose}><LuX size={16} /></button>
      </div>

      <div className="form-group">
        <label className="form-label">Plik GPX</label>
        {file ? (
          <div className="attachment-picked">
            <LuRoute size={16} />
            <span className="attachment-picked-name">{file.name}</span>
            <span className="attachment-picked-size">{formatSize(file.size)}</span>
            <button type="button" className="btn-icon-action" title="Usuń wybór" onClick={() => setFile(null)}>
              <LuX size={14} />
            </button>
          </div>
        ) : (
          <button type="button" className="btn btn-outline attachment-pick" style={{ width: "100%" }}
            onClick={() => fileInput.current.click()}>
            <LuFolderOpen size={16} /> Wybierz plik GPX
          </button>
        )}
        <input ref={fileInput} type="file" accept=".gpx,application/gpx+xml" hidden onChange={pickFile} />
        <div className="attachment-hint">Wyeksportuj trasę z Mapy.com (lub innej aplikacji) jako GPX · do 5 MB</div>
      </div>

      <div className="form-group">
        <label className="form-label" htmlFor="route-name">Nazwa</label>
        <input id="route-name" type="text" maxLength={120} value={name}
          onChange={e => setName(e.target.value)} placeholder="np. Nuolja — wejście na szczyt" />
      </div>

      <div className="form-group">
        <label className="form-label">Rodzaj</label>
        <div className="payer-select-wrap">
          {ROUTE_KINDS.map(k => {
            const Icon = KIND_ICON[k.id];
            return (
              <button key={k.id} type="button" className={`chip ${kind === k.id ? "active" : ""}`}
                onClick={() => setKind(k.id)}>
                <Icon size={15} /> {k.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="route-form-row">
        <div className="form-group">
          <label className="form-label" htmlFor="route-day">Dzień / etap</label>
          <select id="route-day" value={day} onChange={e => setDay(e.target.value)}>
            <option value="">Bez dnia</option>
            {Array.from({ length: MAX_DAY }, (_, i) => i + 1).map(d => (
              <option key={d} value={d}>Dzień {d}</option>
            ))}
          </select>
        </div>
        {kind === "bike" && (
          <div className="form-group">
            <label className="form-label" htmlFor="route-speed">Śr. prędkość (km/h)</label>
            <input id="route-speed" type="number" min="3" max="60" step="0.5" value={speed}
              onChange={e => setSpeed(e.target.value)} />
          </div>
        )}
      </div>

      <div className="form-group">
        <label className="form-label" htmlFor="route-desc">Opis</label>
        <textarea id="route-desc" rows={3} maxLength={2000} value={description}
          onChange={e => setDescription(e.target.value)}
          placeholder="Dlaczego ta trasa? Nocleg, atrakcje, trudne miejsca…" />
      </div>

      <div className="form-group" style={{ marginBottom: 0 }}>
        <label className="form-label" htmlFor="route-author">Proponuje</label>
        <select id="route-author" value={authorId} onChange={e => changeAuthor(e.target.value)}>
          <option value="">— wybierz —</option>
          {members.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
      </div>

      {error && <div className="attachment-error" role="alert">{error}</div>}

      <button className="btn btn-primary" style={{ width: "100%", justifyContent: "center", marginTop: "16px" }}
        onClick={submit} disabled={!file || !name.trim() || saving}>
        {saving ? "Wysyłanie…" : "Dodaj trasę"}
      </button>
    </div>
  );
}

function RouteCard({ route, members, onOpen }) {
  const author = members.find(m => m.id === route.created_by_id)?.name;
  return (
    <li>
      <button type="button" className="route-card" onClick={() => onOpen(route.id)}>
        <div className="route-card-head">
          <span className="route-card-name">{route.name}</span>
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
          <Sparkline values={route.profile_preview} />
        </div>
        {author && <div className="route-card-meta">proponuje {author}</div>}
      </button>
    </li>
  );
}

export default function Trasy({ projectId, members, routes, onAddRoute, onPatchRoute, onDeleteRoute }) {
  const [openId, setOpenId]       = useState(null);
  const [showForm, setShowForm]   = useState(false);
  const [filterKind, setFilterKind] = useState(null);
  const [filterDay, setFilterDay]   = useState(null);

  const days = useMemo(
    () => [...new Set(routes.map(r => r.day_number).filter(Boolean))].sort((a, b) => a - b),
    [routes],
  );
  const hasNoDay = routes.some(r => !r.day_number);

  const open = routes.find(r => r.id === openId);
  if (open) {
    return (
      <RouteDetail
        route={open}
        members={members}
        onBack={() => setOpenId(null)}
        onPatch={data => onPatchRoute(open.id, data)}
        onDelete={async () => { await onDeleteRoute(open.id); setOpenId(null); }}
      />
    );
  }

  function openRoute(id) {
    setOpenId(id);
    window.scrollTo({ top: 0 });
  }

  const filtered = routes
    .filter(r => (filterKind == null || r.kind === filterKind)
      && (filterDay == null || (filterDay === NO_DAY ? !r.day_number : r.day_number === filterDay)))
    .sort(sortRoutes);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
      {showForm ? (
        <AddRouteForm projectId={projectId} members={members} onAdd={onAddRoute} onClose={() => setShowForm(false)} />
      ) : (
        <button className="btn btn-primary route-add-btn" onClick={() => setShowForm(true)}>
          <LuPlus size={18} /> Zaproponuj trasę
        </button>
      )}

      <div className="card">
        <div className="card-title">
          <span><LuRoute size={16} /></span> Trasy wyprawy ({routes.length})
        </div>

        {routes.length > 0 && (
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
        )}

        {filtered.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon"><LuRoute size={30} /></div>
            <div>{routes.length === 0 ? "Nikt jeszcze nie zaproponował trasy" : "Brak tras dla wybranych filtrów"}</div>
          </div>
        ) : (
          <ul className="route-list">
            {filtered.map(r => <RouteCard key={r.id} route={r} members={members} onOpen={openRoute} />)}
          </ul>
        )}
      </div>
    </div>
  );
}
