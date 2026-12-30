import { forwardRef } from "react";

// Pomarańczowa kropka z miejscem na rozbłysk, w nakładce HTML wielkości rysunku (rodzic: position: relative).
// left / top w % rysunku — stan końcowy; ref dostaje nakładkę, którą porusza stage.ride.
const StageDot = forwardRef(function StageDot({ left, top, flareRef }, ref) {
  return (
    <span ref={ref} className="stage-layer" aria-hidden="true">
      <span className="stage-dot" style={{ left: `${left}%`, top: `${top}%` }}>
        {flareRef && <span ref={flareRef} className="stage-flare" />}
      </span>
    </span>
  );
});
export default StageDot;
