import { useEffect, useMemo, useState } from "react";
import { MapContainer, TileLayer, Polyline, CircleMarker, Marker, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { LuLock, LuHand } from "react-icons/lu";
import { MAPY_LAYERS, MAPY_LOGO, FALLBACK_LAYER, checkMapy } from "../lib/mapTiles";

const TOUCH = typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches;

const pin = text => L.divIcon({
  className: "route-pin-wrap",
  html: `<span class="route-pin-dot"></span><span class="route-pin">${text}</span>`,
  iconSize: null,
  iconAnchor: [0, 0],
});
const START_ICON = pin("Start");
const END_ICON   = pin("Meta");
const LOOP_ICON  = pin("Start / Meta");
const LOOP_M     = 80;   // start i meta bliżej niż tyle → jedna etykieta

// Domyślny prefiks Leafleta bez flagi — sama nazwa biblioteki
function AttributionPrefix() {
  const map = useMap();
  useEffect(() => {
    map.attributionControl?.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noreferrer">Leaflet</a>');
  }, [map]);
  return null;
}

function FitBounds({ line }) {
  const map = useMap();
  useEffect(() => {
    if (line.length > 1) map.fitBounds(line, { padding: [24, 24] });
  }, [map, line]);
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

export default function RouteMap({ line, highlight }) {
  const [mapyOk, setMapyOk]   = useState(null);     // null = sprawdzanie
  const [layerId, setLayerId] = useState(MAPY_LAYERS[0].id);
  const [locked, setLocked]   = useState(TOUCH);

  useEffect(() => {
    let alive = true;
    checkMapy().then(ok => { if (alive) setMapyOk(ok); });
    return () => { alive = false; };
  }, []);

  const layer = mapyOk ? MAPY_LAYERS.find(l => l.id === layerId) : FALLBACK_LAYER;
  const positions = useMemo(() => line.map(p => [p[0], p[1]]), [line]);
  const isLoop = positions.length > 1
    && L.latLng(positions[0]).distanceTo(positions[positions.length - 1]) < LOOP_M;

  return (
    <div className="route-map">
      <MapContainer
        className="route-map-canvas"
        bounds={positions.length > 1 ? positions : undefined}
        center={positions.length > 1 ? undefined : [68.35, 18.83]}
        zoom={positions.length > 1 ? undefined : 9}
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
        <FitBounds line={positions} />
        <GestureLock locked={locked} />
        {positions.length > 1 && (
          <>
            <Polyline positions={positions} pathOptions={{ color: "#0b0e13", weight: 7, opacity: 0.55 }} />
            <Polyline positions={positions} pathOptions={{ color: "#2f6fbe", weight: 4 }} />
            {!isLoop && (
              <Marker position={positions[positions.length - 1]} icon={END_ICON} interactive={false} keyboard={false} />
            )}
            <Marker position={positions[0]} icon={isLoop ? LOOP_ICON : START_ICON} interactive={false} keyboard={false} />
          </>
        )}
        {highlight && (
          <CircleMarker center={highlight} radius={7}
            pathOptions={{ color: "#ffffff", weight: 2, fillColor: "#2f6fbe", fillOpacity: 1 }} />
        )}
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
