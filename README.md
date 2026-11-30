# CharacterZero

Personal D&D 5e character sheet manager. Local-first, single-user.
Backend C++ serving both a JSON API and a static vanilla JS frontend.
Offline 5e data: classes, spells, feats, backgrounds, races, features.

## Features

- Character creation wizard (4 steps: class, stats, skills, spells)
- Full multiclass support (PHB p.164): spell slots, pact magic, third-casters
- ASI/feat slots per class (including Fighter/Rogue special progression)
- Spell management: multiclass slot pool, prepared/known tracking, explorable spell browser
- Token image upload (drag & drop, auto-crop, thumbnail)
- 7 bundled CC0 portrait presets; source and license in `web/data/portraits.json`
- Offline `cz` CLI for sheet CRUD, validation, import/export, and seeded random characters
- Random-character creation from the home page and CLI
- Play-session tracking on sheets: hit points, conditions, exhaustion, inspiration, and notes
- Separate SQLite-backed session history; a new session carries forward the last runtime state
- Sheet equipment management: weapons, armor, proficiency, attack/damage bonuses, and d20/damage rolls
- Weapon attack and damage rolls apply the selected ability modifier, class/race proficiency, and item bonuses
- Ability checks, skills, and saving throws support advantage/disadvantage; results can be logged in the active session
- Derived AC, initiative, and passive Perception are shown on the sheet
- Session combat tracker for initiative order, rounds, participant hit points, and timed conditions
- Versioned weapon/armor dataset with damage dice and source/page references
- Offline D&D 5e Italian dataset: 429 spells, 13 classes, 103 subclasses, 42 feats, etc.
- REST JSON API for full CRUD

## Stack

- **Backend**: C++17, [cpp-httplib](https://github.com/yhirose/cpp-httplib) v0.18.1,
  [nlohmann/json](https://github.com/nlohmann/json) v3.11.3,
  [SQLiteCpp](https://github.com/SRombauts/SQLiteCpp) 3.3.2
- **Build**: CMake ≥ 3.20 (FetchContent, header-only deps)
- **Database**: SQLite (WAL mode, foreign keys, migrations)
- **Frontend**: Static HTML + vanilla JS (no bundlers/frameworks)
- **UI language**: Italian

## Build & Run

```bash
cmake -S . -B build
cmake --build build -j
./build/CharacterZero
# → http://127.0.0.1:8080
```

## Tests

```bash
ctest --test-dir build --output-on-failure
```

The frontend regression and contrast tests are registered when Node.js 18 or newer is available.

Browser E2E tests are opt-in and require Node.js 20 or newer. They use a loopback-only
test server with a temporary SQLite database, removed after the run. Install the test
dependencies and Chromium:

```bash
cd tests/e2e
npm ci
npx playwright install chromium
cd ../..
cmake -S . -B build -DCZ_ENABLE_E2E_TESTS=ON
cmake --build build -j
ctest --test-dir build -L E2E --output-on-failure
```

## Project Structure

```
CMakeLists.txt
src/
  main.cpp                 # entry point
  db/                      # SQLiteCpp wrapper + migrations
  domain/                  # Sheet/game-session entities, repositories, services
  server/                  # Router + JSON alias
web/
  index.html               # sheet list (home)
  new.html                 # character wizard
  sheet.html               # sheet view/edit
  spells.html              # spell browser
  css/                     # design system (dark premium)
  js/                      # vanilla JS widgets
  data/                    # 5e datasets (JSON)
tools/                     # Python offline pipeline
```

## API

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/health` | Health check |
| GET | `/api/schema` | Kind/subtype definitions |
| GET | `/api/sheets` | List all sheets |
| GET | `/api/sheets/:id` | Get sheet |
| POST | `/api/sheets` | Create sheet |
| PUT | `/api/sheets/:id` | Update sheet |
| DELETE | `/api/sheets/:id` | Delete sheet |
| GET | `/api/sheets/:id/game-sessions` | List play sessions |
| POST | `/api/sheets/:id/game-sessions` | Start a session |
| PUT | `/api/sheets/:id/game-sessions/:sessionId` | Update title/runtime state |
| POST | `/api/sheets/:id/game-sessions/:sessionId/end` | End an active session |

## CLI

La CLI `cz` usa lo stesso SQLite e le stesse validazioni dell'API; non richiede
che il server web sia in esecuzione. Per impostazione predefinita usa
`data/characterzero.db`; `--db FILE` permette di selezionare un altro database.

```bash
./build/cz --help
./build/cz list
./build/cz show 1
./build/cz create hero.json
./build/cz update 1 patch.json
./build/cz validate
./build/cz export 1 scheda.json
./build/cz import scheda.json
./build/cz random --seed 42 --level 5 --preview
./build/cz random --seed 42 --level 5
./build/cz session start 1 "La cripta"
./build/cz session list 1
./build/cz session show 1
./build/cz session update 1 runtime.json
./build/cz session end 1
./build/cz update 1 patch.json
./build/cz delete 1 --yes
```

`create` e `import` leggono un file JSON; `update` applica un JSON patch con i
campi `name` e/o `data`. `random` genera un personaggio giocabile di livello
1–20; `--seed` rende il risultato riproducibile e `--preview` non lo salva.
Le sessioni sono persistite fuori da `sheets.data`; la nuova sessione copia
l'ultimo stato concluso e azzera il registro dei tiri. `session update` accetta
un file con `title` e/o `state`.
Le operazioni distruttive richiedono `--yes`.

## Dataset

5e data is stored as JSON in `web/data/` and generated by an offline Python pipeline
that extracts spells, features, and class data from source manuals (OCR/pdftext).
`equipment.json` contiene le proprietà delle armi e delle armature, con fonte e
pagina. See `tools/` for the extraction and correction toolchain.

## Author

Giacomo Trinca — giacomotrinca@gmail.com
