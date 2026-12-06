import { Database } from 'bun:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

/** Default DB location: data/app.db at the project root */
const DEFAULT_PATH = resolve(import.meta.dir, '../../../data/app.db');

export function openDb(path = process.env.DATABASE_PATH ?? DEFAULT_PATH): Database {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new Database(path, { create: true, strict: true });
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  return db;
}
