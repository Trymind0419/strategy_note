-- Phase 0: base meta table. Domain tables (users, teams, tactics ...) come in Phase 2.
CREATE TABLE IF NOT EXISTS app_meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
INSERT OR IGNORE INTO app_meta (key, value) VALUES ('schema_created_at', CURRENT_TIMESTAMP);
