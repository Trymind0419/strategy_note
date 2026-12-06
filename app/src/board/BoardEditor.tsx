import {
  addArrow,
  addFrameAfter,
  addObject,
  addText,
  addZone,
  applyFormation,
  ARROW_KINDS,
  countObjects,
  DIAGRAM_LIMITS,
  FORMATIONS,
  moveFrame,
  moveObject,
  parseDiagram,
  publishIssues,
  removeFrame,
  removeObject,
  removeOverlay,
  stateAtFrame,
  toggleHidden,
  updateFrame,
  updateObject,
  updateOverlay,
  type ArrowKind,
  type Diagram,
  type Formation,
  type Point,
} from '@jn/shared';
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { BoardCanvas, type Selection } from './BoardCanvas';
import { BoardPlayer } from './BoardPlayer';
import { arrowPath, clientToBoard, toSvg } from './geometry';
import { useHistory } from './useHistory';

type Tool = 'select' | 'arrow' | 'zone' | 'text';
type PaletteItem = 'us' | 'them' | 'ball' | 'cone';

const ARROW_LABEL: Record<ArrowKind, string> = { pass: 'Pass', run: 'Run', dribble: 'Dribble', shot: 'Shot', cross: 'Cross' };
const ZONE_COLORS = ['#FFD54F', '#4FC3F7', '#FF8A65', '#AED581', '#FFFFFF'];

type Drag =
  | { type: 'object'; id: string; base: Diagram; offset: Point; moved: boolean }
  | { type: 'overlay'; kind: 'zones' | 'texts'; id: string; base: Diagram; offset: Point; moved: boolean }
  | { type: 'arrowEnd'; id: string; end: 'from' | 'to'; base: Diagram; moved: boolean }
  | { type: 'drawArrow'; from: Point; attachTo: string | null; to: Point }
  | { type: 'drawZone'; from: Point; to: Point };

export interface BoardEditorProps {
  initial: Diagram;
  teamColor?: string;
  onChange?: (d: Diagram) => void;
}

/** Tactic board editor */
export function BoardEditor({ initial, teamColor, onChange }: BoardEditorProps) {
  const hist = useHistory<Diagram>(initial);
  const d = hist.value;
  const [frameIndex, setFrameIndex] = useState(0);
  const [tool, setTool] = useState<Tool>('select');
  const [arrowKind, setArrowKind] = useState<ArrowKind>('pass');
  const [zoneShape, setZoneShape] = useState<'rect' | 'ellipse'>('ellipse');
  const [selected, setSelected] = useState<Selection | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [followArrows, setFollowArrows] = useState(true);
  const [mode, setMode] = useState<'edit' | 'preview'>('edit');
  const [toast, setToast] = useState<string | null>(null);
  const [presetTeam, setPresetTeam] = useState<'us' | 'them'>('us');
  const [presetFormation, setPresetFormation] = useState<Formation>('4-4-2');
  const [dragFrame, setDragFrame] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const labelInputRef = useRef<HTMLInputElement>(null);
  const textInputRef = useRef<HTMLInputElement>(null);

  const fi = Math.min(frameIndex, d.frames.length - 1);
  const frame = d.frames[fi]!;

  useEffect(() => onChange?.(d), [d, onChange]);
  useEffect(() => {
    if (frameIndex !== fi) setFrameIndex(fi);
  }, [fi, frameIndex]);
  // Clear the selection if the selected item disappears (undo, frame change)
  useEffect(() => {
    if (!selected) return;
    const exists =
      selected.kind === 'object' ? d.objects.some((o) => o.id === selected.id) : (frame[selected.kind] as { id: string }[]).some((x) => x.id === selected.id);
    if (!exists) setSelected(null);
  }, [d, frame, selected]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  const validation = useMemo(() => parseDiagram(d), [d]);
  const captionIssues = useMemo(() => publishIssues(d), [d]);
  const counts = countObjects(d);

  const commit = useCallback((next: Diagram | string, key?: string) => {
    if (typeof next === 'string') {
      setToast(next);
      return false;
    }
    hist.commit(next, key);
    return true;
  }, [hist]);

  const pointFromEvent = (e: { clientX: number; clientY: number }): Point =>
    svgRef.current ? clientToBoard(svgRef.current, e.clientX, e.clientY) : { x: 50, y: 50 };

  const capture = (e: ReactPointerEvent) => {
    try {
      svgRef.current?.setPointerCapture(e.pointerId);
    } catch {
      /* May fail in some environments; harmless */
    }
  };

  // ---------- Palette ----------
  const nextLabel = (team: 'us' | 'them') => {
    const used = new Set(d.objects.filter((o) => o.type === 'player' && o.team === team).map((o) => (o.type === 'player' ? o.label : '')));
    for (let n = 1; n < 100; n++) if (!used.has(String(n))) return String(n);
    return '?';
  };

  const addFromPalette = (item: PaletteItem, at?: Point) => {
    const base = d.pitch.view === 'half' ? 75 : 50;
    const jitter = (counts.us + counts.them + counts.cone) % 6;
    const p = at ?? { x: base + jitter * 2 - 5, y: 50 + jitter * 3 - 7 };
    const obj =
      item === 'us' || item === 'them'
        ? { type: 'player' as const, team: item, label: nextLabel(item), name: '', isGK: false, memberId: null }
        : { type: item };
    const r = addObject(d, obj, p);
    if (!r.ok) {
      setToast(r.reason);
      return;
    }
    hist.commit(r.diagram);
    setSelected({ kind: 'object', id: r.id });
    setTool('select');
  };

  const onPaletteDragStart = (e: DragEvent, item: PaletteItem) => {
    e.dataTransfer.setData('application/x-board-item', item);
    e.dataTransfer.effectAllowed = 'copy';
  };
  const onBoardDrop = (e: DragEvent) => {
    const item = e.dataTransfer.getData('application/x-board-item') as PaletteItem;
    if (!item) return;
    e.preventDefault();
    addFromPalette(item, pointFromEvent(e));
  };

  // ---------- Board pointer ----------
  const onObjectPointerDown = (e: ReactPointerEvent, id: string) => {
    if (mode !== 'edit') return;
    e.stopPropagation();
    const p = pointFromEvent(e);
    const pos = frame.positions[id] ?? p;
    if (tool === 'arrow') {
      capture(e);
      setDrag({ type: 'drawArrow', from: pos, attachTo: id, to: pos });
      return;
    }
    if (tool !== 'select') {
      onBackgroundPointerDown(e);
      return;
    }
    capture(e);
    setSelected({ kind: 'object', id });
    setDrag({ type: 'object', id, base: d, offset: { x: pos.x - p.x, y: pos.y - p.y }, moved: false });
  };

  const onOverlayPointerDown = (e: ReactPointerEvent, kind: 'arrows' | 'zones' | 'texts', id: string) => {
    if (mode !== 'edit') return;
    if (tool !== 'select') return; // With other tools, treat it as a background click
    e.stopPropagation();
    setSelected({ kind, id });
    if (kind === 'arrows') return;
    const item = (frame[kind] as { id: string; x: number; y: number }[]).find((x) => x.id === id);
    if (!item) return;
    const p = pointFromEvent(e);
    capture(e);
    setDrag({ type: 'overlay', kind, id, base: d, offset: { x: item.x - p.x, y: item.y - p.y }, moved: false });
  };

  const onArrowHandleDown = (e: ReactPointerEvent, id: string, end: 'from' | 'to') => {
    e.stopPropagation();
    capture(e);
    setDrag({ type: 'arrowEnd', id, end, base: d, moved: false });
  };

  function onBackgroundPointerDown(e: ReactPointerEvent) {
    if (mode !== 'edit') return;
    const p = pointFromEvent(e);
    if (tool === 'select') {
      setSelected(null);
    } else if (tool === 'arrow') {
      capture(e);
      setDrag({ type: 'drawArrow', from: p, attachTo: null, to: p });
    } else if (tool === 'zone') {
      capture(e);
      setDrag({ type: 'drawZone', from: p, to: p });
    } else if (tool === 'text') {
      const r = addText(d, fi, { x: p.x, y: p.y, text: 'Note' });
      if (commit(r) && typeof r !== 'string') {
        const added = r.frames[fi]!.texts.at(-1)!;
        setSelected({ kind: 'texts', id: added.id });
        setTool('select');
        setTimeout(() => textInputRef.current?.select(), 0);
      }
    }
  }

  const onPointerMove = (e: ReactPointerEvent) => {
    if (!drag) return;
    const p = pointFromEvent(e);
    switch (drag.type) {
      case 'object': {
        hist.replace(moveObject(d, fi, drag.id, { x: p.x + drag.offset.x, y: p.y + drag.offset.y }));
        if (!drag.moved) setDrag({ ...drag, moved: true });
        break;
      }
      case 'overlay': {
        hist.replace(updateOverlay(d, fi, drag.kind, drag.id, { x: round(p.x + drag.offset.x), y: round(p.y + drag.offset.y) }));
        if (!drag.moved) setDrag({ ...drag, moved: true });
        break;
      }
      case 'arrowEnd': {
        hist.replace(updateOverlay(d, fi, 'arrows', drag.id, { [drag.end]: { x: round(p.x), y: round(p.y) } }));
        if (!drag.moved) setDrag({ ...drag, moved: true });
        break;
      }
      case 'drawArrow':
      case 'drawZone':
        setDrag({ ...drag, to: p });
        break;
    }
  };

  const onPointerUp = () => {
    if (!drag) return;
    if ((drag.type === 'object' || drag.type === 'overlay' || drag.type === 'arrowEnd') && drag.moved) {
      hist.checkpoint(drag.base);
    } else if (drag.type === 'drawArrow') {
      if (Math.hypot(drag.to.x - drag.from.x, drag.to.y - drag.from.y) > 2) {
        const r = addArrow(d, fi, {
          kind: arrowKind,
          from: drag.from,
          to: drag.to,
          curve: arrowKind === 'cross' ? 0.3 : 0,
          attachTo: drag.attachTo,
        });
        if (commit(r) && typeof r !== 'string') setSelected({ kind: 'arrows', id: r.frames[fi]!.arrows.at(-1)!.id });
      }
    } else if (drag.type === 'drawZone') {
      const w = Math.abs(drag.to.x - drag.from.x);
      const h = Math.abs(drag.to.y - drag.from.y);
      if (w > 2 && h > 2) {
        const r = addZone(d, fi, {
          shape: zoneShape,
          x: round((drag.from.x + drag.to.x) / 2),
          y: round((drag.from.y + drag.to.y) / 2),
          w: round(w),
          h: round(h),
          color: ZONE_COLORS[0]!,
        });
        if (commit(r) && typeof r !== 'string') setSelected({ kind: 'zones', id: r.frames[fi]!.zones.at(-1)!.id });
      }
    }
    setDrag(null);
  };

  // ---------- Edit selection ----------
  const deleteSelected = useCallback(() => {
    if (!selected) return;
    if (selected.kind === 'object') {
      const o = d.objects.find((x) => x.id === selected.id);
      const name = o?.type === 'player' ? `player ${o.label}` : o?.type === 'ball' ? 'the ball' : 'the cone';
      if (!window.confirm(`Delete ${name} from every step?`)) return;
      hist.commit(removeObject(d, selected.id));
    } else {
      hist.commit(removeOverlay(d, fi, selected.kind, selected.id));
    }
    setSelected(null);
  }, [selected, d, fi, hist]);

  // ---------- Frames ----------
  const addNextFrame = () => {
    const r = addFrameAfter(d, fi, followArrows);
    if (!r.ok) {
      setToast(r.reason);
      return;
    }
    hist.commit(r.diagram);
    setFrameIndex(r.index);
    setSelected(null);
  };
  const deleteFrame = (i: number) => {
    if (d.frames.length <= 1) {
      setToast('A play needs at least one step');
      return;
    }
    if (!window.confirm(`Delete step ${i + 1}?`)) return;
    hist.commit(removeFrame(d, i));
    setFrameIndex(Math.max(0, Math.min(i, d.frames.length - 2)));
  };
  const reorder = (from: number, to: number) => {
    if (to < 0 || to >= d.frames.length || from === to) return;
    hist.commit(moveFrame(d, from, to));
    setFrameIndex(to);
  };

  const applyPreset = () => {
    const has = d.objects.some((o) => o.type === 'player' && o.team === presetTeam);
    if (has && !window.confirm(`Remove all ${presetTeam === 'us' ? 'our' : 'opponent'} players and line up in ${presetFormation}?`)) return;
    hist.commit(applyFormation(d, presetTeam, presetFormation));
    setSelected(null);
  };

  // ---------- Keyboard ----------
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (mode !== 'edit') return;
      const t = e.target as HTMLElement;
      const typing = t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z' && !typing) {
        e.preventDefault();
        if (e.shiftKey) hist.redo();
        else hist.undo();
      } else if (mod && e.key.toLowerCase() === 'y' && !typing) {
        e.preventDefault();
        hist.redo();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && !typing && selected) {
        e.preventDefault();
        deleteSelected();
      } else if (e.key === 'Escape') {
        setDrag(null);
        setSelected(null);
        setTool('select');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, hist, selected, deleteSelected]);

  // ---------- Drawing preview + arrow handles ----------
  const draft = (() => {
    if (drag?.type === 'drawArrow') {
      return <path d={arrowPath({ kind: arrowKind, from: drag.from, to: drag.to, curve: arrowKind === 'cross' ? 0.3 : 0 })} stroke="#FFFFFF" strokeOpacity={0.7} strokeWidth={0.4} strokeDasharray="0.6 0.4" fill="none" pointerEvents="none" />;
    }
    if (drag?.type === 'drawZone') {
      const a = toSvg(drag.from);
      const b = toSvg(drag.to);
      return <rect x={Math.min(a.x, b.x)} y={Math.min(a.y, b.y)} width={Math.abs(b.x - a.x)} height={Math.abs(b.y - a.y)} fill="#FFD54F" fillOpacity={0.25} stroke="#FFFFFF" strokeWidth={0.2} strokeDasharray="0.6 0.4" pointerEvents="none" />;
    }
    if (selected?.kind === 'arrows' && mode === 'edit') {
      const a = frame.arrows.find((x) => x.id === selected.id);
      if (!a) return null;
      return (
        <g>
          {(['from', 'to'] as const).map((end) => {
            const c = toSvg(a[end]);
            return (
              <circle
                key={end}
                cx={c.x}
                cy={c.y}
                r={0.9}
                fill="#FFFFFF"
                stroke="#111"
                strokeWidth={0.2}
                style={{ cursor: 'crosshair' }}
                data-handle={end}
                onPointerDown={(e) => onArrowHandleDown(e, a.id, end)}
              />
            );
          })}
        </g>
      );
    }
    return null;
  })();

  const selObject = selected?.kind === 'object' ? d.objects.find((o) => o.id === selected.id) : undefined;
  const selArrow = selected?.kind === 'arrows' ? frame.arrows.find((a) => a.id === selected.id) : undefined;
  const selZone = selected?.kind === 'zones' ? frame.zones.find((z) => z.id === selected.id) : undefined;
  const selText = selected?.kind === 'texts' ? frame.texts.find((t) => t.id === selected.id) : undefined;

  if (mode === 'preview') {
    return (
      <div className="editor">
        <div className="editor-topbar">
          <strong>Preview</strong>
          <button type="button" className="btn" onClick={() => setMode('edit')}>
            Back to editing
          </button>
        </div>
        <BoardPlayer diagram={d} teamColor={teamColor} autoPlay />
      </div>
    );
  }

  return (
    <div className="editor">
      <div className="editor-topbar">
        <div className="toolbar" role="toolbar" aria-label="Tools">
          {(
            [
              ['select', 'Select / Move'],
              ['arrow', 'Arrow'],
              ['zone', 'Zone'],
              ['text', 'Text'],
            ] as const
          ).map(([t, label]) => (
            <button key={t} type="button" className={`tool-btn ${tool === t ? 'on' : ''}`} aria-pressed={tool === t} onClick={() => setTool(t)} data-tool={t}>
              {label}
            </button>
          ))}
          {tool === 'arrow' && (
            <select value={arrowKind} onChange={(e) => setArrowKind(e.target.value as ArrowKind)} aria-label="Arrow type" data-testid="arrow-kind">
              {ARROW_KINDS.map((k) => (
                <option key={k} value={k}>
                  {ARROW_LABEL[k]}
                </option>
              ))}
            </select>
          )}
          {tool === 'zone' && (
            <select value={zoneShape} onChange={(e) => setZoneShape(e.target.value as 'rect' | 'ellipse')} aria-label="Zone shape">
              <option value="ellipse">Ellipse</option>
              <option value="rect">Rectangle</option>
            </select>
          )}
        </div>
        <div className="toolbar">
          <button type="button" className="btn" onClick={hist.undo} disabled={!hist.canUndo} title="Undo (Ctrl+Z)">
            ↶ Undo
          </button>
          <button type="button" className="btn" onClick={hist.redo} disabled={!hist.canRedo} title="Redo (Ctrl+Shift+Z)">
            ↷ Redo
          </button>
          <button type="button" className="btn primary" onClick={() => setMode('preview')} data-testid="preview">
            ▶ Preview
          </button>
        </div>
      </div>

      <div className="editor-body">
        {/* Left: palette and presets */}
        <aside className="editor-side palette" aria-label="Add">
          <h3>Add</h3>
          <p className="hint">Click to add, or drag onto the pitch</p>
          <div className="palette-grid">
            {(
              [
                ['us', 'Our player', counts.us, DIAGRAM_LIMITS.playersPerTeam],
                ['them', 'Opponent', counts.them, DIAGRAM_LIMITS.playersPerTeam],
                ['ball', 'Ball', counts.ball, DIAGRAM_LIMITS.balls],
                ['cone', 'Cone', counts.cone, DIAGRAM_LIMITS.cones],
              ] as const
            ).map(([item, label, n, max]) => (
              <button
                key={item}
                type="button"
                className={`palette-item ${item}`}
                draggable
                onDragStart={(e) => onPaletteDragStart(e, item)}
                onClick={() => addFromPalette(item)}
                disabled={n >= max}
                data-palette={item}
              >
                <span className={`swatch ${item}`} style={item === 'us' && teamColor ? { background: teamColor } : undefined} />
                {label}
                <small>
                  {n}/{max}
                </small>
              </button>
            ))}
          </div>

          <h3>Formation</h3>
          <div className="preset">
            <select value={presetTeam} onChange={(e) => setPresetTeam(e.target.value as 'us' | 'them')} aria-label="Team">
              <option value="us">Our team</option>
              <option value="them">Opponent</option>
            </select>
            <select value={presetFormation} onChange={(e) => setPresetFormation(e.target.value as Formation)} aria-label="Formation">
              {FORMATIONS.map((f) => (
                <option key={f}>{f}</option>
              ))}
            </select>
            <button type="button" className="btn" onClick={applyPreset} data-testid="apply-preset">
              Apply
            </button>
          </div>

          <h3>Pitch</h3>
          <div className="segmented" role="radiogroup" aria-label="Pitch view">
            {(
              [
                ['full', 'Full pitch'],
                ['half', 'Attacking half'],
              ] as const
            ).map(([v, label]) => (
              <button key={v} type="button" role="radio" aria-checked={d.pitch.view === v} className={d.pitch.view === v ? 'on' : ''} onClick={() => hist.commit({ ...d, pitch: { ...d.pitch, view: v } })}>
                {label}
              </button>
            ))}
          </div>
        </aside>

        {/* Center: tactic board */}
        <div className="editor-stage">
          <div className="board-stage" onDragOver={(e) => e.preventDefault()} onDrop={onBoardDrop}>
            <BoardCanvas
              diagram={d}
              state={stateAtFrame(d, fi)}
              teamColor={teamColor}
              selected={selected}
              svgRef={svgRef}
              draft={draft}
              onObjectPointerDown={onObjectPointerDown}
              onObjectDoubleClick={(id) => {
                setSelected({ kind: 'object', id });
                setTimeout(() => labelInputRef.current?.select(), 0);
              }}
              onOverlayPointerDown={onOverlayPointerDown}
              className={`editing tool-${tool}`}
              svgProps={{
                onPointerDown: onBackgroundPointerDown,
                onPointerMove,
                onPointerUp,
                onPointerCancel: onPointerUp,
                style: { touchAction: 'none' },
              }}
            />
          </div>
          <div className="board-caption">
            <span className="board-caption-step">Step {fi + 1}</span>
            <span>{frame.caption || 'Add a caption for this step'}</span>
          </div>

          {/* Selected item properties */}
          <div className="inspector" aria-label="Selected item">
            {!selected && <p className="hint">Click an item to edit it here. Double-click a player to change their number.</p>}
            {selObject?.type === 'player' && (
              <div className="inspector-row">
                <strong>{selObject.team === 'us' ? 'Our' : 'Opponent'} player</strong>
                <label>
                  Number
                  <input
                    ref={labelInputRef}
                    value={selObject.label}
                    maxLength={DIAGRAM_LIMITS.labelMax}
                    onChange={(e) => hist.commit(updateObject(d, selObject.id, { label: e.target.value }), `label-${selObject.id}`)}
                    data-testid="label-input"
                  />
                </label>
                <label>
                  Name
                  <input
                    value={selObject.name}
                    maxLength={DIAGRAM_LIMITS.nameMax}
                    placeholder="Optional"
                    onChange={(e) => hist.commit(updateObject(d, selObject.id, { name: e.target.value }), `name-${selObject.id}`)}
                  />
                </label>
                <label className="check">
                  <input type="checkbox" checked={selObject.isGK} onChange={(e) => hist.commit(updateObject(d, selObject.id, { isGK: e.target.checked }))} />
                  Goalkeeper
                </label>
                <HiddenToggle d={d} fi={fi} id={selObject.id} onCommit={hist.commit} />
                <button type="button" className="btn danger" onClick={deleteSelected}>
                  Delete
                </button>
              </div>
            )}
            {selObject && selObject.type !== 'player' && (
              <div className="inspector-row">
                <strong>{selObject.type === 'ball' ? 'Ball' : 'Cone'}</strong>
                <HiddenToggle d={d} fi={fi} id={selObject.id} onCommit={hist.commit} />
                <button type="button" className="btn danger" onClick={deleteSelected}>
                  Delete
                </button>
              </div>
            )}
            {selArrow && (
              <div className="inspector-row">
                <strong>Arrow</strong>
                <label>
                  Type
                  <select value={selArrow.kind} onChange={(e) => hist.commit(updateOverlay(d, fi, 'arrows', selArrow.id, { kind: e.target.value as ArrowKind }))}>
                    {ARROW_KINDS.map((k) => (
                      <option key={k} value={k}>
                        {ARROW_LABEL[k]}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Curve
                  <input
                    type="range"
                    min={-1}
                    max={1}
                    step={0.05}
                    value={selArrow.curve}
                    onChange={(e) => hist.commit(updateOverlay(d, fi, 'arrows', selArrow.id, { curve: Number(e.target.value) }), `curve-${selArrow.id}`)}
                  />
                </label>
                <span className="hint">Drag the white dots to move the ends</span>
                <button type="button" className="btn danger" onClick={deleteSelected}>
                  Delete
                </button>
              </div>
            )}
            {selZone && (
              <div className="inspector-row">
                <strong>Zone</strong>
                <label>
                  Shape
                  <select value={selZone.shape} onChange={(e) => hist.commit(updateOverlay(d, fi, 'zones', selZone.id, { shape: e.target.value as 'rect' | 'ellipse' }))}>
                    <option value="ellipse">Ellipse</option>
                    <option value="rect">Rectangle</option>
                  </select>
                </label>
                <div className="swatches" role="radiogroup" aria-label="Zone color">
                  {ZONE_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      role="radio"
                      aria-checked={selZone.color === c}
                      aria-label={c}
                      className={`color-dot ${selZone.color === c ? 'on' : ''}`}
                      style={{ background: c }}
                      onClick={() => hist.commit(updateOverlay(d, fi, 'zones', selZone.id, { color: c }))}
                    />
                  ))}
                </div>
                <label>
                  Width
                  <input type="range" min={2} max={100} value={selZone.w} onChange={(e) => hist.commit(updateOverlay(d, fi, 'zones', selZone.id, { w: Number(e.target.value) }), `zw-${selZone.id}`)} />
                </label>
                <label>
                  Height
                  <input type="range" min={2} max={100} value={selZone.h} onChange={(e) => hist.commit(updateOverlay(d, fi, 'zones', selZone.id, { h: Number(e.target.value) }), `zh-${selZone.id}`)} />
                </label>
                <button type="button" className="btn danger" onClick={deleteSelected}>
                  Delete
                </button>
              </div>
            )}
            {selText && (
              <div className="inspector-row">
                <strong>Text</strong>
                <label>
                  Content
                  <input
                    ref={textInputRef}
                    value={selText.text}
                    maxLength={DIAGRAM_LIMITS.textMax}
                    onChange={(e) => hist.commit(updateOverlay(d, fi, 'texts', selText.id, { text: e.target.value }), `text-${selText.id}`)}
                  />
                </label>
                <button type="button" className="btn danger" onClick={deleteSelected}>
                  Delete
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right: steps (frames) */}
        <aside className="editor-side frames" aria-label="Steps">
          <h3>
            Steps <small>{d.frames.length}/{DIAGRAM_LIMITS.frames.max}</small>
          </h3>
          <ol className="frame-list">
            {d.frames.map((f, i) => (
              <li
                key={f.id}
                className={`frame-item ${i === fi ? 'current' : ''} ${dragFrame === i ? 'dragging' : ''}`}
                onDragOver={(e) => {
                  if (dragFrame !== null) e.preventDefault();
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragFrame !== null) reorder(dragFrame, i);
                  setDragFrame(null);
                }}
                onDragEnd={() => setDragFrame(null)}
                onClick={() => {
                  setFrameIndex(i);
                  setSelected(null);
                }}
                data-frame={i}
              >
                <div
                  className="frame-head"
                  draggable
                  onDragStart={(e) => {
                    setDragFrame(i);
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', String(i));
                  }}
                  onDragEnd={() => setDragFrame(null)}
                  title="Drag to reorder"
                >
                  <span className="step-no">{i + 1}</span>
                  <span className="drag-grip" aria-hidden>⋮⋮</span>
                  <span className="frame-actions">
                    <button type="button" className="icon-btn sm" onClick={(e) => (e.stopPropagation(), reorder(i, i - 1))} disabled={i === 0} aria-label={`Move step ${i + 1} up`}>
                      ↑
                    </button>
                    <button type="button" className="icon-btn sm" onClick={(e) => (e.stopPropagation(), reorder(i, i + 1))} disabled={i === d.frames.length - 1} aria-label={`Move step ${i + 1} down`}>
                      ↓
                    </button>
                    <button type="button" className="icon-btn sm danger" onClick={(e) => (e.stopPropagation(), deleteFrame(i))} aria-label={`Delete step ${i + 1}`}>
                      ✕
                    </button>
                  </span>
                </div>
                <textarea
                  value={f.caption}
                  maxLength={DIAGRAM_LIMITS.captionMax}
                  placeholder="Who does what in this step? (e.g. 7 dribbles to the byline)"
                  rows={2}
                  onFocus={() => setFrameIndex(i)}
                  onChange={(e) => hist.commit(updateFrame(d, i, { caption: e.target.value }), `caption-${f.id}`)}
                  aria-label={`Step ${i + 1} caption`}
                />
                <label className="duration">
                  Duration
                  <input
                    type="number"
                    min={DIAGRAM_LIMITS.durationMs.min / 1000}
                    max={DIAGRAM_LIMITS.durationMs.max / 1000}
                    step={0.1}
                    value={f.durationMs / 1000}
                    onChange={(e) => {
                      const ms = Math.round(Number(e.target.value) * 1000);
                      if (ms >= DIAGRAM_LIMITS.durationMs.min && ms <= DIAGRAM_LIMITS.durationMs.max) hist.commit(updateFrame(d, i, { durationMs: ms }), `dur-${f.id}`);
                    }}
                  />
                  s
                </label>
              </li>
            ))}
          </ol>
          <button type="button" className="btn primary block" onClick={addNextFrame} disabled={d.frames.length >= DIAGRAM_LIMITS.frames.max} data-testid="add-frame">
            + Add next step
          </button>
          <label className="check">
            <input type="checkbox" checked={followArrows} onChange={(e) => setFollowArrows(e.target.checked)} />
            Move along arrows
          </label>

          <div className={`validation ${validation.ok && captionIssues.length === 0 ? 'ok' : 'warn'}`} data-testid="validation">
            {validation.ok ? (captionIssues.length === 0 ? '✓ Ready to publish' : `To publish: ${captionIssues.join(', ')}`) : `Fix ${validation.errors.length} issue(s): ${validation.errors.slice(0, 3).join(' / ')}`}
          </div>
        </aside>
      </div>

      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}

function HiddenToggle({ d, fi, id, onCommit }: { d: Diagram; fi: number; id: string; onCommit: (d: Diagram) => void }) {
  const hidden = d.frames[fi]?.hidden.includes(id) ?? false;
  return (
    <label className="check">
      <input type="checkbox" checked={hidden} onChange={() => onCommit(toggleHidden(d, fi, id))} />Hide in this step
    </label>
  );
}

const round = (v: number) => Math.round(v * 10) / 10;
