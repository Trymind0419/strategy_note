import { useEffect, useState } from 'react';
import { DevBoardPage } from './pages/DevBoardPage';

/** Static live-demo build (GitHub Pages): no backend, the tactic board is the home page */
export const IS_DEMO = import.meta.env.VITE_DEMO === '1';
const BASE = import.meta.env.BASE_URL;
const REPO_URL = 'https://github.com/Trymind0419/strategy_note';

/** To be replaced with React Router in Phase 2 */
export function App() {
  const path = window.location.pathname;
  return (
    <>
      <header className="topbar">
        <a href={BASE} className="brand">
          <img src={`${BASE}favicon.svg`} alt="" width={24} height={24} />
          Strategy Note
        </a>
        <nav>{IS_DEMO ? <a href={REPO_URL}>GitHub ↗</a> : <a href="/dev/board">Tactic Board</a>}</nav>
      </header>
      <main>{IS_DEMO || path.startsWith('/dev/board') ? <DevBoardPage /> : <HomePage />}</main>
    </>
  );
}

function HomePage() {
  const [health, setHealth] = useState<string>('Checking…');
  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((b: { ok: boolean; sqlite: string }) => setHealth(b.ok ? `Server connected · SQLite ${b.sqlite}` : 'Unexpected server response'))
      .catch(() => setHealth("Can't reach the server (check svr on port 9101)"));
  }, []);
  return (
    <div className="page narrow">
      <h1>Tactics that fit your team, drawn as moving pictures</h1>
      <p className="sub">Coaches draw, players watch, the team builds a playbook.</p>
      <p className="status" data-testid="health">
        {health}
      </p>
      <a className="btn primary" href="/dev/board">
        Open tactic board
      </a>
    </div>
  );
}
