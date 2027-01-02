import { useEffect, useId, useRef, useState } from "react";
import { deleteProject, sameProjectName } from "../lib/projects";
import SectionIcon from "./SectionIcon";

// Usuwa wyprawę dopiero po przepisaniu jej nazwy
export default function DeleteProjectDialog({ project, onDeleted, onClose }) {
  const id = useId();
  const [typed, setTyped] = useState("");
  const [error, setError] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const busy = useRef(false);
  const confirmed = sameProjectName(typed, project.name);

  useEffect(() => {
    const onKeyDown = e => { if (e.key === "Escape" && !busy.current) onClose(); };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  async function submit(event) {
    event.preventDefault();
    if (!confirmed || busy.current) return;
    busy.current = true;
    setDeleting(true);
    setError(null);
    try {
      await deleteProject(project.id);
      onDeleted(project.id);
    } catch (err) {
      setError(err.message);
    } finally {
      busy.current = false;
      setDeleting(false);
    }
  }

  return (
    <div className="dialog-overlay">
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby={`${id}-title`} aria-describedby={`${id}-text`}>
        <div className="dialog-head">
          <SectionIcon name="warning" />
          <h2 id={`${id}-title`} className="dialog-title">Usuń wyprawę</h2>
        </div>
        <div id={`${id}-text`} className="dialog-warning">
          <p className="dialog-text">
            Wyprawa <strong>„{project.name}”</strong> zniknie dla całej ekipy, razem ze wszystkim, co w niej jest:
            uczestnicy, wydatki, ekwipunek, pliki i trasy.
          </p>
          <p className="dialog-warning-final">Tego nie da się cofnąć.</p>
        </div>
        <form className="project-form" onSubmit={submit}>
          <div className="form-group">
            <label className="form-label" htmlFor={`${id}-name`}>Przepisz nazwę wyprawy</label>
            <input id={`${id}-name`} type="text" value={typed} onChange={e => setTyped(e.target.value)}
              autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} />
          </div>
          {error && <div className="attachment-error" role="alert">{error}</div>}
          <div className="dialog-actions">
            <button type="button" className="btn btn-outline" autoFocus onClick={onClose} disabled={deleting}>Anuluj</button>
            <button type="submit" className="btn btn-danger-solid" disabled={!confirmed || deleting}>
              {deleting ? "Usuwanie…" : "Usuń wyprawę"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
