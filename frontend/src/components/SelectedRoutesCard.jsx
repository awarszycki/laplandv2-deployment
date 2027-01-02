import { LuArrowUp, LuClock, LuChevronRight, LuThumbsUp } from "react-icons/lu";
import { KindBadge, dayLabel } from "./RouteBadges";
import {
  selectedRoutes, voteCount, estimateMinutes, formatDistance, formatDuration, formatMeters,
} from "../lib/routes";
import Reveal from "./Reveal";
import SectionIcon from "./SectionIcon";

// Na górze zakładki Ekipa: warianty wybrane przez ekipę (po jednym na dzień/etap)
export default function SelectedRoutesCard({ routes, onOpen }) {
  const chosen = selectedRoutes(routes);
  if (chosen.length === 0) return null;

  return (
    <Reveal id="ekipa-wybrane-trasy" className="card">
      <div className="card-title">
        <SectionIcon name="chosenRoutes" /> {chosen.length === 1 ? "Wybrana trasa" : "Wybrane trasy"}
      </div>
      <ul className="selected-routes">
        {chosen.map(r => (
          <li key={r.id}>
            <button type="button" className="selected-route" onClick={() => onOpen(r.id)}>
              <span className="selected-route-day">{r.day_number ? dayLabel(r.day_number) : "Bez dnia"}</span>
              <span className="selected-route-main">
                <span className="selected-route-name">{r.name}</span>
                <span className="route-card-stats">
                  <KindBadge kind={r.kind} />
                  <span className="route-card-stat"><strong>{formatDistance(r.distance_m)}</strong></span>
                  <span className="route-card-stat"><LuArrowUp size={14} /> {formatMeters(r.ascent_m)}</span>
                  <span className="route-card-stat"><LuClock size={14} /> {formatDuration(estimateMinutes(r))}</span>
                  <span className="route-card-stat"><LuThumbsUp size={14} /> {voteCount(r)}</span>
                </span>
              </span>
              <LuChevronRight size={20} className="selected-route-go" aria-label="Szczegóły trasy" />
            </button>
          </li>
        ))}
      </ul>
    </Reveal>
  );
}
