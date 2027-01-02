import { useEffect } from "react";
import { LuX } from "react-icons/lu";
import SectionIcon from "./SectionIcon";
import { calculateMemberBreakdown } from "../lib/finance";
import { formatAmount } from "../lib/format";

function formatPLN(amount) {
  return `${formatAmount(amount)}\u00a0zł`;
}

function formatDate(date) {
  if (!date) return "Brak daty";
  const dateValue = /^\d{4}-\d{2}-\d{2}$/.test(date) ? `${date}T12:00:00` : date;
  const parsedDate = new Date(dateValue);
  return Number.isNaN(parsedDate.getTime())
    ? "Brak daty"
    : new Intl.DateTimeFormat("pl-PL", { dateStyle: "medium" }).format(parsedDate);
}

export default function MemberExpenseDialog({ member, members, expenses, onClose }) {
  const breakdown = calculateMemberBreakdown(members, expenses, member.id);

  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  function getPayerName(payerId) {
    return members.find(person => person.id === payerId)?.name || "Nieznany";
  }

  return (
    <div
      className="dialog-overlay member-expense-overlay"
      onMouseDown={event => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="member-expense-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="member-expense-title"
      >
        <header className="member-expense-header">
          <SectionIcon name="memberCosts" />
          <div className="member-expense-heading">
            <h2 id="member-expense-title" className="dialog-title">Rozliczenie: {member.name}</h2>
            <p className="member-expense-subtitle">Szczegóły kwot w bilansie</p>
          </div>
          <button className="member-expense-close" type="button" onClick={onClose} aria-label="Zamknij">
            <LuX size={20} />
          </button>
        </header>

        <div className="member-expense-content">
          <section className="member-expense-section">
            <h3>Udział w wydatkach</h3>
            {breakdown.shares.length === 0 ? (
              <p className="member-expense-empty">Brak wydatków przypisanych do tej osoby.</p>
            ) : (
              <ul className="member-expense-list">
                {breakdown.shares.map(({ expense, amount }) => (
                  <li className="member-expense-row" key={expense.id}>
                    <div className="member-expense-row-main">
                      <strong>{expense.title}</strong>
                      <span>{formatDate(expense.date)} · zapłacił(a) {getPayerName(expense.payerId)}</span>
                    </div>
                    <div className="member-expense-row-amounts">
                      <span>{formatPLN(expense.amount)} łącznie</span>
                      <strong>{formatPLN(amount)} udziału</strong>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="member-expense-section">
            <h3>Za innych — zapłacone przez: {member.name}</h3>
            {breakdown.paidForOthers.length === 0 ? (
              <p className="member-expense-empty">Brak wydatków zapłaconych za innych.</p>
            ) : (
              <ul className="member-expense-list">
                {breakdown.paidForOthers.map(({ expense, amount }) => (
                  <li className="member-expense-row" key={expense.id}>
                    <div className="member-expense-row-main">
                      <strong>{expense.title}</strong>
                      <span>{formatDate(expense.date)}</span>
                    </div>
                    <div className="member-expense-row-amounts">
                      <strong>{formatPLN(amount)}</strong>
                      <span>za innych</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <footer className="member-expense-summary">
          <div><span>Suma udziałów</span><strong>{formatPLN(breakdown.totalShare)}</strong></div>
          <div><span>Suma zapłaconych</span><strong>{formatPLN(breakdown.totalPaid)}</strong></div>
          <div className="member-expense-balance">
            <span>Saldo</span><strong>{formatPLN(breakdown.balance)}</strong>
          </div>
        </footer>
      </section>
    </div>
  );
}
