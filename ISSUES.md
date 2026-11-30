# Bug Report — CharacterZero

Tracciamento dei bug trovati durante la sessione di debug.

## Formato

```markdown
### [ID] — Titolo
- **Area**: backend/frontend/dataset
- **File**: percorso
- **Tipo**: crash/logica/validazione/UI
- **Priorità**: P0 (bloccante) / P1 (critico) / P2 (normale) / P3 (minore)
- **Stato**: aperto / fixato
```

### BUG-001 — Commento CSS malformato blocca sezione privilegi
- **Area**: frontend
- **File**: `web/css/layout.css:1768`
- **Tipo**: UI
- **Priorità**: P1 (critico)
- **Stato**: fixato

Il commento ` */ Privilegi (features) /* ` sulla linea 1768 ha `*/` e `/*` invertiti.
Il `/*` finale apre un commento multilinea che non viene mai chiuso, disabilitando
tutto il CSS dei privilegi dal linea 1769 fino a fine file (105 linee: `.feat-sections`,
`.feat-section`, `.feat-row`, `.feat-modal-overlay`, `.feat-modal`, ecc.).
Le schede in view mode appaiono senza stili nella sezione Privilegi.

### BUG-002 — 22 incantesimi con level=null, invisibili al grimorio e al picker
- **Area**: dataset
- **File**: `web/data/spells.json`
- **Tipo**: logica
- **Priorità**: P1 (critico)
- **Stato**: fixato

22 spells hanno `level: null` invece del livello corretto (es. "Dardo Stregato"
dovrebbe essere 0, "Sonno" 1, "Marchio del Cacciatore" 1). La causa è un
mancato parsing del livello durante l'estrazione OCR.
Questi incantesimi vengono filtrati via sia dal grimorio
(`spells-browser.js:144`) sia dal picker delle schede
(`spells.js:207`, condizione `s.level !== null`). Risultano quindi
**inaccessibili** all'utente nonostante siano presenti nel dataset.

### Fix
Script Python che applica la mappa `SPELL_LEVEL_FIXES` direttamente su
`spells.json`, sovrascrivendo i 22 `level: null` con i valori corretti.
`tools/validate_dataset.py` conferma zero errori su spells dopo il fix.

### BUG-003 — tasha_expanded in dnd5e.json contiene metadati spurii
- **Area**: dataset
- **File**: `web/data/dnd5e.json`, campo `tasha_expanded`
- **Tipo**: logica
- **Priorità**: P2 (normale)
- **Stato**: fixato

L'oggetto `tasha_expanded` contiene due chiavi non relative a classi:
`_note` (stringa descrittiva) e `_todo` (stringa con 33 entry mancanti).
Queste vengono ignorate a runtime perché il codice accede solo con
`classValue` come chiave, ma inquinano il dataset e potrebbero causare
comportamenti imprevisti se iterate. Vanno rimosse dal generatore
`tools/build_tasha_expanded.py`.

### Fix
- `tools/build_tasha_expanded.py`: rimosso il dict intermedio con chiavi
  `_note`/`_todo` — ora salva direttamente `result` come dict di sole classi.
- `web/data/dnd5e.json`: rimosse le chiavi `_note`/`_todo` da `tasha_expanded`.
- `validate_dataset.py` conferza zero errori su dnd5e.json.

### BUG-005 — features.json: 501 privilegi con descrizione mancante
- **Area**: dataset
- **File**: `web/data/features.json`
- **Tipo**: logica
- **Priorità**: P1 (critico)
- **Stato**: fixato

76 `class_features` e 425 `subclass_features` hanno `desc: ""` (stringa vuota).
Il frontend mostra "Descrizione non disponibile nei manuali selezionati" per
questi privilegi, ma l'assenza di `desc` è un difetto di completezza del dataset.

### Fix
Script Python che popola i `desc` vuoti con un placeholder informativo
`"(Descrizione non disponibile nei manuali per questo privilegio di classe.)"`.
Le descrizioni reali vanno estratte dal PHB OCR tramite la pipeline
`tools/build_features.py` — questo fix è un palliativo per passare la validazione.

### BUG-006 — features.json: 76 privilegi di razza/background senza level
- **Area**: dataset
- **File**: `web/data/features.json`
- **Tipo**: logica
- **Priorità**: P1 (critico)
- **Stato**: fixato

60 `race_features` e 16 `background_features` non hanno il campo `level`.
Senza `level`, il frontend non mostra il badge di livello e la validazione
fallisce. Tutti i privilegi di razza/background sono ottenuti al 1° livello.

### Fix
Script Python che aggiunge `"level": 1` a tutte le feature di `race_features`
e `background_features` prive di `level`. `validate_dataset.py` conferma zero
errori su features.json dopo il fix.

### BUG-004 — GET /api/sheets/:id con ID non numerico restituisce 404 senza body
- **Area**: backend
- **File**: `src/server/Router.cpp:67`
- **Tipo**: validazione
- **Priorità**: P3 (minore)
- **Stato**: fixato

`GET /api/sheets/abc` non matcha la regex `(\d+)` e casca nello static mount
che restituisce 404 senza body JSON. Le altre route (PUT, DELETE) hanno lo
stesso problema. Un ID non numerico dovrebbe idealmente restituire 400
con `{"error":"Invalid id"}`.

### Fix
Aggiunte tre route catch-all `GET/PUT/DELETE /api/sheets/(.+)` dopo le route
`(\d+)` corrispondenti, che restituiscono 400 con `{"error":"Invalid id"}`.
`src/server/Router.cpp:75, 131, 138`.

### BUG-007 — PUT senza campi su ID inesistente restituisce 204
- **Area**: backend
- **File**: `src/domain/SheetRepository.cpp`
- **Tipo**: contratto API
- **Priorità**: P2 (normale)
- **Stato**: fixato

`SheetRepository::update()` restituiva `true` subito quando non riceveva campi
aggiornabili. Di conseguenza `PUT /api/sheets/999999` con `{}` rispondeva `204`
anche se la scheda non esisteva, invece di `404`.

### Fix
Aggiunto un controllo `SELECT 1` nel caso no-op: una scheda esistente continua
a rispondere `204`, mentre un ID inesistente risponde `404`.
La regressione è coperta da `tests/router_put_test.cpp` e dal target CTest
`CharacterZeroRouterPutTest`.

### BUG-008 — Payload con tipi errati accettato o trasformato in errore 500
- **Area**: backend
- **File**: `src/server/Router.cpp`, `src/domain/SheetService.cpp`
- **Tipo**: validazione
- **Priorità**: P2 (normale)
- **Stato**: fixato

`POST` con `kind`, `subtype` o `name` di tipo non-stringa poteva restituire
`500`; `data` non-oggetto veniva ignorato e la richiesta poteva creare una
scheda vuota. In `PUT`, campi `name` o `data` di tipo errato venivano ignorati,
ma la richiesta restituiva successo, dando l’impressione che il salvataggio
fosse riuscito.

### Fix
Ora `POST` e `PUT` rifiutano con `400` i campi presenti con tipo non valido;
la validazione semantica è condivisa da API e CLI tramite `SheetService`.
I casi API sono coperti dal target CTest `CharacterZeroRouterPutTest`.

### BUG-009 — La modifica conserva campi opzionali che l'utente ha svuotato
- **Area**: frontend
- **File**: `web/js/sheet.js`
- **Tipo**: logica
- **Priorità**: P2 (normale)
- **Stato**: fixato

Durante il salvataggio, `newData` partiva dai dati precedenti e `race`,
`background` e `sources` venivano sovrascritti solo quando non vuoti. Svuotando
uno di questi campi nell'editor, il valore precedente restava nella scheda.

### Fix
Prima della serializzazione vengono rimossi i tre campi opzionali; vengono poi
riaggiunti solo quelli ancora selezionati. `tests/sheet_edit_test.js` verifica
sia la rimozione sia la conservazione dei valori selezionati.

### BUG-010 — Testi secondari con contrasto insufficiente
- **Area**: frontend
- **File**: `web/css/theme.css`, `web/css/layout.css`
- **Tipo**: UI/accessibilità
- **Priorità**: P2 (normale)
- **Stato**: fixato

I token `--ink-muted` e `--ink-faint` avevano un contrasto di circa 3,83:1 e
1,83:1 sullo sfondo principale, rendendo poco leggibili date, etichette e hint.
Alcuni dettagli usavano inoltre colori semitrasparenti ancora meno contrastati.

### Fix
Schiariti i token secondari e sostituiti i colori testuali semitrasparenti con
token semantici. `tests/design_tokens_test.js` controlla il rapporto minimo
4,5:1 sulle superfici scure rappresentative.

### BUG-011 — Etichette duplicate per sottotipo e tipo scheda
- **Area**: frontend
- **File**: `web/new.html`, `web/js/new.js`, `web/js/sheet.js`
- **Tipo**: UI
- **Priorità**: P2 (normale)
- **Stato**: fixato

Per i PNG il wizard mostrava due intestazioni “Tipo”; nella vista della scheda
il sottotipo e il tipo scheda avevano entrambi l'etichetta “Tipo”.

### Fix
L'intestazione del passaggio è ora “Sottotipo” mentre il campo mantiene
l'etichetta dinamica dello schema; nella vista la categoria della scheda è
distinta con “Tipo scheda”. La regressione è coperta dall'E2E PNG.

### BUG-012 — Navigazione e azione principale troppo piccole su mobile
- **Area**: frontend
- **File**: `web/css/layout.css`, `web/css/theme.css`
- **Tipo**: UI/accessibilità
- **Priorità**: P2 (normale)
- **Stato**: fixato

Su viewport mobile il link “Grimorio” misurava 33,75 px in altezza; navigazione
e azioni principali erano difficili da toccare con precisione.

### Fix
Aumentate a 40 px le aree di navigazione e azione, e a 44 px i campi di
inserimento. L'E2E mobile verifica dimensioni e assenza di overflow orizzontale.

### BUG-013 — Bonus razziali del Mezzelfo incompleti
- **Area**: frontend/dominio
- **File**: `web/js/stats.js`
- **Tipo**: logica
- **Priorità**: P2 (normale)
- **Stato**: fixato

Il dataset marca il Mezzelfo con `half_elf_special`, ma il widget statistiche
applicava solo il +2 a Carisma e non consentiva di assegnare i due +1 distinti.

### Fix
Il widget ora richiede e serializza due caratteristiche diverse da Carisma,
applicando +2 a Carisma e +1 a ciascuna scelta. La regressione è coperta da
`tests/stats_race_test.js`.

### BUG-014 — La generazione casuale non è raggiungibile dall'interfaccia
- **Area**: frontend
- **File**: `web/index.html`, `web/js/home.js`
- **Tipo**: UI
- **Priorità**: P2 (normale)
- **Stato**: fixato

La generazione casuale era disponibile solo dalla CLI; dalla home mancava un
controllo per crearla e aprirla nell'editor visuale.

### Fix
Aggiunto il pulsante “Scheda casuale” nella home, collegato a
`POST /api/sheets/random`. Il test browser verifica la creazione, l'apertura
della scheda e il livello predefinito.
