import { useMemo, useState } from "react";
import {
  LuChevronLeft, LuDownload, LuPencil, LuTrash2, LuGitBranch, LuGitCompareArrows,
  LuThumbsUp, LuCircleCheck,
} from "react-icons/lu";
import FitValue from "./FitValue";
import RouteMap from "./RouteMap";
import ElevationProfile from "./ElevationProfile";
import ConfirmDialog from "./ConfirmDialog";
import useTrack from "./useTrack";
import LightSweep, { FreshSweep } from "./LightSweep";
import { useCurrentMember, MemberPicker, RouteDecision, RouteComments } from "./RouteDiscussion";
import { KindBadge, KIND_ICON, dayLabel } from "./RouteBadges";
import SectionIcon from "./SectionIcon";
import { formatSize, formatDate } from "../lib/attachments";
import {
  ROUTE_KINDS, MAX_DAY, gpxUrl, bikeSpeed, estimateMinutes, isVersion, routeGroup, versionsLabel,
  formatDistance, formatDuration, formatMeters, formatGrade, formatDelta, nearestIndex,
  isSelected, voteCount,
} from "../lib/routes";

// „5 h 15 min” → duże cyfry, małe jednostki
function withUnits(text) {
  return text.split(/([^\d\s,.–-]+)/).filter(part => part.trim()).map((part, i) =>
    /\d/.test(part) ? part.trim() : <span key={i} className="stat-unit">{part}</span>);
}

function Stat({ label, value, sub }) {
  return (
    <div className="stat-tile">
      <div className="stat-label">{label}</div>
      <FitValue className="sm">{withUnits(value)}</FitValue>
      {sub && <div className="route-stat-sub">{sub}</div>}
    </div>
  );
}

// Rodzaj i dzień zmienia się tylko w trasie głównej — wersje dziedziczą je automatycznie
function EditForm({ route, onSave, onCancel }) {
  const version = isVersion(route);
  const [name, setName]               = useState(route.name);
  const [kind, setKind]               = useState(route.kind);
  const [day, setDay]                 = useState(route.day_number ? String(route.day_number) : "");
  const [description, setDescription] = useState(route.description || "");
  const [changeNote, setChangeNote]   = useState(route.change_note || "");
  const [speed, setSpeed]             = useState(String(bikeSpeed(route)));
  const [error, setError]             = useState("");
  const [saving, setSaving]           = useState(false);

  async function save() {
    setSaving(true);
    setError("");
    try {
      await onSave({
        name: name.trim(),
        description: description.trim(),
        ...(version ? { change_note: changeNote.trim() } : { kind, day_number: day ? Number(day) : null }),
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
      {version && (
        <div className="form-group">
          <label className="form-label" htmlFor="edit-route-change">Co zmieniono?</label>
          <textarea id="edit-route-change" rows={2} maxLength={500} value={changeNote}
            onChange={e => setChangeNote(e.target.value)} />
        </div>
      )}
      {!version && (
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
      )}
      {(!version || kind === "bike") && (
        <div className="route-form-row">
          {!version && (
            <div className="form-group">
              <label className="form-label" htmlFor="edit-route-day">Dzień / etap</label>
              <select id="edit-route-day" value={day} onChange={e => setDay(e.target.value)}>
                <option value="">Bez dnia</option>
                {Array.from({ length: MAX_DAY }, (_, i) => i + 1).map(d => <option key={d} value={d}>Dzień {d}</option>)}
              </select>
            </div>
          )}
          {kind === "bike" && (
            <div className="form-group">
              <label className="form-label" htmlFor="edit-route-speed">Śr. prędkość (km/h)</label>
              <input id="edit-route-speed" type="number" min="3" max="60" step="0.5" value={speed}
                onChange={e => setSpeed(e.target.value)} />
            </div>
          )}
        </div>
      )}
      {!version && <div className="attachment-hint" style={{ marginTop: -6, marginBottom: 12 }}>Rodzaj i dzień zmienią się też we wszystkich wersjach.</div>}
      <div className="form-group">
        <label className="form-label" htmlFor="edit-route-desc">Opis</label>
        <textarea id="edit-route-desc" rows={3} maxLength={2000} value={description}
          onChange={e => setDescription(e.target.value)} />
      </div>
      {error && <div className="attachment-error" role="alert" style={{ marginTop: 0, marginBottom: 12 }}>{error}</div>}
      <div className="dialog-actions">
        <button className="btn btn-outline" onClick={onCancel}>Anuluj</button>
        <button className="btn btn-primary" onClick={save} disabled={!name.trim() || (version && !changeNote.trim()) || saving}>
          {saving ? "Zapisywanie…" : "Zapisz"}
        </button>
      </div>
    </div>
  );
}

// Lista wariantów trasy z różnicą względem trasy głównej
function Versions({ group, current, members, onOpen, onCompare, onPropose }) {
  const [root, ...versions] = group;
  const nameOf = id => members.find(m => m.id === id)?.name;
  return (
    <div className="card">
      <div className="card-title">
        <SectionIcon name="versions" /> Wersje trasy ({versions.length ? versionsLabel(versions.length) : "brak"})
      </div>
      <ul className="route-versions">
        {group.map(r => {
          const author = nameOf(r.created_by_id);
          const isRoot = r.id === root.id;
          return (
            <li key={r.id} className={`route-version ${r.id === current.id ? "current" : ""}`}>
              {!isRoot && <FreshSweep id={`route:${r.id}`} />}
              <div className="route-version-info">
                <div className="route-version-title">
                  {isSelected(r) && <span className="badge badge-strong"><LuCircleCheck size={12} /> Wybrana</span>}
                  {isRoot && <span className="badge badge-outline">Oryginał</span>}
                  {r.id === current.id
                    ? <span>{r.name}</span>
                    : <button type="button" className="route-version-link" onClick={() => onOpen(r.id)}>{r.name}</button>}
                </div>
                {!isRoot && r.change_note && <div className="route-version-note">{r.change_note}</div>}
                <div className="attachment-meta">
                  {formatDistance(r.distance_m)}
                  {!isRoot && <> ({formatDelta(r.distance_m - root.distance_m, formatDistance)})</>}
                  {" · ↑ "}{formatMeters(r.ascent_m)}
                  {!isRoot && r.ascent_m != null && root.ascent_m != null && <> ({formatDelta(r.ascent_m - root.ascent_m, formatMeters)})</>}
                  {" · "}<LuThumbsUp size={12} className="inline-icon" /> {voteCount(r)}
                  {author && <> · {author}</>}
                </div>
              </div>
              {r.id !== current.id && (
                <button type="button" className="btn btn-outline btn-sm" onClick={() => onCompare(current.id, r.id)}>
                  <LuGitCompareArrows size={15} /> Porównaj
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <button className="btn btn-outline route-propose-btn" onClick={onPropose}>
        <LuGitBranch size={16} /> Zaproponuj zmianę
      </button>
    </div>
  );
}

export default function RouteDetail({
  route, routes, members, projectId, onBack, onOpen, onCompare, onPropose, onPatch, onDelete,
  onVote, onSelect, onAddComment, onDeleteComment,
}) {
  const { track, error: trackError } = useTrack(route);
  const [active, setActive]     = useState(null);   // dystans w metrach
  const [editing, setEditing]   = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [justSelected, setJustSelected]   = useState(null);   // id trasy wybranej przed chwilą (światło)
  const [memberId, setMemberId] = useCurrentMember(projectId, members);

  const group = useMemo(() => routeGroup(routes, route), [routes, route]);
  const root = group[0];
  const version = isVersion(route);
  const hasVersions = !version && group.length > 1;

  const author = members.find(m => m.id === route.created_by_id)?.name;
  const hasElevation = route.ascent_m != null && track?.profile?.[0]?.[1] != null;
  const series = useMemo(() => (track ? [{ profile: track.profile, stats: route }] : []), [track, route]);
  const tracks = useMemo(() => (track ? [{ line: track.line }] : []), [track]);
  const highlights = active != null && track
    ? [{ pos: track.profile[nearestIndex(track.profile, active)].slice(2, 4) }]
    : [];
  const timeSub = route.kind === "bike"
    ? `przy ${bikeSpeed(route).toLocaleString("pl-PL")} km/h`
    : "pieszo, bez postojów";

  // Światło dopiero po potwierdzeniu z API; cofnięcie wyboru bez efektu
  async function select(selected) {
    await onSelect(selected);
    if (selected) setJustSelected(route.id);
  }

  return (
    <div className="route-detail">
      <button className="btn btn-ghost btn-sm route-back" onClick={onBack}>
        <LuChevronLeft size={16} /> {version ? "Trasa główna" : "Wszystkie trasy"}
      </button>

      <div className="route-detail-head">
        <h2 className="route-detail-title">{route.name}</h2>
        <div className="route-card-badges">
          {isSelected(route) && <span className="badge badge-strong"><LuCircleCheck size={12} /> Wybrana</span>}
          {version && <span className="badge badge-outline"><LuGitBranch size={12} /> Wersja</span>}
          <KindBadge kind={route.kind} />
          {route.day_number && <span className="badge badge-outline">{dayLabel(route.day_number)}</span>}
        </div>
      </div>

      {version && root && (
        <div className="route-version-banner">
          <div>
            Zmieniona wersja trasy{" "}
            <button type="button" className="route-version-link" onClick={() => onOpen(root.id)}>{root.name}</button>
          </div>
          {route.change_note && <div className="route-version-note">{route.change_note}</div>}
          <button className="btn btn-primary btn-sm" onClick={() => onCompare(root.id, route.id)}>
            <LuGitCompareArrows size={15} /> Porównaj z oryginałem
          </button>
        </div>
      )}

      <div className="route-map-wrap">
        {track ? <RouteMap tracks={tracks} highlights={highlights} />
          : <div className="route-map route-map-placeholder">
              {trackError || <><div className="spinner" /> Wczytywanie trasy…</>}
            </div>}
      </div>

      <div className="stat-tiles route-stats">
        <Stat label="Dystans" value={formatDistance(route.distance_m)} />
        <Stat label="Podejścia" value={formatMeters(route.ascent_m)} />
        <Stat label="Zejścia" value={formatMeters(route.descent_m)} />
        <Stat label="Czas (szac.)" value={formatDuration(estimateMinutes(route))} sub={timeSub} />
        <Stat label="Maks. wysokość" value={formatMeters(route.max_ele_m)} sub={route.min_ele_m == null ? null : `min. ${formatMeters(route.min_ele_m)}`} />
        {route.kind === "bike" && <Stat label="Maks. nachylenie" value={formatGrade(route.max_grade_pct)} sub="na odcinku 100 m" />}
      </div>

      <div className={`card${isSelected(route) ? " chosen" : ""}`}>
        {justSelected === route.id && <LightSweep onEnd={() => setJustSelected(null)} />}
        <div className="card-title"><SectionIcon name="decision" /> Decyzja ekipy</div>
        <MemberPicker id="route-me" members={members} value={memberId} onChange={setMemberId} />
        <RouteDecision key={route.id} route={route} members={members} memberId={memberId} onVote={onVote} onSelect={select} />
      </div>

      <div className="card">
        <div className="card-title"><SectionIcon name="profile" /> Profil wysokości</div>
        {track && hasElevation && (
          <ElevationProfile series={series} kind={route.kind} activeDistance={active} onActive={setActive}
            drawId={`profil:${route.id}`} />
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
              <button className="btn btn-danger btn-sm" onClick={() => setConfirmDelete(true)} disabled={hasVersions}
                title={hasVersions ? "Najpierw usuń wersje tej trasy" : undefined}>
                <LuTrash2 size={15} /> Usuń
              </button>
            </div>
            {hasVersions && <div className="attachment-hint">Trasę z wersjami można usunąć po usunięciu wszystkich wersji.</div>}
          </>
        )}
      </div>

      <Versions group={group} current={route} members={members}
        onOpen={onOpen} onCompare={onCompare} onPropose={onPropose} />

      <RouteComments route={route} members={members} memberId={memberId}
        onAdd={onAddComment} onDelete={onDeleteComment} />

      <ConfirmDialog
        isOpen={confirmDelete}
        title={version ? "Usunąć wersję?" : "Usunąć trasę?"}
        message={`„${route.name}” i jej plik GPX zostaną trwale usunięte.`}
        confirmText="Usuń"
        isDangerous
        onConfirm={() => { setConfirmDelete(false); onDelete(); }}
        onCancel={() => setConfirmDelete(false)}
      />
    </div>
  );
}
