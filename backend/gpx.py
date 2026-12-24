"""Parsowanie GPX i statystyki trasy — czysta logika, bez FastAPI i bazy."""
import math
from xml.etree.ElementTree import ParseError

from defusedxml import DefusedXmlException
from defusedxml.ElementTree import parse

SAMPLE_STEP_M   = 20     # co ile metrów próbkujemy wysokość
SMOOTH_WINDOW_M = 100    # okno średniej ruchomej
HYSTERESIS_M    = 5      # zmiany mniejsze niż próg to szum, nie podejście
GRADE_WINDOW_M  = 100    # nachylenie liczone na odcinkach tej długości
PREVIEW_POINTS  = 60     # miniatura profilu na liście
MAX_PROFILE_POINTS = 1500
MAX_LINE_POINTS    = 4000


class GpxError(ValueError):
    """Plik nie jest poprawnym GPX z punktami trasy."""


def _local(tag) -> str:
    return tag.rsplit("}", 1)[-1] if isinstance(tag, str) else ""


def read_points(path: str) -> list:
    """Zwraca [(lat, lon, ele|None), …] z trkpt (albo rtept, gdy brak śladu)."""
    try:
        root = parse(path).getroot()
    except (ParseError, DefusedXmlException) as e:
        raise GpxError("To nie jest poprawny plik GPX") from e
    if _local(root.tag) != "gpx":
        raise GpxError("To nie jest poprawny plik GPX")

    by_kind = {"trkpt": [], "rtept": []}
    for el in root.iter():
        kind = _local(el.tag)
        if kind not in by_kind:
            continue
        try:
            lat, lon = float(el.get("lat")), float(el.get("lon"))
        except (TypeError, ValueError):
            raise GpxError("Plik GPX zawiera punkt bez poprawnych współrzędnych")
        if not (-90 <= lat <= 90 and -180 <= lon <= 180):
            raise GpxError("Plik GPX zawiera punkt bez poprawnych współrzędnych")
        ele = None
        for child in el:
            if _local(child.tag) == "ele":
                try:
                    ele = float(child.text)
                except (TypeError, ValueError):
                    pass
                break
        by_kind[kind].append((lat, lon, ele))

    points = by_kind["trkpt"] or by_kind["rtept"]
    if len(points) < 2:
        raise GpxError("Plik GPX nie zawiera punktów trasy")
    return points


def _haversine(a, b) -> float:
    lat1, lon1, lat2, lon2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    h = (math.sin((lat2 - lat1) / 2) ** 2
         + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2)
    return 2 * 6371008.8 * math.asin(math.sqrt(h))


def _cumulative(points) -> list:
    dist = [0.0]
    for a, b in zip(points, points[1:]):
        dist.append(dist[-1] + _haversine(a, b))
    return dist


def _fill_elevation(points):
    """Uzupełnia brakujące wysokości interpolacją; None, gdy znanych < 2."""
    known = [i for i, p in enumerate(points) if p[2] is not None]
    if len(known) < 2:
        return None
    ele = [None] * len(points)
    for i in range(known[0]):
        ele[i] = points[known[0]][2]
    for i in range(known[-1], len(points)):
        ele[i] = points[known[-1]][2]
    for a, b in zip(known, known[1:]):
        ea, eb = points[a][2], points[b][2]
        for i in range(a, b + 1):
            ele[i] = ea + (eb - ea) * (i - a) / (b - a)
    return ele


def _resample(dist, values, step) -> list:
    """Wartości (lista krotek) interpolowane liniowo co `step` metrów dystansu."""
    total = dist[-1]
    n = max(2, int(total // step) + 1)
    out, j = [], 0
    for k in range(n):
        s = total if k == n - 1 else k * step
        while j < len(dist) - 2 and dist[j + 1] < s:
            j += 1
        span = dist[j + 1] - dist[j]
        t = 0.0 if span <= 0 else min(1.0, max(0.0, (s - dist[j]) / span))
        a, b = values[j], values[j + 1]
        out.append((s, *(x + (y - x) * t for x, y in zip(a, b))))
    return out


def _smooth(values, window) -> list:
    half = window // 2
    prefix = [0.0]
    for v in values:
        prefix.append(prefix[-1] + v)
    out = []
    for i in range(len(values)):
        lo, hi = max(0, i - half), min(len(values), i + half + 1)
        out.append((prefix[hi] - prefix[lo]) / (hi - lo))
    return out


def _climb(ele) -> tuple:
    """Suma podejść i zejść z histerezą — drobne wahania nie sumują się."""
    ascent = descent = 0.0
    ref = ele[0]
    for e in ele[1:]:
        if e - ref >= HYSTERESIS_M:
            ascent += e - ref
            ref = e
        elif ref - e >= HYSTERESIS_M:
            descent += ref - e
            ref = e
    last = ele[-1] - ref
    if last > 0:
        ascent += last
    else:
        descent -= last
    return ascent, descent


def _pick(values, count) -> list:
    if len(values) <= count:
        return list(values)
    return [values[round(i * (len(values) - 1) / (count - 1))] for i in range(count)]


def analyze(points) -> dict:
    """Statystyki zapisywane w bazie + dane do mapy i profilu."""
    dist = _cumulative(points)
    total = dist[-1]
    if total < 1:
        raise GpxError("Trasa w pliku GPX ma zerową długość")

    filled = _fill_elevation(points)
    coords = [(p[0], p[1], filled[i] if filled else 0.0) for i, p in enumerate(points)]
    samples = _resample(dist, coords, SAMPLE_STEP_M)   # (s, lat, lon, ele)

    stats = {
        "distance_m": round(total), "point_count": len(points),
        "ascent_m": None, "descent_m": None, "min_ele_m": None, "max_ele_m": None,
        "max_grade_pct": None, "profile_preview": None,
    }
    ele = None
    if filled:
        window = max(1, round(SMOOTH_WINDOW_M / SAMPLE_STEP_M))
        ele = _smooth([s[3] for s in samples], window)
        ascent, descent = _climb(ele)
        span = max(1, round(GRADE_WINDOW_M / SAMPLE_STEP_M))
        grades = [
            (ele[i + span] - ele[i]) / (samples[i + span][0] - samples[i][0]) * 100
            for i in range(len(ele) - span)
            if samples[i + span][0] > samples[i][0]
        ]
        stats.update(
            ascent_m=round(ascent), descent_m=round(descent),
            min_ele_m=round(min(ele)), max_ele_m=round(max(ele)),
            max_grade_pct=round(max(grades), 1) if grades else None,
            profile_preview=[round(e) for e in _pick(ele, PREVIEW_POINTS)],
        )

    profile = [
        [round(s[0]), round(ele[i], 1) if ele else None, round(s[1], 6), round(s[2], 6)]
        for i, s in enumerate(samples)
    ]
    line = [[round(p[0], 6), round(p[1], 6)] for p in points]
    return {
        "stats": stats,
        "profile": _pick(profile, MAX_PROFILE_POINTS),
        "line": _pick(line, MAX_LINE_POINTS),
    }
