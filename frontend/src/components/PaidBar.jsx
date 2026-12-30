import { useMemo, useRef } from "react";
import useStage from "./useStage";
import StageDot from "./StageDot";
import StageNumber from "./StageNumber";
import { calculateMemberBreakdown, EPSILON } from "../lib/finance";
import { useMemberColor } from "./MemberColors";
import { initials } from "../lib/colors";
import { formatAmount } from "../lib/format";

const TOP_PAYERS = 3;            // tylu płacących z imieniem mieści się w jednej linii na telefonie
const MIN_LABEL_SHARE = 0.1;     // węższy segment: bez inicjałów
const TIMING = { duration: 1400 };

const percent = share => {
  const p = Math.round(share * 100);
  return p === 0 ? "<1%" : p === 100 && share < 1 ? ">99%" : `${p}%`;
};

// Góra Finansów: suma wydatków (zawsze w zł: amount jest przeliczane przy zapisie) i kto ile zapłacił
export default function PaidBar({ members, expenses }) {
  const colorOf = useMemberColor();
  const number = useRef(null), bar = useRef(null), dot = useRef(null);

  const { total, parts } = useMemo(() => {
    const total = expenses.reduce((sum, e) => sum + e.amount, 0);
    const parts = members
      .map(m => ({ id: m.id, name: m.name, amount: calculateMemberBreakdown(members, expenses, m.id).totalPaid }))
      .filter(p => p.amount > EPSILON)
      .sort((a, b) => b.amount - a.amount);
    // Segmenty muszą dać całą sumę, także gdy płatnika nie ma na liście
    const other = total - parts.reduce((sum, p) => sum + p.amount, 0);
    if (other > EPSILON) parts.push({ id: null, name: "Inne", amount: other });
    return { total, parts };
  }, [members, expenses]);

  const [ref] = useStage(stage => {
    stage.draw(bar.current, TIMING);
    stage.ride(dot.current, { pts: [[0, 50], [100, 50]], width: 100, height: 100 }, TIMING);
    if (total > 0) stage.count(number.current, total, formatAmount, TIMING);
  });

  const more = parts.length - TOP_PAYERS;

  return (
    <div ref={ref} className="card stage">
      <div className="paid-head">
        <div className="stage-label">Koszt wyprawy</div>
        <div className="stat-value total paid-total">
          <StageNumber ref={number} text={formatAmount(total)} /><span className="stat-unit">zł</span>
        </div>
      </div>
      <div className="paid-bar" aria-hidden="true">
        <div ref={bar} className={`paid-segments${parts.length === 0 ? " empty" : ""}`}>
          {parts.map(p => (
            <span key={p.id ?? "other"} style={{ flexGrow: p.amount / total, background: p.id == null ? "var(--line-strong)" : colorOf(p.id) }}>
              {p.id != null && p.amount / total >= MIN_LABEL_SHARE && initials(p.name)}
            </span>
          ))}
        </div>
        <StageDot ref={dot} left={100} top={50} />
      </div>
      <div className="paid-legend" aria-hidden="true">
        {parts.length === 0 && <span>Nikt jeszcze nic nie zapłacił</span>}
        {parts.slice(0, TOP_PAYERS).map(p => (
          <span key={p.id ?? "other"} className="paid-payer"><span>{p.name}</span> <strong>{percent(p.amount / total)}</strong></span>
        ))}
        {more > 0 && <span className="paid-more">+{more}</span>}
      </div>
      <p className="sr-only">
        {parts.length === 0 ? "Nikt jeszcze nic nie zapłacił"
          : `Zapłacili: ${parts.map(p => `${p.name} ${formatAmount(p.amount)} zł`).join(", ")}`}
      </p>
    </div>
  );
}
