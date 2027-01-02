import { useState, useEffect, useCallback, useRef } from "react";
import { LuPencil, LuTrash2 } from "react-icons/lu";
import ActionMenu from "./ActionMenu";
import DeleteProjectDialog from "./DeleteProjectDialog";
import EditProjectDialog from "./EditProjectDialog";
import ProjectForm from "./ProjectForm";
import LogoHero from "./LogoHero";
import { getAvatarColor, initials } from "../lib/colors";

export default function ProjectSelector({ onSelectProject }) {
  const [projects, setProjects]         = useState([]);
  const [loading, setLoading]           = useState(true);
  const [showForm, setShowForm]         = useState(false);
  const [dialog, setDialog]             = useState(null); // { kind: "edit" | "delete", project }
  const menuButton = useRef(null);      // „⋯”, na które wraca fokus po zamknięciu okna

  useEffect(() => { loadProjects(); }, []);

  function loadProjects() {
    fetch("/api/projects")
      .then(r => r.json())
      .then(data => { setProjects(data); setLoading(false); })
      .catch(() => setLoading(false));
  }

  function openDialog(kind, project, button) {
    menuButton.current = button;
    setDialog({ kind, project });
  }

  const closeDialog = useCallback(() => {
    setDialog(null);
    menuButton.current?.focus();
  }, []);

  function handleEdited(saved) {
    setProjects(prev => prev.map(p => (p.id === saved.id ? saved : p)));
    closeDialog();
  }

  function handleDeleted(id) {
    setProjects(prev => prev.filter(p => p.id !== id));
    setDialog(null);
  }

  if (loading) {
    return (
      <div className="loading-screen">
        <div className="spinner" />
        <span>Ładowanie wypraw…</span>
      </div>
    );
  }

  return (
    <div className="login-screen">
      <div className="app-bg-overlay" style={{ backgroundImage: "url('/image_44d1c1.jpg')" }} />

      <h1 className="login-logo">
        <LogoHero />
      </h1>

      <div style={{ width: "100%", maxWidth: "480px", display: "flex", flexDirection: "column", gap: "16px", zIndex: 10 }}>

        {projects.length > 0 && (
          <div className="login-card">
            <span className="login-label">Twoje aktywne wyjazdy</span>
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              {projects.map(p => (
                <div key={p.id} className="project-row">
                  <button type="button" className="project-open" onClick={() => onSelectProject(p)}>
                    <span className="av" style={{ background: getAvatarColor(p.id) }} aria-hidden="true">{initials(p.name)}</span>
                    <span className="project-info">
                      <span className="project-name">{p.name}</span>
                      {p.description && <span className="project-desc">{p.description}</span>}
                    </span>
                  </button>
                  <ActionMenu label={`Opcje wyprawy: ${p.name}`} items={[
                    { label: "Edytuj nazwę i opis", icon: LuPencil, onSelect: button => openDialog("edit", p, button) },
                    { label: "Usuń wyprawę", icon: LuTrash2, danger: true, separated: true, onSelect: button => openDialog("delete", p, button) },
                  ]} />
                </div>
              ))}
            </div>
          </div>
        )}

        {!showForm ? (
          <button
            className="btn btn-primary"
            style={{ width: "100%", justifyContent: "center", padding: "13px" }}
            onClick={() => setShowForm(true)}
          >
            + Zaplanuj nową wyprawę
          </button>
        ) : (
          <div className="login-card animate-fade-in">
            <span className="login-label">Nowa wyprawa</span>
            <ProjectForm submitText="Utwórz wyprawę" savingText="Tworzenie…"
              onSaved={onSelectProject} onCancel={() => setShowForm(false)} />
          </div>
        )}
      </div>

      {/* Jedyne miejsce usuwania wyprawy */}
      {dialog?.kind === "delete" && <DeleteProjectDialog project={dialog.project} onDeleted={handleDeleted} onClose={closeDialog} />}
      {dialog?.kind === "edit" && <EditProjectDialog project={dialog.project} onSaved={handleEdited} onClose={closeDialog} />}
    </div>
  );
}
