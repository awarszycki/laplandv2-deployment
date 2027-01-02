# CLAUDE.md — Lapland v2 (lapplanner.tech)

Aplikacja do planowania wyjazdów grupowych (pierwotnie „Laponia 2026”): projekty (wyjazdy), ekipa, wspólne finanse z rozliczeniem długów, ekwipunek osobisty i wspólny (z wagą i statusem spakowania), załączniki (bilety, rezerwacje) dla uczestników, propozycje tras z plików GPX (mapa, statystyki, profil wysokości). **Interfejs aplikacji jest po polsku.**

## Stack

- **Frontend:** React 18 + Vite 5 (JS/JSX, bez TypeScriptu), ikony `react-icons`, mapy `leaflet` + `react-leaflet` 4 (v5 wymaga Reacta 19). Brak routera — `App.jsx` przełącza między `ProjectSelector` a `Dashboard`.
- **Serwer statyczny / reverse proxy:** Caddy 2 (w obrazie frontendu) — serwuje `dist`, proxy `/api/*` i `/health` do backendu, Basic Auth na całą aplikację.
- **Backend:** Python 3.12, FastAPI + uvicorn, `aiomysql` (surowy SQL, bez ORM), Pydantic 2, `python-multipart` (upload plików), `defusedxml` (bezpieczne parsowanie GPX). Endpointy w `backend/main.py`, czysta logika GPX w `backend/gpx.py`.
- **Baza:** MariaDB 11 (wolumen `mariadb_data`).
- **Pliki załączników i tras:** wolumen `attachments_data` zamontowany w backendzie pod `/data/attachments` (zmienna `ATTACHMENTS_DIR`); pliki GPX w podkatalogu `routes/`.
- **Kafelki map:** Mapy.com (REST API, klucz `VITE_MAPY_API_KEY` wpisywany do JS przy buildzie), zapasowo OpenTopoMap.
- **Orkiestracja:** Docker Compose (3 usługi: `lapland_backend`, `lapland_frontend`, `db`).

## Struktura katalogów

```
.
├── docker-compose.yml        # 3 usługi; tylko frontend wystawiony (port 3030 → 80); wolumeny mariadb_data, attachments_data; build arg VITE_MAPY_API_KEY
├── docker-compose.override.example.yml  # lokalnie: backend na 127.0.0.1:8000 (kopiuj do docker-compose.override.yml)
├── .github/pull_request_template.md     # szablon opisu PR (checklista + „Do zrobienia na serwerze”)
├── scripts/seed-dev.sh       # dane testowe do LOKALNEJ bazy, przykładowe pliki załączników i trasy GPX
├── README.md                 # stara instrukcja wdrożenia (częściowo nieaktualna, np. lista endpointów)
├── backend/
│   ├── main.py               # FastAPI: endpointy /api/projects, /api/members, /api/expenses, /api/gear, /api/shared_gear, /api/attachments, /api/routes
│   ├── gpx.py                # parsowanie GPX, wygładzanie wysokości, statystyki trasy — bez FastAPI i bazy
│   ├── init.sql              # schemat + dane startowe (uruchamiany tylko przy pustym wolumenie)
│   ├── migrate.sql           # migracje dla istniejącej bazy — tu dopisujemy zmiany schematu
│   ├── seed-dev.sql          # projekt „[DEV] Testowy wyjazd” (tylko lokalnie, przez scripts/seed-dev.sh)
│   ├── seed-dev-routes.py    # generuje przykładowe trasy GPX + SQL (uruchamiany w kontenerze przez seed-dev.sh)
│   ├── requirements.txt
│   └── Dockerfile
└── frontend/
    ├── Dockerfile            # wieloetapowy: node:22-alpine (npm ci + build, ARG VITE_MAPY_API_KEY) → caddy:2-alpine
    ├── Caddyfile             # Basic Auth + routing + limit body /api/* 11MB; NIE zmieniać bez pytania
    ├── .env                  # VITE_API_URL=/api (bez sekretów)
    ├── .env.local            # tylko lokalnie, w .gitignore: VITE_MAPY_API_KEY=… (opcjonalnie)
    ├── vite.config.js
    ├── index.html
    ├── scripts/generate-icons.mjs  # `npm run icons`: ikony w public/ z lib/logo.js i tokenów App.css
    ├── public/               # favicon.svg/.ico, apple-touch-icon, icon-*.png (generowane), manifest.webmanifest (ręcznie)
    └── src/
        ├── main.jsx, App.jsx, App.css
        ├── api.js            # klient API — obecnie NIEUŻYWANY (komponenty wołają fetch("/api/...") bezpośrednio)
        ├── lib/
        │   ├── format.js         # formatAmount: liczby po polsku („4 190,89”), plural: odmiana po liczbie — bez Reacta
        │   ├── finance.js        # czysta logika rozliczeń (salda, kto komu ile, szczegóły kosztów osoby) — bez Reacta
        │   ├── attachments.js    # kategorie, dozwolone typy, formatowanie, URL-e plików — bez Reacta
        │   ├── routes.js         # trasy: rodzaje, czas, nachylenie, wersje, różnice, formatowanie — bez Reacta
        │   ├── profile.js        # profil do rysowania: wygładzanie, skala osi Y, nachylenie i jego kolory — bez Reacta
        │   ├── mapTiles.js       # warstwy Mapy.com / OpenTopoMap, atrybucja, sprawdzenie klucza
        │   ├── identity.js       # ostatnio wybrany uczestnik („Dodaje” / „Proponuje”) w localStorage
        │   ├── sectionIcons.js   # kształty ikon nagłówków sekcji (jedyne źródło, rysuje je SectionIcon) — bez Reacta
        │   ├── projects.js       # nazwa i opis wyprawy: limity, komunikaty, zapis (tworzenie i edycja) — bez Reacta
        │   ├── logo.js           # kształty znaku: wersja szczegółowa, prosta i mini (Logo, LogoHero, ikony) — bez Reacta
        │   ├── motion.js         # ruch: prefersReducedMotion(), pamięć „już widziane” (hasSeen/markSeen), rideFrames (przejazd po linii) — bez Reacta
        │   └── colors.js         # kolory avatarów (tokeny --c-1…--c-8 w App.css): memberColors dla osób, getAvatarColor dla wypraw
        └── components/
            ├── Logo.jsx          # logo (inline SVG) w nagłówku: znak w wersji prostej + słowo, statyczne
            ├── LogoHero.jsx      # duże logo z animacją na ekranie wyboru wypraw (dotknięcie powtarza)
            ├── useStage.js       # hook: efekt otwarcia ekranu przy każdym otwarciu (draw, ride, count, run)
            ├── MemberColors.jsx  # kontekst z kolorami osób wyprawy: hook useMemberColor()
            ├── StageDot.jsx, StageNumber.jsx    # kropka na pasku; liczba, która się dolicza
            ├── RideFishing.jsx, PaidBar.jsx, BackpackGauge.jsx, FerryTicket.jsx, GpxMap.jsx  # góra Ekipy / Finansów / Ekwipunku / Plików / Tras
            ├── CompassButton.jsx # „Wyprawy” w nagłówku: powrót do listy, kompas z igłą
            ├── FitValue.jsx      # liczba z jednostką w jednej linii; za długą zmniejsza, nie ucina
            ├── SectionIcon.jsx   # ikona nagłówka sekcji, rysuje się raz na otwarcie zakładki; OpeningScopeProvider w Dashboard
            ├── TransferList.jsx  # „Przelewy”: płacący → moneta po łuku → odbiorca, kwota
            ├── Reveal.jsx        # jednorazowe wejście karty; RevealScopeProvider w Dashboard
            ├── useEnterOnce.js   # hook: jednorazowa animacja po wjeździe w ekran (Reveal) + useDrawOnce (rysowanie profilu)
            ├── LightSweep.jsx    # jednorazowy przebieg światła; FreshSweep — przez nowo dodaną pozycję
            ├── ProfileDot.jsx    # kropka na szczycie profilu + przejazd na czole linii (rideToSummit)
            ├── ProjectSelector.jsx, DeleteProjectDialog.jsx, ConfirmDialog.jsx
            ├── ActionMenu.jsx    # przycisk „⋯” z menu (na razie tylko lista wypraw)
            ├── EditProjectDialog.jsx, ProjectForm.jsx  # edycja wyprawy; wspólny formularz tworzenia i edycji
            ├── Dashboard.jsx     # ładuje dane projektu, trzyma handlery CRUD; zakładki Ekipa / Finanse / Ekwipunek / Pliki / Trasy
            ├── Ekipa.jsx         # uczestnicy (+ rozwijana lista plików uczestnika); na górze SelectedRoutesCard
            ├── SelectedRoutesCard.jsx           # karta „Wybrane trasy” (po jednej na dzień) z linkiem do szczegółów
            ├── Finanse.jsx, FinanceManager.jsx  # wydatki i podział
            ├── MemberExpenseDialog.jsx          # szczegóły kosztów osoby (klik w bilans)
            ├── Ekwipunek.jsx     # ekwipunek osobisty i wspólny
            ├── Pliki.jsx         # dodawanie załączników (plik / aparat) + lista wyprawy z filtrami
            ├── AttachmentList.jsx               # wspólna lista załączników (podgląd, pobieranie, usuwanie)
            ├── Trasy.jsx         # zakładka Trasy (ładowana leniwie): lista tras głównych, filtry, widoki
            ├── RouteForm.jsx     # formularz GPX: nowa trasa albo „Zaproponuj zmianę” (wersja)
            ├── RouteDetail.jsx   # szczegóły trasy: mapa, statystyki, profil, wersje, edycja, pobranie GPX
            ├── RouteCompare.jsx  # porównanie dwóch wariantów: wspólna mapa, tabela różnic, dwa profile
            ├── RouteDiscussion.jsx              # „kim jesteś”, głos +1, wybór wariantu, komentarze
            ├── RouteMap.jsx      # mapa Leaflet: 1–2 trasy, warstwy, fallback, blokada gestów, start/meta
            ├── ElevationProfile.jsx             # profil wysokości (SVG, 1–2 serie), zsynchronizowany z mapą
            ├── useTrack.js       # hook: punkty trasy z /api/routes/{id}/track
            └── RouteBadges.jsx   # odznaka rodzaju trasy, etykieta dnia
```

Dane są per projekt: tabele `members`, `expenses`, `gear_items`, `shared_gear`, `attachments`, `routes` mają `project_id` (FK do `projects`, `ON DELETE CASCADE`); endpointy GET przyjmują `?project_id=`.

## Moduły

### Wyprawy — nazwa i opis

- Endpointy: `GET`, `POST /api/projects`, `PATCH` i `DELETE /api/projects/{id}`. `PATCH` zmienia tylko `name` i `description`; 404, gdy wyprawy nie ma.
- **Limity wynikają z kolumn w bazie:** nazwa 1–255 znaków (po obcięciu spacji), opis do 65 535 bajtów (pusty → `NULL`), inaczej 422. Te same limity i komunikaty w `_check_project_fields` (`main.py`) i `lib/projects.js` — zmieniaj razem.
- Edycja i usuwanie są tylko na ekranie wyboru, w menu „⋯” w wierszu wyprawy. Otwarcie wyprawy i „⋯” to osobne przyciski (nie zagnieżdżać). Przy tytule wewnątrz wyprawy edycji nie ma.
- **`ActionMenu`** (`label`, `items`) — wspólny komponent menu „⋯”: portal w `<body>`, sam wybiera stronę, zamyka się po dotknięciu obok, Escape, Tab, przewinięciu i zmianie rozmiaru; fokus wraca na „⋯” (`onSelect` dostaje ten przycisk, żeby okno mogło oddać fokus po zamknięciu).
- Usuwanie wymaga przepisania nazwy (`sameProjectName` w `lib/projects.js`); przy błędzie API wyprawa zostaje na liście, a komunikat jest w oknie.
- `ProjectForm` po błędzie zostawia wpisany tekst; `ref` zatrzymuje podwójne wysłanie. Kliknięcie tła nie zamyka okna edycji.

### Finanse — szczegóły kosztów osoby

- Kliknięcie osoby w bilansie (`Finanse.jsx`) otwiera `MemberExpenseDialog`: udział osoby w każdym wydatku (data, kto zapłacił, kwota łączna i udział) oraz kwoty, które zapłaciła za innych. Liczy to `calculateMemberBreakdown()` w `lib/finance.js`.
- **Przelewy (`TransferList.jsx`):** `calculateTransfers()` tylko przepisuje pole `name`, więc `Finanse` daje mu w nim całą osobę (`from` / `to` mają wtedy `id`; imiona mogą się powtarzać). Przy 0 przelewów karta zostaje, z tekstem zależnym od tego, czy są wydatki. Rysunek jest `aria-hidden`, czytnik dostaje zdanie `.sr-only`.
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

### Trasy (propozycje tras GPX)

- Uczestnik wgrywa GPX (np. eksport z Mapy.com) z nazwą, opisem, rodzajem `hike` / `bike` (Pieszo / Rower), opcjonalnym dniem/etapem (1–30) i autorem (`created_by_id`). Moduł wdrażany w 3 etapach (GPX + mapa, wersje + porównanie, głosy + komentarze + wybór).
- **Wersje:** „Zaproponuj zmianę” wgrywa nowy GPX z wymaganym opisem zmian (`change_note`, 1–500). Wersje są **płaskie** — `parent_id` zawsze wskazuje trasę główną (zmiana wersji też trafia pod trasę główną). Wersja dziedziczy rodzaj i dzień (backend nadpisuje pola z formularza) oraz prędkość roweru, jeśli nie podano własnej. `PATCH` rodzaju/dnia trasy głównej zmienia je też we wszystkich wersjach; w wersji zwraca 422. Trasy z wersjami nie da się usunąć (**409**, w UI przycisk zablokowany).
- **Porównanie (`RouteCompare.jsx`):** dowolne dwa warianty z grupy (oryginał + wersje), zamiana A/B. Wspólna mapa (A niebieska ciągła, B pomarańczowa przerywana — `COMPARE_COLORS` w `lib/routes.js`, sprawdzone walidatorem palety), tabela różnic B − A (dystans, podejścia, zejścia, czas, maks. wysokość, rower: maks. nachylenie) i oba profile na wspólnych osiach (oś X = dystans od startu każdej trasy).
- **Decyzja ekipy:** głos +1 (`route_votes`, klucz główny `(route_id, member_id)` — jeden głos uczestnika na wariant; można głosować na kilka wariantów), komentarze (`route_comments`, 1–2000 znaków, autor `SET NULL` po usunięciu uczestnika → „Usunięty uczestnik”) i **wybrany wariant** (`routes.selected_at`): jeden na dzień/etap w projekcie (`day_number <=> ?`, trasy bez dnia — jeden wspólny), dowolny wariant z grupy. Przeniesienie trasy głównej na inny dzień zdejmuje wybór z niej i jej wersji. Brak logowania: „Głosujesz i komentujesz jako” używa tego samego `localStorage` co „Dodaje” (`lib/identity.js`).
- **Tabela `routes`** (w `init.sql` i `migrate.sql`): `selected_at` (wybrany wariant), `parent_id` (wersja → trasa główna, FK `routes` `CASCADE`, NULL = trasa główna), `change_note`, metadane pliku (`original_name`, `stored_name` UUID + `.gpx`, `size_bytes`) i **statystyki policzone przy wgraniu**: `distance_m`, `ascent_m`, `descent_m`, `min_ele_m`, `max_ele_m`, `max_grade_pct`, `point_count`, `profile_preview` (JSON, ~60 wysokości do miniatury na liście). Pola wysokości są `NULL`, gdy GPX nie ma `<ele>`. `avg_speed_kmh` (rower; `NULL` → 18 km/h). FK: `project_id` → `projects` `CASCADE`, `created_by_id` → `members` `SET NULL` (usuwanie uczestnika nie jest blokowane).
- **Pliki** w `attachments_data/routes/` (`ROUTES_DIR` w `main.py`), tak jak załączniki: tylko przez API, ścieżka tylko ze `stored_name`. Pliki są niezmienne — edycja zmienia tylko metadane.
- **Endpointy:**
  - `GET /api/routes?project_id=` — lista ze statystykami (bez punktów), `vote_member_ids` (lista id), `comment_count`, `selected_at`.
  - `POST /api/routes` — multipart: `project_id`, `name` (1–120), `kind`, `description` (≤ 2000), `day_number`, `avg_speed_kmh` (3–60), `created_by_id`, `file`; wersja: dodatkowo `parent_id` i `change_note`. Błędy: 422 (pola), 404 (projekt / trasa `parent_id`), 415 (nie `.gpx` / niepoprawny GPX / brak punktów), 413 (> 5 MB).
  - `GET /api/routes/{id}/track` — `{line: [[lat, lon]…] (≤ 4000), profile: [[dystans_m, wysokość, lat, lon]…] (≤ 1500)}`; liczone z pliku, wynik w `lru_cache` (klucz: `stored_name` + czas modyfikacji pliku).
  - `GET /api/routes/{id}/gpx` — pobranie (`attachment`, `application/gpx+xml`, `nosniff`).
  - `PATCH /api/routes/{id}` — `name`, `description`, `change_note` (wersja), `kind`, `day_number` (tylko trasa główna, przechodzą na wersje), `avg_speed_kmh`.
  - `PUT` / `DELETE /api/routes/{id}/votes/{member_id}` — głos +1 / cofnięcie (idempotentne; 422 dla uczestnika spoza wyprawy); zwraca trasę.
  - `GET /api/routes/{id}/comments` (od najstarszych), `POST /api/routes/{id}/comments` (`{member_id, body}`), `DELETE /api/route_comments/{id}`.
  - `POST /api/routes/{id}/select` (`{selected: bool}`) — w transakcji zdejmuje wybór z innych tras tego dnia; zwraca **całą listę** tras projektu.
  - `DELETE /api/routes/{id}` — 409, gdy trasa ma wersje; najpierw wiersz, potem plik. `DELETE /api/projects/{id}` usuwa też pliki tras.
- **Walidacja GPX (`gpx.py`):** `defusedxml` (blokuje encje / DTD), główny element `<gpx>`, ≥ 2 punkty `trkpt` (albo `rtept`, gdy brak śladu) z poprawnymi `lat`/`lon`. Upload strumieniowany do `.part`, analiza w wątku.
- **Statystyki:** dystans z haversine; wysokość próbkowana co 20 m, wygładzona średnią ruchomą 100 m, podejścia/zejścia z histerezą 5 m (szum GPS nie zawyża sumy); maks. nachylenie na odcinkach 100 m. Stałe na górze `gpx.py`.
- **Czas (frontend, `lib/routes.js`):** pieszo norma DIN 33466 (4 km/h, 300 m/h w górę, 500 m/h w dół; większa wartość + połowa mniejszej), rower `dystans / avg_speed_kmh`.
- **Limity:** 5 MB (`MAX_ROUTE_BYTES` w `main.py` i `lib/routes.js`); mieści się w limicie Caddy 11 MB.
- **UI:** zakładka „Trasy” (piąta, `React.lazy` — Leaflet tylko tam). Na górze listy `GpxMap` z liczbą tras; bez tras także „Zaproponuj trasę”, a karta listy jest ukryta. Lista kart tras głównych (nazwa, odznaka rodzaju, dzień, dystans, podejścia, czas, miniatura profilu, liczba wersji, głosy, komentarze); gdy wybrano wersję, karta grupy pokazuje tę wersję; wybrane przypięte na górze z odznaką, potem sortowanie po dniu; filtry rodzaj/dzień. Karta „Wybrane trasy” na górze Ekipy otwiera szczegóły (`Dashboard.openRoute` → `Trasy` `openRouteId`). W szczegółach karta „Decyzja ekipy” (kim jesteś, +1 z avatarami głosujących, „Wybierz ten wariant” / „Cofnij wybór”) i komentarze na dole. Szczegóły (w wersji: baner „Zmieniona wersja trasy…” + „Porównaj z oryginałem”; na dole lista wersji z różnicą dystansu i podejść, „Porównaj”, „Zaproponuj zmianę”): mapa (na telefonie 50vh), kafelki statystyk, profil wysokości (SVG; przesuwanie po profilu pokazuje punkt na mapie; rower — kolory pasm nachylenia z `GRADE_BANDS`), opis, „Pobierz GPX”, edycja, usuwanie. „Proponuje” korzysta z tego samego `localStorage` co „Dodaje” w Plikach (`lib/identity.js`).
- **Rysowanie profilu (`lib/profile.js`, `ElevationProfile.jsx`)** — sama prezentacja, API i statystyki bez zmian:
  - Linia: średnia ważona dystansem w oknie 6 px wykresu (`WINDOW_PX`), punkt co 2,5 px; ta sama funkcja w miniaturach i porównaniu. Wokół szczytu okno się zwęża, żeby linia dochodziła do niego na ≤ 8 px (`PEAK_GAP_PX`). Podpis „maks.” bierze `max_ele_m` (profil z API jest przerzedzony i bywa niższy), odczyt i punkt na mapie — oryginalny profil.
  - Oś Y: zakres ≥ 150 m, 3–4 okrągłe podziałki z „m”. Na telefonie (≤ 640 px) wykres od krawędzi do krawędzi karty, podpisy na wykresie.
  - Nachylenie: okno 300–1000 m zależne tylko od długości trasy. Kolory (rower, jedna trasa) i legenda tylko, gdy są odcinki ≥ 3%, w legendzie tylko obecne klasy; krótki podjazd ma min. 4 px. W danych schodkowych (≥ 25% wysokości to równe dziesiątki) odcinek ≥ 3% musi mieć ≥ 50 m przewyższenia (`MIN_STEPS`), inaczej nie dostaje koloru.
  - Stały wiersz odczytu nad wykresem zamiast dymka. Dotyk: pion przewija stronę i nie zmienia odczytu, poziom go przesuwa, stuknięcie ustawia.
- **Mapa (`RouteMap.jsx`, `lib/mapTiles.js`):** Mapy.com mapset `outdoor` (domyślnie, retina `256@2x`) i `winter` (bez retina), URL `https://api.mapy.com/v1/maptiles/{mapset}/256/{z}/{x}/{y}?apikey=…`. Wymagane: logo Mapy.com (klikalne → mapy.com, ≥ 30 px, z `api.mapy.com/img/api/logo.svg`) i „© Seznam.cz a.s. a další” → `api.mapy.com/copyright`. Warunki: zakaz cache'owania/proxy kafelków; 250 000 kafelków/mies. darmowo, po wyczerpaniu usługa stoi do końca miesiąca. Przy złym kluczu API zwraca 403 **z obrazkiem PNG** (Leaflet nie zgłasza błędu), więc `checkMapy()` raz na sesję pobiera jeden kafelek; brak klucza / błąd → **OpenTopoMap** (CC-BY-SA, maks. zoom 17, bez gwarancji, bez masowego pobierania) z dopiskiem „Mapa zastępcza”. Na ekranach dotykowych mapa zablokowana do dotknięcia (nie przechwytuje przewijania); na komputerze zoom kółkiem po kliknięciu.
- **Klucz Mapy.com:** w panelu Mapy.com ogranicz go do Referer `lapplanner.tech` i `localhost:*` — trafia do JS w przeglądarce (za Basic Auth). Produkcja: `VITE_MAPY_API_KEY=…` w głównym `.env` obok `docker-compose.yml` → `build.args` → `ARG` w `frontend/Dockerfile`. Lokalnie: `frontend/.env.local`. Bez klucza wszystko działa na OpenTopoMap.

### Wygląd (tokeny w `App.css`)

- **Styl:** ciemny, sportowy, inspirowany aplikacją UTMB (inspiracja, nie kopia: bez ich logo, nazw, zdjęć i krojów). Wszystkie kolory, kroje i skala są w tokenach w `:root`.
- **Kroje:** Saira 700/800 (`--font-number`, `--font-heading`) tylko do liczb, nagłówków i tytułu wyprawy; Saira Semi Condensed do etykiet, przycisków i tekstu. Oba z npm (`@fontsource`), bez CDN.
- **Skala:** `--fs-stat` 28/32 px, `--fs-section` 22/26 px, `--fs-hero`, `--fs-label` 12/13 px (telefon / od 769 px). Najmniejszy tekst w interfejsie: 12 px (wyjątek: atrybucja mapy).
- **Kolory:** `--highlight` (pomarańczowy: aktywna zakładka, główny przycisk, wyróżnienia, „Łącznie”) zawsze z ciemnym tekstem `--text-on-badge`; `--accent` (niebieski) **tylko dla linków** (wyjątki: ryba w `RideFishing`, ikony sekcji, łuk w Przelewach); aktywny chip — białe wypełnienie. Gradient marki `--brand-1…3`: biały tekst na `--brand-3` nie spełnia kontrastu, dlatego nagłówek na telefonie kończy się `--brand-3-deep`.
- **Kontrast:** tekst drugorzędny ≥ 7:1, pozostały ≥ 4,5:1 — sprawdź przy zmianie tokenów.
- **Kolory osób:** zawsze przez `useMemberColor()` (`MemberColors.jsx`), nie `getAvatarColor(id)`. `memberColors()` przydziela je po rosnącym id: bez powtórzeń do 8 osób, dodanie osoby nie zmienia pozostałych, usunięcie może zmienić kolor osobie, która trafiła na zajęty.
- **Skośne krawędzie** (`clip-path`): blok logo, `.badge`, `.stat-tile` (krawędź kafelka to tło + `::before`, bo `clip-path` ucina obramowanie; kolor wnętrza przez `--tile`). Prawy odstęp kafelka musi być większy niż skos (14 px), żeby tekst nie wszedł pod krawędź.
- **Liczby w kafelkach** przez `<FitValue className="total">` zamiast `<div className="stat-value total">`: zmniejsza czcionkę, gdy liczba z jednostką się nie mieści (bez zawijania i wielokropka). Potrzebuje kolumny o znanej szerokości (`minmax(0, 1fr)`, nie `auto`). Podsumowanie w Ekipie na telefonie: „Wydatki” wąskie, „Łącznie” bierze resztę (`.trip-summary`).
- **Tytuł wyprawy** (`.trip-title` w `Dashboard.jsx`): duży w Ekipie, jedna linia w pozostałych zakładkach.
- **Ikony nagłówków sekcji:** tylko `<SectionIcon name="…" />`, kształty w `lib/sectionIcons.js`: viewBox 32, białe linie 2,2 i dokładnie jeden kolorowy element z palety. Pierwsze osiem jest 1:1 z zatwierdzonego wzorca. Wyjątek: nagłówek kategorii w Ekwipunku ma ikonę jak na przycisku. Przyciski, dolny pasek i formularze nadal używają `react-icons`.
- **Kwoty i kilogramy** przez `formatAmount` z `lib/format.js`.

### Ruch (tokeny w `App.css`, `useEnterOnce.js`, `Reveal.jsx`, `lib/motion.js`)

- **Zasada:** ruch ma informować albo pomagać w orientacji; animujemy tylko `transform` i `opacity` (wyjątki: `clip-path` przy rysowaniu profilu, `RideFishing`, `GpxMap`, `FerryTicket`, `CompassButton`, `stroke-dashoffset` w `SectionIcon`, `offset-distance` monety w `TransferList`), bez przejmowania przewijania, bez pętli. Bez bibliotek animacji.
- **Tokeny w `:root`:** `--dur-fast` 150 ms, `--dur-base` 250 ms, `--dur-enter` 600 ms, `--dur-draw` 1400 ms, `--dur-sweep` 900 ms, `--ease-out-soft` `cubic-bezier(.2,.7,.2,1)`, `--ease-in-out`, `--enter-shift` 24 px, `--stagger` 90 ms. Nowe animacje biorą czasy i krzywe z tokenów.
- **`<Reveal id="…" order={n} className="card">`** zastępuje `<div className="card">` głównych kart zakładek: karta wjeżdża raz (opacity + przesunięcie z dołu), gdy pojawi się na ekranie; `order` daje opóźnienie `n × --stagger`. Pamięć „już widziane” jest w module (`lib/motion.js`), w zakresie wyprawy (`RevealScopeProvider` w `Dashboard`) — wejście nie powtarza się przy zmianie zakładki ani po odświeżeniu danych (po przeładowaniu strony tak).
- **Treść nie zależy od animacji:** stan bazowy w CSS = stan końcowy. JS dodaje `.reveal-wait` (tylko `opacity: 0`) przed malowaniem wyłącznie, gdy jest IntersectionObserver, nie ma `prefers-reduced-motion` i karta nie była widziana. Obserwator: `threshold: 0`, `rootMargin: 0px 0px -48px 0px` — karta odsłania się, gdy tylko jej górna krawędź wejdzie na ekran (także karta wyższa niż ekran); 48 px to mniej niż dolny odstęp `.app-main` (50–84 px), więc ostatnia karta na stronie też się odsłoni. Jeśli obserwator nie wywoła callbacku w 1,2 s (żadnego, także `isIntersecting = false`), karta pokazuje się bez animacji. `markSeen` przy odsłonięciu, nie przy montowaniu (StrictMode). Po `animationend` klasy znikają — na karcie nie zostaje `transform` (psułby `position: fixed` dialogów).
- **`useEnterOnce(el, {…})`** — wspólna logika `Reveal` i rysowania (obserwator, „już widziane”, wyjścia awaryjne, sprzątanie klas). `el` pochodzi ze stanu (callback ref), więc hook rusza też, gdy element pojawi się później; element o rozmiarze 0 czeka na rozmiar; zmiana `id` zaczyna od nowa bez odmontowania. `animationend` bąbelkuje, dlatego liczy się tylko nazwa `endAnimation` na samym elemencie lub jego grupach (`endTarget`); zapasowe sprzątanie po 3,5 s (musi być dłuższe niż najdłuższa animacja). `onRun` rusza razem z animacją (dla ruchu w JS) i może zwrócić funkcję sprzątającą. Przy `minRatio` > 0 decyduje `intersectionRatio`, nie samo `isIntersecting`.
- **Ikony sekcji i monety (raz na otwarcie zakładki):** `useEnterOnce` z opcją `memory` — `Dashboard` tworzy nowy `Set` przy każdej zmianie zakładki (`OpeningScopeProvider`), więc edycja, filtr, odświeżenie i powrót ze szczegółów trasy niczego nie powtarzają. Poza zakładkami (okna) rysują się przy każdym zamontowaniu. Tylko CSS, bez rAF. Kreskowanie linii istnieje wyłącznie w keyframes. Monety: pierwsza po 0,5 s, kolejne co 0,35 s, liczone między wierszami, które właśnie się pojawiły; klucz to para osób; od 769 px łuk wypełnia miejsce między osobami (szerokość mierzona w JS, `offset-path` inline); `cleanupMs` dłuższe, bo przy wielu wierszach ostatnia moneta rusza późno.
- **Efekt otwarcia (`useStage.js`):** jeden na górze każdej zakładki i na ekranie wyboru, przy **każdym** otwarciu (nie raz na sesję), 1,3–1,8 s (logo 2,3 s, Ekipa 4,3 s, Pliki i Trasy 3,9 s).
  - Rusza przy zamontowaniu, w `useLayoutEffect`. Zakładki są odmontowywane przy przełączaniu i renderowane po wczytaniu danych, więc odświeżenie, edycja i filtr go nie powtarzają. Nie nadawaj tym komponentom `key` zależnego od danych.
  - `element.animate()` z `fill: backwards`; CSS opisuje tylko stan końcowy. Elementy z tym samym `timing` są zsynchronizowane, a moment zdarzenia to ułamek drogi (`offset` / `at`), nie czas.
  - Rysunki mają stałą wysokość. Kropka jest w nakładce HTML (`.stage-layer`), z `pointer-events: none`.
  - `StageNumber`: prawdziwa wartość jest w DOM od początku (szerokość, czytnik ekranu), a doliczana to nakładka `aria-hidden` — wyjątek od „tylko `transform`, `opacity`, `clip-path`”.
  - Tych elementów nie owijać w `Reveal`. Zmiana zakładki przewija stronę na górę (`changeTab` w `Dashboard`), żeby efekt był widoczny.
  - `RideFishing` („Rowerołowienie”, Ekipa): zatwierdzony rysunek odtworzony 1:1 — nie zmieniaj ścieżek, czasów ani wzorów bez pytania. Wyjątek od pozostałych zasad: 4,3 s, `drawFrame(t)` zmienia atrybuty SVG w pętli rAF (`stage.run`, kończy się sama), kropka jest elementem SVG. JSX opisuje ostatnią klatkę (tak wygląda przy `prefers-reduced-motion`); zmieniając jedno, popraw drugie. Bez `id` w SVG, tylko refy. Dotknięcie, Enter i spacja odtwarzają od nowa. Zmiana liczby osób zmienia tylko napis.
  - `GpxMap` (plik GPX → mapa, góra listy w Trasach) i `FerryTicket` (bilet → prom, Pliki): te same zasady co `RideFishing` (zatwierdzony rysunek 1:1, `drawFrame(t)`, JSX = ostatnia klatka), 3,9 s. Jedyny `id` to `clipPath` z `useId()` w `GpxMap`. Dodanie pliku lub trasy zmienia tylko napisy. Świadome odstępstwa od wzorców: w `GpxMap` wiersze znikają całkiem, a punkty mają promień 3; w `FerryTicket` bulaje ruszają od dziobu. Wspólne: style `.art-*`, wzory `K`, `E`, `B`, `mix` w `lib/motion.js`.
  - `LogoHero` (ekran wyboru): te same zasady co `RideFishing` (zatwierdzony rysunek 1:1, `drawFrame(t)`, JSX = ostatnia klatka), 2,3 s; `clipPath` z `useId()`. Hasło pod nazwą nie jest częścią wzorca. SVG ma `overflow: visible`, bo kropka na starcie i rozbłysk wychodzą poza kadr (we wzorcu były ucięte).
  - Trasy: `GpxMap` jest tylko na liście (liczy trasy główne, bez wersji) i ma pusty stan zakładki. Powrót ze szczegółów to nie otwarcie: `useStage(…, { auto: false })` nie odtwarza, a `Trasy` przywraca przewinięcie listy (`returning`, `listScroll`).
  - `CompassButton` (nagłówek): igła waha się 2,6 s po wejściu w wyprawę i na `pointerdown`; zmiana zakładki nie odmontowuje nagłówka, więc jej nie rusza. Przejście do listy jest na `click` i nie czeka na animację.
  - `BackpackGauge`: rysunek 1:1 w px, bo `clip-path: path()` się nie skaluje; kształt `BODY` musi być taki sam jak w `.pack-body` w `App.css`. Pokazuje wybraną osobę; 100% tylko, gdy spakowane jest wszystko.
  - `PaidBar`: suma wydatków w zł; segmenty z `calculateMemberBreakdown().totalPaid` zawsze sumują się do całości (brakujący płatnik → „Inne”).
- **Rysowanie profilu (`useDrawOnce`):** `ElevationProfile` (`drawId`, start przy 40% wykresu na ekranie) i miniatury w `Trasy` rysują się raz od startu do mety: `.draw-line` przez `clip-path: inset()`, potem `.draw-fill` (opacity). Nie `stroke-dashoffset`: miniatury mają `vector-effect: non-scaling-stroke`, a trasa B w porównaniu własne kreskowanie. Grupa `.draw-fill` musi być zawsze w SVG (także pusta), bo jej animacja kończy rysowanie. Osie, kursor i obsługa wskaźnika są poza animacją — przeciąganie działa od razu.
- **Kropka na profilu (`ProfileDot.jsx`):** jedzie na czole rysowanej linii i zostaje na szczycie (indeks `top` ze `smoothProfile`, nie najwyższy punkt linii); stan bazowy = szczyt. `element.animate()` na `transform`: `offset` = ułamek szerokości, krzywa w `options.easing` (ta sama co `drawLine`), między punktami kluczowymi `linear` — inaczej kropka rozjedzie się z linią. Nakładka HTML nad wykresem, **nie element SVG**: animowany `transform` wewnątrz SVG przelicza w Chromium układ w każdej klatce. Bez kropki w porównaniu dwóch tras (pomarańczowy = trasa B).
- **Przebieg światła (`LightSweep.jsx`):** jednorazowa nakładka (`pointer-events: none`), znika po `animationend`; rodzic musi mieć `position: relative`. Po wyborze wariantu na karcie „Decyzja ekipy” oraz przez nowo dodaną trasę, wersję, plik i wydatek (`FreshSweep`).
- **„Nowa pozycja” (`markFresh` / `takeFresh` w `lib/motion.js`):** oznaczają ją tylko handlery dodawania w `Dashboard`, po odpowiedzi API. Światło rusza, gdy pozycja pojawi się na ekranie; znacznik zużywa się przy odtworzeniu i wygasa po 30 s.
- **Decyzje:** wybrany wariant ma stałą gradientową krawędź i nieruchomą poświatę (`.route-card.selected`, `.card.chosen`). Głos: pierścień i podskok licznika dopiero po potwierdzeniu z API. Cofnięcie i błąd — bez efektu.
- **Paski pakowania (kategoria, wspólna lista) i plecak:** przejście na 100% raz rozbłyska na zielono; `ProgressBar` wymaga `key` tam, gdzie przełącza się lista (osoba, kategoria). Wypełnienie ma 100% szerokości i `translateX(pct − 100%)` w torze z `overflow: hidden` — nie animować `width`.
- **Nie owijać w `Reveal`:** formularzy (np. „Dodaj załącznik”), mapy Leaflet, elementów `sticky` (`.cat-bar-wrap`), wierszy list, dialogów.
- **`prefers-reduced-motion`:** globalna reguła w `App.css` wyłącza animacje i przejścia; każda animacja w JS (rAF) sama sprawdza `prefersReducedMotion()`.

### Logo i ikony

- Znak: świerk, góry i namiot jedną linią, kropka nad szczytem. **Kształty tylko w `lib/logo.js`**, w trzech wersjach: szczegółowa (`LogoHero`, ikony 512, 192 i maskable), prosta (`Logo.jsx` w nagłówku, ikona 180), mini — same góry i kropka (favicon). Tło znaku przezroczyste; kolory: `--logo-line` (= `--text-on-fill`, biel) i `--logo-dot` (= `--highlight`).
- Ikony w `frontend/public/` generuje `cd frontend && npm run icons` (`@resvg/resvg-js`, tylko dev) — **nie edytuj ich ręcznie**; uruchom po zmianie `lib/logo.js` lub tokenów `--bg`, `--text-on-fill`, `--highlight` i zacommituj wynik. Znak jest wyśrodkowany po obrysie i zajmuje 80% szerokości; favicon 89% (w 16 px linia musi mieć ok. 1 px); `icon-maskable-512` 67%, żeby cały znak mieścił się w kole o średnicy 80%. `apple-touch-icon` ma pełne tło bez zaokrągleń (iOS sam zaokrągla).
- **Wersja w adresie:** ikony i manifest mają `?v=2` w `index.html` i `manifest.webmanifest`. Po zmianie ikon podnieś numer w obu plikach, inaczej przeglądarki pokażą stare.
- `manifest.webmanifest`: `theme_color` = `--brand-1` (tak samo jak `<meta name="theme-color">`), `background_color` = `--bg` — przy zmianie tokenów popraw ręcznie. Link w `index.html` musi mieć `crossorigin="use-credentials"`, inaczej Basic Auth zwraca 401. `display: browser` — skrót otwiera się w zwykłej przeglądarce.

## Uruchomienie lokalne

Frontend (dev server Vite, http://localhost:5173):

```bash
cd frontend
npm install
npm run dev
```

Opcjonalnie klucz Mapy.com: `frontend/.env.local` z `VITE_MAPY_API_KEY=…` (w `.gitignore`); bez niego mapy tras używają OpenTopoMap.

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

Wgrywa `backend/seed-dev.sql` do **lokalnej** bazy: projekt „[DEV] Testowy wyjazd” (5 osób, wydatki, ekwipunek we wszystkich kategoriach, sprzęt wspólny, 5 załączników, 3 trasy GPX: piesze Kungsleden i Nuolja oraz rowerowa Abisko → Riksgränsen; Nuolja i trasa rowerowa mają po jednej wersji; głosy, komentarze, wybrane warianty na dzień 1 i 2, dzień 3 bez wyboru). Przykładowe pliki (`devseed-*.pdf/png/docx`) generuje w kontenerze backendu do wolumenu `attachments_data`; trasy (`devseed-*.gpx`, z szumem wysokości do testu wygładzania) generuje `backend/seed-dev-routes.py` do `attachments_data/routes`, statystyki liczy ten sam `gpx.py` co przy wgraniu. Gdy schemat jest starszy niż kod (brak `attachments` / `routes` / `routes.parent_id` / `route_comments`), najpierw wgrywa `migrate.sql`. Można uruchamiać wielokrotnie — poprzedni projekt testowy jest usuwany. Przy pustej bazie najpierw wgrywa schemat z `init.sql`. Skrypt przerywa, jeśli nie ma `docker-compose.override.yml`, ustawiony jest `DOCKER_HOST` albo kontekst Dockera nie jest `default`. Hasło bazy bierze z wnętrza kontenera. **Nigdy nie uruchamiać na produkcji.**

Healthcheck: `GET /health` (backend; sprawdza też połączenie z bazą, 503 gdy baza niedostępna).

## Budowanie

- Sprawdzenie builda frontendu (wymagane przed commitem): `cd frontend && npm run build` → wynik w `frontend/dist`.
- Produkcyjnie frontend jest budowany **w Dockerze** (wieloetapowy `frontend/Dockerfile`: `npm ci` + `vite build`, potem same pliki statyczne do obrazu Caddy). Dlatego **nie commitujemy `node_modules` ani `dist`** (są w `.gitignore` i `.dockerignore`).
- Obrazy: `docker compose build` (lub `up -d --build`).
- Klucz Mapy.com wchodzi do JS przy buildzie (`build.args` → `ARG VITE_MAPY_API_KEY`). Zmiana klucza wymaga przebudowy frontendu. Pliki `.env*.local` są w `frontend/.dockerignore`, więc lokalny klucz nie trafia do obrazu.

## Produkcja i wdrożenie

- Serwer domowy **Proxmox**, kontener **LXC 101**, w nim Docker Compose z tego repo.
- Publicznie: **https://lapplanner.tech** przez **Cloudflare Tunnel** (tunel kieruje na port 3030 frontendu; żadne porty na routerze nie są otwarte).
- Cała aplikacja (frontend + API) jest za **Basic Auth w Caddy** (`frontend/Caddyfile`).
- **Wdrożenie:** merge do `main`, potem na laptopie właściciel uruchamia `lapland-deploy` (kopia zapasowa bazy, `git pull`, `docker compose up -d --build`, test, powiadomienie ntfy). **Claude nigdy nie uruchamia `lapland-deploy`.**
- Migracje na produkcji uruchamia właściciel ręcznie — **tylko nowy fragment SQL z danego PR, nie cały `migrate.sql`**, i **przed** `lapland-deploy` (nowy kod może już odpytywać nową tabelę/kolumnę), np. `docker exec -i lapland_db sh -c 'mariadb -u root -p"$MYSQL_ROOT_PASSWORD" lapland' < fragment.sql`.
- Na produkcji wykonane migracje: kolumna `expenses.created_at`, tabela `attachments`, tabela `routes`, kolumny `routes.parent_id` / `change_note` (2026-12-24). Do wykonania (PR trasy-3-glosy): kolumna `routes.selected_at`, tabele `route_votes`, `route_comments`.
- Zmienne w głównym `.env` na serwerze (nie w repo): `VITE_MAPY_API_KEY` (klucz Mapy.com; brak → OpenTopoMap) — ustawiony na produkcji.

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
