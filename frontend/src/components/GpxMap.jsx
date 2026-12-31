import { useId, useRef } from "react";
import useStage from "./useStage";
import { plural } from "../lib/format";
import { K, E, B, mix } from "../lib/motion";

// Góra listy w Trasach: plik GPX zamienia się w mapę. Ścieżki, czasy i wzory 1:1 z zatwierdzonego wzorca.
// JSX opisuje ostatnią klatkę; ruch robi drawFrame na atrybutach SVG.
const END = 3900;

// Ten sam obrys z 8 punktów: kartka → rozłożona mapa
const DOC = [[137, 40], [165, 40], [195, 40], [221, 62], [221, 148], [193, 148], [165, 148], [137, 148]];
const MAP = [[69, 56], [142, 40], [216, 56], [289, 40], [289, 136], [216, 152], [142, 136], [69, 152]];
const ROUTE = [[88, 130], [112, 108], [134, 112], [156, 92], [180, 102], [204, 82], [228, 90], [258, 64]];
const ROWS = [0, 1, 2, 3];
const SRC = ROWS.flatMap(r => [[154, 86 + r * 15], [190, 86 + r * 15]]);   // 8 punktów w pliku

const outline = p => `M${p.map(xy => xy.join(" ")).join(" L")} Z`;
const creases = p => `M${p[1]} L${p[6]} M${p[2]} L${p[5]}`;

// [cx, cy, rx, ry, obrót]
const CONTOURS = [
  [238, 84, 13, 8, -14], [238, 84, 28, 17, -14], [236, 85, 45, 28, -14], [233, 87, 65, 41, -14],
  [106, 112, 11, 7, 18], [106, 112, 24, 15, 18], [108, 111, 39, 25, 18],
];

function prepare({ fill, contours, folds, edge, ear, gpx, rows, route, points, ring, pin, halo, dot }) {
  const contourLines = [...contours.children].map(e => [e, e.getTotalLength()]);
  const length = route.getTotalLength();

  return function drawFrame(t) {
    // 0–750: kropka rysuje kartkę; 1300–2050: kartka rozkłada się w mapę
    const m = t < 1300 ? 0 : B(K(t, 1300, 2050));
    const shape = DOC.map((p, i) => [mix(p[0], MAP[i][0], m), mix(p[1], MAP[i][1], m)]);
    const o = E(K(t, 0, 750));
    edge.setAttribute("d", outline(shape));
    fill.setAttribute("d", outline(shape));
    edge.style.strokeDasharray = "1 2";
    edge.style.strokeDashoffset = 1 - o;
    edge.style.visibility = o ? "visible" : "hidden";
    fill.setAttribute("opacity", K(t, 1500, 2100));
    folds.setAttribute("d", creases(shape));
    folds.setAttribute("opacity", .45 * K(t, 1450, 1900));
    const doc = K(t, 550, 800) * (1 - K(t, 1250, 1450));
    ear.setAttribute("opacity", doc);
    gpx.setAttribute("opacity", doc);

    // 800–1250: kropka skanuje plik, wiersze zamieniają się w punkty
    const sc = E(K(t, 800, 1250));
    [...rows.children].forEach((p, r) => {
      const y = (r + .5) / 4, l = r % 2 ? 50 : 58, from = 600 + r * 50;
      p.style.strokeDasharray = `${l} ${l + 9}`;
      p.style.strokeDashoffset = l * (1 - K(t, from, from + 200));
      p.setAttribute("opacity", t < from ? 0 : 1 - K(sc, y - .15, y + .1));
    });
    [...points.children].forEach((c, i) => {
      const y = (Math.floor(i / 2) + .5) / 4, f = E(K(t, 1350 + i * 45, 1950 + i * 45));
      c.setAttribute("cx", mix(SRC[i][0], ROUTE[i][0], f));
      c.setAttribute("cy", mix(SRC[i][1], ROUTE[i][1], f) - Math.sin(f * Math.PI) * 16);
      c.setAttribute("r", 3 * K(sc, y - .1, y + .1));
    });

    // 2000–2700: poziomice; 2250–3150: trasa
    contourLines.forEach(([e, l], i) => {
      const k = E(K(t, 2000 + i * 60, 2500 + i * 60));
      e.style.strokeDasharray = `${l} ${l + 9}`;
      e.style.strokeDashoffset = l * (1 - k);
      e.style.visibility = k ? "visible" : "hidden";
    });
    const u = E(K(t, 2250, 3150));
    route.style.strokeDasharray = `${length} ${length + 9}`;
    route.style.strokeDashoffset = length * (1 - u);
    route.style.visibility = u ? "visible" : "hidden";

    // Kropka: obrys, skan, start trasy, przejazd
    let x, y;
    if (t < 750) {
      ({ x, y } = edge.getPointAtLength(edge.getTotalLength() * o));
    } else if (t < 1300) {
      const a = E(K(t, 750, 850));
      x = mix(137, 146, a);
      y = mix(40, 82, a) + sc * 52;
    } else if (t < 2250) {
      const a = E(K(t, 1350, 2000));
      x = mix(146, 88, a);
      y = mix(134, 130, a);
    } else {
      ({ x, y } = route.getPointAtLength(length * u));
    }
    const left = 1 - K(t, 3120, 3250);
    [dot, halo].forEach(el => el.setAttribute("transform", `translate(${x} ${y})`));
    dot.setAttribute("opacity", left);
    halo.setAttribute("opacity", .28 * left);

    // Na końcu trasy wbija się pinezka
    const p = K(t, 3150, 3500);
    pin.setAttribute("transform", `translate(258 ${64 - (1 - p) * 16}) scale(${p ? Math.max(.01, B(p)) : .01})`);
    pin.setAttribute("opacity", p ? 1 : 0);
    const r = K(t, 3300, 3900);
    ring.setAttribute("rx", 4 + r * 26);
    ring.setAttribute("ry", 2 + r * 11);
    ring.setAttribute("opacity", r > 0 && r < 1 ? 1 - r : 0);
  };
}

// count — trasy główne, bez wersji; auto = false przy powrocie do listy; children — pod rysunkiem (pusty stan)
export default function GpxMap({ count, auto, children }) {
  const clipId = `gpx-map-${useId().replace(/[^\w-]/g, "")}`;
  const fill = useRef(null), contours = useRef(null), folds = useRef(null), edge = useRef(null);
  const ear = useRef(null), gpx = useRef(null), rows = useRef(null), route = useRef(null);
  const points = useRef(null), ring = useRef(null), pin = useRef(null), halo = useRef(null), dot = useRef(null);

  const [ref, replay] = useStage(stage => stage.run(prepare({
    fill: fill.current, contours: contours.current, folds: folds.current, edge: edge.current,
    ear: ear.current, gpx: gpx.current, rows: rows.current, route: route.current,
    points: points.current, ring: ring.current, pin: pin.current, halo: halo.current, dot: dot.current,
  }), END), { auto });

  return (
    <div className="card art-card">
      <div className="art-top"><span>Trasy</span><b>{count} {plural(count, "trasa", "trasy", "tras")}</b></div>
      <button ref={ref} type="button" className="art-button" onClick={replay} title="Odtwórz animację"
        aria-label="Plik GPX zamienia się w mapę z trasą i pinezką na jej końcu. Odtwórz animację">
        <svg viewBox="0 0 358 176" aria-hidden="true">
          <defs><clipPath id={clipId}><path d={outline(MAP)} /></clipPath></defs>
          <path ref={fill} className="art-paper" d={outline(MAP)} />
          <g ref={contours} className="gpx-contours" strokeWidth="1.3" clipPath={`url(#${clipId})`}>
            {CONTOURS.map(([cx, cy, rx, ry, turn]) => (
              <ellipse key={`${cx}-${rx}`} cx={cx} cy={cy} rx={rx} ry={ry} transform={`rotate(${turn} ${cx} ${cy})`} />
            ))}
          </g>
          <path ref={folds} className="art-line" strokeWidth="1.4" opacity=".45" d={creases(MAP)} />
          <path ref={edge} className="art-line" strokeWidth="2.6" pathLength="1" d={outline(MAP)} />
          <path ref={ear} className="art-line" strokeWidth="2.2" opacity="0" d="M195 40 V62 H221" />
          <text ref={gpx} className="art-print" x="165" y="68" textAnchor="middle" fontSize="15" fontWeight="700" opacity="0">GPX</text>
          <g ref={rows} className="art-detail" strokeWidth="2.4">
            {ROWS.map(r => <path key={r} opacity="0" d={`M150 ${86 + r * 15} H${r % 2 ? 200 : 208}`} />)}
          </g>
          <path ref={route} className="art-accent" strokeWidth="3" d={`M${ROUTE.map(p => p.join(" ")).join(" L")}`} />
          <g ref={points} className="gpx-points">
            {ROUTE.map(([cx, cy]) => <circle key={cx} cx={cx} cy={cy} r="3" />)}
          </g>
          <ellipse ref={ring} className="art-accent" cx="258" cy="64" strokeWidth="2" opacity="0" />
          <g ref={pin} transform="translate(258 64)">
            <path className="art-marker" strokeWidth="2" d="M0 0 C-3 -8 -10 -12 -10 -20 A10 10 0 0 1 10 -20 C10 -12 3 -8 0 0 Z" />
            <circle className="gpx-hole" cy="-20" r="3.6" />
          </g>
          <circle ref={halo} className="art-halo" r="10" opacity="0" transform="translate(258 64)" />
          <circle ref={dot} className="art-marker" r="5.5" strokeWidth="2" opacity="0" transform="translate(258 64)" />
        </svg>
      </button>
      {children && <div className="art-info">{children}</div>}
    </div>
  );
}
