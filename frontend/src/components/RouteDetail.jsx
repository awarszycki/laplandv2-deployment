import { useEffect, useState } from "react";
import { LuChevronLeft, LuDownload, LuPencil, LuTrash2, LuMountain } from "react-icons/lu";
import RouteMap from "./RouteMap";
import ElevationProfile from "./ElevationProfile";
import ConfirmDialog from "./ConfirmDialog";
import { KindBadge, KIND_ICON, dayLabel } from "./RouteBadges";
import { formatSize, formatDate } from "../lib/attachments";
import {
  ROUTE_KINDS, MAX_DAY, trackUrl, gpxUrl, bikeSpeed, estimateMinutes,
  formatDistance, formatDuration, formatMeters, formatGrade,
} from "../lib/routes";

function Stat({ label, value, sub }) {
  return (
    <div className="stat-tile">
      <div className="stat-label">{label}</div>
      <div className="stat-value sm">{value}</div>
      {sub && <div className="route-stat-sub">{sub}</div>}
    </div>
  );
}

function EditForm({ route, onSave, onCancel }) {
  const [name, setName]               = useState(route.name);
  const [kind, setKind]               = useState(route.kind);
  const [day, setDay]                 = useState(route.day_number ? String(route.day_number) : "");
  const [description, setDescription] = useState(route.description || "");
  const [speed, setSpeed]             = useState(String(bikeSpeed(route)));
  const [error, setError]             = useState("");
  const [saving, setSaving]           = useState(false);

  async function save() {
    setSaving(true);
    setError("");
    try {
      await onSave({
        name: name.trim(),
        kind,
        day_number: day ? Number(day) : null,
        description: description.trim(),
        ...(kind === "bike" ? { avg_speed_kmh: Number(String(speed).replace(",", ".")) } : {}),
      });
      onCancel();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="add-form route-edit">
      <div className="form-group">
        <label className="form-label" htmlFor="edit-route-name">Nazwa</label>
        <input id="edit-route-name" type="text" maxLength={120} value={name} onChange={e => setName(e.target.value)} />
      </div>
      <div className="form-group">
        <label className="form-label">Rodzaj</label>
        <div className="payer-select-wrap">
          {ROUTE_KINDS.map(k => {
            const Icon = KIND_ICON[k.id];
            return (
              <button key={k.id} type="button" className={`chip ${kind === k.id ? "active" : ""}`}
                onClick={() => setKind(k.id)}><Icon size={15} /> {k.label}</button>
            );
          })}
        </div>
      </div>
      <div className="route-form-row">
        <div className="form-group">
          <label className="form-label" htmlFor="edit-route-day">Dzień / etap</label>
          <select id="edit-route-day" value={day} onChange={e => setDay(e.target.value)}>
            <option value="">Bez dnia</option>
            {Array.from({ length: MAX_DAY }, (_, i) => i + 1).map(d => <option key={d} value={d}>Dzień {d}</option>)}
          </select>
        </div>
        {kind === "bike" && (
          <div className="form-group">
            <label className="form-label" htmlFor="edit-route-speed">Śr. prędkość (km/h)</label>
            <input id="edit-route-speed" type="number" min="3" max="60" step="0.5" value={speed}
              onChange={e => setSpeed(e.target.value)} />
          </div>
        )}
      </div>
      <div className="form-group">
        <label className="form-label" htmlFor="edit-route-desc">Opis</label>
        <textarea id="edit-route-desc" rows={3} maxLength={2000} value={description}
          onChange={e => setDescription(e.target.value)} />
      </div>
      {error && <div className="attachment-error" role="alert" style={{ marginTop: 0, marginBottom: 12 }}>{error}</div>}
      <div className="dialog-actions">
        <button className="btn btn-outline" onClick={onCancel}>Anuluj</button>
        <button className="btn btn-primary" onClick={save} disabled={!name.trim() || saving}>
          {saving ? "Zapisywanie…" : "Zapisz"}
        </button>
      </div>
    </div>
  );
}

export default function RouteDetail({ route, members, onBack, onPatch, onDelete }) {
  const [track, setTrack]       = useState(null);
  const [trackError, setTrackError] = useState("");
  const [active, setActive]     = useState(null);
  const [editing, setEditing]   = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    let alive = true;
    setTrack(null);
    setTrackError("");
    fetch(trackUrl(route))
      .then(r => (r.ok ? r.json() : Promise.reject()))
      .then(t => { if (alive) setTrack(t); })
      .catch(() => { if (alive) setTrackError("Nie udało się wczytać trasy z pliku GPX"); });
    return () => { alive = false; };
  }, [route.id]);   // eslint-disable-line react-hooks/exhaustive-deps

  const author = members.find(m => m.id === route.created_by_id)?.name;
  const hasElevation = route.ascent_m != null && track?.profile?.[0]?.[1] != null;
  const highlight = active != null && track ? [track.profile[active][2], track.profile[active][3]] : null;
  const timeSub = route.kind === "bike"
    ? `przy ${bikeSpeed(route).toLocaleString("pl-PL")} km/h`
    : "pieszo, bez postojów";

  return (
    <div className="route-detail">
      <button className="btn btn-ghost btn-sm route-back" onClick={onBack}>
        <LuChevronLeft size={16} /> Wszystkie trasy
      </button>

      <div className="route-detail-head">
        <h2 className="route-detail-title">{route.name}</h2>
        <div className="route-card-badges">
          <KindBadge kind={route.kind} />
          {route.day_number && <span className="badge badge-outline">{dayLabel(route.day_number)}</span>}
        </div>
      </div>

      <div className="route-map-wrap">
        {track ? <RouteMap line={track.line} highlight={highlight} />
          : <div className="route-map route-map-placeholder">
              {trackError || <><div className="spinner" /> Wczytywanie trasy…</>}
            </div>}
      </div>

      <div className="stat-tiles route-stats">
        <Stat label="Dystans" value={formatDistance(route.distance_m)} />
        <Stat label="Podejścia" value={formatMeters(route.ascent_m)} />
        <Stat label="Zejścia" value={formatMeters(route.descent_m)} />
        <Stat label="Czas (szac.)" value={formatDuration(estimateMinutes(route))} sub={timeSub} />
        <Stat label="Wysokość" value={route.min_ele_m == null ? "—" : `${route.min_ele_m}–${formatMeters(route.max_ele_m)}`} sub="min – max" />
        {route.kind === "bike" && <Stat label="Maks. nachylenie" value={formatGrade(route.max_grade_pct)} sub="na odcinku 100 m" />}
      </div>

      <div className="card">
        <div className="card-title"><span><LuMountain size={16} /></span> Profil wysokości</div>
        {track && hasElevation && (
          <ElevationProfile profile={track.profile} kind={route.kind} activeIndex={active} onActive={setActive} />
        )}
        {track && !hasElevation && <div className="empty-state">Brak danych wysokości w pliku GPX</div>}
        {!track && !trackError && <div className="empty-state">Wczytywanie…</div>}
        {hasElevation && <div className="attachment-hint">Przesuń palcem lub kursorem po profilu, aby zobaczyć miejsce na mapie.</div>}
      </div>

      <div className="card">
        {editing ? (
          <EditForm route={route} onSave={onPatch} onCancel={() => setEditing(false)} />
        ) : (
          <>
            {route.description
              ? <p className="route-description">{route.description}</p>
              : <p className="route-description muted">Brak opisu.</p>}
            <div className="attachment-meta route-detail-meta">
              {author ? <>proponuje <strong>{author}</strong> · </> : null}
              {formatDate(route.created_at)} · {route.original_name} · {formatSize(route.size_bytes)}
            </div>
            <div className="route-actions">
              <a className="btn btn-primary btn-sm" href={gpxUrl(route)} download>
                <LuDownload size={15} /> Pobierz GPX
              </a>
              <button className="btn btn-outline btn-sm" onClick={() => setEditing(true)}>
                <LuPencil size={15} /> Edytuj
              </button>
              <button className="btn btn-danger btn-sm" onClick={() => setConfirmDelete(true)}>
                <LuTrash2 size={15} /> Usuń
              </button>
            </div>
          </>
        )}
      </div>

      <ConfirmDialog
        isOpen={confirmDelete}
        title="Usunąć trasę?"
        message={`„${route.name}” i jej plik GPX zostaną trwale usunięte.`}
        confirmText="Usuń"
        isDangerous
        onConfirm={() => { setConfirmDelete(false); onDelete(); }}
        onCancel={() => setConfirmDelete(false)}
      />
    </div>
  );
}
