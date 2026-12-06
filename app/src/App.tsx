import { useEffect, useState } from 'react';
import { DevBoardPage } from './pages/DevBoardPage';

/** To be replaced with React Router in Phase 2 */
export function App() {
  const path = window.location.pathname;
  return (
    <>
      <header className="topbar">
        <a href="/" className="brand">
          <img src="/favicon.svg" alt="" width={24} height={24} />
          Strategy Note
        </a>
        <nav>
          <a href="/dev/board">Tactic Board</a>
        </nav>
      </header>
      <main>{path.startsWith('/dev/board') ? <DevBoardPage /> : <HomePage />}</main>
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
