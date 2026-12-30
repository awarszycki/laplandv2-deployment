import { forwardRef } from "react";
import { rideFrames } from "../lib/motion";

// Punkt na szczycie profilu, w nakładce HTML nad wykresem (rodzic: position: relative).
// Nie w SVG: animowany transform wewnątrz SVG przelicza w Chromium układ w każdej klatce.
// Nakładka ma rozmiar wykresu, więc translate w % jest ułamkiem wykresu i nie zależy od skali.
// top — indeks szczytu w pts (lib/profile.js: smoothProfile), z oryginalnych danych, nie najwyższy punkt linii.
// Stan bazowy = kropka na szczycie; podczas rysowania jedzie na czole linii (rideToSummit).
// pts i width × height — we współrzędnych viewBox.
const ProfileDot = forwardRef(function ProfileDot({ pts, top, width, height }, ref) {
  const [x, y] = pts[top];
  return (
    <span ref={ref} className="draw-dot" aria-hidden="true">
      <span className="profile-dot" style={{ left: `${(x / width) * 100}%`, top: `${(y / height) * 100}%` }} />
    </span>
  );
});
export default ProfileDot;

// Przejazd kropki od startu do szczytu, zsynchronizowany z drawLine (clip-path w App.css); klatki: rideFrames.
export function rideToSummit(dot, pts, top, width, height) {
  if (!dot || top === 0 || typeof dot.animate !== "function") return undefined;
  const css = getComputedStyle(dot);
  const raw = css.getPropertyValue("--dur-draw").trim();
  const duration = parseFloat(raw) * (raw.endsWith("ms") ? 1 : 1000);
  const ride = dot.animate(rideFrames(pts, top, width, height), { duration, easing: css.getPropertyValue("--ease-in-out").trim() });
  return () => ride.cancel();
}
