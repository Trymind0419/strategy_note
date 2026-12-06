import { describe, expect, test } from 'bun:test';
import { createApp } from './app';
import { openDb } from './db/db';
import { migrate } from './db/migrate';

describe('svr basics', () => {
  const db = openDb(':memory:');
  migrate(db);
  const app = createApp(db);

  test('GET /api/health', async () => {
    const res = await app.request('/api/health');
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; sqlite: string };
    expect(body.ok).toBe(true);
    expect(body.sqlite).toBeTruthy();
  });

  test('migrations apply only once', () => {
    expect(migrate(db)).toEqual([]);
    const row = db.query<{ n: number }, []>("SELECT COUNT(*) AS n FROM _migrations").get();
    expect(row?.n).toBe(1);
  });

  test('unknown routes return 404 JSON', async () => {
    const res = await app.request('/api/nope');
    expect(res.status).toBe(404);
  });
});
