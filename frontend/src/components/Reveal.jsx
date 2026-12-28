import { createContext, useContext, useLayoutEffect, useRef } from "react";
import { prefersReducedMotion, hasSeen, markSeen } from "../lib/motion";

// Po tylu ms bez ŻADNEGO wywołania IntersectionObserver uznajemy, że obserwator nie działa,
// i odsłaniamy element bez animacji. Pierwsze wywołanie (także isIntersecting = false) kasuje timer.
const OBSERVER_TIMEOUT_MS = 1200;

// threshold 0: karta odsłania się, gdy tylko jej górna krawędź wejdzie na ekran — także karta
// wielokrotnie wyższa niż ekran (procent wysokości karty nigdy by nie wystąpił).
// Dolny margines stały, mniejszy niż dolny odstęp strony (.app-main: 50–84 px), więc ostatnia
// karta na stronie też przecina linię po przewinięciu do końca.
const OBSERVER_OPTIONS = { threshold: 0, rootMargin: "0px 0px -48px 0px" };

// Zakres pamięci „już widziane” — Dashboard ustawia id wyprawy, więc wejście kart
// odbywa się raz na wyprawę w sesji, a nie raz na całą aplikację.
const RevealScope = createContext("");
export const RevealScopeProvider = RevealScope.Provider;

// Jednorazowe wejście sekcji: opacity 0 → 1 i przesunięcie z dołu, gdy element wjedzie w ekran.
//
// Zasady:
// - Domyślnie treść jest widoczna. Klasę ukrywającą dodajemy przed pierwszym malowaniem tylko,
//   gdy jest IntersectionObserver, użytkownik nie ogranicza ruchu i element nie był jeszcze widziany.
// - Stan ukryty to tylko opacity: 0 (bez transform). Przesunięcie istnieje wyłącznie w keyframes
//   „from”, a po animationend klasa znika — na przodku nie zostaje transform ani will-change,
//   które psułyby position: fixed w dialogach.
// - Nie owijać: formularzy, mapy Leaflet, elementów sticky, wierszy długich list.
//
// <Reveal id="finanse-bilans" order={0} className="card">…</Reveal>
export default function Reveal({ id, order = 0, as: Tag = "div", className = "", style, children, ...rest }) {
  const ref = useRef(null);
  const scope = useContext(RevealScope);
  const key = `${scope}:${id}`;

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || hasSeen(key) || prefersReducedMotion() || typeof IntersectionObserver !== "function") return;

    el.classList.add("reveal-wait");
    let timer = null;
    let observer = null;

    const finish = () => el.classList.remove("reveal-wait", "reveal-run");
    const onEnd = e => { if (e.target === el) finish(); };

    const show = animate => {
      markSeen(key);
      observer?.disconnect();
      el.classList.remove("reveal-wait");
      if (!animate) return;
      el.addEventListener("animationend", onEnd);
      el.addEventListener("animationcancel", onEnd);
      el.classList.add("reveal-run");
    };

    observer = new IntersectionObserver(entries => {
      clearTimeout(timer);   // obserwator działa — awaryjne odsłonięcie niepotrzebne
      timer = null;
      if (entries.some(e => e.isIntersecting)) show(true);
    }, OBSERVER_OPTIONS);
    observer.observe(el);

    timer = setTimeout(() => show(false), OBSERVER_TIMEOUT_MS);

    return () => {
      clearTimeout(timer);
      observer.disconnect();
      el.removeEventListener("animationend", onEnd);
      el.removeEventListener("animationcancel", onEnd);
      finish();
    };
  }, [key]);

  return (
    <Tag ref={ref} className={`reveal ${className}`.trim()}
      style={order ? { ...style, "--reveal-order": order } : style} {...rest}>
      {children}
    </Tag>
  );
}
