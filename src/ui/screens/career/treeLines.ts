/** Geometry of the tree of the roles: which roles are joined, and the lines between their tiles. */
import { opens, roleOf, ROLES } from '../../guide/rules';

export interface Tile {
  /** Column of the tree, from the left. */
  col: number;
  /** Centre and half side, in pixels of the tree. */
  x: number;
  y: number;
  half: number;
}

export interface Edge {
  from: string;
  to: string;
}

const LADDER = ROLES.filter((r) => r.level === 0).map((r) => r.id);

/** The rules of the game, nothing else: the steps before the group one after the other, then what each role asks for. */
export const EDGES: readonly Edge[] = [
  ...LADDER.slice(1).map((to, i) => ({ from: LADDER[i] as string, to })),
  ...ROLES.flatMap((r) => r.requires.anyRole.map((from) => ({ from, to: r.id }))),
];

export const leadsTo = (id: string): string[] => EDGES.filter((e) => e.to === id).map((e) => e.from);
export const opensFrom = (id: string): string[] => [...new Set([...EDGES.filter((e) => e.from === id).map((e) => e.to), ...opens(id)])];

/** Outside the group, membership, three levels of offices, board, top. */
export function columnOf(id: string): number {
  const { level, area } = roleOf(id);
  if (level === 0) return 0;
  if (level === 1) return area === null ? 1 : 2;
  return level + 1;
}
export const COLUMNS = 7;

type Point = [x: number, y: number];

/** Straight pieces with round corners. */
function rounded(points: readonly Point[], radius = 8): string {
  const [first, ...rest] = points;
  if (!first) return '';
  let d = `M${first[0]} ${first[1]}`;
  rest.forEach(([x, y], i) => {
    const [px, py] = points[i] as Point;
    const next = rest[i + 1];
    if (!next) {
      d += `L${x} ${y}`;
      return;
    }
    const before = Math.hypot(x - px, y - py);
    const after = Math.hypot(next[0] - x, next[1] - y);
    const r = Math.min(radius, before / 2, after / 2);
    if (r === 0) return;
    d += `L${x - ((x - px) / before) * r} ${y - ((y - py) / before) * r}Q${x} ${y} ${x + ((next[0] - x) / after) * r} ${y + ((next[1] - y) / after) * r}`;
  });
  return d;
}

export function linePath(from: string, to: string, tiles: ReadonlyMap<string, Tile>): string | null {
  const a = tiles.get(from);
  const b = tiles.get(to);
  if (!a || !b) return null;
  const pitch = columnPitch(tiles);
  // In one column the line goes round on the left, in the space before the names.
  if (a.col === b.col) {
    const x = a.x - a.half;
    const out = x - pitch / 4;
    return rounded([[x, a.y], [out, a.y], [out, b.y], [x, b.y]]);
  }
  const start: Point = [a.x + a.half, a.y];
  const end: Point = [b.x - b.half, b.y];
  const near = a.x + pitch / 2;
  const far = b.x - pitch / 2;
  const level = Math.abs(a.y - b.y) < 2;
  if (b.col === a.col + 1) return rounded(level ? [start, end] : [start, [near, a.y], [near, b.y], end]);
  const between = [...tiles.values()].some((t) => t.col > a.col && t.col < b.col && Math.abs(t.y - b.y) < t.half * 2);
  if (level && !between) return rounded([start, end]);
  // Over a column it does not stop at: just above the tile it goes to, between two names.
  const lane = between ? b.y - b.half - 9 : b.y;
  return rounded([start, [near, a.y], [near, lane], [far, lane], [far, b.y], end].filter((p, i, all) => i === 0 || p[0] !== all[i - 1]?.[0] || p[1] !== all[i - 1]?.[1]) as Point[]);
}

function columnPitch(tiles: ReadonlyMap<string, Tile>): number {
  const all = [...tiles.values()];
  const left = all.find((t) => t.col === 0);
  const right = all.find((t) => t.col === COLUMNS - 1);
  return left && right ? (right.x - left.x) / (COLUMNS - 1) : 100;
}

/** Where an arrow leads: along the lines to the sides, in the column up and down. Null: out of the tree. */
export function neighbour(id: string, direction: string, tiles: ReadonlyMap<string, Tile>): string | null {
  const here = tiles.get(id);
  if (!here) return null;
  const side = direction === 'left' || direction === 'right';
  const ids = side
    ? (direction === 'right' ? opensFrom(id) : leadsTo(id)).filter((x) => tiles.get(x)?.col !== here.col)
    : [...tiles.keys()].filter((x) => {
        const t = tiles.get(x) as Tile;
        return t.col === here.col && (direction === 'down' ? t.y > here.y + 1 : t.y < here.y - 1);
      });
  const distance = (x: string) => {
    const t = tiles.get(x) as Tile;
    return Math.abs(t.y - here.y) + Math.abs(t.col - here.col) * 40;
  };
  return ids.filter((x) => tiles.has(x)).sort((a, b) => distance(a) - distance(b))[0] ?? null;
}
