import { LuRoute, LuFootprints, LuBike } from "react-icons/lu";
import { kindLabel } from "../lib/routes";

export const KIND_ICON = { hike: LuFootprints, bike: LuBike };

export const dayLabel = day => (day ? `Dzień ${day}` : "Bez dnia");

export function KindBadge({ kind }) {
  const Icon = KIND_ICON[kind] || LuRoute;
  return <span className={`badge route-kind-${kind}`}><Icon size={12} /> {kindLabel(kind)}</span>;
}
