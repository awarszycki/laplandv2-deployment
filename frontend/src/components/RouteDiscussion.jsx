import { useEffect, useState } from "react";
import { LuThumbsUp, LuCircleCheck, LuSend, LuTrash2 } from "react-icons/lu";
import ConfirmDialog from "./ConfirmDialog";
import { useMemberColor } from "./MemberColors";
import { initials } from "../lib/colors";
import { loadCurrentMember, saveCurrentMember } from "../lib/identity";
import { isSelected, voteCount } from "../lib/routes";
import { dayLabel } from "./RouteBadges";
import SectionIcon from "./SectionIcon";

function formatDateTime(value) {
  if (!value) return "";
  const d = new Date(value);
  return d.toLocaleString("pl-PL", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

// „Kim jesteś” — ten sam zapamiętany uczestnik co „Dodaje” / „Proponuje”
export function useCurrentMember(projectId, members) {
  const [memberId, setMemberId] = useState(() => loadCurrentMember(projectId, members));
  function change(id) {
    setMemberId(id);
    saveCurrentMember(projectId, id);
  }
  return [memberId, change];
}

export function MemberPicker({ id, members, value, onChange }) {
  return (
    <div className="route-me">
      <label className="form-label" htmlFor={id}>Głosujesz i komentujesz jako</label>
      <select id={id} value={value} onChange={e => onChange(e.target.value)}>
        <option value="">— wybierz siebie —</option>
        {members.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
      </select>
    </div>
  );
}

// Głos +1 i oznaczenie wariantu jako wybranego (jeden na dzień/etap)
export function RouteDecision({ route, members, memberId, onVote, onSelect }) {
  const colorOf = useMemberColor();
  const [busy, setBusy]   = useState(false);
  const [error, setError] = useState("");
  const [cheers, setCheers] = useState(0);   // potwierdzone głosy; zmiana odtwarza pierścień i podskok licznika
  const voted = memberId !== "" && route.vote_member_ids.includes(Number(memberId));
  const voters = route.vote_member_ids.map(id => members.find(m => m.id === id)).filter(Boolean);
  const selected = isSelected(route);
  const scope = route.day_number ? dayLabel(route.day_number).toLowerCase() : "trasy bez dnia";

  async function run(action) {
    setBusy(true);
    setError("");
    try { await action(); } catch (err) { setError(err.message); } finally { setBusy(false); }
  }

  return (
    <div className="route-decision">
      <div className="route-decision-row">
        <button type="button" className={`btn btn-sm route-vote ${voted ? "voted" : ""}`}
          disabled={!memberId || busy} aria-pressed={voted}
          title={memberId ? undefined : "Najpierw wybierz siebie z listy"}
          onClick={() => run(async () => {
            await onVote(Number(memberId), !voted);
            if (!voted) setCheers(n => n + 1);
          })}>
          {cheers > 0 && <span key={`ring${cheers}`} className="vote-ring" aria-hidden="true" />}
          <LuThumbsUp size={16} /> {voted ? "Głosujesz" : "+1"}
          <span key={`count${cheers}`} className={`route-vote-count${cheers > 0 ? " bump" : ""}`}>{voteCount(route)}</span>
        </button>
        <div className="route-voters" aria-label="Głosy">
          {voters.map(m => (
            <span key={m.id} className="avatar avatar-sm" title={m.name} style={{ background: colorOf(m.id) }}>
              {initials(m.name)}
            </span>
          ))}
          {voters.length === 0 && <span className="route-voters-empty">Nikt jeszcze nie zagłosował</span>}
        </div>
        <button type="button" className={`btn btn-sm ${selected ? "btn-outline" : "btn-primary"} route-select-btn`}
          disabled={busy} onClick={() => run(() => onSelect(!selected))}>
          <LuCircleCheck size={16} /> {selected ? "Cofnij wybór" : "Wybierz ten wariant"}
        </button>
      </div>
      <div className="attachment-hint">
        {selected
          ? `Ekipa wybrała ten wariant (${scope}).`
          : `Można wybrać jeden wariant na ${route.day_number ? scope : "trasy bez dnia"} — poprzedni wybór zostanie zdjęty.`}
      </div>
      {error && <div className="attachment-error" role="alert">{error}</div>}
    </div>
  );
}

export function RouteComments({ route, members, memberId, onAdd, onDelete }) {
  const colorOf = useMemberColor();
  const [comments, setComments] = useState(null);
  const [body, setBody]         = useState("");
  const [error, setError]       = useState("");
  const [saving, setSaving]     = useState(false);
  const [toDelete, setToDelete] = useState(null);

  useEffect(() => {
    let alive = true;
    setComments(null);
    fetch(`/api/routes/${route.id}/comments`)
      .then(r => (r.ok ? r.json() : Promise.reject()))
      .then(list => { if (alive) setComments(list); })
      .catch(() => { if (alive) { setComments([]); setError("Nie udało się wczytać komentarzy"); } });
    return () => { alive = false; };
  }, [route.id]);

  const nameOf = id => members.find(m => m.id === id)?.name;

  async function submit(e) {
    e.preventDefault();
    if (!memberId || !body.trim()) return;
    setSaving(true);
    setError("");
    try {
      const comment = await onAdd(memberId, body.trim());
      setComments(prev => [...(prev || []), comment]);
      setBody("");
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function remove(comment) {
    setToDelete(null);
    try {
      await onDelete(comment.id);
      setComments(prev => prev.filter(c => c.id !== comment.id));
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="card">
      <div className="card-title">
        <SectionIcon name="comments" /> Komentarze ({route.comment_count ?? 0})
      </div>

      {comments === null ? (
        <div className="empty-state">Wczytywanie…</div>
      ) : comments.length === 0 ? (
        <div className="empty-state">Brak komentarzy — zacznij dyskusję o tym wariancie</div>
      ) : (
        <ul className="route-comments">
          {comments.map(c => {
            const name = nameOf(c.member_id);
            return (
              <li key={c.id} className="route-comment">
                <span className="avatar avatar-sm" style={{ background: name ? colorOf(c.member_id) : "var(--surface-3)" }}>
                  {name ? initials(name) : "?"}
                </span>
                <div className="route-comment-main">
                  <div className="route-comment-head">
                    <strong>{name || "Usunięty uczestnik"}</strong>
                    <span>{formatDateTime(c.created_at)}</span>
                  </div>
                  <p className="route-comment-body">{c.body}</p>
                </div>
                <button type="button" className="btn-icon-action btn-delete-icon" title="Usuń komentarz"
                  onClick={() => setToDelete(c)}>
                  <LuTrash2 size={15} />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <form className="route-comment-form" onSubmit={submit}>
        <textarea rows={2} maxLength={2000} value={body} onChange={e => setBody(e.target.value)}
          aria-label="Nowy komentarz"
          placeholder={memberId ? "Napisz komentarz…" : "Wybierz siebie powyżej, żeby skomentować"}
          disabled={!memberId} />
        <button type="submit" className="btn btn-primary" disabled={!memberId || !body.trim() || saving}>
          <LuSend size={16} /> {saving ? "Wysyłanie…" : "Wyślij"}
        </button>
      </form>
      {error && <div className="attachment-error" role="alert">{error}</div>}

      <ConfirmDialog
        isOpen={!!toDelete}
        title="Usunąć komentarz?"
        message={toDelete ? `Komentarz zostanie trwale usunięty: „${toDelete.body.slice(0, 80)}${toDelete.body.length > 80 ? "…" : ""}”` : ""}
        confirmText="Usuń"
        isDangerous
        onConfirm={() => remove(toDelete)}
        onCancel={() => setToDelete(null)}
      />
    </div>
  );
}
