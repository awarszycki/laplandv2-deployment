import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LogoMark } from "../components/Logo";
import { formatDistance, formatMeters } from "../lib/routes";
import { prefersReducedMotion } from "../lib/motion";
import { BURST_AT, buildRidge, smooth, timeline } from "./ridge";
import { DEFAULT_THEME } from "./themes";
import useSceneLoop from "./useSceneLoop";
import "./scene.css";

// WebGL2 z prawdziwą kartą graficzną; programowe renderowanie traktujemy jak brak
function hasWebgl() {
  const gl = document.createElement("canvas").getContext("webgl2", { failIfMajorPerformanceCaveat: true });
  gl?.getExtension("WEBGL_lose_context")?.loseContext();
  return Boolean(gl);
}

const RENDERERS = {
  canvas: () => import("./sceneCanvas").then(m => m.createCanvasScene),
  // Sprawdzenie przed importem: bez WebGL nie pobieramy three.js
  webgl:  async () => {
    if (!hasWebgl()) throw new Error("brak WebGL");
    return (await import("./sceneWebgl")).createWebglScene;
  },
};
const SHORT_AT = 1;   // ujęcie w krótkiej wersji nagłówka

const seenKey = id => `lapland.scene.${id}`;
const wasSeen  = id => { try { return sessionStorage.getItem(seenKey(id)) === "1"; } catch { return false; } };
const markSeen = id => { try { sessionStorage.setItem(seenKey(id), "1"); } catch { /* tryb prywatny */ } };

// Scena otwierająca wyprawę: pełna raz na sesję, potem krótki nagłówek z żywym tłem.
// route/track = null → grań zastępcza bez liczników.
export default function TripScene({ id, title, route, track, renderer = "canvas", theme = DEFAULT_THEME, onFrame }) {
  const [short, setShort]   = useState(() => wasSeen(id));
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [trackEl, setTrackEl] = useState(null);
  const [stageEl, setStageEl] = useState(null);
  const [reduced] = useState(prefersReducedMotion);
  const autoStart = useRef(false);
  const refs = { distance: useRef(null), climbed: useRef(null), highest: useRef(null) };

  const still = reduced || failed;
  const ridge = useMemo(() => buildRidge(route, track), [route, track]);
  const options = useMemo(() => ({ ridge, theme }), [ridge, theme]);
  const load = still ? RENDERERS.canvas : RENDERERS[renderer];

  const onProgress = useCallback(p => {
    if (!stageEl) return;
    const tl = timeline(p, ridge), css = stageEl.style;
    css.setProperty("--intro", (1 - smooth(0.01, 0.07, p)).toFixed(3));
    css.setProperty("--title", smooth(BURST_AT + 0.004, BURST_AT + 0.05, p).toFixed(3));
    css.setProperty("--flash", tl.flash.toFixed(3));
    const c = ridge.counters(tl.x);
    const write = (ref, text) => { if (ref.current && ref.current.textContent !== text) ref.current.textContent = text; };
    if (c) {
      write(refs.distance, formatDistance(c.distance));
      write(refs.climbed, formatMeters(c.climbed));
      write(refs.highest, formatMeters(c.highest));
    }
    if (p > 0.98 && !short) markSeen(id);
    if (autoStart.current) { autoStart.current = false; loop.current.play(); }
  }, [stageEl, ridge, short, id]);   // eslint-disable-line react-hooks/exhaustive-deps

  const loop = useSceneLoop({
    stage: stageEl, track: trackEl, load, options, still, onProgress, onFrame,
    fixed: short ? SHORT_AT : null,
    onAuto: setPlaying,
    onFail: () => setFailed(true),
  });

  // Dolna nawigacja telefonu nie zasłania pełnej sceny
  useEffect(() => {
    if (!trackEl || short) return;
    const io = new IntersectionObserver(e => document.body.classList.toggle("scene-open", e[e.length - 1].isIntersecting), { rootMargin: "0px 0px -35% 0px" });
    io.observe(trackEl);
    return () => { io.disconnect(); document.body.classList.remove("scene-open"); };
  }, [trackEl, short]);

  const skip = () => {
    loop.current.stop();
    markSeen(id);
    setShort(true);
    window.scrollTo({ top: 0, behavior: "instant" });
  };
  const replay = () => {
    autoStart.current = true;
    setShort(false);
    window.scrollTo({ top: 0, behavior: "instant" });
  };

  const longest = Math.max(4, ...title.split(/\s+/).map(word => word.length));
  const { stats } = ridge;

  return (
    <section ref={setTrackEl} className={`scene-track${short ? " short" : ""}${still ? " still" : ""}`} aria-label={`Wyprawa ${title}`}>
      <div ref={setStageEl} className="scene-stage" style={{ "--longest": longest }}>
        <div className="scene-shade" />
        <div className="scene-ui">
          <div className="scene-top">
            {!short && <span className="scene-brand"><LogoMark size={30} aria-hidden="true" />Lapplanner</span>}
            {short
              ? !still && <button type="button" className="scene-btn" onClick={replay}>↻ Odtwórz ponownie</button>
              : <button type="button" className="scene-btn" onClick={skip}>Pomiń →</button>}
          </div>

          <h1 className="scene-title">{title}</h1>

          {!short && !still && (
            <div className="scene-intro">
              <p className="scene-kicker">Kierunek: szczyt</p>
              {route && <p className="scene-route">{route.name}</p>}
            </div>
          )}

          <div className="scene-bottom">
            {stats && (
              <dl className="scene-stats">
                <div><dt>Dystans</dt><dd ref={refs.distance} /></div>
                {stats.climbed && <div><dt>Podejścia</dt><dd ref={refs.climbed} /></div>}
                {stats.highest && <div><dt>Najwyżej</dt><dd ref={refs.highest} /></div>}
              </dl>
            )}
            {!short && !still && (
              <div className="scene-actions">
                <span className="scene-hint" aria-hidden="true">Przewiń ↓</span>
                <button type="button" className="scene-btn primary" data-scene-auto
                  onClick={() => (playing ? loop.current.stop() : loop.current.play())}>
                  {playing ? "❚❚ Zatrzymaj" : "▶ Odtwórz"}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
