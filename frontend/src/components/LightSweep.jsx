import { useEffect, useState } from "react";
import { isFresh, takeFresh, prefersReducedMotion } from "../lib/motion";

// Jeden przebieg światła przez rodzica (musi mieć position: relative). Nakładka nie przechwytuje
// kliknięć; po animationend onEnd usuwa ją z DOM.
export default function LightSweep({ onEnd }) {
  return <span className="sweep" aria-hidden="true" onAnimationEnd={onEnd} />;
}

// Przebieg światła przez nowo dodaną pozycję (lib/motion.js: markFresh), gdy pokaże się na ekranie.
// Znacznik zużywa się przy odtworzeniu, więc zmiana filtra lub zakładki go nie powtarza.
export function FreshSweep({ id }) {
  const [el, setEl] = useState(null);
  const [phase, setPhase] = useState(() => (isFresh(id) && !prefersReducedMotion() ? "wait" : "off"));

  useEffect(() => {
    if (!el || typeof IntersectionObserver !== "function") return;
    const observer = new IntersectionObserver(entries => {
      if (entries[entries.length - 1].intersectionRatio < 0.5) return;
      observer.disconnect();
      setPhase(takeFresh(id) ? "run" : "off");   // po 30 s znacznik jest już nieważny
    }, { threshold: 0.5 });
    observer.observe(el);
    return () => observer.disconnect();
  }, [el, id]);

  if (phase === "wait") return <span ref={setEl} className="sweep-wait" aria-hidden="true" />;
  if (phase === "run") return <LightSweep onEnd={() => setPhase("off")} />;
  return null;
}
