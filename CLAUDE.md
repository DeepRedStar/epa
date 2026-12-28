# Hinweise für die Weiterarbeit

- Sprache: Oberfläche, Dokumentation, Kommentare und Commits auf Deutsch.
- Jede Änderung im `CHANGELOG.md` festhalten; `README.md` und `docs/` mitziehen, wenn sich Stand oder Verhalten ändert. Grundsatzentscheidungen in die Tabelle in `docs/konzept.md`.
- Bei fachlichen oder grundsätzlichen Unklarheiten nachfragen, nicht raten.
- Das Repo ist öffentlich: keine echten Normwerte, keine Kundendaten, kein LibreDWG ohne Rücksprache.
- Lizenz ist AGPL-3.0: neue Abhängigkeiten nur mit verträglicher Lizenz, `public/lizenzen.txt` mitziehen.
- Grenzwerte nur in `public/regeln/regeln.json`, nie im Code.
- `src/modell` und `src/rechnen` bleiben frei von DOM-Zugriffen.
- Vor jedem Commit: `npm test` und `npm run build`.
