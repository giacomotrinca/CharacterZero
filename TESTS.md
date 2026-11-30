# Test Registry

Registro sintetico degli asset e dei comportamenti che richiedono protezione.
I test eseguibili restano la fonte della verità sul comportamento.

## Entry point

| Gruppo | Comando | Dipendenze |
|---|---|---|
| Test predefiniti | `cmake --build build -j && ctest --test-dir build --output-on-failure` | CMake, toolchain C++, dipendenze FetchContent; Python 3; Node.js ≥18 per i test frontend |
| CLI smoke | `./build/cz --help` | Build C++ |
| CLI smoke | `./build/cz --help` | Build C++ |
| Validazione dataset | `python3 tools/validate_dataset.py` | Python 3 |
| E2E browser (opt-in) | `cd tests/e2e && npm ci && npx playwright install chromium`; configurare `-DCZ_ENABLE_E2E_TESTS=ON`, poi `ctest --test-dir build -L E2E --output-on-failure` | Node.js ≥20, Playwright, Chromium |

Non risultano workflow CI configurati.

## Mappa degli asset

| Modulo/flusso | Livello | Scopo | Esecuzione | File | Stato |
|---|---|---|---|---|---|
| API: validazione schede e sessioni di gioco su SQLite | integration | regression protection | CTest | `tests/router_put_test.cpp` | required |
| CLI offline: CRUD, import/export, random e sessioni | integration | critical path, regression protection | CTest/Python | `tests/cli_integration_test.py` | required |
| Bonus e scelte razziali Mezzelfo | unit | rule protection | CTest (Node.js ≥18) | `tests/stats_race_test.js` | required |
| Salvataggio modifica scheda | integration | regression protection | CTest (Node.js ≥18) | `tests/sheet_edit_test.js` | required |
| Contrasto dei token testuali | unit | rule protection | CTest (Node.js ≥18) | `tests/design_tokens_test.js` | required |
| Alias canonici dei tratti razziali/background | unit | rule protection | CTest (Node.js ≥18) | `tests/features_association_test.js` | required |
| Proprietà armi/armature e provenienza | unit | rule protection | CTest/Python | `tests/equipment_dataset_test.py` | required |
| Modificatori TPC/danni e competenze armi | unit | rule protection | CTest (Node.js ≥18) | `tests/equipment_roll_test.js`, `tests/equipment_proficiency_test.js` | required |
| CA, iniziativa e percezione passiva | unit | rule protection | CTest (Node.js ≥18) | `tests/derived_stats_test.js` | required |
| Ordine iniziativa, turni e durata condizioni | unit | rule protection | CTest (Node.js ≥18) | `tests/combat_rules_test.js` | required |
| Integrità strutturale dei dataset | smoke | rule protection | CTest/Python | `tools/validate_dataset.py` | required |
| CRUD PNG e creazione personaggio base tramite browser reale | E2E | critical path | CTest, opt-in | `tests/e2e/` | required |
| Stato runtime e storico sessioni in partita | E2E | critical path, rule protection | CTest, opt-in | `tests/e2e/characterzero.spec.js` | required |
| Tracker combattimento con iniziativa e condizioni a durata | E2E | critical path | CTest, opt-in | `tests/e2e/characterzero.spec.js` | required |
| Inventario in scheda e tiri TPC/danni | E2E | critical path | CTest, opt-in | `tests/e2e/characterzero.spec.js` | required |
| Touch target e overflow mobile | E2E | rule protection | CTest, opt-in | `tests/e2e/` | required |
| Selezione e persistenza di un ritratto CC0 | E2E | regression protection | CTest, opt-in | `tests/e2e/` | required |
| Creazione casuale da home | E2E | critical path | CTest, opt-in | `tests/e2e/` | required |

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

### TEST-CLI-001 — CLI legge e modifica le schede offline

- Stato: covered
- Scopo: critical path, regression protection
- Fonte: richiesta CLI locale-first; README — sezione CLI.
- Input rappresentativo: database temporaneo; lista, crea, mostra, aggiorna, valida, esporta, importa e cancella una scheda.
- Aspettativa osservabile: i comandi operano sullo stesso schema del server senza richiedere un server attivo; `delete` senza `--yes` non modifica i dati.
- Livello: integration
- Gruppo: test predefiniti
- Confine: eseguibile CLI reale e SQLite reale in directory temporanea.
- File: `tests/cli_integration_test.py`
- Comando: `python3 tests/cli_integration_test.py build/cz`
- Evidenza dopo: i test CRUD/import/export/help e sessioni passano.

### TEST-CLI-003 — Sessioni di gioco offline

- Stato: covered
- Scopo: regression protection
- Fonte: richiesta utente di gestire la scheda durante la partita.
- Input rappresentativo: avviare, aggiornare, mostrare e terminare una sessione, poi iniziarne un'altra.
- Aspettativa osservabile: CLI e SQLite persistono lo stato separato dalla scheda; la sessione nuova eredita l'ultimo snapshot.
- Livello: integration
- Gruppo: test predefiniti
- Confine: eseguibile CLI reale e SQLite temporaneo.
- File: `tests/cli_integration_test.py`
- Comando: `ctest --test-dir build --output-on-failure`
- Evidenza dopo: test CLI sessione passa insieme al CRUD.

### TEST-CLI-002 — Generazione casuale riproducibile

- Stato: covered
- Scopo: rule protection, regression protection
- Fonte: richiesta utente di generare una scheda casuale.
- Input rappresentativo: generare con seed fisso a livello 1, 5 e 20, in preview e persistito.
- Aspettativa osservabile: stesso seed produce gli stessi dati; il personaggio include classe, sottoclasse/ASI quando maturate, razza, background, statistiche, abilità e incantesimi se incantatore; nessuna statistica supera 20.
- Livello: integration
- Gruppo: test predefiniti
- Confine: CLI e SQLite reali su database temporaneo; dataset locale reale.
- File: `tests/cli_integration_test.py`
- Comando: `ctest --test-dir build --output-on-failure`
- Evidenza dopo: preview riproducibile; livello 5 con sottoclasse, ASI e incantesimi; livello 20 nel cap di caratteristica.

### TEST-BUG-014 — Generazione casuale accessibile dalla home

- Stato: covered
- Scopo: regression protection
- Fonte: `ISSUES.md` — BUG-014
- Input rappresentativo: premere “Scheda casuale” dalla home senza opzioni.
- Aspettativa osservabile: l'API crea un personaggio di livello 1 e il browser apre la scheda appena creata.
- Livello: E2E
- Gruppo: E2E browser (opt-in)
- Confine: browser Chromium, API e SQLite temporanei reali.
- File: `tests/e2e/characterzero.spec.js`
- Comando: `ctest --test-dir build -L E2E --output-on-failure`
- Evidenza prima: il controllo non esisteva; test in errore per pulsante assente.
- Evidenza dopo: E2E verifica livello e seed salvati.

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

### TEST-BUG-010 — Contrasto minimo dei testi secondari

- Stato: covered
- Scopo: rule protection
- Fonte: `ISSUES.md` — BUG-010
- Input rappresentativo: token testuali semanticamente secondari su sfondo base, elevato e una superficie card rappresentativa.
- Aspettativa osservabile: tutti i token testuali mantengono almeno 4,5:1 di contrasto.
- Livello: unit
- Gruppo: test predefiniti
- Confine: CSS reale letto dal test Node; calcolo del contrasto locale, senza browser o servizi esterni.
- File: `tests/design_tokens_test.js`
- Comando: `node --test tests/design_tokens_test.js`
- Evidenza prima: il test falliva su `--ink-muted` (3,83:1) e `--ink-faint` (1,83:1) sullo sfondo principale.
- Evidenza dopo: il test passa sui tre sfondi rappresentativi.

### TEST-BUG-011 — Etichette UI distinte

- Stato: covered
- Scopo: regression protection
- Fonte: `ISSUES.md` — BUG-011
- Input rappresentativo: selezionare PNG nel wizard e aprire la relativa scheda.
- Aspettativa osservabile: il passaggio si chiama “Sottotipo” e le etichette dei metadati della scheda sono univoche.
- Livello: E2E
- Gruppo: E2E browser (opt-in)
- Confine: Chromium e app reale; server e SQLite temporanei.
- File: `tests/e2e/characterzero.spec.js`
- Comando: `ctest --test-dir build -L E2E --output-on-failure`
- Evidenza prima: il test riceveva “Tipo” al posto di “Sottotipo”.
- Evidenza dopo: E2E passa, inclusa l'asserzione sulle etichette dei metadati.

### TEST-BUG-012 — Touch target e layout mobile

- Stato: covered
- Scopo: regression protection
- Fonte: `ISSUES.md` — BUG-012
- Input rappresentativo: home a 390×844 px e navigazione verso il wizard PNG.
- Aspettativa osservabile: nessun overflow orizzontale; navigazione e azione almeno 40 px, campo di testo almeno 44 px.
- Livello: E2E
- Gruppo: E2E browser (opt-in)
- Confine: Chromium e CSS dell'app reali; server e SQLite temporanei.
- File: `tests/e2e/characterzero.spec.js`
- Comando: `ctest --test-dir build -L E2E --output-on-failure`
- Evidenza prima: il link “Grimorio” misurava 33,75 px.
- Evidenza dopo: E2E passa, verificando link, CTA, input e larghezza del documento.

### TEST-BUG-013 — Bonus razziali del Mezzelfo

- Stato: covered
- Scopo: rule protection, regression protection
- Fonte: `ISSUES.md` — BUG-013
- Input rappresentativo: Mezzelfo con due bonus +1 distinti; casi con scelte mancanti, duplicate o su Carisma.
- Aspettativa osservabile: +2 Carisma e +1 alle due caratteristiche scelte; configurazioni incomplete o non valide vengono rifiutate.
- Livello: unit
- Gruppo: test predefiniti
- Confine: codice reale `stats.js` in Node VM; `DndCache` isolato.
- File: `tests/stats_race_test.js`
- Comando: `node --test tests/stats_race_test.js`
- Evidenza prima: valori bonus mancanti e nessun errore di validazione.
- Evidenza dopo: entrambi i test passano.

### TEST-IMAGE-001 — Ritratto predefinito salvato nella scheda

- Stato: covered
- Scopo: regression protection
- Fonte: richiesta utente di aggiungere ritratti predefiniti ai personaggi.
- Input rappresentativo: selezionare un ritratto dalla galleria durante la creazione di un PNG.
- Aspettativa osservabile: preset visibile nel widget, salvato nella scheda e mostrato nella vista.
- Livello: E2E
- Gruppo: E2E browser (opt-in)
- Confine: Chromium e app reali; asset locale, server e SQLite temporanei.
- File: `tests/e2e/characterzero.spec.js`
- Comando: `ctest --test-dir build -L E2E --output-on-failure`
- Evidenza prima: il widget non esponeva preset.
- Evidenza dopo: E2E passa, includendo il salvataggio e la vista del ritratto.

### TEST-FLOW-001 — CRUD PNG e creazione personaggio base in browser

- Stato: covered
- Scopo: critical path
- Fonte: `README.md` — funzionalità REST CRUD; flusso di creazione/modifica/eliminazione.
- Input rappresentativo: creare/modificare/cancellare un PNG; creare un personaggio base; aprire e salvare nell'editor un personaggio di livello 5 generato dalla CLI.
- Aspettativa osservabile: dati persistono dopo reload; annullamento conserva la scheda; conferma la rimuove; la scheda generata supera le validazioni reali di statistiche, abilità e incantesimi.
- Livello: E2E
- Gruppo: E2E browser (opt-in)
- Confine: Chromium, server C++ e SQLite temporanei reali; font remoti bloccati, nessun servizio esterno.
- File: `tests/e2e/characterzero.spec.js`
- Comando: `ctest --test-dir build -L E2E --output-on-failure`
- Evidenza dopo: CTest E2E passa (1/1; 8 flussi Playwright).

### TEST-GAME-001 — Stato runtime e storico separati dalla scheda

- Stato: covered
- Scopo: critical path, rule protection
- Fonte: richiesta utente di gestire la scheda durante la partita.
- Input rappresentativo: avviare una sessione e un incontro, aggiungere un PNG, tirare iniziativa, avanzare turni con condizioni a durata, aggiornare PF/note, registrare tiri, ricaricare e terminare.
- Aspettativa osservabile: stato, registro tiri e incontro persistono dopo reload; i turni decrementano le condizioni; la sessione successiva copia lo stato ma azzera log e tracker; `sheets.data` resta invariato.
- Livello: integration, E2E
- Gruppo: test predefiniti, E2E browser
- Confine: SQLite e API reali; UI browser per le azioni principali.
- File: `tests/router_put_test.cpp`, `tests/cli_integration_test.py`, `tests/e2e/characterzero.spec.js`
- Comando: `ctest --test-dir build --output-on-failure`; `ctest --test-dir build -L E2E --output-on-failure`
- Evidenza prima: il test browser falliva perché il pannello runtime non esisteva.
- Evidenza dopo: CTest standard ed E2E passano; snapshot e storico restano fuori da `sheets.data`.

### TEST-DATA-001 — Alias dei privilegi legati a chiavi canoniche

- Stato: covered
- Scopo: rule protection
- Fonte: audit degli alias in `features.json` e `dnd5e.json`.
- Input rappresentativo: nomi canonici di razze/background, nomi parziali e background senza associazione verificata.
- Aspettativa osservabile: alias espliciti puntano a gruppi esistenti; i nomi parziali non fanno match; voci non verificate restano vuote.
- Livello: unit
- Gruppo: test predefiniti
- Confine: dataset locali e cache frontend; nessuna fonte esterna.
- File: `tests/features_association_test.js`
- Comando: `ctest --test-dir build -R FeaturesAssociation --output-on-failure`

### TEST-DATA-002 — Proprietà e categorie di armi/armature con citazioni

- Stato: covered
- Scopo: rule protection
- Fonte: `Manuale del Giocatore`, pagine 144–149.
- Input rappresentativo: tutte le proprietà armi, le armi della tabella, le categorie di armature e uno scudo.
- Aspettativa osservabile: riferimenti univoci, proprietà valide, citazione fonte/pagina su ogni voce e regole speciali per rete/lancia da cavaliere.
- Livello: unit, smoke
- Gruppo: test predefiniti
- Confine: dataset generato da sorgenti Python locali e validatore; OCR/manuali locali.
- File: `tools/equipment_data.py`, `web/data/equipment.json`, `tests/equipment_dataset_test.py`
- Comando: `ctest --test-dir build -R 'EquipmentDataset|DatasetValidation' --output-on-failure`
- Evidenza dopo: test struttura e validazione dataset passano.

### TEST-EQUIP-001 — Competenze, modificatori e dadi per attacchi

- Stato: covered
- Scopo: rule protection
- Fonte: regole PHB per competenza nelle armi, accuratezza, versatile e danni.
- Input rappresentativo: pugnale accurato, spadone versatile, classe competente/non competente, bonus magico e dadi fissi.
- Aspettativa osservabile: TPC = d20 + caratteristica + competenza se ottenuta + bonus arma; danni = dado arma + caratteristica + bonus danno, senza bonus competenza.
- Livello: unit, E2E
- Gruppo: test predefiniti, E2E browser
- Confine: regole JS pure, dataset D&D e flusso browser/API/SQLite reali.
- File: `tests/equipment_roll_test.js`, `tests/equipment_proficiency_test.js`, `tests/e2e/characterzero.spec.js`
- Comando: `ctest --test-dir build --output-on-failure`; `ctest --test-dir build -L E2E --output-on-failure`
- Evidenza prima: il pannello inventario e i calcolatori non esistevano.
- Evidenza dopo: test unitari e E2E passano con tiri riproducibili nel browser.

## Gap e prossime azioni

| Priorità | Gap | Azione | Stato |
|---|---|---|---|
| P2 | Flussi incantatore/multiclasse non coperti da E2E | Aggiungere un percorso browser che verifichi scelte incantesimi e slot multiclasse | missing |
| P2 | Fonte/pagina assenti da molti privilegi di classe/sottoclasse | Aggiungere provenienza verificata per ciascun record, senza inferire pagine da match fuzzy | missing |
| P2 | Equipaggiamento non armatura/arma non ancora catalogato | Estrarre le regole degli oggetti d'avventura con riferimenti fonte/pagina | missing |
| P2 | Competenze armature e bonus situazionali non completi | Modellare competenza armature e modificatori da sottoclasse/condizioni per i valori derivati | missing |
| P2 | Incontro non collegato ad altre schede o al catalogo mostri | Consentire selezione di schede/mostri con import dei loro valori | missing |

La copertura percentuale non è configurata né misurata; i test attuali proteggono
solo i regressori elencati sopra.
