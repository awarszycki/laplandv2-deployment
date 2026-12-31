import { forwardRef } from "react";

// Pomarańczowa kropka w nakładce HTML wielkości rysunku (rodzic: position: relative).
// left / top w % rysunku — stan końcowy; ref dostaje nakładkę, którą porusza stage.ride.
const StageDot = forwardRef(function StageDot({ left, top }, ref) {
  return (
    <span ref={ref} className="stage-layer" aria-hidden="true">
      <span className="stage-dot" style={{ left: `${left}%`, top: `${top}%` }} />
    </span>
  );
});
export default StageDot;
