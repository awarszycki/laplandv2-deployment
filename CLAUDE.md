# CLAUDE.md — Lapland v2 (lapplanner.tech)

Aplikacja do planowania wyjazdów grupowych (pierwotnie „Laponia 2026”): projekty (wyjazdy), ekipa, wspólne finanse z rozliczeniem długów, ekwipunek osobisty i wspólny (z wagą i statusem spakowania), załączniki (bilety, rezerwacje) dla uczestników. **Interfejs aplikacji jest po polsku.**

## Stack

- **Frontend:** React 18 + Vite 5 (JS/JSX, bez TypeScriptu), ikony `react-icons`. Brak routera — `App.jsx` przełącza między `ProjectSelector` a `Dashboard`.
- **Serwer statyczny / reverse proxy:** Caddy 2 (w obrazie frontendu) — serwuje `dist`, proxy `/api/*` i `/health` do backendu, Basic Auth na całą aplikację.
- **Backend:** Python 3.12, FastAPI + uvicorn, `aiomysql` (surowy SQL, bez ORM), Pydantic 2, `python-multipart` (upload plików). Cały backend w jednym pliku `backend/main.py`.
- **Baza:** MariaDB 11 (wolumen `mariadb_data`).
- **Pliki załączników:** wolumen `attachments_data` zamontowany w backendzie pod `/data/attachments` (zmienna `ATTACHMENTS_DIR`).
- **Orkiestracja:** Docker Compose (3 usługi: `lapland_backend`, `lapland_frontend`, `db`).

## Struktura katalogów

```
.
├── docker-compose.yml        # 3 usługi; tylko frontend wystawiony (port 3030 → 80); wolumeny mariadb_data, attachments_data
├── docker-compose.override.example.yml  # lokalnie: backend na 127.0.0.1:8000 (kopiuj do docker-compose.override.yml)
├── .github/pull_request_template.md     # szablon opisu PR (checklista + „Do zrobienia na serwerze”)
├── scripts/seed-dev.sh       # dane testowe do LOKALNEJ bazy i przykładowe pliki załączników
├── README.md                 # stara instrukcja wdrożenia (częściowo nieaktualna, np. lista endpointów)
├── backend/
│   ├── main.py               # FastAPI: endpointy /api/projects, /api/members, /api/expenses, /api/gear, /api/shared_gear, /api/attachments
│   ├── init.sql              # schemat + dane startowe (uruchamiany tylko przy pustym wolumenie)
│   ├── migrate.sql           # migracje dla istniejącej bazy — tu dopisujemy zmiany schematu
│   ├── seed-dev.sql          # projekt „[DEV] Testowy wyjazd” (tylko lokalnie, przez scripts/seed-dev.sh)
│   ├── requirements.txt
│   └── Dockerfile
└── frontend/
    ├── Dockerfile            # wieloetapowy: node:22-alpine (npm ci + build) → caddy:2-alpine
    ├── Caddyfile             # Basic Auth + routing + limit body /api/* 11MB; NIE zmieniać bez pytania
    ├── .env                  # VITE_API_URL=/api (bez sekretów)
    ├── vite.config.js
    ├── index.html
    └── src/
        ├── main.jsx, App.jsx, App.css
        ├── api.js            # klient API — obecnie NIEUŻYWANY (komponenty wołają fetch("/api/...") bezpośrednio)
        ├── lib/
        │   ├── finance.js        # czysta logika rozliczeń (salda, kto komu ile, szczegóły kosztów osoby) — bez Reacta
        │   ├── attachments.js    # kategorie, dozwolone typy, formatowanie, URL-e plików — bez Reacta
        │   └── colors.js         # wybór koloru avatara (tokeny --c-1…--c-8 w App.css)
        └── components/
            ├── ProjectSelector.jsx, DeleteProjectDialog.jsx, ConfirmDialog.jsx
            ├── Dashboard.jsx     # ładuje dane projektu, trzyma handlery CRUD; zakładki Ekipa / Finanse / Ekwipunek / Pliki
            ├── Ekipa.jsx         # uczestnicy (+ rozwijana lista plików uczestnika)
            ├── Finanse.jsx, FinanceManager.jsx  # wydatki i podział
            ├── MemberExpenseDialog.jsx          # szczegóły kosztów osoby (klik w bilans)
            ├── Ekwipunek.jsx     # ekwipunek osobisty i wspólny
            ├── Pliki.jsx         # dodawanie załączników (plik / aparat) + lista wyprawy z filtrami
            └── AttachmentList.jsx               # wspólna lista załączników (podgląd, pobieranie, usuwanie)
```

Dane są per projekt: tabele `members`, `expenses`, `gear_items`, `shared_gear`, `attachments` mają `project_id` (FK do `projects`, `ON DELETE CASCADE`); endpointy GET przyjmują `?project_id=`.

## Moduły

### Finanse — szczegóły kosztów osoby

- Kliknięcie osoby w bilansie (`Finanse.jsx`) otwiera `MemberExpenseDialog`: udział osoby w każdym wydatku (data, kto zapłacił, kwota łączna i udział) oraz kwoty, które zapłaciła za innych. Liczy to `calculateMemberBreakdown()` w `lib/finance.js`.
- Kolumna **`expenses.created_at`** (`TIMESTAMP NULL`, migracja w `migrate.sql`): ustawiana na `CURRENT_TIMESTAMP` przy `POST /api/expenses`, niezmieniana przy `PUT`. API zwraca ją jako datę (`DATE(created_at)`, `YYYY-MM-DD`), `Dashboard` mapuje na `date`. Wydatki sprzed migracji mają `NULL` → w UI „Brak daty”.

### Załączniki (bilety, rezerwacje)

- Plik należy do projektu i do jednego uczestnika (`member_id`) albo „dla wszystkich” (`member_id = NULL`). Pola: opis, kategoria `ticket` / `booking` / `other` (Bilet / Rezerwacja / Inne), kto dodał (`uploaded_by_id`, wybierany z uczestników), data dodania.
- **Tabela `attachments`** (w `init.sql` i `migrate.sql`): same metadane — `original_name`, `stored_name` (UUID + rozszerzenie, `UNIQUE`), `mime_type`, `size_bytes`, `created_at`. FK: `project_id` → `projects` `CASCADE`, `member_id` → `members` `CASCADE`, `uploaded_by_id` → `members` `SET NULL`.
- **Pliki** leżą wyłącznie w wolumenie `attachments_data` (`/data/attachments`) pod nazwą `stored_name` — nigdy w bazie ani w repo. Pobieranie tylko przez API (za Basic Auth).
- **Endpointy:**
  - `GET /api/attachments?project_id=` — lista, od najnowszych.
  - `POST /api/attachments` — multipart: `project_id`, `member_id` (puste = dla wszystkich), `uploaded_by_id`, `category`, `description` (1–255 znaków), `file`. Błędy: 422 (pola), 404 (uczestnik spoza projektu), 415 (typ / sygnatura), 413 (> 10 MB).
  - `GET /api/attachments/{id}/file[?download=1]` — PDF/JPG/PNG `inline`, DOC/DOCX i `?download=1` jako `attachment`; nazwa przez `filename*=UTF-8''…`, nagłówek `X-Content-Type-Options: nosniff`. Ścieżka budowana tylko ze `stored_name` z bazy.
  - `DELETE /api/attachments/{id}` — najpierw wiersz, potem plik.
- **Walidacja (backend, `ATTACHMENT_TYPES` w `main.py`):** biała lista rozszerzeń `.pdf .doc .docx .jpg .jpeg .png` + sprawdzenie sygnatury (magic bytes): `%PDF-`, PNG `\x89PNG\r\n\x1a\n`, JPEG `\xFF\xD8\xFF`, DOC (OLE) `\xD0\xCF\x11\xE0…`, DOCX = ZIP `PK\x03\x04` zawierający `word/document.xml`. MIME zapisywany z tej tabeli, nie z deklaracji przeglądarki. Upload strumieniowany do pliku `.part` i przerywany po przekroczeniu limitu. Walidacja w przeglądarce (`lib/attachments.js`) jest tylko dla wygody.
- **Limity:** 10 MB na plik (`MAX_ATTACHMENT_BYTES` w backendzie i `lib/attachments.js`); Caddy ma `request_body max_size 11MB` w `handle /api/*` (zapas na narzut multipart). Przy zmianie limitu zmień wszystkie trzy miejsca.
- **Sprzątanie:** `DELETE /api/projects/{id}` usuwa też pliki projektu z wolumenu. `DELETE /api/members/{id}` zwraca **409**, gdy uczestnik ma przypisane załączniki (w UI przycisk zablokowany); pliki tylko „dodane przez” niego nie blokują (autor → `NULL`).
- **UI:** zakładka „Pliki” (`Pliki.jsx`: formularz z „Wybierz plik” i „Zrób zdjęcie” — `capture="environment"`, filtry po osobie i kategorii) oraz statystyka „Pliki” przy uczestniku w Ekipie (jego pliki + „dla wszystkich”). Ostatnio wybrany „Dodaje” w `localStorage` (`lapland.uploader.{projectId}`).
- **Kopia zapasowa:** `lapland-deploy` robi dump bazy; kopię wolumenu `attachments_data` (np. `tar` przez kontener `alpine`) dokłada właściciel.

## Uruchomienie lokalne

Frontend (dev server Vite, http://localhost:5173):

```bash
cd frontend
npm install
npm run dev
```

Frontend woła względne ścieżki `/api/...`. W `npm run dev` Vite przekazuje `/api` i `/health` na lokalny backend `http://127.0.0.1:8000` (`server.proxy` w `vite.config.js`) — nigdy na produkcję. Backend musi więc działać lokalnie na porcie 8000. Alternatywnie uruchom cały stack w Dockerze:

```bash
docker compose up -d --build     # aplikacja na http://localhost:3030 (za Basic Auth)
docker compose logs -f
```

W `docker-compose.yml` backend i baza nie mają wystawionych portów na hosta (dostęp tylko przez sieć Dockera). Żeby proxy Vite działało lokalnie, użyj nadpisania compose:

```bash
cp docker-compose.override.example.yml docker-compose.override.yml   # jednorazowo; plik jest w .gitignore
docker compose up -d --build     # backend dodatkowo na 127.0.0.1:8000
cd frontend && npm run dev       # http://localhost:5173, /api → lokalny backend
```

`docker-compose.override.yml` istnieje tylko na maszynie deweloperskiej — na produkcji go nie ma.

### Podgląd z danymi testowymi

```bash
scripts/seed-dev.sh              # po `docker compose up -d` z override
```

Wgrywa `backend/seed-dev.sql` do **lokalnej** bazy: projekt „[DEV] Testowy wyjazd” (5 osób, wydatki, ekwipunek we wszystkich kategoriach, sprzęt wspólny, 5 załączników). Przykładowe pliki (`devseed-*.pdf/png/docx`) generuje w kontenerze backendu do wolumenu `attachments_data`; gdy brak tabeli `attachments`, najpierw wgrywa `migrate.sql`. Można uruchamiać wielokrotnie — poprzedni projekt testowy jest usuwany. Przy pustej bazie najpierw wgrywa schemat z `init.sql`. Skrypt przerywa, jeśli nie ma `docker-compose.override.yml`, ustawiony jest `DOCKER_HOST` albo kontekst Dockera nie jest `default`. Hasło bazy bierze z wnętrza kontenera. **Nigdy nie uruchamiać na produkcji.**

Healthcheck: `GET /health` (backend; sprawdza też połączenie z bazą, 503 gdy baza niedostępna).

## Budowanie

- Sprawdzenie builda frontendu (wymagane przed commitem): `cd frontend && npm run build` → wynik w `frontend/dist`.
- Produkcyjnie frontend jest budowany **w Dockerze** (wieloetapowy `frontend/Dockerfile`: `npm ci` + `vite build`, potem same pliki statyczne do obrazu Caddy). Dlatego **nie commitujemy `node_modules` ani `dist`** (są w `.gitignore` i `.dockerignore`).
- Obrazy: `docker compose build` (lub `up -d --build`).

## Produkcja i wdrożenie

- Serwer domowy **Proxmox**, kontener **LXC 101**, w nim Docker Compose z tego repo.
- Publicznie: **https://lapplanner.tech** przez **Cloudflare Tunnel** (tunel kieruje na port 3030 frontendu; żadne porty na routerze nie są otwarte).
- Cała aplikacja (frontend + API) jest za **Basic Auth w Caddy** (`frontend/Caddyfile`).
- **Wdrożenie:** merge do `main`, potem na laptopie właściciel uruchamia `lapland-deploy` (kopia zapasowa bazy, `git pull`, `docker compose up -d --build`, test, powiadomienie ntfy). **Claude nigdy nie uruchamia `lapland-deploy`.**
- Migracje na produkcji uruchamia właściciel ręcznie — **tylko nowy fragment SQL z danego PR, nie cały `migrate.sql`**, i **przed** `lapland-deploy` (nowy kod może już odpytywać nową tabelę/kolumnę), np. `docker exec -i lapland_db sh -c 'mariadb -u root -p"$MYSQL_ROOT_PASSWORD" lapland' < fragment.sql`.
- Na produkcji wykonane migracje: kolumna `expenses.created_at`, tabela `attachments` (2026-12-24).

## Zasady pracy

1. **Każda zmiana na nowej gałęzi**, nigdy bezpośrednio na `main`. Claude robi commit i push gałęzi; PR i merge robi właściciel.
2. **Przed commitem** sprawdź, że `cd frontend && npm run build` przechodzi.
3. **Nie commituj** sekretów, plików `.env` z hasłami, `node_modules`, `dist`.
4. **Nie zmieniaj bez pytania:** `frontend/Caddyfile` (Basic Auth), haseł i usług w `docker-compose.yml`.
5. **Zmiany schematu bazy:** dopisz SQL do `backend/migrate.sql` (bezpieczny dla istniejących danych, idempotentny gdzie się da), w razie potrzeby zaktualizuj też `init.sql`, i opisz właścicielowi, co ma uruchomić. **Nigdy nie wykonuj migracji na produkcji.**
6. **Interfejs aplikacji jest po polsku** — nowe teksty w UI piszemy po polsku.
7. **Przy większych przebudowach najpierw przedstaw plan** i poczekaj na akceptację.
8. **Twarde blokady** w `.claude/settings.json` (`permissions.deny`): zakaz `ssh`, `scp`, `rsync` (laptop ma klucz roota do serwera produkcyjnego — agent nie łączy się z serwerem), zakaz `git push` na `main` i `git push --force`/`-f`, zakaz czytania głównego `.env` (hasła bazy) i `~/.ssh`. Nie obchodź tych blokad ani ich nie usuwaj.
9. **Każdy PR, który zmienia moduły, endpointy, schemat bazy, konfigurację Dockera/Caddy albo sposób uruchamiania, w tym samym PR aktualizuje `CLAUDE.md`.** W opisie PR zawsze dodaj sekcję **„Do zrobienia na serwerze”** (migracja SQL, nowe wolumeny, zmienne, ręczne kroki) albo „brak”. Szablon opisu: `.github/pull_request_template.md`.
