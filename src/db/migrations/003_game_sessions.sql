CREATE TABLE IF NOT EXISTS game_sessions (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    sheet_id   INTEGER NOT NULL REFERENCES sheets(id) ON DELETE CASCADE,
    title      TEXT NOT NULL,
    state      TEXT NOT NULL DEFAULT '{}'
               CHECK (json_valid(state) AND json_type(state) = 'object'),
    started_at TEXT NOT NULL DEFAULT (datetime('now')),
    ended_at   TEXT,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_game_sessions_sheet
    ON game_sessions(sheet_id, id DESC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_game_sessions_one_active_per_sheet
    ON game_sessions(sheet_id)
    WHERE ended_at IS NULL;
