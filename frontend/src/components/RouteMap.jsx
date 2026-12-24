import { useEffect, useMemo, useState } from "react";
import { MapContainer, TileLayer, Polyline, CircleMarker, Marker, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { LuLock, LuHand } from "react-icons/lu";
import { MAPY_LAYERS, MAPY_LOGO, FALLBACK_LAYER, checkMapy } from "../lib/mapTiles";

const TOUCH = typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches;

const pinIcons = new Map();   // etykieta → ikona (ta sama instancja, Leaflet nie przerysowuje)
const pin = text => {
  if (!pinIcons.has(text)) {
    pinIcons.set(text, L.divIcon({
      className: "route-pin-wrap",
      html: `<span class="route-pin-dot"></span><span class="route-pin">${text}</span>`,
      iconSize: null,
      iconAnchor: [0, 0],
    }));
  }
  return pinIcons.get(text);
};
const LOOP_M  = 80;          // punkty bliżej niż tyle → jedna etykieta
const DEFAULT_COLOR = "#2f6fbe";

const near = (a, b) => L.latLng(a).distanceTo(b) < LOOP_M;

// Etykiety startu i mety; przy dwóch trasach wspólne punkty opisujemy raz
function pinsFor(lines) {
  const ends = lines.map(l => [l[0], l[l.length - 1]]);
  if (ends.length === 1) {
    const [s, e] = ends[0];
    return near(s, e) ? [[s, "Start / Meta"]] : [[s, "Start"], [e, "Meta"]];
  }
  const [[sa, ea], [sb, eb]] = ends;
  const pins = near(sa, sb) ? [[sa, "Start"]] : [[sa, "Start A"], [sb, "Start B"]];
  for (const [pos, label] of near(ea, eb) ? [[ea, "Meta"]] : [[ea, "Meta A"], [eb, "Meta B"]]) {
    const same = pins.findIndex(p => near(p[0], pos));
    if (same >= 0) pins[same] = [pins[same][0], `${pins[same][1]} / ${label}`];
    else pins.push([pos, label]);
  }
  return pins;
}

// Domyślny prefiks Leafleta bez flagi — sama nazwa biblioteki
function AttributionPrefix() {
  const map = useMap();
  useEffect(() => {
    map.attributionControl?.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noreferrer">Leaflet</a>');
  }, [map]);
  return null;
}

function FitBounds({ lines }) {
  const map = useMap();
  useEffect(() => {
    const all = lines.flat();
    if (all.length > 1) map.fitBounds(all, { padding: [24, 24] });
  }, [map, lines]);
  return null;
}

// Na telefonie mapa nie przechwytuje przewijania strony, dopóki ktoś jej nie dotknie.
// Na komputerze zoom kółkiem działa dopiero po kliknięciu w mapę.
function GestureLock({ locked }) {
  const map = useMap();
  useEffect(() => {
    const handlers = [map.dragging, map.touchZoom, map.doubleClickZoom, map.boxZoom, map.keyboard];
    handlers.forEach(h => (locked ? h.disable() : h.enable()));
  }, [map, locked]);
  useEffect(() => {
    if (TOUCH) return;
    const on  = () => map.scrollWheelZoom.enable();
    const off = () => map.scrollWheelZoom.disable();
    map.on("click", on);
    map.on("mouseout", off);
    return () => { map.off("click", on); map.off("mouseout", off); };
  }, [map]);
  return null;
}

// Wykrywa padające kafelki (np. brak sieci do Mapy.com) i zgłasza je raz
function TileErrors({ onError }) {
  const map = useMap();
  useEffect(() => {
    let errors = 0;
    const count = () => { errors += 1; if (errors === 4) onError(); };
    map.on("tileerror", count);
    return () => map.off("tileerror", count);
  }, [map, onError]);
  return null;
}

// tracks: [{ line: [[lat, lon]…], color?, dashed? }]; highlights: [{ pos: [lat, lon], color? }]
export default function RouteMap({ tracks, highlights = [] }) {
  const [mapyOk, setMapyOk]   = useState(null);     // null = sprawdzanie
  const [layerId, setLayerId] = useState(MAPY_LAYERS[0].id);
  const [locked, setLocked]   = useState(TOUCH);

  useEffect(() => {
    let alive = true;
    checkMapy().then(ok => { if (alive) setMapyOk(ok); });
    return () => { alive = false; };
  }, []);

  const layer = mapyOk ? MAPY_LAYERS.find(l => l.id === layerId) : FALLBACK_LAYER;
  const lines = useMemo(
    () => tracks.map(t => t.line.map(p => [p[0], p[1]])).filter(l => l.length > 1),
    [tracks],
  );
  const bounds = lines.flat();
  const pins = useMemo(() => (lines.length ? pinsFor(lines) : []), [lines]);

  return (
    <div className="route-map">
      <MapContainer
        className="route-map-canvas"
        bounds={bounds.length > 1 ? bounds : undefined}
        center={bounds.length > 1 ? undefined : [68.35, 18.83]}
        zoom={bounds.length > 1 ? undefined : 9}
        scrollWheelZoom={false}
        dragging={!TOUCH}
        touchZoom={!TOUCH}
        attributionControl
      >
        {mapyOk !== null && (
          <TileLayer key={layer.id} url={layer.url} attribution={layer.attribution}
            maxZoom={layer.maxZoom} subdomains={layer.subdomains || "abc"} detectRetina={false} />
        )}
        {mapyOk && <TileErrors onError={() => setMapyOk(false)} />}
        <AttributionPrefix />
        <FitBounds lines={lines} />
        <GestureLock locked={locked} />
        {/* Najpierw ciemne obrysy wszystkich tras, potem linie — żadna nie znika pod obrysem drugiej */}
        {lines.map((l, i) => (
          <Polyline key={`casing-${i}`} positions={l} pathOptions={{ color: "#0b0e13", weight: 7, opacity: 0.55 }} />
        ))}
        {lines.map((l, i) => (
          <Polyline key={`line-${i}`} positions={l} pathOptions={{
            color: tracks[i].color || DEFAULT_COLOR, weight: 4,
            dashArray: tracks[i].dashed ? "10 8" : null, lineCap: tracks[i].dashed ? "butt" : "round",
          }} />
        ))}
        {pins.map(([pos, label]) => (
          <Marker key={label} position={pos} icon={pin(label)} interactive={false} keyboard={false} />
        ))}
        {highlights.map((h, i) => (
          <CircleMarker key={i} center={h.pos} radius={7}
            pathOptions={{ color: "#ffffff", weight: 2, fillColor: h.color || DEFAULT_COLOR, fillOpacity: 1 }} />
        ))}
      </MapContainer>

      {mapyOk && (
        <>
          <div className="route-map-layers" role="group" aria-label="Rodzaj mapy">
            {MAPY_LAYERS.map(l => (
              <button key={l.id} type="button" className={layerId === l.id ? "active" : ""}
                onClick={() => setLayerId(l.id)}>{l.label}</button>
            ))}
          </div>
          <a className="route-map-logo" href={MAPY_LOGO.href} target="_blank" rel="noreferrer" title="Mapy.com">
            <img src={MAPY_LOGO.src} alt="Mapy.com" height="30" />
          </a>
        </>
      )}
      {mapyOk === false && <div className="route-map-note">Mapa zastępcza (OpenTopoMap)</div>}

      {TOUCH && (locked ? (
        <button type="button" className="route-map-unlock" onClick={() => setLocked(false)}>
          <span><LuHand size={16} /> Dotknij, aby przesuwać mapę</span>
        </button>
      ) : (
        <button type="button" className="route-map-lock" onClick={() => setLocked(true)} title="Zablokuj mapę">
          <LuLock size={16} />
        </button>
      ))}
    </div>
  );
}
