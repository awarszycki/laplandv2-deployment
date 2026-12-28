import { forwardRef } from "react";

// Punkt na szczycie profilu, w nakładce HTML nad wykresem (rodzic: position: relative).
// Nie w SVG: animowany transform wewnątrz SVG przelicza w Chromium układ w każdej klatce.
// Nakładka ma rozmiar wykresu, więc translate w % jest ułamkiem wykresu i nie zależy od skali.
// Stan bazowy = kropka na szczycie; podczas rysowania jedzie na czole linii (rideToSummit).
// pts i width × height — we współrzędnych viewBox.
const ProfileDot = forwardRef(function ProfileDot({ pts, width, height }, ref) {
  const [x, y] = pts[summitIndex(pts)];
  return (
    <span ref={ref} className="draw-dot" aria-hidden="true">
      <span className="profile-dot" style={{ left: `${(x / width) * 100}%`, top: `${(y / height) * 100}%` }} />
    </span>
  );
});
export default ProfileDot;

// Oś Y w SVG rośnie w dół — szczyt ma najmniejsze y
function summitIndex(pts) {
  let top = 0;
  pts.forEach((p, i) => { if (p[1] < pts[top][1]) top = i; });
  return top;
}

const MAX_FRAMES = 90;

// Przejazd kropki od startu do szczytu, zsynchronizowany z drawLine (clip-path w App.css).
// Czoło linii ma x = krzywa(t) · szerokość, więc krzywa jest ustawiona dla całej animacji
// (options.easing), offset = ułamek szerokości, a między punktami kluczowymi zostaje linear.
export function rideToSummit(dot, pts, width, height) {
  const top = summitIndex(pts);
  if (!dot || top === 0 || typeof dot.animate !== "function") return undefined;
  const css = getComputedStyle(dot);
  const raw = css.getPropertyValue("--dur-draw").trim();
  const duration = parseFloat(raw) * (raw.endsWith("ms") ? 1 : 1000);
  const x0 = pts[0][0], span = pts[pts.length - 1][0] - x0;
  const [sx, sy] = pts[top];
  const step = Math.max(1, Math.ceil(top / MAX_FRAMES));
  const frames = [];
  for (let i = 0; i < top; i += step) {
    const [x, y] = pts[i];
    frames.push({ offset: (x - x0) / span, transform: `translate(${((x - sx) / width) * 100}%, ${((y - sy) / height) * 100}%)` });
  }
  frames.push({ offset: (sx - x0) / span, transform: "translate(0%, 0%)" });
  if (top < pts.length - 1) frames.push({ offset: 1, transform: "translate(0%, 0%)" });
  const ride = dot.animate(frames, { duration, easing: css.getPropertyValue("--ease-in-out").trim() });
  return () => ride.cancel();
}
