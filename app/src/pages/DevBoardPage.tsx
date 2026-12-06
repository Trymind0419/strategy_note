import { applyFormation, emptyDiagram, parseDiagram, samplePlays, type Diagram } from '@jn/shared';
import { useCallback, useRef, useState } from 'react';
import { BoardEditor } from '../board/BoardEditor';
import { BoardPlayer } from '../board/BoardPlayer';

const STORAGE_KEY = 'jn.dev.board';
const SAMPLE_KEY = 'jn.dev.sample';

function savedSampleId(): string | null {
  try {
    return localStorage.getItem(SAMPLE_KEY);
  } catch {
    return null;
  }
}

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
  const [diagram, setDiagram] = useState<Diagram>(() => loadSaved() ?? samplePlays[0]!.diagram);
  // Which example is on the board (null = the user's own edits)
  const [sampleId, setSampleId] = useState<string | null>(() => (loadSaved() ? savedSampleId() : samplePlays[0]!.id));
  const [tab, setTab] = useState<'play' | 'edit'>('play');
  const [editorKey, setEditorKey] = useState(0);
  const [teamColor, setTeamColor] = useState('#1E6FD9');
  const [copied, setCopied] = useState(false);
  // The board as last loaded; the editor reports it once on mount, which is not an edit
  const loadedRef = useRef(diagram);

  const onChange = useCallback((d: Diagram) => {
    if (d === loadedRef.current) return;
    setDiagram(d);
    setSampleId(null);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(d));
      localStorage.removeItem(SAMPLE_KEY);
    } catch {
      /* Editing still works if saving fails */
    }
  }, []);

  const load = (d: Diagram, id: string | null = null) => {
    loadedRef.current = d;
    setDiagram(d);
    setSampleId(id);
    setEditorKey((k) => k + 1);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(d));
      if (id) localStorage.setItem(SAMPLE_KEY, id);
      else localStorage.removeItem(SAMPLE_KEY);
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
          <p className="eyebrow">{import.meta.env.VITE_DEMO === '1' ? 'Live demo · your board is saved in this browser' : 'Dev · Phase 1'}</p>
          <h1>Tactic Board</h1>
        </div>
        <div className="toolbar wrap">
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

      <div className="sample-picker" role="group" aria-label="Example plays">
        <span className="sample-picker-label">Example plays</span>
        {samplePlays.map((s) => (
          <button
            key={s.id}
            type="button"
            className={`chip ${sampleId === s.id ? 'on' : ''}`}
            aria-pressed={sampleId === s.id}
            onClick={() => {
              if (sampleId === s.id) return;
              if (sampleId === null && !window.confirm(`Load "${s.title}"? Your own board will be replaced.`)) return;
              load(s.diagram, s.id);
            }}
          >
            {s.title}
            <span className="chip-level">{s.level}</span>
          </button>
        ))}
      </div>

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
          <BoardPlayer key={editorKey} diagram={diagram} teamColor={teamColor} title={samplePlays.find((s) => s.id === sampleId)?.title ?? 'My play'} />
        </div>
      ) : (
        <BoardEditor key={editorKey} initial={diagram} teamColor={teamColor} onChange={onChange} />
      )}
    </div>
  );
}
