import { forwardRef, useImperativeHandle, useLayoutEffect, useRef } from "react";

// Liczba, która może się doliczać (useStage: stage.count). Prawdziwa wartość jest w DOM od początku:
// trzyma szerokość i czyta ją czytnik ekranu. Doliczana to nakładka aria-hidden.
const StageNumber = forwardRef(function StageNumber({ text }, ref) {
  const el = useRef(null);
  useImperativeHandle(ref, () => el.current, []);
  // Zmiana wartości w trakcie doliczania: od razu nowa wartość
  useLayoutEffect(() => {
    el.current.classList.remove("counting");
    el.current.lastElementChild.textContent = "";
  }, [text]);
  return (
    <span ref={el} className="stage-number">
      <span className="stage-number-value">{text}</span>
      <span className="stage-number-run" aria-hidden="true" />
    </span>
  );
});
export default StageNumber;
