import { useLayoutEffect, useRef, useState } from "react";
import { initials } from "../lib/colors";
import { formatAmount } from "../lib/format";
import FitValue from "./FitValue";
import { useMemberColor } from "./MemberColors";
import { useOpeningMemory } from "./SectionIcon";
import useEnterOnce from "./useEnterOnce";

// Ze wzorca: pierwsza moneta rusza po 0,5 s, kolejne co 0,35 s
const FIRST_MS = 500, STEP_MS = 350;

const ARC = 92;   // szerokość łuku ze wzorca; na telefonie skaluje się razem z SVG

// Od 769 px łuk wypełnia miejsce między osobami (App.css). Jednostki SVG to wtedy px, więc linia i moneta
// zachowują rozmiar. Wszystkie wiersze mają tę samą szerokość łuku, wystarczy jeden pomiar.
function useArcWidth(list) {
  const [width, setWidth] = useState(ARC);
  useLayoutEffect(() => {
    const measure = () => setWidth(Math.max(ARC, list.current?.querySelector(".transfer-arc")?.clientWidth ?? 0));
    measure();
    if (typeof ResizeObserver !== "function") return;
    const observer = new ResizeObserver(measure);
    observer.observe(list.current);
    return () => observer.disconnect();
  }, [list]);
  return width;
}

// transfers: [{ from, to, amount }], from i to to całe osoby
export default function TransferList({ transfers }) {
  // Najwcześniejszy start kolejnej monety. Liczy się między wierszami, które właśnie pojawiły się na ekranie,
  // więc wiersz odsłonięty po przewinięciu nie czeka na swoją kolej z całej listy.
  const nextStart = useRef(null);
  if (nextStart.current === null) nextStart.current = performance.now() + FIRST_MS;

  function takeDelay() {
    const now = performance.now();
    const start = Math.max(now, nextStart.current);
    nextStart.current = start + STEP_MS;
    return start - now;
  }

  const list = useRef(null);
  const arcWidth = useArcWidth(list);

  return (
    <ul ref={list} className="transfer-list">
      {transfers.map(t => <Transfer key={`${t.from.id}-${t.to.id}`} {...t} arcWidth={arcWidth} takeDelay={takeDelay} />)}
    </ul>
  );
}

function Transfer({ from, to, amount, arcWidth, takeDelay }) {
  const [el, setEl] = useState(null);
  useEnterOnce(el, {
    id: `transfer:${from.id}-${to.id}`, memory: useOpeningMemory(), minRatio: 0.6,
    waitClass: "transfer-wait", runClass: "transfer-run", endAnimation: "transferHit", endTarget: ".transfer-to .avatar",
    // Przy wielu wierszach naraz ostatnia moneta rusza późno, więc zapasowe sprzątanie musi poczekać dłużej
    cleanupMs: 20_000,
    onRun: () => { el.style.setProperty("--d", `${Math.round(takeDelay())}ms`); },
  });

  const arc = `M4 22 Q${arcWidth / 2} -4 ${arcWidth - 4} 22`;

  return (
    <li ref={setEl} className="transfer-item">
      <span className="sr-only">{from.name} oddaje {to.name} {formatAmount(amount)} zł</span>
      <Person member={from} />
      <span className="transfer-arc" aria-hidden="true">
        <svg viewBox={`0 0 ${arcWidth} 30`}>
          <path d={arc} />
          <circle className="transfer-coin" r="5" style={{ offsetPath: `path("${arc}")` }} />
        </svg>
        oddaje
      </span>
      <Person member={to} className=" transfer-to" />
      <div className="transfer-amount" aria-hidden="true">
        <FitValue>{formatAmount(amount)}<span className="stat-unit">zł</span></FitValue>
      </div>
    </li>
  );
}

function Person({ member, className = "" }) {
  const colorOf = useMemberColor();
  return (
    <span className={`transfer-person${className}`} title={member.name} aria-hidden="true">
      <span className="avatar" style={{ background: colorOf(member.id) }}>{initials(member.name)}</span>
      <span className="transfer-name">{member.name}</span>
    </span>
  );
}
