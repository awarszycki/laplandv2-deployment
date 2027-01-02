import { useState, useMemo, useEffect } from "react";
import { LuArrowUpRight, LuReceipt } from "react-icons/lu";
import ConfirmDialog from "./ConfirmDialog";
import MemberExpenseDialog from "./MemberExpenseDialog";
import { calculateBalances, calculateTransfers } from "../lib/finance";
import { formatAmount } from "../lib/format";
import { useMemberColor } from "./MemberColors";
import { initials } from "../lib/colors";
import Reveal from "./Reveal";
import PaidBar from "./PaidBar";
import SectionIcon from "./SectionIcon";
import TransferList from "./TransferList";
import { FreshSweep } from "./LightSweep";

const EUR_TO_PLN = 4.35;

export default function Finanse({ members, expenses, currentUser, onAddExpense, onUpdateExpense, onDeleteExpense }) {
  const colorOf = useMemberColor();
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({
    title: "",
    amount: "",
    currency: "PLN",
    payerId: members.length > 0 ? members[0].id.toString() : "",
    splitIds: members.map(m => m.id),
  });
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState(null);
  const [selectedMember, setSelectedMember] = useState(null);

  useEffect(() => {
    if (members.length > 0 && !form.payerId) {
      setForm(f => ({ ...f, payerId: members[0].id.toString(), splitIds: members.map(m => m.id) }));
    }
  }, [members, form.payerId]);

  const amountPLN = form.currency === "EUR" ? (parseFloat(form.amount) || 0) * EUR_TO_PLN : parseFloat(form.amount) || 0;

  function toggleSplit(id) {
    setForm(f => ({
      ...f,
      splitIds: f.splitIds.includes(id) ? f.splitIds.filter(x => x !== id) : [...f.splitIds, id],
    }));
  }

  function resetForm() {
    setForm({
      title: "",
      amount: "",
      currency: "PLN",
      payerId: members.length > 0 ? members[0].id.toString() : "",
      splitIds: members.map(m => m.id),
    });
  }

  function startEdit(e) {
    setEditingId(e.id);
    let loadAmount = e.amount;
    const currency = e.currency || "PLN";
    if (currency === "EUR" && e.original_amount) loadAmount = e.original_amount;
    setForm({
      title: e.title,
      amount: loadAmount,
      currency: currency,
      payerId: e.payerId.toString(),
      splitIds: e.splitIds && e.splitIds.length > 0 ? e.splitIds : members.map(m => m.id),
    });
    setShowForm(true);
  }

  function cancelEdit() {
    setEditingId(null);
    resetForm();
    setShowForm(false);
  }

  async function saveExpense() {
    if (!form.title.trim() || !form.amount || form.splitIds.length === 0 || !form.payerId) return;
    setSaving(true);
    const originalAmount = Math.round(parseFloat(form.amount) * 100) / 100;
    const convertedAmount = Math.round(amountPLN * 100) / 100;
    if (isNaN(originalAmount) || originalAmount <= 0) {
      setSaving(false);
      alert("Podaj poprawną kwotę.");
      return;
    }
    const expenseData = {
      title: form.title.trim(),
      amount: convertedAmount,
      originalAmount,
      currency: form.currency,
      payerId: parseInt(form.payerId),
      splitIds: form.splitIds.map(id => parseInt(id)),
    };
    if (editingId) await onUpdateExpense(editingId, expenseData);
    else await onAddExpense(expenseData);
    setEditingId(null);
    resetForm();
    setShowForm(false);
    setSaving(false);
  }

  const handleDeleteConfirmed = () => {
    if (!deleteConfirm) return;
    onDeleteExpense(deleteConfirm.id);
    setDeleteConfirm(null);
  };

  const balances = useMemo(() => calculateBalances(members, expenses), [expenses, members]);
  // calculateTransfers tylko przepisuje pole name do from / to. Dostaje w nim całą osobę, bo kolor i klucz
  // wiersza wymagają id, a imiona mogą się powtarzać.
  const transfers = useMemo(
    () => calculateTransfers(balances, members.map(m => ({ id: m.id, name: m }))), [balances, members]);

  const getName = id => members.find(m => m.id === id)?.name || "?";
  const splitLabel = (splitIds) => {
    if (!splitIds || splitIds.length === 0) return "";
    const isAll = members.length > 0 && splitIds.length === members.length && members.every(m => splitIds.includes(m.id));
    if (isAll) return `dzielone na wszystkich (${splitIds.length})`;
    return `dzielone: ${splitIds.map(getName).join(", ")}`;
  };
  const canSave = form.title.trim() && form.amount && form.splitIds.length > 0 && form.payerId && !saving;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>

      <PaidBar members={members} expenses={expenses} />

      {/* === BILANS === */}
      <Reveal id="finanse-bilans" className="card">
        <div className="card-title"><SectionIcon name="balance" /> Bilans</div>
        {members.length === 0 ? (
          <div className="empty-state">Najpierw dodaj uczestników w zakładce Ekipa</div>
        ) : (
          <div className="balance-grid">
            {members.map(m => {
              const b = balances[m.id] || 0;
              const cls = b > 0.01 ? "plus" : b < -0.01 ? "minus" : "zero";
              return (
                <button
                  key={m.id}
                  type="button"
                  className="balance-item balance-item-button"
                  onClick={() => setSelectedMember(m)}
                  aria-label={`Pokaż szczegóły rozliczenia: ${m.name}`}
                >
                  <div className="avatar avatar-lg" style={{ background: colorOf(m.id) }}>
                    {initials(m.name)}
                  </div>
                  <div className="balance-name">{m.name}</div>
                  <div className={`balance-amount ${cls}`}>{formatAmount(b)}<span className="stat-unit">zł</span></div>
                  <span className="balance-details-link">Szczegóły <LuArrowUpRight size={14} /></span>
                </button>
              );
            })}
          </div>
        )}
      </Reveal>

      {/* === PRZELEWY === */}
      <Reveal id="finanse-przelewy" order={1} className="card">
        <div className="card-title"><SectionIcon name="transfers" /> Przelewy</div>
        {transfers.length > 0 ? <TransferList transfers={transfers} /> : (
          <div className="empty-state">
            {expenses.length > 0
              ? "Brak przelewów, wszyscy są rozliczeni"
              : "Dodaj pierwszy wydatek, a policzymy, kto komu oddaje"}
          </div>
        )}
      </Reveal>

      {/* === WYDATKI === */}
      <Reveal id="finanse-wydatki" order={2} className="card">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px", marginBottom: "16px" }}>
          <div className="card-title" style={{ margin: 0, paddingBottom: 0, border: "none" }}>
            <SectionIcon name="expenses" /> Wydatki ({expenses.length})
          </div>
          {!showForm && (
            <button className="btn btn-primary btn-sm" onClick={() => setShowForm(true)} disabled={members.length === 0}>
              + Dodaj
            </button>
          )}
        </div>

        {showForm && (
          <div className="add-form">
            <div className="add-form-title">{editingId ? "Edytuj wydatek" : "Nowy wydatek"}</div>

            <div className="form-group">
              <label className="form-label">Tytuł</label>
              <input
                type="text"
                value={form.title}
                onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
                placeholder="np. Paliwo, jedzenie, schronisko"
                autoFocus
              />
            </div>

            <div className="form-group">
              <label className="form-label">Kwota</label>
              <div className="input-row">
                <input
                  type="number"
                  value={form.amount}
                  onChange={e => setForm(f => ({ ...f, amount: e.target.value }))}
                  placeholder="0.00"
                  min="0"
                  step="0.01"
                />
                <select
                  style={{ flex: "0 0 92px" }}
                  value={form.currency}
                  onChange={e => setForm(f => ({ ...f, currency: e.target.value }))}
                >
                  <option>PLN</option>
                  <option>EUR</option>
                </select>
              </div>
              {form.currency === "EUR" && form.amount && (
                <div style={{ fontSize: "14px", color: "var(--text-dim)", marginTop: "6px" }}>
                  ≈ {formatAmount(amountPLN)} zł (kurs {EUR_TO_PLN})
                </div>
              )}
            </div>

            <div className="form-group">
              <label className="form-label">Zapłacił(a)</label>
              <div className="payer-select-wrap">
                {members.map(m => (
                  <button
                    key={m.id}
                    type="button"
                    className={`chip ${form.payerId === m.id.toString() ? "active" : ""}`}
                    onClick={() => setForm(f => ({ ...f, payerId: m.id.toString() }))}
                  >
                    <span className="avatar avatar-sm" style={{ background: colorOf(m.id) }}>{initials(m.name)}</span>
                    {m.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Dzielone na</label>
              <div className="person-tiles" style={{ marginTop: 0 }}>
                {members.map(m => (
                  <button
                    key={m.id}
                    type="button"
                    className={`chip ${form.splitIds.includes(m.id) ? "active" : ""}`}
                    onClick={() => toggleSplit(m.id)}
                  >
                    {m.name}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ display: "flex", gap: "8px", marginTop: "16px" }}>
              <button className="btn btn-primary" style={{ flex: 1, justifyContent: "center" }} onClick={saveExpense} disabled={!canSave}>
                {saving ? "Zapisywanie…" : editingId ? "Zapisz zmiany" : "Dodaj wydatek"}
              </button>
              <button className="btn btn-outline" onClick={cancelEdit}>Anuluj</button>
            </div>
          </div>
        )}

        <ul className="expense-list" style={{ marginTop: showForm ? "16px" : "0" }}>
          {expenses.length === 0 && !showForm && (
            <div className="empty-state">
              <div className="empty-icon"><LuReceipt size={30} /></div>
              <div>Brak wydatków — dodaj pierwszy</div>
            </div>
          )}
          {expenses.map(e => (
            <li key={e.id} className="expense-item">
              <FreshSweep id={`expense:${e.id}`} />
              <div className="avatar" style={{ background: colorOf(e.payerId), marginTop: "2px" }}>
                {initials(getName(e.payerId))}
              </div>
              <div className="expense-info">
                <div className="expense-title">{e.title}</div>
                <div className="expense-meta">
                  zapłacił(a) {getName(e.payerId)}
                  {e.splitIds?.length > 0 ? ` · ${splitLabel(e.splitIds)}` : ""}
                  {e.currency === "EUR" && e.original_amount ? ` · ${formatAmount(e.original_amount)} €` : ""}
                </div>
              </div>
              <div className="expense-end-block">
                <span className="expense-amount">{formatAmount(e.amount)}<span className="stat-unit">zł</span></span>
                <div className="expense-actions-row">
                  <button className="btn-icon-action btn-edit-icon" onClick={() => startEdit(e)} title="Edytuj">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2"
                        d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                    </svg>
                  </button>
                  <button className="btn-icon-action btn-delete-icon" onClick={() => setDeleteConfirm({ id: e.id, title: e.title })} title="Usuń">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2"
                        d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </Reveal>

      <ConfirmDialog
        isOpen={deleteConfirm !== null}
        title="Usunąć wydatek?"
        message={`Czy na pewno chcesz usunąć „${deleteConfirm?.title}"? Operacja jest nieodwracalna.`}
        confirmText="Usuń"
        cancelText="Anuluj"
        isDangerous={true}
        onConfirm={handleDeleteConfirmed}
        onCancel={() => setDeleteConfirm(null)}
      />

      {selectedMember && (
        <MemberExpenseDialog
          member={selectedMember}
          members={members}
          expenses={expenses}
          onClose={() => setSelectedMember(null)}
        />
      )}
    </div>
  );
}
