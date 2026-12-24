// Załączniki: kategorie, dozwolone typy i formatowanie — bez Reacta.
// Prawdziwa walidacja typu i rozmiaru jest w backendzie; tu tylko wygoda w formularzu.

export const ATTACHMENT_CATEGORIES = [
  { id: "ticket",  label: "Bilet" },
  { id: "booking", label: "Rezerwacja" },
  { id: "other",   label: "Inne" },
];

export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
export const ACCEPT_FILES = ".pdf,.doc,.docx,.jpg,.jpeg,.png";
const ALLOWED_EXTENSIONS = ACCEPT_FILES.split(",");

export function categoryLabel(id) {
  return ATTACHMENT_CATEGORIES.find(c => c.id === id)?.label || "Inne";
}

export function hasAllowedExtension(fileName) {
  const ext = fileName.slice(fileName.lastIndexOf(".")).toLowerCase();
  return ALLOWED_EXTENSIONS.includes(ext);
}

export function isImage(attachment) {
  return attachment.mime_type?.startsWith("image/");
}

export function canPreview(attachment) {
  return isImage(attachment) || attachment.mime_type === "application/pdf";
}

export function fileUrl(attachment, download = false) {
  return `/api/attachments/${attachment.id}/file${download ? "?download=1" : ""}`;
}

export function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;
}

export function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ""
    : new Intl.DateTimeFormat("pl-PL", { day: "numeric", month: "short", year: "numeric" }).format(date);
}

/** Załączniki widoczne przy uczestniku: jego własne i te „dla wszystkich”. */
export function attachmentsForMember(attachments, memberId) {
  return attachments.filter(a => a.member_id === memberId || a.member_id == null);
}
