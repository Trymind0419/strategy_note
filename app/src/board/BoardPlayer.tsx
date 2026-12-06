import { frameStartTime, stateAt, stateAtFrame, totalDuration, type Diagram } from '@jn/shared';
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { BoardCanvas } from './BoardCanvas';

export interface BoardPlayerProps {
  diagram: Diagram;
  teamColor?: string;
  highlightMemberId?: number | null;
  /** Show the step list (click a step → jump to that frame) */
  showSteps?: boolean;
  autoPlay?: boolean;
  title?: string;
}

const SPEEDS = [0.5, 1, 1.5, 2] as const;

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)').matches : false,
  );
  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const on = () => setReduced(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return reduced;
}

/** Tactic board player */
export function BoardPlayer({ diagram, teamColor, highlightMemberId, showSteps = true, autoPlay = false, title }: BoardPlayerProps) {
  const total = useMemo(() => totalDuration(diagram), [diagram]);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(autoPlay);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(1);
  const [loop, setLoop] = useState(false);
  const reduced = usePrefersReducedMotion();
  const timeRef = useRef(0);
  timeRef.current = time;

  // If the board changes (edit → preview, etc.), clamp time into range
  useEffect(() => {
    if (timeRef.current > total) setTime(total);
  }, [total]);

  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    let cur = timeRef.current >= total ? 0 : timeRef.current;
    const tick = (now: number) => {
      cur += (now - last) * speed;
      last = now;
      if (cur >= total) {
        if (loop) cur = 0;
        else {
          setTime(total);
          setPlaying(false);
          return;
        }
      }
      setTime(cur);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, speed, loop, total]);

  const live = stateAt(diagram, time);
  // With reduced motion, switch frame by frame without interpolation
  const state = reduced ? stateAtFrame(diagram, live.frameIndex) : live;
  const frameIndex = live.frameIndex;
  const frame = diagram.frames[frameIndex]!;
  const last = diagram.frames.length - 1;

  const goFrame = useCallback(
    (i: number) => {
      const idx = Math.min(Math.max(0, i), diagram.frames.length - 1);
      setPlaying(false);
      setTime(frameStartTime(diagram, idx));
    },
    [diagram],
  );

  const togglePlay = () => {
    if (!playing && time >= total) setTime(0);
    setPlaying((p) => !p);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement).tagName === 'INPUT' || (e.target as HTMLElement).tagName === 'SELECT') return;
    if (e.key === ' ') {
      e.preventDefault();
      togglePlay();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      goFrame(frameIndex - 1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      goFrame(frameIndex + 1);
    }
  };

  return (
    <div className="board-player" tabIndex={0} onKeyDown={onKeyDown} aria-label="Tactic board player (Space: play/pause, Left/Right arrows: previous/next step)">
      <div className="board-stage">
        <BoardCanvas diagram={diagram} state={state} teamColor={teamColor} highlightMemberId={highlightMemberId} title={title} />
      </div>

      <div className="board-caption" aria-live="polite">
        <span className="board-caption-step">Step {frameIndex + 1}</span>
        <span>{frame.caption || 'No caption'}</span>
      </div>

      <div className="board-controls">
        <button type="button" className="icon-btn" onClick={() => goFrame(0)} aria-label="Restart" title="Restart">⏮</button>
        <button type="button" className="icon-btn" onClick={() => goFrame(frameIndex - 1)} disabled={frameIndex === 0 && time === 0} aria-label="Previous step" title="Previous step">◀</button>
        <button type="button" className="icon-btn play" onClick={togglePlay} aria-label={playing ? 'Pause' : 'Play'} title={playing ? 'Pause' : 'Play'} data-testid="play">
          {playing ? '❚❚' : '▶'}
        </button>
        <button type="button" className="icon-btn" onClick={() => goFrame(frameIndex + 1)} disabled={frameIndex === last} aria-label="Next step" title="Next step">▶▏</button>
        <input
          className="board-progress"
          type="range"
          min={0}
          max={total}
          step={10}
          value={Math.round(time)}
          onChange={(e) => {
            setPlaying(false);
            setTime(Number(e.target.value));
          }}
          aria-label="Playback position"
        />
        <select value={speed} onChange={(e) => setSpeed(Number(e.target.value) as (typeof SPEEDS)[number])} aria-label="Playback speed" className="speed-select">
          {SPEEDS.map((s) => (
            <option key={s} value={s}>
              {s}×
            </option>
          ))}
        </select>
        <button type="button" className={`icon-btn ${loop ? 'on' : ''}`} onClick={() => setLoop((l) => !l)} aria-pressed={loop} aria-label="Loop" title="Loop">
          ↻
        </button>
      </div>

      {showSteps && (
        <ol className="step-list" aria-label="Steps">
          {diagram.frames.map((f, i) => (
            <li key={f.id}>
              <button type="button" className={`step-item ${i === frameIndex ? 'current' : ''}`} onClick={() => goFrame(i)} aria-current={i === frameIndex ? 'step' : undefined}>
                <span className="step-no">{i + 1}</span>
                <span className="step-text">{f.caption || 'No caption'}</span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
