import type { Database } from 'bun:sqlite';
import { Hono } from 'hono';
import { cors } from 'hono/cors';

export function createApp(db: Database) {
  const app = new Hono();

  // Dev: allow any origin / production: only APP_ORIGIN
  const origin = process.env.NODE_ENV === 'production' && process.env.APP_ORIGIN ? process.env.APP_ORIGIN : '*';
  app.use('/api/*', cors({ origin, credentials: origin !== '*' }));

  app.get('/api/health', (c) => {
    const row = db.query<{ v: string }, []>('SELECT sqlite_version() AS v').get();
    return c.json({ ok: true, service: 'jakjeon-note', sqlite: row?.v ?? null, time: new Date().toISOString() });
  });

  app.notFound((c) => c.json({ error: 'Not found' }, 404));
  app.onError((err, c) => {
    console.error(err);
    return c.json({ error: 'Something went wrong. Please try again shortly.' }, 500);
  });

  return app;
}
