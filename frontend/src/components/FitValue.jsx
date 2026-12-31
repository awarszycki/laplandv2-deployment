import { useCallback, useLayoutEffect, useRef } from "react";

// Liczba z jednostką w jednej linii, zawsze w całości: za długą zmniejsza, nigdy nie ucina.
// Rozmiar bazowy jest w CSS (.stat-value); tu tylko korekta, gdy tekst jest szerszy niż miejsce.
export default function FitValue({ className = "", children }) {
  const box = useRef(null), text = useRef(null);

  const fit = useCallback(() => {
    const el = box.current;
    if (!el) return;
    el.style.fontSize = "";
    const room = el.clientWidth;
    if (!room) return;
    let size = parseFloat(getComputedStyle(el).fontSize);
    // Kilka przybliżeń, bo jednostka ma najmniejszy rozmiar 12 px i nie zmniejsza się proporcjonalnie
    for (let i = 0; i < 5; i++) {
      const width = text.current.getBoundingClientRect().width;
      if (width <= room) return;
      size = Math.floor(size * (room / width) * 10) / 10;
      el.style.fontSize = `${size}px`;
    }
  }, []);

  useLayoutEffect(fit);   // po każdej zmianie treści, przed malowaniem

  useLayoutEffect(() => {
    let width = box.current.clientWidth;
    const observer = typeof ResizeObserver === "function" && new ResizeObserver(() => {
      const now = box.current?.clientWidth;
      if (now === width) return;   // zmiana samej wysokości po korekcie
      width = now;
      fit();
    });
    if (observer) observer.observe(box.current);
    document.fonts?.addEventListener?.("loadingdone", fit);   // krój wczytany później ma inną szerokość
    return () => {
      if (observer) observer.disconnect();
      document.fonts?.removeEventListener?.("loadingdone", fit);
    };
  }, [fit]);

  return <div ref={box} className={`stat-value ${className}`}><span ref={text}>{children}</span></div>;
}
