"""Przykładowe trasy GPX do danych testowych — TYLKO lokalnie.

Uruchamiany przez scripts/seed-dev.sh wewnątrz kontenera backendu:
zapisuje pliki devseed-*.gpx do ATTACHMENTS_DIR/routes i wypisuje SQL
(ze statystykami policzonymi przez gpx.py, jak przy prawdziwym wgraniu).
"""
import json
import math
import os
import random

import gpx

ROUTES_DIR = os.path.join(os.environ.get("ATTACHMENTS_DIR", "/data/attachments"), "routes")
rng = random.Random(2026)


def track(waypoints, elevation, step_m=15, noise_m=3.0, wiggle_m=25.0):
    """Punkty co ~step_m między waypointami, z lekkim zakolem i szumem wysokości jak z GPS."""
    pts = []
    for (lat1, lon1), (lat2, lon2) in zip(waypoints, waypoints[1:]):
        seg = gpx._haversine((lat1, lon1), (lat2, lon2))
        n = max(2, int(seg // step_m))
        for k in range(n):
            t = k / n
            off = math.sin(t * math.pi * 3) * wiggle_m / 111_000
            pts.append((lat1 + (lat2 - lat1) * t + off,
                        lon1 + (lon2 - lon1) * t - off / math.cos(math.radians(lat1))))
    pts.append(waypoints[-1])
    out = []
    for i, (lat, lon) in enumerate(pts):
        f = i / (len(pts) - 1)
        spike = rng.choice([0] * 60 + [9, -9])   # pojedyncze skoki wysokości GPS
        out.append((lat, lon, elevation(f) + rng.uniform(-noise_m, noise_m) + spike))
    return out


def to_gpx(name, points) -> str:
    rows = "\n".join(
        f'      <trkpt lat="{lat:.6f}" lon="{lon:.6f}"><ele>{ele:.1f}</ele></trkpt>'
        for lat, lon, ele in points
    )
    return (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<gpx version="1.1" creator="lapland seed-dev" xmlns="http://www.topografix.com/GPX/1/1">\n'
        f"  <trk><name>{name}</name>\n    <trkseg>\n{rows}\n    </trkseg>\n  </trk>\n</gpx>\n"
    )


def sql_str(value):
    if value is None:
        return "NULL"
    if isinstance(value, (int, float)):
        return str(value)
    return "'" + str(value).replace("\\", "\\\\").replace("'", "''") + "'"


ROUTES = [
    {
        "stored": "devseed-kungsleden.gpx", "original": "Kungsleden Abisko-Abiskojaure.gpx",
        "name": "Kungsleden: Abisko → Abiskojaure", "kind": "hike", "day": 1, "speed": None,
        "author": "@ania", "days_ago": 6, "var": "@kungsleden",
        "description": "Pierwszy odcinek Kungsleden doliną Abiskojåkka, łagodnie pod górę. Nocleg w chacie Abiskojaure.",
        "points": track(
            [(68.3497, 18.8306), (68.3363, 18.7905), (68.3194, 18.7247), (68.3021, 18.6587), (68.2908, 18.5875)],
            lambda f: 385 + 110 * f + 25 * math.sin(f * math.pi * 5),
        ),
    },
    {
        "stored": "devseed-nuolja.gpx", "original": "Nuolja szczyt.gpx",
        "name": "Nuolja — wejście na szczyt", "kind": "hike", "day": 2, "speed": None,
        "author": "@kasia", "days_ago": 4, "var": "@nuolja",
        "description": "Z Abisko turiststation na szczyt Nuolja i z powrotem tą samą drogą. Widok na Lapporten.",
        "points": track(
            [(68.3578, 18.7834), (68.3530, 18.7600), (68.3560, 18.7350), (68.3610, 18.7150), (68.3640, 18.6950),
             (68.3610, 18.7150), (68.3560, 18.7350), (68.3530, 18.7600), (68.3578, 18.7834)],
            lambda f: 385 + 780 * math.sin(f * math.pi) ** 1.3,
            wiggle_m=15,
        ),
    },
    {
        "stored": "devseed-riksgransen.gpx", "original": "Abisko-Riksgransen rower.gpx",
        "name": "Rowerem: Abisko → Riksgränsen", "kind": "bike", "day": 3, "speed": 16,
        "author": "@bartek", "days_ago": 2, "var": "@riksgransen",
        "description": "Wzdłuż Torneträsk drogą E10 aż do granicy z Norwegią. Powrót pociągiem.",
        "points": track(
            [(68.3495, 18.8303), (68.3780, 18.7500), (68.4089, 18.6800), (68.4210, 18.5200),
             (68.4290, 18.3500), (68.4258, 18.1272)],
            lambda f: 390 + 140 * math.sin(f * math.pi * 0.8) + 35 * math.sin(f * math.pi * 9),
            step_m=25, wiggle_m=40,
        ),
    },
    # Wersje (etap 2): podpięte pod trasę główną, rodzaj i dzień dziedziczą
    {
        "stored": "devseed-nuolja-petla.gpx", "original": "Nuolja petla.gpx",
        "name": "Nuolja — pętla północnym zboczem", "kind": "hike", "day": 2, "speed": None,
        "author": "@michal", "days_ago": 3, "parent": "@nuolja", "var": "@nuolja_petla",
        "description": "Wejście jak w oryginale, zejście północnym zboczem nad Torneträsk.",
        "change_note": "Zejście inną drogą niż wejście — pętla zamiast tam i z powrotem, więcej widoków na jezioro.",
        "points": track(
            [(68.3578, 18.7834), (68.3530, 18.7600), (68.3560, 18.7350), (68.3610, 18.7150), (68.3640, 18.6950),
             (68.3700, 18.7080), (68.3720, 18.7350), (68.3690, 18.7600), (68.3620, 18.7800), (68.3578, 18.7834)],
            lambda f: 385 + 780 * math.sin(f / 0.44 * math.pi / 2) ** 1.2 if f < 0.44
            else 385 + 780 * (1 - (f - 0.44) / 0.56) ** 1.1,
            wiggle_m=15,
        ),
    },
    {
        "stored": "devseed-bjorkliden.gpx", "original": "Abisko-Bjorkliden rower.gpx",
        "name": "Rowerem: Abisko → Björkliden i z powrotem", "kind": "bike", "day": 3, "speed": 16,
        "author": "@ola", "days_ago": 1, "parent": "@riksgransen", "var": "@bjorkliden",
        "description": "Krótsza wersja bez pociągu — wracamy tą samą drogą.",
        "change_note": "Tylko do Björkliden i z powrotem: krócej, bez biletów na pociąg i bez pośpiechu.",
        "points": track(
            [(68.3495, 18.8303), (68.3780, 18.7500), (68.4089, 18.6800), (68.3780, 18.7500), (68.3495, 18.8303)],
            lambda f: 390 + 120 * math.sin(f * math.pi) + 20 * math.sin(f * math.pi * 6),
            step_m=25, wiggle_m=40,
        ),
    },
]

os.makedirs(ROUTES_DIR, exist_ok=True)
print("SET NAMES utf8mb4;")
print("SET @p = (SELECT id FROM projects WHERE name = '[DEV] Testowy wyjazd');")
for var, name in (("@ania", "Ania"), ("@bartek", "Bartek"), ("@kasia", "Kasia"),
                  ("@michal", "Michał"), ("@ola", "Ola")):
    print(f"SET {var} = (SELECT id FROM members WHERE project_id = @p AND name = '{name}');")

for r in ROUTES:
    path = os.path.join(ROUTES_DIR, r["stored"])
    with open(path, "w", encoding="utf-8") as f:
        f.write(to_gpx(r["name"], r["points"]))
    st = gpx.analyze(gpx.read_points(path))["stats"]
    values = [
        "@p", r.get("parent", "NULL"), r["author"], sql_str(r["kind"]), sql_str(r["name"]),
        sql_str(r["description"]), sql_str(r.get("change_note")),
        sql_str(r["day"]), sql_str(r["speed"]), sql_str(r["original"]), sql_str(r["stored"]),
        str(os.path.getsize(path)),
        *(sql_str(st[k]) for k in ("distance_m", "ascent_m", "descent_m", "min_ele_m",
                                   "max_ele_m", "max_grade_pct", "point_count")),
        sql_str(json.dumps(st["profile_preview"])),
        f"NOW() - INTERVAL {r['days_ago']} DAY",
    ]
    print(
        "INSERT INTO routes (project_id, parent_id, created_by_id, kind, name, description, change_note, day_number, "
        "avg_speed_kmh, original_name, stored_name, size_bytes, distance_m, ascent_m, descent_m, "
        "min_ele_m, max_ele_m, max_grade_pct, point_count, profile_preview, created_at) VALUES ("
        + ", ".join(values) + ");"
    )
    if "var" in r:
        print(f"SET {r['var']} = LAST_INSERT_ID();")

# Głosy, komentarze i wybór (etap 3): dzień 1 i 2 mają wybrany wariant, dzień 3 jeszcze nie
VOTES = {
    "@kungsleden":   ["@ania", "@bartek", "@kasia", "@michal"],
    "@nuolja":       ["@kasia", "@ania"],
    "@nuolja_petla": ["@michal", "@ola", "@bartek", "@kasia"],
    "@riksgransen":  ["@bartek"],
    "@bjorkliden":   ["@ola", "@ania"],
}
COMMENTS = [
    ("@nuolja", "@ania", 3, "Zejście tą samą drogą trochę nudne, ale za to wiemy, czego się spodziewać."),
    ("@nuolja", "@michal", 3, "Dorzuciłem wersję z pętlą — z północnego zbocza jest najlepszy widok na Torneträsk."),
    ("@nuolja_petla", "@kasia", 2, "Pętla wygrywa. Tylko sprawdźmy, czy szlak nie jest zamknięty po roztopach."),
    ("@nuolja_petla", "@ola", 1, "Biorę kijki dla wszystkich chętnych 🙂"),
    ("@riksgransen", "@ola", 1, "32 km i powrót pociągiem — trzeba by kupić bilety z rowerami. Może krótsza wersja?"),
]
SELECTED = ["@kungsleden", "@nuolja_petla"]

for route, members in VOTES.items():
    for m in members:
        print(f"INSERT INTO route_votes (route_id, member_id) VALUES ({route}, {m});")
for route, member, days_ago, body in COMMENTS:
    print(f"INSERT INTO route_comments (route_id, member_id, body, created_at) VALUES "
          f"({route}, {member}, {sql_str(body)}, NOW() - INTERVAL {days_ago} DAY);")
for route in SELECTED:
    print(f"UPDATE routes SET selected_at = NOW() WHERE id = {route};")
