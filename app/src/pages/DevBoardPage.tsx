import { applyFormation, cutbackSample, emptyDiagram, parseDiagram, type Diagram } from '@jn/shared';
import { useCallback, useState } from 'react';
import { BoardEditor } from '../board/BoardEditor';
import { BoardPlayer } from '../board/BoardPlayer';

const STORAGE_KEY = 'jn.dev.board';

function loadSaved(): Diagram | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const r = parseDiagram(raw);
    return r.ok ? r.diagram : null;
  } catch {
    return null;
  }
}

/** Dev tactic board page (Phase 1) — exercises editing and playback with local state, no DB */
export function DevBoardPage() {
  const [diagram, setDiagram] = useState<Diagram>(() => loadSaved() ?? cutbackSample);
  const [tab, setTab] = useState<'play' | 'edit'>('play');
  const [editorKey, setEditorKey] = useState(0);
  const [teamColor, setTeamColor] = useState('#1E6FD9');
  const [copied, setCopied] = useState(false);

  const onChange = useCallback((d: Diagram) => {
    setDiagram(d);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(d));
    } catch {
      /* Editing still works if saving fails */
    }
  }, []);

  const load = (d: Diagram) => {
    setDiagram(d);
    setEditorKey((k) => k + 1);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(d));
    } catch {
      /* ignore */
    }
  };

  const copyJson = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(diagram, null, 2));
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* No clipboard permission */
    }
  };

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow">Dev · Phase 1</p>
          <h1>Tactic Board</h1>
        </div>
        <div className="toolbar wrap">
          <button type="button" className="btn" onClick={() => window.confirm('Load the cutback sample? Your current board will be lost.') && load(cutbackSample)}>
            Load sample
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => window.confirm('Start a new board with 4-4-2 vs 4-4-2? Your current board will be lost.') && load(applyFormation(applyFormation(emptyDiagram(), 'us', '4-4-2'), 'them', '4-4-2'))}
          >
            New 4-4-2
          </button>
          <button type="button" className="btn" onClick={copyJson}>
            {copied ? 'Copied' : 'Copy JSON'}
          </button>
          <label className="color-pick">
            Team color
            <input type="color" value={teamColor} onChange={(e) => setTeamColor(e.target.value.toUpperCase())} />
          </label>
        </div>
      </header>

      <div className="tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'play'} className={tab === 'play' ? 'on' : ''} onClick={() => setTab('play')}>
          View
        </button>
        <button type="button" role="tab" aria-selected={tab === 'edit'} className={tab === 'edit' ? 'on' : ''} onClick={() => setTab('edit')}>
          Edit
        </button>
      </div>

      {tab === 'play' ? (
        <div className="detail-layout">
          <BoardPlayer diagram={diagram} teamColor={teamColor} title="Cutback after reaching the byline" />
        </div>
      ) : (
        <BoardEditor key={editorKey} initial={diagram} teamColor={teamColor} onChange={onChange} />
      )}
    </div>
  );
}
