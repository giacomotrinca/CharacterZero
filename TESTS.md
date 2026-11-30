# Test Registry

Registro sintetico degli asset e dei comportamenti che richiedono protezione.
I test eseguibili restano la fonte della verità sul comportamento.

## Entry point

| Gruppo | Comando | Dipendenze |
|---|---|---|
| Test predefiniti | `cmake --build build -j && ctest --test-dir build --output-on-failure` | CMake, toolchain C++, dipendenze FetchContent; Node.js ≥18 per il test frontend |
| Validazione dataset | `python3 tools/validate_dataset.py` | Python 3 |
| E2E browser (opt-in) | `cd tests/e2e && npm ci && npx playwright install chromium`; configurare `-DCZ_ENABLE_E2E_TESTS=ON`, poi `ctest --test-dir build -L E2E --output-on-failure` | Node.js ≥20, Playwright, Chromium |

Non risultano workflow CI configurati.

## Mappa degli asset

| Modulo/flusso | Livello | Scopo | Esecuzione | File | Stato |
|---|---|---|---|---|---|
| Validazione API POST/PUT e persistenza SQLite | integration | regression protection | CTest | `tests/router_put_test.cpp` | required |
| Salvataggio modifica scheda | integration | regression protection | CTest (Node.js ≥18) | `tests/sheet_edit_test.js` | required |
| Integrità strutturale dei dataset | smoke | rule protection | comando Python dedicato | `tools/validate_dataset.py` | required |
| CRUD PNG e creazione personaggio base tramite browser reale | E2E | critical path | CTest, opt-in | `tests/e2e/` | required |

## Punti di test richiesti

### TEST-BUG-007 — PUT vuota su scheda inesistente

- Stato: covered
- Scopo: regression protection
- Fonte: `ISSUES.md` — BUG-007
- Input rappresentativo: `PUT /api/sheets/999999` con `{}`; confronto con lo stesso PUT su una scheda esistente.
- Aspettativa osservabile: ID inesistente → `404`; scheda esistente senza modifiche → `204`.
- Livello: integration
- Gruppo: test predefiniti
- Confine: Router HTTP e SQLite reali, database temporaneo.
- File: `tests/router_put_test.cpp`
- Comando: `ctest --test-dir build --output-on-failure`
- Evidenza prima: il test d'integrazione terminava con exit `1`, `404` atteso ma `204` ricevuto.
- Evidenza dopo: `ctest --test-dir build --output-on-failure` passa.

### TEST-BUG-008 — Tipi errati nei payload API

- Stato: covered
- Scopo: regression protection
- Fonte: `ISSUES.md` — BUG-008
- Input rappresentativo: `POST` con `kind`, `subtype`, `name` o `data` del tipo errato; `PUT` con `name` non stringa o `data` non oggetto.
- Aspettativa osservabile: tutte le richieste non valide ricevono `400` senza creare o modificare schede.
- Livello: integration
- Gruppo: test predefiniti
- Confine: Router HTTP e SQLite reali, database temporaneo.
- File: `tests/router_put_test.cpp`
- Comando: `ctest --test-dir build --output-on-failure`
- Evidenza prima: il test terminava con exit `1`, osservando `500`, `201` e `204` nei casi che richiedevano `400`.
- Evidenza dopo: CTest passa e verifica anche l’assenza di effetti collaterali.

### TEST-BUG-009 — Rimozione dei campi opzionali nell’editor

- Stato: covered
- Scopo: regression protection
- Fonte: `ISSUES.md` — BUG-009
- Input rappresentativo: rimuovere razza e fonti e impostare il background su “Nessuno” prima del salvataggio; verificare anche il caso in cui i valori restano selezionati.
- Aspettativa osservabile: i campi svuotati non sono nel payload salvato; i campi selezionati mantengono i valori.
- Livello: integration
- Gruppo: test predefiniti
- Confine: codice reale `sheet.js` eseguito in Node VM; DOM, widget e API isolati con stub.
- File: `tests/sheet_edit_test.js`
- Comando: `node --test tests/sheet_edit_test.js`
- Evidenza prima: `node --test tests/sheet_edit_test.js` terminava con exit `1` perché `race` restava nel payload.
- Evidenza dopo: lo stesso comando passa (2 test); CTest passa (2/2).

### TEST-FLOW-001 — CRUD PNG e creazione personaggio base in browser

- Stato: covered
- Scopo: critical path
- Fonte: `README.md` — funzionalità REST CRUD; flusso di creazione/modifica/eliminazione.
- Input rappresentativo: creare un PNG, rinominarlo, ricaricare la pagina, annullare e poi confermare la cancellazione; creare un personaggio con razza, classe e due abilità.
- Aspettativa osservabile: nome aggiornato persiste dopo reload; annullamento conserva la scheda; conferma la rimuove dalla home; il personaggio mostra i dati selezionati.
- Livello: E2E
- Gruppo: E2E browser (opt-in)
- Confine: Chromium, server C++ e SQLite temporanei reali; font remoti bloccati, nessun servizio esterno.
- File: `tests/e2e/characterzero.spec.js`
- Comando: `ctest --test-dir build -L E2E --output-on-failure`
- Evidenza dopo: CTest E2E passa (1/1; 2 flussi Playwright).

## Gap e prossime azioni

| Priorità | Gap | Azione | Stato |
|---|---|---|---|
| P2 | Flussi incantatore/multiclasse non coperti da E2E | Aggiungere un percorso browser che verifichi scelte incantesimi e slot multiclasse | missing |

La copertura percentuale non è configurata né misurata; i test attuali proteggono
solo i regressori elencati sopra.
