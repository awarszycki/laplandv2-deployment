import { useEffect } from "react";
import ProjectForm from "./ProjectForm";
import SectionIcon from "./SectionIcon";

// Edycja nazwy i opisu z ekranu wyboru. Kliknięcie tła nie zamyka okna, żeby nie zgubić wpisanego tekstu.
export default function EditProjectDialog({ project, onSaved, onClose }) {
  useEffect(() => {
    const onKeyDown = e => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div className="dialog-overlay">
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="edit-project-title">
        <div className="dialog-head">
          <SectionIcon name="editProject" />
          <h2 id="edit-project-title" className="dialog-title">Edytuj wyprawę</h2>
        </div>
        <ProjectForm project={project} submitText="Zapisz" savingText="Zapisywanie…" onSaved={onSaved} onCancel={onClose} />
      </div>
    </div>
  );
}
