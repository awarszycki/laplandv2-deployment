// Nazwa i opis wyprawy: limity i zapis, wspólne dla tworzenia i edycji — bez Reacta.
// Te same limity i komunikaty są w backendzie (_check_project_fields w main.py); wynikają z kolumn w bazie.
export const MAX_NAME_CHARS = 255;            // VARCHAR(255)
export const MAX_DESCRIPTION_BYTES = 65535;   // TEXT

export const nameLength = name => [...name.trim()].length;

// Komunikat błędu albo null
export function projectError({ name, description }) {
  if (!name.trim()) return "Podaj nazwę wyprawy";
  if (nameLength(name) > MAX_NAME_CHARS) return `Nazwa może mieć najwyżej ${MAX_NAME_CHARS} znaków`;
  if (new TextEncoder().encode(description.trim()).length > MAX_DESCRIPTION_BYTES) return "Opis jest za długi";
  return null;
}

// Bez id tworzy wyprawę, z id zmienia nazwę i opis. Błąd ma komunikat gotowy do pokazania.
export async function saveProject({ id, name, description }) {
  const res = await fetch(id ? `/api/projects/${id}` : "/api/projects", {
    method: id ? "PATCH" : "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: name.trim(), description: description.trim() || null }),
  }).catch(() => null);
  if (!res) throw new Error("Brak połączenia z serwerem. Spróbuj ponownie.");
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) {
    throw new Error(typeof data?.detail === "string" ? data.detail : "Nie udało się zapisać wyprawy. Spróbuj ponownie.");
  }
  return data;
}

// Porównanie nazwy przepisanej w oknie usuwania. Wielkość liter i spacje na końcach nie mają znaczenia,
// podobnie jak wielokrotne spacje (na ekranie i tak widać jedną) oraz cudzysłowy i kreski, które telefon sam podmienia.
const plain = name => name.normalize("NFC").trim().replace(/\s+/g, " ")
  .replace(/[„”“«»]/g, '"').replace(/[‚’‘]/g, "'").replace(/[–—]/g, "-").toLocaleLowerCase("pl");

export const sameProjectName = (a, b) => plain(a) === plain(b);

export async function deleteProject(id) {
  const res = await fetch(`/api/projects/${id}`, { method: "DELETE" }).catch(() => null);
  if (!res) throw new Error("Brak połączenia z serwerem. Spróbuj ponownie.");
  // 404: ktoś z ekipy usunął ją wcześniej
  if (!res.ok && res.status !== 404) throw new Error("Nie udało się usunąć wyprawy. Spróbuj ponownie.");
}
