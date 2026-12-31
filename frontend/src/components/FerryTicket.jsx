import { useRef } from "react";
import useStage from "./useStage";
import { plural } from "../lib/format";
import { K, E, B, mix } from "../lib/motion";

// Góra Plików: bilet zamienia się w prom do Szwecji. Ścieżki, czasy i wzory 1:1 z zatwierdzonego wzorca.
// JSX opisuje ostatnią klatkę; ruch robi drawFrame na atrybutach SVG.
const END = 3900;
const PORT = 86;                // rufa promu w ostatniej klatce
const SUN = [246, 36];

// Te same 4 rogi: bilet → kadłub (x względem rufy); od prawego górnego przeciwnie do zegara
const TICKET = [[198, 52], [78, 52], [78, 124], [198, 124]];
const HULL = [[160, 102], [0, 107], [7, 142], [142, 142]];
const HOLES = Array.from({ length: 9 }, (_, i) => i);

const outline = p => `M${p.map(xy => xy.join(" ")).join(" L")} Z`;
const HULL_END = outline(HULL.map(([x, y]) => [PORT + x, y]));
const RAYS = Array.from({ length: 8 }, (_, i) => {
  const c = Math.cos(i * Math.PI / 4), s = Math.sin(i * Math.PI / 4);
  return `M${SUN[0] + c * 14} ${SUN[1] + s * 14} L${SUN[0] + c * 19} ${SUN[1] + s * 19}`;
}).join(" ");

// Linia rysowana od `from` do `to` ms
const Line = ({ from, to, ...path }) => <path data-from={from} data-to={to} {...path} />;

function prepare({ flag, ship, glass, smoke, stub, fill, perf, print, edge, holes, rays, halo, dot }) {
  const lines = [...edge.ownerSVGElement.querySelectorAll("path[data-from]")]
    .map(p => [p, p.getTotalLength(), +p.dataset.from, +p.dataset.to]);
  const drawLine = (p, length, k) => {
    p.style.strokeDasharray = k < 1 ? `${length} ${length + 9}` : "none";
    p.style.strokeDashoffset = k < 1 ? length * (1 - k) : 0;
    p.style.visibility = k ? "visible" : "hidden";
  };

  return function drawFrame(t) {
    lines.forEach(([p, l, from, to]) => drawLine(p, l, E(K(t, from, to))));

    // 1300–1900: bilet zamienia się w kadłub, potem prom płynie i lekko się kołysze
    const m = t < 1300 ? 0 : B(K(t, 1300, 1900));
    const x0 = 30 + 56 * (1 - (1 - K(t, 1900, 3800)) ** 2);
    const bob = Math.sin(t / 260) * 1.6 * K(t, 1900, 2200) * (1 - K(t, 3300, 3850));
    const d = outline(TICKET.map((p, i) =>
      [mix(p[0], x0 + HULL[i][0], m), mix(p[1], HULL[i][1], m) + (i < 2 ? bob : 0)]));
    edge.setAttribute("d", d);
    fill.setAttribute("d", d);
    const u = E(K(t, 0, 750)), length = edge.getTotalLength();
    drawLine(edge, length, u);
    fill.setAttribute("opacity", K(t, 550, 800));
    ship.setAttribute("transform", `translate(${x0} ${bob})`);
    glass.setAttribute("opacity", K(t, 2200, 2500));

    // Nadruk na bilecie; kropki pod nim stają się bulajami
    print.setAttribute("opacity", K(t, 450, 750) * (1 - K(t, 1200, 1400)));
    [...holes.children].forEach((c, i) => {
      // Od dziobu, inaczej niż we wzorcu: tam ostatni bulaj wychodził na chwilę poza kadłub
      const from = 1250 + (8 - i) * 25, f = E(K(t, from, from + 500));
      c.setAttribute("cx", mix(94 + i * 11.5, x0 + 18 + i * 14, f));
      c.setAttribute("cy", mix(112, 121, f) + bob * f);
      c.setAttribute("opacity", K(t, 500 + i * 25, 650 + i * 25));
    });

    // 1050–1500: odcięty kupon odpada
    const q = K(t, 1050, 1500), on = K(t, 350, 700);
    perf.setAttribute("opacity", on * (1 - K(t, 850, 1050)));
    stub.setAttribute("opacity", on * (1 - K(q, .5, 1)));
    stub.setAttribute("transform", `translate(${q * 46} ${q * q * 60}) rotate(${q * 28} 220 88)`);

    // Flaga na brzegu
    const fl = K(t, 2650, 2950);
    flag.setAttribute("transform", `translate(291 0) scale(${Math.max(.01, B(fl))} 1) translate(-291 0)`);
    flag.setAttribute("opacity", fl ? 1 : 0);

    // Dym z komina
    [...smoke.children].forEach((c, i) => {
      const f = K(t, 2450 + i * 260, 3250 + i * 260);
      c.setAttribute("cx", x0 + 39 - f * 30);
      c.setAttribute("cy", 50 - f * 20);
      c.setAttribute("r", 2 + f * 6);
      c.setAttribute("opacity", f > 0 && f < 1 ? .8 * (1 - f) : 0);
    });

    // Kropka: rysuje bilet, odcina kupon, zostaje słońcem
    let x, y;
    const g = E(K(t, 1300, 2050));
    if (t < 750) {
      ({ x, y } = edge.getPointAtLength(length * u));
    } else if (t < 1300) {
      x = 198;
      y = mix(52, 124, E(K(t, 800, 1050)));
    } else {
      const n = 1 - g;
      x = n * n * 198 + 2 * n * g * 286 + g * g * SUN[0];
      y = n * n * 124 + 2 * n * g * 104 + g * g * SUN[1];
    }
    const r = mix(5.5, 9, g);
    dot.setAttribute("r", r);
    halo.setAttribute("r", r + 4.5);
    [dot, halo].forEach(el => el.setAttribute("transform", `translate(${x} ${y})`));
    halo.setAttribute("opacity", mix(.28, .16, g));
    rays.setAttribute("opacity", K(t, 2050, 2350));
  };
}

export default function FerryTicket({ attachments, onAddFirst }) {
  const flag = useRef(null), ship = useRef(null), glass = useRef(null), smoke = useRef(null);
  const stub = useRef(null), fill = useRef(null), perf = useRef(null), print = useRef(null), edge = useRef(null);
  const holes = useRef(null), rays = useRef(null), halo = useRef(null), dot = useRef(null);

  const [ref, replay] = useStage(stage => stage.run(prepare({
    flag: flag.current, ship: ship.current, glass: glass.current, smoke: smoke.current,
    stub: stub.current, fill: fill.current, perf: perf.current, print: print.current, edge: edge.current,
    holes: holes.current, rays: rays.current, halo: halo.current, dot: dot.current,
  }), END));

  const count = attachments.length;
  const of = category => attachments.filter(a => a.category === category).length;
  const tickets = of("ticket"), bookings = of("booking"), others = count - tickets - bookings;
  const summary = [
    tickets > 0 && `${tickets} ${plural(tickets, "bilet", "bilety", "biletów")}`,
    bookings > 0 && `${bookings} ${plural(bookings, "rezerwacja", "rezerwacje", "rezerwacji")}`,
    others > 0 && `${others} ${plural(others, "inny", "inne", "innych")}`,
  ].filter(Boolean).join(" · ");
  const sun = `translate(${SUN.join(" ")})`;

  return (
    <div className="card art-card">
      <div className="art-top"><span>Pliki</span><b>{count} {plural(count, "plik", "pliki", "plików")}</b></div>
      <button ref={ref} type="button" className="art-button" onClick={replay} title="Odtwórz animację"
        aria-label="Bilet zamienia się w prom, który płynie do szwedzkiego brzegu z czerwonym domkiem i flagą. Odtwórz animację">
        <svg viewBox="0 0 358 176" aria-hidden="true">
          {/* Brzeg Szwecji */}
          <Line from={1900} to={2500} className="art-line" strokeWidth="2.4" d="M264 142 L274 129 L290 125 L306 129 H346" />
          <Line from={2350} to={2850} className="ferry-house" strokeWidth="2.4" d="M314 128 V113 L326 102 L338 113 V128 M323 128 V119 H329 V128" />
          <Line from={2400} to={2700} className="art-line" strokeWidth="2" d="M290 124 V82" />
          <g ref={flag}>
            <path className="ferry-flag" d="M291 83 H313 V97 H291 Z" />
            <path className="ferry-cross" strokeWidth="3" strokeLinecap="butt" d="M298 83 V97 M291 90 H313" />
          </g>
          {/* Prom: grupa przesuwa się z kadłubem */}
          <g ref={ship} transform={`translate(${PORT} 0)`}>
            <g className="art-line" strokeWidth="2.4">
              <Line from={1950} to={2350} d="M28 75 L31 55 H47 L49 75" />
              <Line from={1850} to={2250} d="M70 75 V65 H92 L97 75" />
              <Line from={1750} to={2150} d="M16 90 V75 H96 L104 90" />
              <Line from={1650} to={2050} d="M8 107 V90 H118 L126 103" />
            </g>
            <Line from={2250} to={2450} className="art-accent" strokeWidth="3" d="M31 62 H47" />
            <path ref={glass} className="art-detail" strokeWidth="2.6" strokeDasharray="5 7" d="M18 99 H112 M26 83 H92" />
          </g>
          <g ref={smoke} className="art-detail" strokeWidth="1.8">
            <circle opacity="0" /><circle opacity="0" /><circle opacity="0" />
          </g>
          {/* Bilet, który zamienia się w kadłub */}
          <g ref={stub} opacity="0">
            <path className="art-line ferry-stub" strokeWidth="2.6" d="M198 52 H242 V124 H198" />
            <path className="art-detail" strokeWidth="2.2" d="M210 64 V112 M215 64 V112 M222 64 V112 M226 64 V112 M232 64 V112" />
          </g>
          <path ref={fill} className="art-paper" d={HULL_END} />
          <path ref={perf} className="art-detail" strokeWidth="2" strokeDasharray="3 5" opacity="0" d="M198 56 V122" />
          <g ref={print} className="art-print" opacity="0">
            <text x="92" y="80" fontSize="21" fontWeight="700">PROM</text>
            <text className="ferry-route" x="92" y="97" fontSize="12" fontWeight="600">PL → SE</text>
          </g>
          <path ref={edge} className="art-line" strokeWidth="2.6" d={HULL_END} />
          <g ref={holes} className="ferry-holes">
            {HOLES.map(i => <circle key={i} cx={PORT + 18 + i * 14} cy="121" r="2.3" />)}
          </g>
          {/* Morze */}
          <g className="ferry-sea" strokeWidth="1.8">
            <Line from={1500} to={2300} d="M12 143 q8 -5 16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0" />
            <Line from={1800} to={2500} opacity=".5" d="M44 156 q7 -4 14 0 t14 0 t14 0 t14 0" />
            <Line from={2000} to={2700} opacity=".5" d="M176 160 q7 -4 14 0 t14 0 t14 0" />
          </g>
          <path ref={rays} className="art-accent" strokeWidth="2.2" d={RAYS} />
          <circle ref={halo} className="art-halo" r="13.5" opacity=".16" transform={sun} />
          <circle ref={dot} className="art-marker" r="9" strokeWidth="2" transform={sun} />
        </svg>
      </button>
      <div className="art-info">
        {count > 0 ? summary
          : <button type="button" className="btn btn-primary btn-sm" onClick={onAddFirst}>Dodaj pierwszy plik</button>}
      </div>
    </div>
  );
}
