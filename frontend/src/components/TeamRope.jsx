import { useRef } from "react";
import useStage from "./useStage";
import StageDot from "./StageDot";
import { getAvatarColor, initials } from "../lib/colors";
import { plural } from "../lib/format";

const MAX_SHOWN = 15;    // więcej osób: ostatnie miejsce to „+N”
const MAX_NAMED = 6;     // tyle imion mieści się pod avatarami na telefonie
const ROPE_END = 97, END_Y = 62;   // lina wystaje za ostatnią osobę, tam zostaje kropka

// Miejsca na linie w % rysunku. Dużo osób: dwa poziomy na przemian, żeby avatary się nie stykały.
function places(count) {
  const levels = count > MAX_NAMED ? [24, 76] : [27, 50];
  return Array.from({ length: count }, (_, i) => [((i + 0.5) / count) * 92, levels[i % 2]]);
}

// Lina przez wszystkie miejsca: między nimi łagodne przejście z lekkim zwisem
function ropePoints(stops) {
  const nodes = [[0, 74], ...stops, [ROPE_END, END_Y]];
  const pts = [nodes[0]];
  for (let i = 1; i < nodes.length; i++) {
    const [x0, y0] = nodes[i - 1], [x1, y1] = nodes[i];
    const sag = Math.min(16, (x1 - x0) * 0.6);
    for (let s = 1; s <= 16; s++) {
      const t = s / 16;
      pts.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * (1 - Math.cos(Math.PI * t)) / 2 + sag * Math.sin(Math.PI * t)]);
    }
  }
  return pts;
}

// Góra Ekipy: uczestnicy na jednej linie
export default function TeamRope({ members, onAddFirst }) {
  const rope = useRef(null), dot = useRef(null), people = useRef(null);
  const shown = members.length > MAX_SHOWN ? members.slice(0, MAX_SHOWN - 1) : members;
  const rest = members.length - shown.length;
  const stops = places(shown.length + (rest > 0 ? 1 : 0));
  const pts = ropePoints(stops);
  const line = "M" + pts.map(p => `${p[0].toFixed(2)},${p[1].toFixed(2)}`).join("L");
  const named = stops.length <= MAX_NAMED;

  const [ref] = useStage(stage => {
    const timing = { duration: Math.min(1800, 1300 + stops.length * 60) };
    stage.draw(rope.current, timing);
    stage.ride(dot.current, { pts, width: 100, height: 100, from: 0, to: 100 }, timing);
    [...people.current.children].forEach((person, i) => stage.appear(person, stops[i][0] / 100, timing));
  });

  const place = i => ({ left: `${stops[i][0]}%`, top: `${stops[i][1]}%`, "--slot": `${92 / stops.length}%` });

  return (
    <div ref={ref} className="card stage">
      <div className="stage-label">Ekipa · {members.length} {plural(members.length, "osoba", "osoby", "osób")}</div>
      <div className={`rope${named ? " named" : ""}`}>
        <svg ref={rope} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path className="rope-line" d={line} />
          <path className="rope-twist" d={line} />
        </svg>
        <ul ref={people} className="rope-people">
          {shown.map((m, i) => (
            <li key={m.id} style={place(i)} title={m.name}>
              <span className="avatar" style={{ background: getAvatarColor(m.id) }} aria-hidden="true">{initials(m.name)}</span>
              <span className={named ? "rope-name" : "sr-only"}>{m.name}</span>
            </li>
          ))}
          {rest > 0 && <li style={place(shown.length)}><span className="avatar rope-rest">+{rest}</span></li>}
        </ul>
        <StageDot ref={dot} left={ROPE_END} top={END_Y} />
        {members.length === 0 && (
          <button type="button" className="btn btn-primary btn-sm rope-empty" onClick={onAddFirst}>Dodaj pierwszą osobę</button>
        )}
      </div>
    </div>
  );
}
