import { useId, useRef, useState } from "react";
import { MAX_NAME_CHARS, nameLength, projectError, saveProject } from "../lib/projects";

// Nazwa i opis wyprawy: wspólny formularz tworzenia (bez project) i edycji.
// Po błędzie wpisany tekst zostaje, a przycisk znów działa.
export default function ProjectForm({ project = null, submitText, savingText, onSaved, onCancel }) {
  const id = useId();
  const [name, setName]               = useState(project?.name ?? "");
  const [description, setDescription] = useState(project?.description ?? "");
  const [error, setError]   = useState(null);
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);   // stan dociera dopiero po renderze; ref zatrzymuje też drugie kliknięcie tuż po pierwszym

  const length = nameLength(name);
  const tooLong = length > MAX_NAME_CHARS;
  const showCount = length > 200;

  async function submit(event) {
    event.preventDefault();
    if (busy.current) return;
    const problem = projectError({ name, description });
    setError(problem);
    if (problem) return;
    busy.current = true;
    setSaving(true);
    try {
      const saved = await saveProject({ id: project?.id, name, description });
      onSaved(saved);
    } catch (err) {
      setError(err.message);
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  return (
    <form className="project-form" onSubmit={submit} noValidate>
      <div className="form-group">
        <label className="form-label" htmlFor={`${id}-name`}>Nazwa wyprawy</label>
        <input id={`${id}-name`} type="text" value={name} autoFocus required placeholder="np. Trekking 2026"
          aria-invalid={tooLong || undefined} aria-describedby={showCount ? `${id}-count` : undefined}
          onChange={e => { setName(e.target.value); setError(null); }} />
        {/* Licznik dopiero blisko limitu; za długiej nazwy nie ucinamy po cichu */}
        {showCount && (
          <div id={`${id}-count`} className={`project-form-count${tooLong ? " over" : ""}`}>{length}/{MAX_NAME_CHARS} znaków</div>
        )}
      </div>
      <div className="form-group">
        <label className="form-label" htmlFor={`${id}-desc`}>Opis, cel lub termin</label>
        <textarea id={`${id}-desc`} rows={3} value={description} placeholder="np. szlak, 7 dni"
          onChange={e => { setDescription(e.target.value); setError(null); }} />
      </div>
      {error && <div className="attachment-error" role="alert">{error}</div>}
      <div className="dialog-actions">
        <button type="button" className="btn btn-outline" onClick={onCancel} disabled={saving}>Anuluj</button>
        <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? savingText : submitText}</button>
      </div>
    </form>
  );
}
