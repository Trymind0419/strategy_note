import type { Database } from 'bun:sqlite';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { openDb } from './db';

const MIGRATIONS_DIR = join(import.meta.dir, 'migrations');

/** Applies migrations/*.sql once each, in filename order */
export function migrate(db: Database): string[] {
  db.exec(`CREATE TABLE IF NOT EXISTS _migrations (
    name TEXT PRIMARY KEY,
    applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);
  const applied = new Set(db.query<{ name: string }, []>('SELECT name FROM _migrations').all().map((r) => r.name));
  const files = readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith('.sql')).sort();
  const done: string[] = [];
  for (const file of files) {
    if (applied.has(file)) continue;
    const sql = readFileSync(join(MIGRATIONS_DIR, file), 'utf8');
    db.transaction(() => {
      db.exec(sql);
      db.query('INSERT INTO _migrations (name) VALUES (?)').run(file);
    })();
    done.push(file);
  }
  return done;
}

if (import.meta.main) {
  const db = openDb();
  const done = migrate(db);
  console.log(done.length ? `Applied: ${done.join(', ')}` : 'No migrations to apply');
  db.close();
}
