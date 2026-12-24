import { useState, useRef } from "react";
import { LuPaperclip, LuFolderOpen, LuCamera, LuX } from "react-icons/lu";
import AttachmentList from "./AttachmentList";
import { getAvatarColor, initials } from "../lib/colors";
import {
  ATTACHMENT_CATEGORIES, ACCEPT_FILES, MAX_ATTACHMENT_BYTES,
  hasAllowedExtension, formatSize, attachmentsForMember,
} from "../lib/attachments";

const ALL = "all";   // „dla wszystkich” w formularzu i filtrze

function loadUploader(projectId) {
  try { return localStorage.getItem(`lapland.uploader.${projectId}`) || ""; } catch { return ""; }
}
function saveUploader(projectId, id) {
  try { localStorage.setItem(`lapland.uploader.${projectId}`, id); } catch { /* brak pamięci przeglądarki */ }
}

export default function Pliki({ projectId, members, attachments, onAddAttachment, onDeleteAttachment }) {
  const [owner, setOwner]             = useState(ALL);
  const [category, setCategory]       = useState("ticket");
  const [description, setDescription] = useState("");
  const [uploaderId, setUploaderId]   = useState(() => {
    const saved = loadUploader(projectId);
    return members.some(m => String(m.id) === saved) ? saved : "";
  });
  const [file, setFile]               = useState(null);
  const [error, setError]             = useState("");
  const [saving, setSaving]           = useState(false);
  const [filterMember, setFilterMember] = useState(null);   // null = wszyscy, ALL = tylko „dla wszystkich”
  const [filterCat, setFilterCat]       = useState(null);

  const fileInput   = useRef(null);
  const cameraInput = useRef(null);

  function pickFile(e) {
    const f = e.target.files?.[0];
    e.target.value = "";   // ten sam plik można wybrać ponownie
    if (!f) return;
    if (!hasAllowedExtension(f.name)) {
      setFile(null); setError("Dozwolone pliki: PDF, DOC, DOCX, JPG, PNG"); return;
    }
    if (f.size > MAX_ATTACHMENT_BYTES) {
      setFile(null); setError(`Plik ma ${formatSize(f.size)} — limit to 10 MB`); return;
    }
    setError("");
    setFile(f);
  }

  function changeUploader(id) {
    setUploaderId(id);
    saveUploader(projectId, id);
  }

  async function submit() {
    if (!file || !description.trim()) return;
    const data = new FormData();
    data.append("project_id", projectId);
    data.append("member_id", owner === ALL ? "" : owner);
    data.append("uploaded_by_id", uploaderId);
    data.append("category", category);
    data.append("description", description.trim());
    data.append("file", file);
    setSaving(true);
    setError("");
    try {
      await onAddAttachment(data);
      setDescription("");
      setFile(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  const filtered = attachments.filter(a =>
    (filterMember == null
      || (filterMember === ALL ? a.member_id == null : attachmentsForMember([a], filterMember).length > 0))
    && (filterCat == null || a.category === filterCat)
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>

      {/* ── Dodawanie ── */}
      <div className="card">
        <div className="card-title">
          <span><LuPaperclip size={16} /></span> Dodaj załącznik
        </div>

        <div className="form-group">
          <label className="form-label">Dla kogo</label>
          <div className="payer-select-wrap">
            <button type="button" className={`chip ${owner === ALL ? "active" : ""}`} onClick={() => setOwner(ALL)}>
              Dla wszystkich
            </button>
            {members.map(m => (
              <button key={m.id} type="button"
                className={`chip ${owner === String(m.id) ? "active" : ""}`}
                onClick={() => setOwner(String(m.id))}>
                <span className="avatar avatar-sm" style={{ background: getAvatarColor(m.id) }}>{initials(m.name)}</span>
                {m.name}
              </button>
            ))}
          </div>
        </div>

        <div className="form-group">
          <label className="form-label">Kategoria</label>
          <div className="payer-select-wrap">
            {ATTACHMENT_CATEGORIES.map(c => (
              <button key={c.id} type="button"
                className={`chip ${category === c.id ? "active" : ""}`}
                onClick={() => setCategory(c.id)}>
                {c.label}
              </button>
            ))}
          </div>
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="att-desc">Opis</label>
          <input id="att-desc" type="text" maxLength={255} value={description}
            onChange={e => setDescription(e.target.value)}
            placeholder="np. Bilet PKP Kraków–Zakopane, 14.02" />
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="att-uploader">Dodaje</label>
          <select id="att-uploader" value={uploaderId} onChange={e => changeUploader(e.target.value)}>
            <option value="">— wybierz —</option>
            {members.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </div>

        <div className="form-group" style={{ marginBottom: 0 }}>
          <label className="form-label">Plik</label>
          {file ? (
            <div className="attachment-picked">
              <LuPaperclip size={16} />
              <span className="attachment-picked-name">{file.name}</span>
              <span className="attachment-picked-size">{formatSize(file.size)}</span>
              <button type="button" className="btn-icon-action" title="Usuń wybór" onClick={() => setFile(null)}>
                <LuX size={14} />
              </button>
            </div>
          ) : (
            <div className="input-row">
              <button type="button" className="btn btn-outline attachment-pick" onClick={() => fileInput.current.click()}>
                <LuFolderOpen size={16} /> Wybierz plik
              </button>
              <button type="button" className="btn btn-outline attachment-pick" onClick={() => cameraInput.current.click()}>
                <LuCamera size={16} /> Zrób zdjęcie
              </button>
            </div>
          )}
          <input ref={fileInput} type="file" accept={ACCEPT_FILES} hidden onChange={pickFile} />
          <input ref={cameraInput} type="file" accept="image/jpeg,image/png" capture="environment" hidden onChange={pickFile} />
          <div className="attachment-hint">PDF, DOC, DOCX, JPG lub PNG · do 10 MB</div>
        </div>

        {error && <div className="attachment-error" role="alert">{error}</div>}

        <button className="btn btn-primary" style={{ width: "100%", justifyContent: "center", marginTop: "16px" }}
          onClick={submit} disabled={!file || !description.trim() || saving}>
          {saving ? "Wysyłanie…" : "Dodaj załącznik"}
        </button>
      </div>

      {/* ── Lista ── */}
      <div className="card">
        <div className="card-title">
          <span><LuFolderOpen size={16} /></span> Załączniki wyprawy ({attachments.length})
        </div>

        {attachments.length > 0 && (
          <div className="filter-panel attachment-filters">
            <div className="payer-select-wrap">
              <button className={`chip chip-sm ${filterMember == null ? "active" : ""}`} onClick={() => setFilterMember(null)}>Wszyscy</button>
              <button className={`chip chip-sm ${filterMember === ALL ? "active" : ""}`} onClick={() => setFilterMember(ALL)}>Dla wszystkich</button>
              {members.map(m => (
                <button key={m.id} className={`chip chip-sm ${filterMember === m.id ? "active" : ""}`}
                  onClick={() => setFilterMember(m.id)}>{m.name}</button>
              ))}
            </div>
            <div className="payer-select-wrap">
              <button className={`chip chip-sm ${filterCat == null ? "active" : ""}`} onClick={() => setFilterCat(null)}>Wszystkie</button>
              {ATTACHMENT_CATEGORIES.map(c => (
                <button key={c.id} className={`chip chip-sm ${filterCat === c.id ? "active" : ""}`}
                  onClick={() => setFilterCat(c.id)}>{c.label}</button>
              ))}
            </div>
          </div>
        )}

        <AttachmentList attachments={filtered} members={members} onDelete={onDeleteAttachment} />
      </div>
    </div>
  );
}
