import { useCallback, useLayoutEffect, useRef } from "react";
import { prefersReducedMotion, rideFrames } from "../lib/motion";

// Efekt otwarcia ekranu: jedna animacja na górze zakładki, przy KAŻDYM otwarciu.
//
// - Rusza przy zamontowaniu, przed pierwszym malowaniem. Zakładki są odmontowywane przy przełączaniu,
//   a rodzic renderuje je po wczytaniu danych, więc zamontowanie = otwarcie z gotowymi danymi.
//   Zmiana danych, edycja i filtr nie montują od nowa, więc niczego nie powtarzają.
// - Stan bazowy w CSS = stan końcowy. element.animate z fill: backwards trzyma stan „przed” tylko
//   w czasie opóźnienia; po zakończeniu na elemencie nic nie zostaje.
// - prefers-reduced-motion albo brak element.animate: od razu stan końcowy.
//
// auto: false — bez startu przy zamontowaniu (powrót do ekranu, który już grał); replay działa nadal.
//
// const [ref, replay] = useStage(stage => { stage.draw(…); stage.ride(…); });
export default function useStage(play, { auto = true } = {}) {
  const ref = useRef(null);
  const playRef = useRef(play);
  playRef.current = play;
  const stopRef = useRef(null);
  const autoRef = useRef(auto);   // liczy się wartość z chwili zamontowania

  const start = useCallback(() => {
    stopRef.current?.();
    stopRef.current = null;
    const el = ref.current;
    if (!el || prefersReducedMotion() || typeof el.animate !== "function") return;
    const stage = createStage(el);
    stopRef.current = stage.stop;
    playRef.current(stage);
  }, []);

  useLayoutEffect(() => {
    if (autoRef.current) start();
    return () => { stopRef.current?.(); stopRef.current = null; };
  }, [start]);

  return [ref, start];
}

// timing wszędzie: { duration, delay, easing }; domyślna krzywa --ease-in-out.
// Elementy z tym samym timing są zsynchronizowane: `at` i offset klatek to ułamek drogi czoła linii.
function createStage(root) {
  const css = getComputedStyle(root);
  const ease = css.getPropertyValue("--ease-in-out").trim();
  const easeOut = css.getPropertyValue("--ease-out-soft").trim();
  const stops = [];

  function animate(node, frames, timing) {
    if (!node) return null;
    const animation = node.animate(frames, { fill: "backwards", easing: ease, ...timing });
    stops.push(() => animation.cancel());
    return animation;
  }

  return {
    easeOut,
    animate,
    stop() { stops.splice(0).forEach(stop => stop()); },

    // Odsłonięcie od lewej do prawej; ujemny margines nie ucina grubości linii. Prawa krawędź bez
    // marginesu: inaczej linia wyprzedzałaby kropkę
    draw(node, timing) {
      animate(node, [{ clipPath: "inset(-14px 100% -14px -14px)" }, { clipPath: "inset(-14px 0% -14px -14px)" }], timing);
    },

    // Kropka na czole linii (klatki: lib/motion.js rideFrames)
    ride(node, { pts, end = pts.length - 1, width, height, from, to }, timing) {
      animate(node, rideFrames(pts, end, width, height, from, to), timing);
    },

    // Jeden rozbłysk (.stage-flare, w stanie bazowym niewidoczny)
    flare(node, delay) {
      animate(node, [
        { opacity: 0, transform: "scale(0.4)" },
        { opacity: 1, transform: "scale(1.4)", offset: 0.25 },
        { opacity: 0, transform: "scale(3.4)" },
      ], { duration: 620, delay, easing: easeOut });
    },

    // Własna animacja klatka po klatce: draw(t) dla t od 0 do `duration` ms, potem pętla się kończy.
    // Zatrzymanie w trakcie zostawia ostatnią klatkę, tak jak cancel() pozostałych animacji
    run(draw, duration) {
      const start = performance.now();
      let frame = null;
      const tick = now => {
        const t = Math.min(Math.max(0, now - start), duration);
        draw(t);
        frame = t < duration ? requestAnimationFrame(tick) : null;
      };
      tick(start);
      stops.push(() => {
        if (frame === null) return;
        cancelAnimationFrame(frame);
        draw(duration);
      });
    },

    // Doliczanie od zera w StageNumber. Postęp bierzemy z animacji, więc liczba idzie równo z ruchem.
    count(node, value, format, timing) {
      const run = node?.lastElementChild;
      const clock = run && animate(run, [{ opacity: 1 }, { opacity: 1 }], timing);
      if (!clock) return;
      let frame = null;
      const finish = () => {
        cancelAnimationFrame(frame);
        node.classList.remove("counting");
        run.textContent = "";
      };
      const tick = () => {
        if (!node.classList.contains("counting")) return;   // wartość zmieniła się w trakcie (StageNumber)
        const progress = clock.playState === "finished" ? null : clock.effect.getComputedTiming().progress;
        if (progress == null) { finish(); return; }
        const text = format(value * progress);
        if (run.textContent !== text) run.textContent = text;
        frame = requestAnimationFrame(tick);
      };
      node.classList.add("counting");
      tick();
      stops.push(finish);
    },
  };
}
