import { useState, useRef } from "react";
import { LuRoute, LuFolderOpen, LuX } from "react-icons/lu";
import { KIND_ICON, KindBadge, dayLabel } from "./RouteBadges";
import SectionIcon from "./SectionIcon";
import { formatSize } from "../lib/attachments";
import { loadCurrentMember, saveCurrentMember } from "../lib/identity";
import {
  ROUTE_KINDS, MAX_ROUTE_BYTES, MAX_DAY, DEFAULT_BIKE_SPEED, hasRouteExtension, bikeSpeed,
} from "../lib/routes";

// Nowa trasa albo — gdy podano `parent` — zmieniona wersja istniejącej trasy.
// Wersja dziedziczy rodzaj i dzień po trasie głównej (ustawia to backend).
export default function RouteForm({ projectId, members, parent, onAdd, onClose }) {
  const [name, setName]               = useState("");
  const [kind, setKind]               = useState(parent?.kind ?? "hike");
  const [day, setDay]                 = useState("");
  const [description, setDescription] = useState("");
  const [changeNote, setChangeNote]   = useState("");
  const [speed, setSpeed]             = useState(String(parent ? bikeSpeed(parent) : DEFAULT_BIKE_SPEED));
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

  const ready = file && name.trim() && (!parent || changeNote.trim());

  async function submit() {
    if (!ready) return;
    const data = new FormData();
    data.append("project_id", projectId);
    data.append("name", name.trim());
    data.append("kind", kind);
    data.append("day_number", parent ? "" : day);
    data.append("description", description.trim());
    data.append("avg_speed_kmh", kind === "bike" ? speed : "");
    data.append("created_by_id", authorId);
    if (parent) {
      data.append("parent_id", parent.id);
      data.append("change_note", changeNote.trim());
    }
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
        <SectionIcon name={parent ? "changeRoute" : "addRoute"} />
        {parent ? "Zaproponuj zmianę" : "Zaproponuj trasę"}
        <button type="button" className="btn-icon-action" title="Zamknij" onClick={onClose}><LuX size={16} /></button>
      </div>

      {parent && (
        <div className="route-form-parent">
          <span>Wersja trasy <strong>{parent.name}</strong></span>
          <span className="route-card-badges">
            <KindBadge kind={parent.kind} />
            {parent.day_number && <span className="badge badge-outline">{dayLabel(parent.day_number)}</span>}
          </span>
        </div>
      )}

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
        <div className="attachment-hint">
          {parent
            ? "Zmień trasę w Mapy.com (lub innej aplikacji) i wyeksportuj ją jako GPX · do 5 MB"
            : "Wyeksportuj trasę z Mapy.com (lub innej aplikacji) jako GPX · do 5 MB"}
        </div>
      </div>

      {parent && (
        <div className="form-group">
          <label className="form-label" htmlFor="route-change">Co zmieniasz?</label>
          <textarea id="route-change" rows={2} maxLength={500} value={changeNote}
            onChange={e => setChangeNote(e.target.value)}
            placeholder="np. Zejście inną drogą, omijamy błotnisty odcinek nad jeziorem" />
        </div>
      )}

      <div className="form-group">
        <label className="form-label" htmlFor="route-name">Nazwa</label>
        <input id="route-name" type="text" maxLength={120} value={name}
          onChange={e => setName(e.target.value)}
          placeholder={parent ? "np. Nuolja — pętla północnym zboczem" : "np. Nuolja — wejście na szczyt"} />
      </div>

      {!parent && (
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
      )}

      {(!parent || kind === "bike") && (
        <div className="route-form-row">
          {!parent && (
            <div className="form-group">
              <label className="form-label" htmlFor="route-day">Dzień / etap</label>
              <select id="route-day" value={day} onChange={e => setDay(e.target.value)}>
                <option value="">Bez dnia</option>
                {Array.from({ length: MAX_DAY }, (_, i) => i + 1).map(d => (
                  <option key={d} value={d}>Dzień {d}</option>
                ))}
              </select>
            </div>
          )}
          {kind === "bike" && (
            <div className="form-group">
              <label className="form-label" htmlFor="route-speed">Śr. prędkość (km/h)</label>
              <input id="route-speed" type="number" min="3" max="60" step="0.5" value={speed}
                onChange={e => setSpeed(e.target.value)} />
            </div>
          )}
        </div>
      )}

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
        onClick={submit} disabled={!ready || saving}>
        {saving ? "Wysyłanie…" : parent ? "Dodaj wersję" : "Dodaj trasę"}
      </button>
    </div>
  );
}
