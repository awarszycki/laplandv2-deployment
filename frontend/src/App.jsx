import React, { useState, useEffect } from 'react';
import ProjectSelector from './components/ProjectSelector';
import Dashboard from './components/Dashboard';

function App() {
  const [currentProject, setCurrentProject] = useState(() => {
    const saved = localStorage.getItem('selected_project');
    return saved ? JSON.parse(saved) : null;
  });

  // Zapamiętany projekt mógł zostać usunięty (np. na innym urządzeniu) — wtedy wracamy do listy
  useEffect(() => {
    if (!currentProject) return;
    fetch('/api/projects')
      .then(r => (r.ok ? r.json() : null))
      .then(projects => {
        if (!projects) return;
        const fresh = projects.find(p => p.id === currentProject.id);
        if (fresh) {
          setCurrentProject(fresh);
          localStorage.setItem('selected_project', JSON.stringify(fresh));
        } else {
          setCurrentProject(null);
          localStorage.removeItem('selected_project');
        }
      })
      .catch(() => {});
  }, [currentProject?.id]);   // eslint-disable-line react-hooks/exhaustive-deps

  const handleSelect = (project) => {
    setCurrentProject(project);
    localStorage.setItem('selected_project', JSON.stringify(project));
  };

  const handleLeave = () => {
    setCurrentProject(null);
    localStorage.removeItem('selected_project');
  };

  return (
    <>
      {currentProject ? (
        <Dashboard project={currentProject} onBack={handleLeave} />
      ) : (
        <ProjectSelector onSelectProject={handleSelect} />
      )}
    </>
  );
}

export default App;
