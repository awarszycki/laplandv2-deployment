import { useEffect, useRef } from "react";
import { clamp01, lerp } from "./ridge";

const AUTOPLAY_S = 12;
// „Odtwórz”: czas 0–1 → przewinięcie. Wejście na szczyt, chwila na rozbłysk i nazwę, zbieg do mety.
const AUTO_KEYS = [[0, 0], [0.6, 0.75], [0.77, 0.85], [1, 1]];
const autoCurve = f => {
  const i = Math.max(1, AUTO_KEYS.findIndex(k => f <= k[0]));
  const [t0, p0] = AUTO_KEYS[i - 1], [t1, p1] = AUTO_KEYS[i];
  return lerp(p0, p1, (f - t0) / (t1 - t0));
};
const autoTime = p => {
  let lo = 0, hi = 1;
  for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (autoCurve(m) < p) lo = m; else hi = m; }
  return lo;
};

const coarse = () => window.matchMedia("(pointer: coarse)").matches;

// Poziomy jakości: devicePixelRatio najwyżej 2, na telefonie od razu mniej cząstek
function qualityLevels() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2), density = coarse() ? 0.45 : 1;
  return [
    { dpr, density },
    { dpr: Math.max(0.8, dpr * 0.75), density: density * 0.65 },
    { dpr: Math.max(0.6, dpr * 0.55), density: density * 0.4 },
  ];
}

// Jedna pętla dla obu wariantów. Tworzy canvas w `stage`, liczy postęp z przewinięcia `track`
// i woła onProgress (powłoka aktualizuje liczniki i tytuł bez setState).
//
// load     — () => Promise<create>; create(canvas, opcje) zwraca { frame, resize, setQuality, dispose }
// still    — jedna nieruchoma klatka (ograniczony ruch, brak WebGL)
// fixed    — stały postęp zamiast przewijania (krótka wersja nagłówka)
export default function useSceneLoop({ stage, track, load, options, still, fixed, onProgress, onAuto, onFail, onFrame }) {
  const api = useRef({ play() {}, stop() {} });
  const cb = useRef({});
  cb.current = { onProgress, onAuto, onFail, onFrame };

  useEffect(() => {
    if (!stage || !options) return;
    let alive = true, scene = null, raf = 0, last = 0, time = 14, visible = true, auto = null;
    let shown = null, level = 0, slow = 0, settled = 0, width = 0;
    const levels = qualityLevels();
    const pointer = { x: 0, y: 0 }, aim = { x: 0, y: 0 };
    const canvas = document.createElement("canvas");
    canvas.className = "scene-canvas";
    canvas.setAttribute("aria-hidden", "true");
    stage.prepend(canvas);

    const range = () => track.offsetHeight - stage.offsetHeight;
    const scrolled = () => (fixed != null || still ? fixed ?? 1 : clamp01(-track.getBoundingClientRect().top / Math.max(1, range())));
    const scrollToProgress = p => window.scrollTo({ top: window.scrollY + track.getBoundingClientRect().top + p * range(), behavior: "instant" });

    function setAuto(next) {
      if (Boolean(auto) !== Boolean(next)) cb.current.onAuto?.(Boolean(next));
      auto = next;
    }
    api.current = {
      play() {
        if (!scene || still || fixed != null) return;
        const p = scrolled();
        setAuto({ f: p > 0.97 ? 0 : autoTime(p) });
        if (p > 0.97) shown = 0;
      },
      stop: () => setAuto(null),
    };

    function draw(dt) {
      let target = scrolled();
      if (auto) {
        auto.f = Math.min(1, auto.f + dt / AUTOPLAY_S);
        target = shown = autoCurve(auto.f);
        scrollToProgress(target);
        if (auto.f >= 1) setAuto(null);
      } else if (shown == null) shown = target;
      else {
        shown += (target - shown) * (1 - Math.exp(-dt * 9));
        if (Math.abs(target - shown) < 0.0002) shown = target;
      }
      const k = 1 - Math.exp(-dt * 4);
      pointer.x += (aim.x - pointer.x) * k;
      pointer.y += (aim.y - pointer.y) * k;
      time += dt;
      scene.frame({ t: time, dt, p: shown, pointer });
      cb.current.onProgress?.(shown);
    }

    // Za długie klatki (średnio > 24 ms) → niższa rozdzielczość i mniej cząstek
    function watch(ms) {
      if (++settled < 30 || ms > 250) return;
      slow = slow * 0.95 + ms * 0.05;
      if (slow > 24 && level < levels.length - 1) {
        scene.setQuality(levels[++level]);
        settled = 0; slow = 0;
      }
    }

    function tick(now) {
      raf = requestAnimationFrame(tick);
      const ms = last ? now - last : 16.7;
      last = now;
      if (stage.clientWidth !== width) onResize();   // przed odczytem przewinięcia: obrót zmienia długość sceny
      watch(ms);
      draw(Math.min(ms, 60) / 1000);
      cb.current.onFrame?.(ms, level);
    }
    // Pętla działa tylko, gdy scena jest na ekranie, a karta widoczna
    function sync() {
      const run = Boolean(scene) && !still && visible && !document.hidden;
      if (run && !raf) { last = 0; settled = 0; raf = requestAnimationFrame(tick); }
      if (!run && raf) { cancelAnimationFrame(raf); raf = 0; setAuto(null); }
    }

    function onResize() {
      const w = stage.clientWidth;
      // Telefon: chowanie paska adresu zmienia samą wysokość okna — scena zostaje, jaka była
      if (!scene || (coarse() && w === width)) return;
      const keep = shown;
      width = w;
      scene.resize(w, stage.clientHeight);
      if (still) draw(0);
      else if (fixed == null && keep > 0.001 && keep < 0.999) scrollToProgress(keep);   // obrót nie gubi miejsca w scenie
    }
    const onPointer = e => {
      if (e.pointerType === "touch") return;
      aim.x = (e.clientX / window.innerWidth) * 2 - 1;
      aim.y = (e.clientY / window.innerHeight) * 2 - 1;
    };
    const takeOver = e => { if (auto && !e.target?.closest?.("[data-scene-auto]")) setAuto(null); };
    const TAKE_OVER = ["wheel", "touchstart", "pointerdown", "keydown"];

    const observer = new IntersectionObserver(entries => {
      visible = entries[entries.length - 1].isIntersecting;
      sync();
    });

    load().then(create => {
      if (!alive) return;
      width = stage.clientWidth;
      scene = create(canvas, {
        ...options, quality: levels[0], width, height: stage.clientHeight,
        onLost: () => { if (alive) cb.current.onFail?.(); },
      });
      draw(0);
      observer.observe(track);
      sync();
    }).catch(err => {
      if (!alive) return;
      console.warn("Scena: przechodzę na wersję statyczną —", err?.message ?? err);
      cb.current.onFail?.();
    });

    window.addEventListener("resize", onResize);
    window.addEventListener("pointermove", onPointer, { passive: true });
    document.addEventListener("visibilitychange", sync);
    TAKE_OVER.forEach(n => window.addEventListener(n, takeOver, { capture: true, passive: true }));
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      observer.disconnect();
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointermove", onPointer);
      document.removeEventListener("visibilitychange", sync);
      TAKE_OVER.forEach(n => window.removeEventListener(n, takeOver, { capture: true }));
      scene?.dispose();
      canvas.remove();
      api.current = { play() {}, stop() {} };
    };
  }, [stage, track, load, options, still, fixed]);

  return api;
}
