#!/usr/bin/env bash
# Wgrywa dane testowe (backend/seed-dev.sql + trasy z backend/seed-dev-routes.py) do LOKALNEJ bazy w Dockerze.
# Tylko do podglądu na maszynie deweloperskiej — nigdy na produkcji.
set -euo pipefail

cd "$(dirname "$0")/.."

if [[ ! -f docker-compose.override.yml ]]; then
  echo "Brak docker-compose.override.yml — to nie wygląda na maszynę deweloperską. Przerywam." >&2
  exit 1
fi

if [[ -n "${DOCKER_HOST:-}" ]]; then
  echo "Ustawiony DOCKER_HOST=$DOCKER_HOST — Docker nie jest lokalny. Przerywam." >&2
  exit 1
fi

context="$(docker context show)"
if [[ "$context" != "default" ]]; then
  echo "Aktywny kontekst Dockera to „$context”, a nie „default”. Przerywam." >&2
  exit 1
fi

# Hasło roota bazy jest brane z wnętrza kontenera, nie z tego skryptu.
db_sql() {
  docker compose exec -T db sh -c 'mariadb -u root -p"$MYSQL_ROOT_PASSWORD" lapland "$@"' sh "$@"
}

# Pusta baza (np. wolumen utworzony przed obecnym init.sql) — najpierw schemat.
if [[ -z "$(db_sql -N -e "SHOW TABLES LIKE 'projects'")" ]]; then
  echo "Brak tabel w lokalnej bazie — wgrywam schemat z backend/init.sql."
  db_sql < backend/init.sql
fi

if [[ -z "$(db_sql -N -e "SHOW TABLES LIKE 'attachments'")" || -z "$(db_sql -N -e "SHOW TABLES LIKE 'routes'")" \
      || -z "$(db_sql -N -e "SHOW COLUMNS FROM routes LIKE 'parent_id'")" \
      || -z "$(db_sql -N -e "SHOW TABLES LIKE 'route_comments'")" ]]; then
  echo "Schemat starszy niż kod (brak attachments / routes / routes.parent_id / route_comments) — wgrywam backend/migrate.sql."
  db_sql < backend/migrate.sql
fi

db_sql < backend/seed-dev.sql

# Przykładowe pliki załączników (generowane, bez binariów w repo) → wolumen backendu.
# Rozmiary w bazie uzupełniamy po wygenerowaniu.
sizes="$(docker compose exec -T lapland_backend python - <<'PYGEN'
import io, os, struct, zipfile, zlib
d = os.environ.get("ATTACHMENTS_DIR", "/data/attachments")
os.makedirs(d, exist_ok=True)

def pdf(text):
    content = f"BT /F1 20 Tf 60 760 Td ({text}) Tj ET".encode()
    objs = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R "
        b"/Resources << /Font << /F1 5 0 R >> >> >>",
        b"<< /Length %d >>\nstream\n" % len(content) + content + b"\nendstream",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ]
    out, offsets = io.BytesIO(), []
    out.write(b"%PDF-1.4\n")
    for i, o in enumerate(objs, 1):
        offsets.append(out.tell())
        out.write(b"%d 0 obj\n" % i + o + b"\nendobj\n")
    xref = out.tell()
    out.write(b"xref\n0 %d\n0000000000 65535 f \n" % (len(objs) + 1))
    for off in offsets:
        out.write(b"%010d 00000 n \n" % off)
    out.write(b"trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%EOF\n" % (len(objs) + 1, xref))
    return out.getvalue()

def png(w, h):
    raw = b"".join(b"\x00" + b"".join(bytes((40 + x * 120 // w, 90 + y * 100 // h, 170)) for x in range(w)) for y in range(h))
    chunk = lambda t, data: struct.pack(">I", len(data)) + t + data + struct.pack(">I", zlib.crc32(t + data))
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b""))

def docx(text):
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("[Content_Types].xml",
            '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
            '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
            '<Default Extension="xml" ContentType="application/xml"/>'
            '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>')
        z.writestr("_rels/.rels",
            '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>')
        z.writestr("word/document.xml",
            '<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
            f'<w:body><w:p><w:r><w:t>{text}</w:t></w:r></w:p></w:body></w:document>')
    return out.getvalue()

files = {
    "devseed-bilet-pkp.pdf":        pdf("Bilet PKP Krakow - Zakopane, 14.02 (DEV)"),
    "devseed-bilet-lot.pdf":        pdf("Bilet lotniczy KRK - RVN, 15.02 (DEV)"),
    "devseed-rezerwacja-domku.pdf": pdf("Rezerwacja domku 15-22.02 (DEV)"),
    "devseed-karta-pokladowa.png":  png(240, 160),
    "devseed-lista.docx":           docx("Lista rzeczy do wypożyczenia (DEV)"),
}
for name, data in files.items():
    with open(os.path.join(d, name), "wb") as f:
        f.write(data)
    print(f"{name} {len(data)}")
PYGEN
)"

awk '{ printf "UPDATE attachments SET size_bytes = %d WHERE stored_name = '\''%s'\'';\n", $2, $1 }' <<< "$sizes" | db_sql

# Przykładowe trasy GPX (pliki → attachments_data/routes, SQL ze statystykami z gpx.py)
docker compose exec -T lapland_backend python - < backend/seed-dev-routes.py | db_sql

echo "Gotowe: projekt „[DEV] Testowy wyjazd” wgrany do lokalnej bazy."
