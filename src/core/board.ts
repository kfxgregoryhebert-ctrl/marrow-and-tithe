import { NEUTRALS, moveRange } from './data';
import type { BattleState, NeutralKind, Pos, Side, Unit } from './types';

export const DIRS: readonly Pos[] = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

export const key = (p: Pos) => `${p.x},${p.y}`;
export const samePos = (a: Pos, b: Pos) => a.x === b.x && a.y === b.y;
export const dist = (a: Pos, b: Pos) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const hasPos = (list: Pos[], p: Pos) => list.some((q) => samePos(q, p));

export function inBounds(s: BattleState, p: Pos): boolean {
  return p.x >= 0 && p.y >= 0 && p.x < s.width && p.y < s.height;
}

export function tileAt(s: BattleState, p: Pos) {
  return s.tiles[p.y][p.x];
}

export function unitAt(s: BattleState, p: Pos): Unit | undefined {
  return s.units.find((u) => !u.dead && u.x === p.x && u.y === p.y);
}

export function unitById(s: BattleState, id: number): Unit | undefined {
  return s.units.find((u) => u.id === id);
}

export function living(s: BattleState, side: Side): Unit[] {
  return s.units.filter((u) => !u.dead && u.side === side);
}

/** Can a unit stand here right now? Walls, pits and units block. Cracked tiles are walkable. */
export function isOpen(s: BattleState, p: Pos): boolean {
  if (!inBounds(s, p)) return false;
  const t = tileAt(s, p);
  return t !== 'wall' && t !== 'pit' && !unitAt(s, p);
}

/** Squad members can walk through the people they protect (they step aside), but not stop on them. */
function passable(s: BattleState, u: Unit, p: Pos): boolean {
  if (isOpen(s, p)) return true;
  if (u.side !== 'squad' || !inBounds(s, p)) return false;
  const t = tileAt(s, p);
  const other = unitAt(s, p);
  // The Quieted are solid: no one walks through chalk.
  return t !== 'wall' && t !== 'pit' && other?.side === 'neutral' && !NEUTRALS[other.kind as NeutralKind].solid;
}

/**
 * Tiles a unit can reach this action, by breadth-first search through open tiles.
 * A squad member can also trade places with a protected person standing right next to it.
 */
export function reachable(s: BattleState, u: Unit): Pos[] {
  const seen = new Set([key(u)]);
  let frontier: Pos[] = [{ x: u.x, y: u.y }];
  const out: Pos[] = [];
  const flee = u.mods?.fleeMove && u.hp * 2 < u.maxHp ? u.mods.fleeMove : 0;
  const range = Math.max(1, moveRange(u.kind) + (u.mods?.move ?? 0) + flee);
  for (let step = 0; step < range; step++) {
    const next: Pos[] = [];
    for (const p of frontier) {
      for (const d of DIRS) {
        const q = { x: p.x + d.x, y: p.y + d.y };
        if (seen.has(key(q)) || !passable(s, u, q)) continue;
        seen.add(key(q));
        next.push(q);
        if (isOpen(s, q) || (step === 0 && u.side === 'squad')) out.push(q);
      }
    }
    frontier = next;
  }
  return out;
}

/** Shortest path from a unit to `to` through open tiles, excluding the start. Empty if unreachable. */
export function pathTo(s: BattleState, u: Unit, to: Pos): Pos[] {
  const prev = new Map<string, Pos | null>([[key(u), null]]);
  const queue: Pos[] = [{ x: u.x, y: u.y }];
  while (queue.length) {
    const p = queue.shift()!;
    if (p.x === to.x && p.y === to.y) break;
    for (const d of DIRS) {
      const q = { x: p.x + d.x, y: p.y + d.y };
      if (prev.has(key(q)) || !passable(s, u, q)) continue;
      prev.set(key(q), p);
      queue.push(q);
    }
  }
  if (!prev.has(key(to))) return [];
  const path: Pos[] = [];
  for (let p: Pos | null = to; p && !(p.x === u.x && p.y === u.y); p = prev.get(key(p)) ?? null) path.unshift(p);
  return path;
}

export function neighbours(p: Pos): Pos[] {
  return DIRS.map((d) => ({ x: p.x + d.x, y: p.y + d.y }));
}

/** Seeded random number generator (Park–Miller), stored in state so undo and replays are exact. */
export function random(s: BattleState): number {
  s.rng = (s.rng * 16807) % 2147483647;
  return (s.rng - 1) / 2147483646;
}
