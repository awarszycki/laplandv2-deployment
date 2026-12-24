// Ostatnio wybrany uczestnik („Dodaje” / „Proponuje”) — zapamiętany w przeglądarce per wyprawa.
// Brak logowania: to tylko wygoda, nie uwierzytelnienie.

const key = projectId => `lapland.uploader.${projectId}`;

export function loadCurrentMember(projectId, members) {
  let saved = "";
  try { saved = localStorage.getItem(key(projectId)) || ""; } catch { /* brak pamięci przeglądarki */ }
  return members.some(m => String(m.id) === saved) ? saved : "";
}

export function saveCurrentMember(projectId, id) {
  try { localStorage.setItem(key(projectId), id); } catch { /* brak pamięci przeglądarki */ }
}
