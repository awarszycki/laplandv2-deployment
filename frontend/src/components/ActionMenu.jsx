import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { LuEllipsis } from "react-icons/lu";

const GAP = 4, EDGE = 8;   // px: odstęp od przycisku i od krawędzi ekranu

// Przycisk „⋯” z małym menu.
// label — etykieta dla czytnika; items: [{ label, icon, onSelect, danger, separated }] (separated = linia nad pozycją).
// onSelect dostaje przycisk „⋯”: okno otwarte z menu może po zamknięciu oddać mu fokus.
// Menu jest w <body> (portal), więc nie obcina go karta ani nie przesuwa transform na przodku.
export default function ActionMenu({ label, items }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef(null), menu = useRef(null);

  // preventScroll: samo ustawienie fokusu nie może przewinąć strony, bo przewinięcie zamyka menu
  function close() {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }

  // Pod przyciskiem, a gdy brakuje miejsca — nad nim; zawsze w całości na ekranie
  useLayoutEffect(() => {
    if (!open) return;
    const button = trigger.current.getBoundingClientRect();
    const { offsetWidth: width, offsetHeight: height } = menu.current;
    const fitsBelow = button.bottom + GAP + height <= window.innerHeight - EDGE;
    const top = fitsBelow ? button.bottom + GAP : button.top - GAP - height;
    menu.current.style.top = `${Math.max(EDGE, top)}px`;
    menu.current.style.left = `${Math.max(EDGE, Math.min(button.right, window.innerWidth - EDGE) - width)}px`;
    menu.current.querySelector("[role=menuitem]").focus({ preventScroll: true });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  function onKeyDown(event) {
    const options = [...menu.current.querySelectorAll("[role=menuitem]")];
    const at = options.indexOf(document.activeElement);
    const target = {
      ArrowDown: options[(at + 1) % options.length],
      ArrowUp: options[(at - 1 + options.length) % options.length],
      Home: options[0],
      End: options[options.length - 1],
    }[event.key];
    if (target) target.focus({ preventScroll: true });
    else if (event.key === "Escape" || event.key === "Tab") close();
    else return;
    event.preventDefault();
    event.stopPropagation();
  }

  return (
    <>
      <button ref={trigger} type="button" className="menu-trigger" aria-label={label} aria-haspopup="menu" aria-expanded={open}
        onClick={e => { e.stopPropagation(); setOpen(true); }}>
        <LuEllipsis size={20} aria-hidden="true" />
      </button>
      {open && createPortal(
        // Warstwa przejmuje dotknięcie obok: zamyka menu, ale nie uruchamia tego, co jest pod palcem
        <div className="menu-layer" onClick={e => { e.stopPropagation(); close(); }}>
          <div ref={menu} className="menu" role="menu" aria-label={label} onKeyDown={onKeyDown}>
            {items.map(({ label: text, icon: Icon, onSelect, danger, separated }) => (
              <button key={text} type="button" role="menuitem" tabIndex={-1}
                className={`menu-item${danger ? " danger" : ""}${separated ? " separated" : ""}`}
                onClick={() => onSelect(trigger.current)}>
                <Icon size={17} aria-hidden="true" /> {text}
              </button>
            ))}
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
