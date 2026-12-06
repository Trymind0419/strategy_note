import type { Diagram, PlaybackState } from '@jn/shared';
import { useId, type PointerEvent as ReactPointerEvent, type ReactNode, type Ref, type SVGProps } from 'react';
import { arrowPath, PITCH_H, PITCH_W, sx, sy, toSvg, viewBoxFor, type Orientation } from './geometry';

export type Selection =
  | { kind: 'object'; id: string }
  | { kind: 'arrows' | 'zones' | 'texts'; id: string };

export interface BoardCanvasProps {
  diagram: Diagram;
  state: PlaybackState;
  teamColor?: string;
  opponentColor?: string;
  /** Viewer's member id — highlights their linked token (S5) */
  highlightMemberId?: number | null;
  selected?: Selection | null;
  /** Editor drawing preview */
  draft?: ReactNode;
  svgRef?: Ref<SVGSVGElement>;
  /** auto: portrait for the attacking-half view, landscape for the full pitch */
  orientation?: 'auto' | Orientation;
  onObjectPointerDown?: (e: ReactPointerEvent, id: string) => void;
  onObjectDoubleClick?: (id: string) => void;
  onOverlayPointerDown?: (e: ReactPointerEvent, kind: 'arrows' | 'zones' | 'texts', id: string) => void;
  svgProps?: SVGProps<SVGSVGElement>;
  className?: string;
  title?: string;
}

const DEFAULT_TEAM = '#1E6FD9';
const DEFAULT_OPP = '#E04545';
const OPP_FALLBACK = '#F2B705';

function hexToRgb(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}
function colorDistance(a: string, b: string) {
  const x = hexToRgb(a);
  const y = hexToRgb(b);
  return Math.hypot(x.r - y.r, x.g - y.g, x.b - y.b);
}
/** Token text color: black on light backgrounds (keeps contrast) */
export function textOn(hex: string) {
  const { r, g, b } = hexToRgb(hex);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.6 ? '#111111' : '#FFFFFF';
}
export function opponentColorFor(team: string, opp = DEFAULT_OPP) {
  return colorDistance(team, opp) < 120 ? OPP_FALLBACK : opp;
}

const TOKEN_R = 1.7;
const BALL_R = 0.65;

const ARROW_STYLE = {
  pass: { stroke: '#FFFFFF', width: 0.42, dash: undefined, marker: 'white' },
  cross: { stroke: '#FFFFFF', width: 0.42, dash: undefined, marker: 'white' },
  dribble: { stroke: '#FFFFFF', width: 0.36, dash: undefined, marker: 'white' },
  run: { stroke: '#FFE14D', width: 0.42, dash: '1.1 0.8', marker: 'yellow' },
  shot: { stroke: '#FF3B3B', width: 0.75, dash: undefined, marker: 'red' },
} as const;

export function BoardCanvas(props: BoardCanvasProps) {
  const { diagram, state, selected, draft } = props;
  const uid = useId().replace(/:/g, '');
  const team = props.teamColor ?? DEFAULT_TEAM;
  const opp = opponentColorFor(team, props.opponentColor ?? DEFAULT_OPP);
  const frame = diagram.frames[state.frameIndex] ?? diagram.frames[0]!;
  const ov = state.overlayOpacity;
  const isSel = (kind: Selection['kind'], id: string) => selected?.kind === kind && selected.id === id;
  const interactive = !!props.onObjectPointerDown;
  const orientation: Orientation =
    props.orientation && props.orientation !== 'auto' ? props.orientation : diagram.pitch.view === 'half' ? 'vertical' : 'horizontal';
  const vertical = orientation === 'vertical';
  // Counter-rotate so text and tokens stay upright in portrait view
  const upright = vertical ? ' rotate(90)' : '';

  // Draw the ball on top of players
  const players = diagram.objects.filter((o) => o.type === 'player');
  const others = diagram.objects.filter((o) => o.type !== 'player');

  return (
    <svg
      ref={props.svgRef}
      className={`board-svg ${props.className ?? ''}`}
      viewBox={viewBoxFor(diagram.pitch.view, orientation)}
      data-orientation={orientation}
      role="img"
      aria-label={props.title ?? 'Tactic board'}
      {...props.svgProps}
    >
      <defs>
        {(['white', 'yellow', 'red'] as const).map((m) => (
          <marker
            key={m}
            id={`${uid}-head-${m}`}
            viewBox="0 0 10 10"
            refX="7"
            refY="5"
            markerWidth="3.6"
            markerHeight="3.6"
            orient="auto-start-reverse"
            markerUnits="strokeWidth"
          >
            <path d="M0,0 L10,5 L0,10 z" fill={m === 'white' ? '#FFFFFF' : m === 'yellow' ? '#FFE14D' : '#FF3B3B'} />
          </marker>
        ))}
        <pattern id={`${uid}-grass`} width={PITCH_W / 10} height={PITCH_H} patternUnits="userSpaceOnUse">
          <rect width={PITCH_W / 20} height={PITCH_H} fill="#3E8E41" />
          <rect x={PITCH_W / 20} width={PITCH_W / 20} height={PITCH_H} fill="#45974A" />
        </pattern>
      </defs>

      <g data-board-root transform={vertical ? 'rotate(-90)' : undefined}>
      <Pitch fillId={`${uid}-grass`} />

      {/* Zones */}
      <g opacity={ov}>
        {frame.zones.map((z) => {
          const c = toSvg({ x: z.x, y: z.y });
          const w = sx(z.w);
          const h = sy(z.h);
          const sel = isSel('zones', z.id);
          const common = {
            fill: z.color,
            fillOpacity: 0.3,
            stroke: sel ? '#FFFFFF' : z.color,
            strokeWidth: sel ? 0.35 : 0.2,
            strokeDasharray: sel ? '0.8 0.5' : undefined,
            onPointerDown: props.onOverlayPointerDown ? (e: ReactPointerEvent) => props.onOverlayPointerDown!(e, 'zones', z.id) : undefined,
            style: { cursor: interactive ? 'move' : undefined },
            'data-zone': z.id,
          };
          return z.shape === 'rect' ? (
            <rect key={z.id} x={c.x - w / 2} y={c.y - h / 2} width={w} height={h} rx={0.6} {...common} />
          ) : (
            <ellipse key={z.id} cx={c.x} cy={c.y} rx={w / 2} ry={h / 2} {...common} />
          );
        })}
      </g>

      {/* Arrows */}
      <g opacity={ov}>
        {frame.arrows.map((a) => {
          const st = ARROW_STYLE[a.kind];
          const d = arrowPath(a);
          const sel = isSel('arrows', a.id);
          return (
            <g key={a.id} data-arrow={a.id} data-kind={a.kind}>
              {/* Wide transparent path for an easier click target */}
              {props.onOverlayPointerDown && (
                <path
                  d={d}
                  stroke="transparent"
                  strokeWidth={2.2}
                  fill="none"
                  onPointerDown={(e) => props.onOverlayPointerDown!(e, 'arrows', a.id)}
                  style={{ cursor: 'pointer' }}
                />
              )}
              {sel && <path d={d} stroke="#111" strokeOpacity={0.45} strokeWidth={st.width + 0.6} fill="none" pointerEvents="none" />}
              <path
                d={d}
                stroke={st.stroke}
                strokeWidth={st.width}
                strokeDasharray={st.dash}
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
                markerEnd={`url(#${uid}-head-${st.marker})`}
                pointerEvents="none"
              />
            </g>
          );
        })}
      </g>

      {/* Players */}
      {players.map((o) => {
        if (o.type !== 'player') return null;
        const p = state.positions[o.id];
        if (!p) return null;
        const c = toSvg(p);
        const fill = o.team === 'us' ? team : opp;
        const sel = isSel('object', o.id);
        const me = props.highlightMemberId != null && o.memberId === props.highlightMemberId;
        const opacity = state.opacity[o.id] ?? 1;
        return (
          <g
            key={o.id}
            transform={`translate(${c.x} ${c.y})${upright}`}
            opacity={opacity}
            data-object={o.id}
            onPointerDown={props.onObjectPointerDown ? (e) => props.onObjectPointerDown!(e, o.id) : undefined}
            onDoubleClick={props.onObjectDoubleClick ? () => props.onObjectDoubleClick!(o.id) : undefined}
            style={{ cursor: interactive ? 'grab' : undefined }}
          >
            {me && <circle r={TOKEN_R + 0.9} fill="none" stroke="#FFE14D" strokeWidth={0.45} className="board-me-ring" />}
            {sel && <circle r={TOKEN_R + 0.55} fill="none" stroke="#FFFFFF" strokeWidth={0.3} strokeDasharray="0.6 0.4" />}
            <circle r={TOKEN_R} fill={fill} stroke={o.isGK ? '#111111' : '#FFFFFF'} strokeWidth={o.isGK ? 0.45 : 0.22} />
            <text
              y={0.05}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={TOKEN_R * 2 * 0.45}
              fontWeight={700}
              fill={textOn(fill)}
              pointerEvents="none"
            >
              {o.label}
            </text>
            {(o.name || me) && (
              <text y={TOKEN_R + 1.3} textAnchor="middle" fontSize={1.15} fontWeight={600} fill="#FFFFFF" stroke="#0B3D16" strokeWidth={0.25} paintOrder="stroke" pointerEvents="none">
                {me ? `Me${o.name ? ` · ${o.name}` : ''}` : o.name}
              </text>
            )}
          </g>
        );
      })}

      {/* Ball and cones */}
      {others.map((o) => {
        const p = state.positions[o.id];
        if (!p) return null;
        const c = toSvg(p);
        const sel = isSel('object', o.id);
        const opacity = state.opacity[o.id] ?? 1;
        return (
          <g
            key={o.id}
            transform={`translate(${c.x} ${c.y})${upright}`}
            opacity={opacity}
            data-object={o.id}
            onPointerDown={props.onObjectPointerDown ? (e) => props.onObjectPointerDown!(e, o.id) : undefined}
            style={{ cursor: interactive ? 'grab' : undefined }}
          >
            {/* Transparent hit area so small objects are easy to grab */}
            {interactive && <circle r={1.6} fill="transparent" />}
            {sel && <circle r={1.3} fill="none" stroke="#FFFFFF" strokeWidth={0.25} strokeDasharray="0.5 0.35" />}
            {o.type === 'ball' ? (
              <circle r={BALL_R} fill="#FFFFFF" stroke="#111111" strokeWidth={0.2} />
            ) : (
              <path d="M0,-0.9 L0.85,0.65 L-0.85,0.65 Z" fill="#FF8A1F" stroke="#7A3C00" strokeWidth={0.12} />
            )}
          </g>
        );
      })}

      {/* Text boxes */}
      <g opacity={ov}>
        {frame.texts.map((t) => {
          const c = toSvg({ x: t.x, y: t.y });
          const w = Math.max(3, t.text.length * 1.05 + 1.4);
          const sel = isSel('texts', t.id);
          return (
            <g
              key={t.id}
              transform={`translate(${c.x} ${c.y})${upright}`}
              data-text={t.id}
              onPointerDown={props.onOverlayPointerDown ? (e) => props.onOverlayPointerDown!(e, 'texts', t.id) : undefined}
              style={{ cursor: interactive ? 'move' : undefined }}
            >
              <rect x={-w / 2} y={-1.3} width={w} height={2.6} rx={0.8} fill="#FFFFFF" fillOpacity={0.92} stroke={sel ? '#111' : 'none'} strokeWidth={0.2} />
              <text textAnchor="middle" dominantBaseline="central" fontSize={1.2} fontWeight={600} fill="#1A1D1A" pointerEvents="none">
                {t.text}
              </text>
            </g>
          );
        })}
      </g>

      {draft}
      </g>
    </svg>
  );
}

/** Pitch markings (FIFA proportions) */
function Pitch({ fillId }: { fillId: string }) {
  const line = { stroke: '#FFFFFF', strokeOpacity: 0.9, strokeWidth: 0.25, fill: 'none' } as const;
  const W = PITCH_W;
  const H = PITCH_H;
  const pbW = 16.5;
  const pbH = 40.32;
  const gaW = 5.5;
  const gaH = 18.32;
  const goalH = 7.32;
  const cy = H / 2;
  // Penalty arc: radius 9.15 from the penalty spot (11 m), only the part outside the box
  const arcDx = pbW - 11;
  const arcDy = Math.sqrt(9.15 * 9.15 - arcDx * arcDx);
  return (
    <g pointerEvents="none">
      <rect x={-3} y={-3} width={W + 6} height={H + 6} fill="#357A38" />
      <rect x={0} y={0} width={W} height={H} fill={`url(#${fillId})`} />
      <rect x={0} y={0} width={W} height={H} {...line} />
      <line x1={W / 2} y1={0} x2={W / 2} y2={H} {...line} />
      <circle cx={W / 2} cy={cy} r={9.15} {...line} />
      <circle cx={W / 2} cy={cy} r={0.3} fill="#FFFFFF" />
      {[0, 1].map((side) => {
        const x0 = side === 0 ? 0 : W;
        const dir = side === 0 ? 1 : -1;
        const spotX = x0 + dir * 11;
        return (
          <g key={side}>
            <rect x={side === 0 ? 0 : W - pbW} y={cy - pbH / 2} width={pbW} height={pbH} {...line} />
            <rect x={side === 0 ? 0 : W - gaW} y={cy - gaH / 2} width={gaW} height={gaH} {...line} />
            <circle cx={spotX} cy={cy} r={0.3} fill="#FFFFFF" />
            <path
              d={`M${x0 + dir * pbW},${cy - arcDy} A9.15,9.15 0 0 ${side === 0 ? 1 : 0} ${x0 + dir * pbW},${cy + arcDy}`}
              {...line}
            />
            <rect
              x={side === 0 ? -2 : W}
              y={cy - goalH / 2}
              width={2}
              height={goalH}
              fill="#FFFFFF"
              fillOpacity={0.25}
              stroke="#FFFFFF"
              strokeWidth={0.25}
            />
          </g>
        );
      })}
    </g>
  );
}
