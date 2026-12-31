import { useRef, useState } from "react";
// 1. Importujemy profesjonalne ikony z zestawu Lucide (lu)
import { LuSwords, LuLayoutDashboard, LuPencil, LuTrash2 } from "react-icons/lu";

import { useMemberColor } from "./MemberColors";
import { initials } from "../lib/colors";
import { formatAmount } from "../lib/format";
import { attachmentsForMember } from "../lib/attachments";
import AttachmentList from "./AttachmentList";
import FitValue from "./FitValue";
import Reveal from "./Reveal";
import RideFishing from "./RideFishing";

function getGearStats(gearForMember) {
  let total = 0, packed = 0;
  Object.values(gearForMember || {}).forEach(items => {
    total  += items.length;
    packed += items.filter(i => i.packed).length;
  });
  return { total, packed };
}

export default function Ekipa({ members, expenses, myGear, attachments, currentUser, onAddMember, onUpdateMember, onDeleteMember, onDeleteAttachment, header }) {
  const colorOf = useMemberColor();
  const [newName, setNewName]         = useState("");
  const nameInput = useRef(null);
  const [filesOpenId, setFilesOpenId] = useState(null);   // uczestnik z rozwiniętą listą plików
  const [editingId, setEditingId]     = useState(null);
  const [editingName, setEditingName] = useState("");

  async function addMember() {
    if (!newName.trim()) return;
    await onAddMember(newName.trim());
    setNewName("");
  }

  async function saveEdit(id) {
    if (!editingName.trim()) return;
    await onUpdateMember(id, editingName.trim());
    setEditingId(null);
  }

  async function removeMember(id) {
    const hasExp = expenses.some(e => (e.payer_id ?? e.payerId) === id || e.splitIds.includes(id));
    if (hasExp) { alert("Nie można usunąć tej osoby — ma przypisane wydatki."); return; }
    if (hasAttachments(id)) { alert("Nie można usunąć tej osoby — ma przypisane załączniki."); return; }
    await onDeleteMember(id);
  }

  const hasExpenses = id => expenses.some(e => (e.payer_id ?? e.payerId) === id || e.splitIds.includes(id));
  const hasAttachments = id => attachments.some(a => a.member_id === id);
  const deleteBlockReason = id =>
    hasExpenses(id) ? "Ma przypisane wydatki — nie można usunąć"
    : hasAttachments(id) ? "Ma przypisane załączniki — nie można usunąć"
    : null;
  const totalSpent  = expenses.reduce((s, e) => s + parseFloat(e.amount), 0);

  return (
    <div style={{ display:"flex", flexDirection:"column", gap:"16px" }}>
      <RideFishing count={members.length} onAddFirst={() => nameInput.current?.focus()} />
      {header}

      {/* Podsumowanie */}
      <Reveal id="ekipa-podsumowanie" order={1} className="card">
        {/* Zmieniono emoji 📊 na ikonę LuLayoutDashboard */}
        <div className="card-title">
          <span><LuLayoutDashboard size={16} /></span> Podsumowanie wyprawy
        </div>
        <div className="stat-tiles trip-summary">
          <div className="stat-tile stat">
            <div className="stat-label">Wydatki</div>
            <div className="stat-value">{expenses.length}</div>
          </div>
          <div className="stat-tile stat">
            <div className="stat-label">Łącznie</div>
            <FitValue className="total">{formatAmount(totalSpent)}<span className="stat-unit">zł</span></FitValue>
          </div>
        </div>
      </Reveal>

      {/* Lista uczestników */}
      <Reveal id="ekipa-lista" order={2} className="card">
        {/* Zmieniono emoji ⚔️ na ikonę LuSwords */}
        <div className="card-title">
          <span><LuSwords size={16} /></span> Uczestnicy
        </div>

        <ul className="member-list">
          {members.map(m => {
            const paid  = expenses.filter(e => (e.payer_id ?? e.payerId) === m.id).reduce((s,e) => s + parseFloat(e.amount), 0);
            const gear  = getGearStats(myGear[m.id]);
            const isEd  = editingId === m.id;
            const isMe  = currentUser?.id === m.id;
            const files = attachmentsForMember(attachments, m.id);
            const filesOpen = filesOpenId === m.id;
            return (
              <li key={m.id} className={`member-item${filesOpen ? " files-open" : ""}`}>
                <div className="avatar avatar-lg" style={{ background: colorOf(m.id) }}>
                  {initials(m.name)}
                </div>
                <div className="member-info">
                  {isEd ? (
                    <div style={{ display:"flex", gap:"8px", alignItems:"center" }}>
                      <input className="name-input" type="text" value={editingName} autoFocus
                        onChange={e => setEditingName(e.target.value)}
                        onKeyDown={e => { if (e.key === "Enter") saveEdit(m.id); if (e.key === "Escape") setEditingId(null); }} />
                      <button className="btn btn-primary btn-sm" onClick={() => saveEdit(m.id)}>✓</button>
                      <button className="btn btn-ghost btn-sm" onClick={() => setEditingId(null)}>✕</button>
                    </div>
                  ) : (
                    <div style={{ display:"flex", alignItems:"center", gap:"7px" }}>
                      <div className="member-name">{m.name}</div>
                      {isMe && (
                        <span className="badge">Ty</span>
                      )}
                    </div>
                  )}
                </div>
                {!isEd && (
                  <div className="member-actions" style={{ display: "flex", gap: "4px" }}>
                    {/* Zmieniono emoji ✏ na LuPencil */}
                    <button className="btn btn-outline btn-sm" style={{ display: "flex", alignItems: "center" }} onClick={() => { setEditingId(m.id); setEditingName(m.name); }}>
                      <LuPencil size={14} />
                    </button>
                    {/* Zmieniono emoji 🗑 na LuTrash2 */}
                    <button className="btn btn-danger btn-sm" style={{ display: "flex", alignItems: "center" }} onClick={() => removeMember(m.id)} disabled={!!deleteBlockReason(m.id)}
                      title={deleteBlockReason(m.id) || "Usuń"}>
                      <LuTrash2 size={14} />
                    </button>
                  </div>
                )}
                <div className="stat-row">
                  <div className="stat">
                    <div className="stat-label">Zapłacił(a)</div>
                    <FitValue className="sm">{formatAmount(paid)}<span className="stat-unit">zł</span></FitValue>
                  </div>
                  <div className="stat">
                    <div className="stat-label">Ekwipunek</div>
                    <div className={`stat-value sm${gear.total > 0 && gear.packed === gear.total ? " plus" : ""}`}>
                      {gear.total > 0 ? `${gear.packed}/${gear.total}` : "—"}
                    </div>
                  </div>
                  {files.length > 0 ? (
                    <button type="button" className="stat stat-button" aria-expanded={filesOpen}
                      onClick={() => setFilesOpenId(filesOpen ? null : m.id)}
                      title={filesOpen ? "Zwiń pliki" : "Pokaż pliki"}>
                      <div className="stat-label">Pliki {filesOpen ? "▴" : "▾"}</div>
                      <div className="stat-value sm">{files.length}</div>
                    </button>
                  ) : (
                    <div className="stat">
                      <div className="stat-label">Pliki</div>
                      <div className="stat-value sm muted">—</div>
                    </div>
                  )}
                </div>
                {filesOpen && (
                  <div className="member-attachments">
                    <AttachmentList attachments={files} members={members} onDelete={onDeleteAttachment} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>

        <div className="add-form" style={{ marginTop:"16px" }}>
          <div className="add-form-title">Dodaj uczestnika</div>
          <div style={{ display:"flex", gap:"8px" }}>
            <input ref={nameInput} type="text" placeholder="Imię lub ksywka..." value={newName}
              onChange={e => setNewName(e.target.value)}
              onKeyDown={e => e.key === "Enter" && addMember()}
              style={{ flex:1 }} />
            <button className="btn btn-primary" onClick={addMember}>+ Dodaj</button>
          </div>
        </div>
      </Reveal>
    </div>
  );
}
