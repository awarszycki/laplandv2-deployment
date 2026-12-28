import { useState } from "react";
import useEnterOnce, { RevealScope } from "./useEnterOnce";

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
// - Próg 0: karta odsłania się, gdy tylko jej górna krawędź wejdzie na ekran — także karta
//   wielokrotnie wyższa niż ekran (procent wysokości karty nigdy by nie wystąpił).
//   Dolny margines stały, mniejszy niż dolny odstęp strony (.app-main: 50–84 px), więc ostatnia
//   karta na stronie też przecina linię po przewinięciu do końca.
//
// <Reveal id="finanse-bilans" order={0} className="card">…</Reveal>
export default function Reveal({ id, order = 0, as: Tag = "div", className = "", style, children, ...rest }) {
  const [el, setEl] = useState(null);
  useEnterOnce(el, {
    id, waitClass: "reveal-wait", runClass: "reveal-run", endAnimation: "revealIn",
    rootMargin: "0px 0px -48px 0px",
  });

  return (
    <Tag ref={setEl} className={`reveal ${className}`.trim()}
      style={order ? { ...style, "--reveal-order": order } : style} {...rest}>
      {children}
    </Tag>
  );
}
