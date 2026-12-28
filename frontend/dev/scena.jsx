// Prototyp sceny otwierającej: porównanie wariantów A (Canvas) i B (WebGL).
// ?wariant=a|b, opcjonalnie &projekt=ID, &trasa=ID albo &trasa=brak (grań zastępcza)
import { StrictMode, useCallback, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/saira-semi-condensed/latin-400.css";
import "@fontsource/saira-semi-condensed/latin-ext-400.css";
import "@fontsource/saira-semi-condensed/latin-600.css";
import "@fontsource/saira-semi-condensed/latin-ext-600.css";
import "@fontsource/saira-semi-condensed/latin-700.css";
import "@fontsource/saira-semi-condensed/latin-ext-700.css";
import "@fontsource/saira/latin-700.css";
import "@fontsource/saira/latin-ext-700.css";
import "@fontsource/saira/latin-800.css";
import "@fontsource/saira/latin-ext-800.css";
import "../src/App.css";
import "./scena.css";
import Dashboard from "../src/components/Dashboard";
import TripScene from "../src/scene/TripScene";
import { pickSceneRoute } from "../src/scene/ridge";
import { trackUrl } from "../src/lib/routes";

const params = new URLSearchParams(location.search);
const variant = params.get("wariant") === "b" ? "b" : "a";

const json = url => fetch(url).then(r => (r.ok ? r.json() : Promise.reject(new Error(`${url}: ${r.status}`))));

async function loadTrip() {
  const projects = await json("/api/projects");
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem("selected_project"))?.id; } catch { /* brak */ }
  const wanted = Number(params.get("projekt")) || saved;
  const project = projects.find(p => p.id === wanted) ?? projects[0];
  if (!project) return null;
  const routes = await json(`/api/routes?project_id=${project.id}`).catch(() => []);
  const ask = params.get("trasa");
  const route = ask === "brak" ? null : routes.find(r => r.id === Number(ask)) ?? pickSceneRoute(routes);
  const track = route && await json(trackUrl(route)).catch(() => null);
  return { project, route, track };
}

function link(v) {
  const q = new URLSearchParams(params);
  q.set("wariant", v);
  return `?${q}`;
}

function Prototype() {
  const [trip, setTrip] = useState(undefined);
  const fps = useRef(null);
  const frames = useRef({ sum: 0, n: 0 });

  useEffect(() => { loadTrip().then(setTrip).catch(() => setTrip(null)); }, []);

  const onFrame = useCallback((ms, level) => {
    window.__frames?.push([ms, level]);
    window.__count = (window.__count ?? 0) + 1;
    const f = frames.current;
    f.sum += ms;
    if (++f.n >= 30) {
      if (fps.current) fps.current.textContent = `${Math.round(1000 / (f.sum / f.n))} kl./s${level ? ` · jakość −${level}` : ""}`;
      f.sum = f.n = 0;
    }
  }, []);

  if (trip === undefined) return null;
  const { project, route, track } = trip ?? {};
  return (
    <>
      <nav className="proto-bar" aria-label="Warianty prototypu">
        <a href={link("a")} aria-current={variant === "a" ? "page" : undefined}>A · plakat</a>
        <a href={link("b")} aria-current={variant === "b" ? "page" : undefined}>B · lot 3D</a>
        <span ref={fps} />
      </nav>
      <TripScene
        id={`${variant}.${project?.id ?? 0}`}
        title={project?.name ?? "Wyprawa"}
        route={route ?? null}
        track={track ?? null}
        renderer={variant === "b" ? "webgl" : "canvas"}
        onFrame={onFrame}
      />
      {project && <Dashboard project={project} onBack={() => { location.href = "/"; }} />}
    </>
  );
}

createRoot(document.getElementById("root")).render(<StrictMode><Prototype /></StrictMode>);
