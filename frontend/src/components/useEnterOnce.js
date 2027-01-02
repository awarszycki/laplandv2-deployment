import { createContext, useContext, useLayoutEffect, useRef } from "react";
import { prefersReducedMotion, hasSeen, markSeen } from "../lib/motion";

// Po tylu ms bez ŻADNEGO wywołania IntersectionObserver uznajemy, że obserwator nie działa,
// i odsłaniamy element bez animacji. Pierwsze wywołanie (także isIntersecting = false) kasuje timer.
const OBSERVER_TIMEOUT_MS = 1200;

// Zapasowe sprzątanie klas, gdyby animationend nie przyszło (dłuższe niż każda animacja z opóźnieniem).
// Najdłuższa: rysowanie profilu 1,4 s + wypełnienie 0,25 s.
const CLEANUP_TIMEOUT_MS = 3500;

// Zakres pamięci „już widziane” — Dashboard ustawia id wyprawy, więc wejścia
// odbywają się raz na wyprawę w sesji, a nie raz na całą aplikację.
export const RevealScope = createContext("");

// Jednorazowa animacja wejścia, gdy element pojawi się na ekranie.
//
// el          — element ze stanu (callback ref: `const [el, setEl] = useState(null)`), nie useRef:
//               hook rusza także wtedy, gdy element pojawi się po pierwszym renderze.
// id          — klucz „już widziane”; pusty = bez animacji. Zmiana id zaczyna od nowa bez odmontowania.
// waitClass   — czeka na wjazd w ekran; runClass — animacja. Po zakończeniu obie znikają.
// endAnimation — nazwa keyframes ostatniej animacji. animationend bąbelkuje, więc liczy się tylko ta nazwa
//               i tylko na samym elemencie albo na jego grupach (endTarget — selektor), nie na innych potomkach.
// onRun       — wywoływane przy starcie animacji (dla ruchu w JS); może zwrócić funkcję sprzątającą.
// memory      — własny zbiór „już widziane” (Set) zamiast pamięci sesji, np. na jedno otwarcie zakładki.
// cleanupMs   — zapasowe sprzątanie klas; dłuższe niż animacja razem z opóźnieniem.
// minRatio    — jaka część elementu musi być widoczna (0 = wystarczy krawędź).
export default function useEnterOnce(el, {
  id, waitClass, runClass, endAnimation, endTarget = null, minRatio = 0, rootMargin = "0px", onRun = null,
  memory = null, cleanupMs = CLEANUP_TIMEOUT_MS,
}) {
  const runRef = useRef(onRun);
  runRef.current = onRun;
  const scope = useContext(RevealScope);
  const key = id ? `${scope}:${id}` : null;

  useLayoutEffect(() => {
    if (!el || !key || (memory ? memory.has(key) : hasSeen(key)) || prefersReducedMotion() || typeof IntersectionObserver !== "function") return;

    el.classList.add(waitClass);
    let timer = null;
    let sizeObserver = null;
    let stopRun = null;

    const isOwn = target => target === el || (endTarget != null && target.matches(endTarget));
    // Bez animationcancel: przychodzi z opóźnieniem, więc po zmianie id w trakcie animacji zakończyłby
    // nową. Przerwaną animację (np. ukryty element) sprząta CLEANUP_TIMEOUT_MS.
    const onEnd = e => { if (e.animationName === endAnimation && isOwn(e.target)) finish(); };

    function finish() {
      clearTimeout(timer);
      observer.disconnect();
      sizeObserver?.disconnect();
      stopRun?.();
      stopRun = null;
      el.removeEventListener("animationend", onEnd);
      el.classList.remove(waitClass, runClass);
    }

    function show(animate) {
      if (memory) memory.add(key); else markSeen(key);
      if (!animate) { finish(); return; }
      observer.disconnect();
      el.addEventListener("animationend", onEnd);
      el.classList.remove(waitClass);
      el.classList.add(runClass);
      stopRun = runRef.current?.() ?? null;
      timer = setTimeout(finish, cleanupMs);
    }

    // Element bez rozmiaru: obserwator nie zgłosi samej zmiany rozmiaru (dla pola 0 podaje ratio 1),
    // więc czekamy na rozmiar i zaczynamy obserwować od nowa.
    function waitForSize() {
      if (sizeObserver || typeof ResizeObserver !== "function") return;
      sizeObserver = new ResizeObserver(() => {
        const { width, height } = el.getBoundingClientRect();
        if (!width || !height) return;
        sizeObserver.disconnect();
        sizeObserver = null;
        observer.unobserve(el);
        observer.observe(el);
      });
      sizeObserver.observe(el);
    }

    const observer = new IntersectionObserver(entries => {
      clearTimeout(timer);   // obserwator działa — awaryjne odsłonięcie niepotrzebne
      const entry = entries[entries.length - 1];   // najnowszy stan
      const { width, height } = entry.boundingClientRect;
      if (!width || !height) { waitForSize(); return; }
      // isIntersecting jest prawdą już przy 1 px, także z progiem — dlatego osobno intersectionRatio
      if (entry.isIntersecting && entry.intersectionRatio >= minRatio) show(true);
    }, { threshold: minRatio, rootMargin });
    observer.observe(el);

    timer = setTimeout(() => show(false), OBSERVER_TIMEOUT_MS);

    return finish;
  }, [el, key, waitClass, runClass, endAnimation, endTarget, minRatio, rootMargin, memory, cleanupMs]);
}

// Rysowanie profilu wysokości od startu do mety (duży wykres i miniatury): linia .draw-line
// odsłaniana przez clip-path, potem wypełnienie .draw-fill. Kończy je animacja wypełnienia.
// onRun: przejazd kropki (ProfileDot.jsx), startuje w tej samej klatce co linia.
export function useDrawOnce(el, id, { minRatio = 0, onRun } = {}) {
  useEnterOnce(el, {
    id, minRatio, onRun, waitClass: "draw-wait", runClass: "draw-run", endAnimation: "drawFill", endTarget: ".draw-fill",
  });
}
