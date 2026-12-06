import type { Diagram, Frame, PlayerObject, Point } from './schema';

export const FORMATIONS = ['4-4-2', '4-3-3', '4-2-3-1', '3-5-2', '3-4-3'] as const;
export type Formation = (typeof FORMATIONS)[number];

interface Slot {
  label: string;
  x: number;
  y: number;
  gk?: boolean;
}

/**
 * Our team layout (attacking left to right, own half x 0-50).
 * y: 0 = top touchline. Attacking right, so the top (small y) is our left flank.
 */
const SLOTS: Record<Formation, Slot[]> = {
  '4-4-2': [
    { label: '1', x: 4, y: 50, gk: true },
    { label: '3', x: 22, y: 14 }, { label: '4', x: 18, y: 38 }, { label: '5', x: 18, y: 62 }, { label: '2', x: 22, y: 86 },
    { label: '11', x: 36, y: 14 }, { label: '6', x: 33, y: 40 }, { label: '8', x: 33, y: 60 }, { label: '7', x: 36, y: 86 },
    { label: '9', x: 46, y: 40 }, { label: '10', x: 46, y: 60 },
  ],
  '4-3-3': [
    { label: '1', x: 4, y: 50, gk: true },
    { label: '3', x: 22, y: 14 }, { label: '4', x: 18, y: 38 }, { label: '5', x: 18, y: 62 }, { label: '2', x: 22, y: 86 },
    { label: '6', x: 30, y: 50 }, { label: '10', x: 36, y: 34 }, { label: '8', x: 36, y: 66 },
    { label: '11', x: 46, y: 16 }, { label: '9', x: 48, y: 50 }, { label: '7', x: 46, y: 84 },
  ],
  '4-2-3-1': [
    { label: '1', x: 4, y: 50, gk: true },
    { label: '3', x: 22, y: 14 }, { label: '4', x: 18, y: 38 }, { label: '5', x: 18, y: 62 }, { label: '2', x: 22, y: 86 },
    { label: '6', x: 30, y: 40 }, { label: '8', x: 30, y: 60 },
    { label: '11', x: 41, y: 16 }, { label: '10', x: 40, y: 50 }, { label: '7', x: 41, y: 84 },
    { label: '9', x: 48, y: 50 },
  ],
  '3-5-2': [
    { label: '1', x: 4, y: 50, gk: true },
    { label: '6', x: 19, y: 28 }, { label: '5', x: 17, y: 50 }, { label: '4', x: 19, y: 72 },
    { label: '3', x: 34, y: 10 }, { label: '10', x: 36, y: 34 }, { label: '7', x: 31, y: 50 }, { label: '8', x: 36, y: 66 }, { label: '2', x: 34, y: 90 },
    { label: '9', x: 46, y: 40 }, { label: '11', x: 46, y: 60 },
  ],
  '3-4-3': [
    { label: '1', x: 4, y: 50, gk: true },
    { label: '6', x: 19, y: 28 }, { label: '5', x: 17, y: 50 }, { label: '4', x: 19, y: 72 },
    { label: '3', x: 33, y: 10 }, { label: '7', x: 32, y: 40 }, { label: '8', x: 32, y: 60 }, { label: '2', x: 33, y: 90 },
    { label: '11', x: 45, y: 18 }, { label: '9', x: 47, y: 50 }, { label: '10', x: 45, y: 82 },
  ],
};

/** The opponent is rotated 180° (their right flank faces our left) */
function placeFor(team: 'us' | 'them', s: Slot): Point {
  return team === 'us' ? { x: s.x, y: s.y } : { x: 100 - s.x, y: 100 - s.y };
}

export function formationPlayers(team: 'us' | 'them', formation: Formation): { player: PlayerObject; pos: Point }[] {
  const prefix = team === 'us' ? 'u' : 't';
  return SLOTS[formation].map((s, i) => ({
    player: {
      id: `${prefix}${i + 1}`,
      type: 'player',
      team,
      label: s.label,
      name: '',
      isGK: !!s.gk,
      memberId: null,
    },
    pos: placeFor(team, s),
  }));
}

/**
 * Apply a formation: remove that team's players and place 11.
 * Same position in every frame. Arrows attached to removed players are detached.
 */
export function applyFormation(d: Diagram, team: 'us' | 'them', formation: Formation): Diagram {
  const removed = new Set(d.objects.filter((o) => o.type === 'player' && o.team === team).map((o) => o.id));
  const placed = formationPlayers(team, formation);
  // Avoid id clashes with other objects
  const taken = new Set(d.objects.filter((o) => !removed.has(o.id)).map((o) => o.id));
  const items = placed.map(({ player, pos }) => {
    let pid = player.id;
    let n = 1;
    while (taken.has(pid)) pid = `${player.id}_${n++}`;
    taken.add(pid);
    return { player: { ...player, id: pid }, pos };
  });

  const objects = [...d.objects.filter((o) => !removed.has(o.id)), ...items.map((i) => i.player)];
  const frames: Frame[] = d.frames.map((f) => {
    const positions: Record<string, Point> = {};
    for (const [k, v] of Object.entries(f.positions)) if (!removed.has(k)) positions[k] = v;
    for (const it of items) positions[it.player.id] = it.pos;
    return {
      ...f,
      positions,
      hidden: f.hidden.filter((h) => !removed.has(h)),
      arrows: f.arrows.map((a) => (a.attachTo && removed.has(a.attachTo) ? { ...a, attachTo: null } : a)),
    };
  });
  return { ...d, objects, frames };
}
