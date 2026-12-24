## Opis

<!-- Co zmienia ten PR i dlaczego. -->

## Checklista

- [ ] **CLAUDE.md aktualny** — zaktualizowany w tym PR, jeśli zmieniają się moduły, endpointy, schemat bazy, konfiguracja Dockera/Caddy albo sposób uruchamiania (albo nie dotyczy)
- [ ] **Migracja** — SQL dopisany do `backend/migrate.sql` (i w razie potrzeby `init.sql`), fragment do uruchomienia na produkcji wklejony niżej (albo brak zmian schematu)
- [ ] **Do zrobienia na serwerze** — sekcja poniżej wypełniona albo „brak”
- [ ] **Testy lokalne** — `cd frontend && npm run build` przechodzi; zmiana sprawdzona lokalnie (opis niżej) albo pominięta (z powodem)

## Migracja (fragment SQL)

<!-- Tylko nowy fragment do uruchomienia na produkcji, albo „brak”. -->

```sql
```

## Do zrobienia na serwerze

<!-- Kolejność kroków: migracja SQL, nowe wolumeny, zmienne środowiskowe, ręczne kroki, potem lapland-deploy. Albo „brak”. -->

brak

## Testy lokalne

<!-- Co i jak sprawdzono lokalnie. -->
