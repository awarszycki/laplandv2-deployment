import { useRef } from "react";
import useStage from "./useStage";
import StageDot from "./StageDot";
import StageNumber from "./StageNumber";
import { plural } from "../lib/format";

// Tor lotu w % rysunku: łuk od lewego dolnego rogu do lądowania przy liczbie plików
const START = [2, 92], CONTROL = [46, -62], LANDING = [100, 62];
const ARC = Array.from({ length: 41 }, (_, i) => {
  const t = i / 40, u = 1 - t;
  return [0, 1].map(k => u * u * START[k] + 2 * u * t * CONTROL[k] + t * t * LANDING[k]);
});
const TRAIL = "M" + ARC.map(p => `${p[0].toFixed(2)},${p[1].toFixed(2)}`).join("L");
const FLIGHT = { duration: 1300 };
const TOUCHDOWN_MS = 1000;   // koniec lotu jest już bardzo wolny, więc rozbłysk chwilę wcześniej

// Przechylenie samolotu wzdłuż toru; zależy od proporcji rysunku na ekranie. Na końcu wyrównuje.
function tiltFrames({ width, height }) {
  const frames = ARC.slice(0, -1).map(([x, y], i) => {
    const [nx, ny] = ARC[i + 1];
    const angle = Math.atan2((ny - y) * height, (nx - x) * width) * (180 / Math.PI);
    return { offset: x / 100, transform: `rotate(${angle.toFixed(1)}deg)` };
  });
  return [{ ...frames[0], offset: 0 }, ...frames, { offset: 1, transform: "rotate(0deg)" }];
}

// Góra Plików: ile jest załączników i jakich
export default function PaperPlane({ attachments, onAddFirst }) {
  const sky = useRef(null), trail = useRef(null), plane = useRef(null), body = useRef(null);
  const dot = useRef(null), flare = useRef(null), number = useRef(null);
  const count = attachments.length;
  const of = category => attachments.filter(a => a.category === category).length;
  const tickets = of("ticket"), bookings = of("booking"), others = count - tickets - bookings;
  const summary = [
    tickets > 0 && `${tickets} ${plural(tickets, "bilet", "bilety", "biletów")}`,
    bookings > 0 && `${bookings} ${plural(bookings, "rezerwacja", "rezerwacje", "rezerwacji")}`,
    others > 0 && `${others} ${plural(others, "inny", "inne", "innych")}`,
  ].filter(Boolean).join(" · ");

  const [ref] = useStage(stage => {
    stage.draw(trail.current, FLIGHT);
    stage.ride(plane.current, { pts: ARC, width: 100, height: 100, from: 0, to: 100 }, FLIGHT);
    stage.animate(body.current, tiltFrames(sky.current.getBoundingClientRect()), FLIGHT);
    stage.animate(dot.current, [{ opacity: 0 }, { opacity: 1 }], { duration: 120, delay: TOUCHDOWN_MS - 120 });
    stage.flare(flare.current, TOUCHDOWN_MS - 120);
    if (count > 0) stage.count(number.current, count, v => String(Math.round(v)), FLIGHT);
  });

  return (
    <div ref={ref} className="card stage">
      <div className="flight">
        <div ref={sky} className="flight-sky" aria-hidden="true">
          <svg ref={trail} viewBox="0 0 100 100" preserveAspectRatio="none"><path d={TRAIL} /></svg>
          <StageDot ref={dot} flareRef={flare} left={LANDING[0]} top={LANDING[1]} />
          <span ref={plane} className="stage-layer">
            <span className="flight-plane" style={{ left: `${LANDING[0]}%`, top: `${LANDING[1]}%` }}>
              <svg ref={body} viewBox="0 0 40 32">
                <path className="plane-wing" d="M2 3 L38 16 L2 29 L9 16 Z" />
                <path className="plane-fold" d="M9 16 L38 16 L2 29 Z" />
              </svg>
            </span>
          </span>
        </div>
        {count > 0 ? (
          <div className="flight-count">
            <strong><StageNumber ref={number} text={String(count)} /></strong>
            <span>{plural(count, "plik", "pliki", "plików")}</span>
          </div>
        ) : (
          <button type="button" className="btn btn-primary btn-sm" onClick={onAddFirst}>Dodaj pierwszy plik</button>
        )}
      </div>
      <div className="flight-summary">{summary || "Bilety i rezerwacje w jednym miejscu"}</div>
    </div>
  );
}
