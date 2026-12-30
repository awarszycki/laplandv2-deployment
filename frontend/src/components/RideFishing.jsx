import { useRef } from "react";
import useStage from "./useStage";
import { plural } from "../lib/format";

// Góra Ekipy: „Rowerołowienie”. Ścieżki, czasy i wzory przeniesione 1:1 z zatwierdzonego wzorca.
// JSX opisuje ostatnią klatkę; ruch robi drawFrame na atrybutach SVG.
const END = 4300;
const FLOAT_Y = 141.04;   // spławik w ostatniej klatce

const K = (t, a, b) => Math.max(0, Math.min(1, (t - a) / (b - a)));
const E = t => (t < .5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);

// Linia rysowana od `from` do `to` ms
const Line = ({ from, to, ...path }) => <path data-from={from} data-to={to} {...path} />;

function prepare({ main, hub, thread, ripples, fish, stick, halo, dot }) {
  const length = main.getTotalLength();
  const lines = [...main.ownerSVGElement.querySelectorAll("path[data-from]")]
    .map(p => [p, p.getTotalLength(), +p.dataset.from, +p.dataset.to]);

  return function drawFrame(t) {
    // 0–1900: kropka rysuje linię główną
    const u = E(K(t, 0, 1900));
    main.style.strokeDasharray = `${length} ${length + 9}`;
    main.style.strokeDashoffset = length * (1 - u);
    lines.forEach(([p, l, from, to]) => {
      const k = E(K(t, from, to));
      p.style.strokeDasharray = `${l} ${l + 9}`;
      p.style.strokeDashoffset = l * (1 - k);
      p.style.visibility = k ? "visible" : "hidden";
    });
    hub.setAttribute("opacity", K(t, 1400, 1700));

    // 1950–2550: rzut spławikiem, potem kołysanie i jedno zanurzenie
    let x, y;
    if (t < 1950) {
      ({ x, y } = main.getPointAtLength(length * u));
    } else {
      const f = K(t, 1950, 2550), g = f * (.55 + .45 * f), n = 1 - g;
      x = n * n * 262 + 2 * n * g * 300 + g * g * 316;
      y = n * n * 36 + 2 * n * g * -10 + g * g * 141;
      if (f === 1) {
        const v = t - 2550;
        y = 141 + Math.sin(v / 120) * 3 * Math.exp(-v / 420) + (v > 850 ? Math.sin(K(v, 850, 1250) * Math.PI) * 6 : 0);
      }
    }
    [dot, halo, stick].forEach(el => el.setAttribute("transform", `translate(${x} ${y})`));
    halo.setAttribute("opacity", .28 * (1 - K(t, 2550, 3000)));
    stick.setAttribute("opacity", K(t, 2450, 2600));
    thread.setAttribute("d", t > 1950 ? `M262 36 Q${262 + (x - 262) * .4} ${36 + (y - 36) * .75} ${x} ${y - 5}` : "M262 36");

    // Kręgi na wodzie
    [...ripples.children].forEach((el, i) => {
      const r = K(t, 2550 + i * 260, 3450 + i * 260);
      el.setAttribute("rx", 4 + r * 28);
      el.setAttribute("ry", 1 + r * 6);
      el.setAttribute("opacity", r > 0 && r < 1 ? 1 - r : 0);
    });

    // Ryba podpływa pod spławik
    const z = E(K(t, 2700, 3500));
    fish.setAttribute("transform", `translate(${238 + z * 42} ${171 - z * 3})`);
    fish.setAttribute("opacity", K(t, 2700, 3000));
  };
}

export default function RideFishing({ count, onAddFirst }) {
  const main = useRef(null), hub = useRef(null), thread = useRef(null), ripples = useRef(null);
  const fish = useRef(null), stick = useRef(null), halo = useRef(null), dot = useRef(null);

  const [ref, replay] = useStage(stage => stage.run(prepare({
    main: main.current, hub: hub.current, thread: thread.current, ripples: ripples.current,
    fish: fish.current, stick: stick.current, halo: halo.current, dot: dot.current,
  }), END));

  const float = `translate(316 ${FLOAT_Y})`;

  return (
    <div className="card ride-card">
      <div className="ride-top"><span>Ekipa</span><b>{count} {plural(count, "osoba", "osoby", "osób")}</b></div>
      <button ref={ref} type="button" className="ride-art" onClick={replay} title="Odtwórz animację"
        aria-label="Rowerołowienie: rower na brzegu, wędka, spławik i ryba. Odtwórz animację">
        <svg viewBox="0 0 358 184" aria-hidden="true">
          {/* Góry w tle */}
          <g className="ride-hills" strokeWidth="1.6">
            <Line from={100} to={1100} d="M12 96 L44 70 L62 82 L104 40 L136 72 L158 56 L206 92 L240 74 L290 100 L346 84" />
          </g>
          {/* Woda */}
          <g className="ride-water" strokeWidth="1.8">
            <Line from={1500} to={2300} d="M218 142 q8 -5 16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0" />
            <Line from={1800} to={2500} opacity=".5" d="M236 156 q7 -4 14 0 t14 0 t14 0" />
            <Line from={2000} to={2700} opacity=".5" d="M306 170 q7 -4 14 0 t14 0" />
          </g>
          {/* main: jedna ciągła linia, ziemia → koła → wędka; po niej jedzie kropka */}
          <g className="ride-line" strokeWidth="2.6">
            <path ref={main} d="M12 132 H62 A26 26 0 0 1 62 80 A26 26 0 0 1 62 132 H138 A26 26 0 0 1 138 80 A26 26 0 0 1 138 132 H172 Q226 84 262 36" />
            <Line from={1250} to={1700} d="M172 132 H204 Q212 132 218 142" />
            <Line from={700} to={1350} d="M62 106 L94 108 L84 72 Z M85 75 L125 73 M94 108 L127 79" />
            <Line from={1050} to={1500} d="M138 106 L125 68 Q124 60 134 60 M84 72 L83 67 M75 67 H92" />
            <Line from={1450} to={1750} strokeWidth="2" d="M197 132 V113 M192 107 L197 113 L202 107" />
          </g>
          {/* Piasty, korba, kołowrotek */}
          <g ref={hub} className="ride-line" strokeWidth="2">
            <circle className="ride-hub" cx="94" cy="108" r="5" />
            <circle cx="62" cy="106" r="2" />
            <circle cx="138" cy="106" r="2" />
            <circle className="ride-hub" cx="184" cy="125" r="4" />
          </g>
          <path ref={thread} className="ride-thread" strokeWidth="1"
            d={`M262 36 Q283.6 ${36 + (FLOAT_Y - 36) * .75} 316 ${FLOAT_Y - 5}`} />
          <g ref={ripples} className="ride-water" strokeWidth="1.6">
            <ellipse cx="316" cy="143" opacity="0" />
            <ellipse cx="316" cy="143" opacity="0" />
          </g>
          <path ref={fish} className="ride-fish" strokeWidth="1.8" transform="translate(280 168)"
            d="M0 0 Q10 -9 22 0 Q10 9 0 0 L-7 -5 M0 0 L-7 5 M17 -1.5 v.1" />
          <path ref={stick} className="ride-line" strokeWidth="2" transform={float} d="M0 -5 V-13" />
          <circle ref={halo} className="ride-halo" r="10" transform={float} opacity="0" />
          <circle ref={dot} className="ride-dot" r="5.5" transform={float} strokeWidth="2" />
        </svg>
      </button>
      {count === 0 && (
        <button type="button" className="btn btn-primary btn-sm ride-add" onClick={onAddFirst}>Dodaj pierwszą osobę</button>
      )}
    </div>
  );
}
