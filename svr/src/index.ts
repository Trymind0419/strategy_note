import { createApp } from './app';
import { openDb } from './db/db';
import { migrate } from './db/migrate';

const db = openDb();
const applied = migrate(db);
if (applied.length) console.log(`Migrations applied: ${applied.join(', ')}`);

const app = createApp(db);
// Read SVR_PORT, not PORT (launch tools may inject PORT, which would break the frontend proxy)
const port = Number(process.env.SVR_PORT ?? 9101);

Bun.serve({ hostname: '0.0.0.0', port, fetch: app.fetch });
console.log(`svr: http://0.0.0.0:${port}`);
