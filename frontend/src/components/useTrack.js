import { useEffect, useState } from "react";
import { trackUrl } from "../lib/routes";

// Punkty trasy do mapy i profilu: { track, error }; track = null w trakcie wczytywania
export default function useTrack(route) {
  const [state, setState] = useState({ track: null, error: "" });
  const id = route?.id;

  useEffect(() => {
    if (id == null) return;
    let alive = true;
    setState({ track: null, error: "" });
    fetch(trackUrl({ id }))
      .then(r => (r.ok ? r.json() : Promise.reject()))
      .then(track => { if (alive) setState({ track, error: "" }); })
      .catch(() => { if (alive) setState({ track: null, error: "Nie udało się wczytać trasy z pliku GPX" }); });
    return () => { alive = false; };
  }, [id]);

  return state;
}
