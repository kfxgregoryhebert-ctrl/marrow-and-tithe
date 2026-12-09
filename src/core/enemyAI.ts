// Enemy decision-making, as described in the rules sheet's "How enemies choose".
import { DIRS, inBounds, living, random, reachable, tileAt, unitAt } from './board';
import { ENEMIES } from './data';
import type { Ctx } from './effects';
import type { EnemyKind, Pos, Unit } from './types';

/** Squad units this enemy could strike if it stood at `from`. */
export function strikeTargetsFrom(c: Ctx, e: Unit, from: Pos): Pos[] {
  const def = ENEMIES[e.kind as EnemyKind];
  const out: Pos[] = [];
  for (const d of DIRS) {
    if (def.reach === 'melee') {
      const p = { x: from.x + d.x, y: from.y + d.y };
      if (unitAt(c.s, p)?.side === 'squad') out.push(p);
      continue;
    }
    for (let i = 1; i <= 3; i++) {
      const p = { x: from.x + d.x * i, y: from.y + d.y * i };
      if (!inBounds(c.s, p) || tileAt(c.s, p) === 'wall') break;
      const t = unitAt(c.s, p);
      if (t && t !== e) {
        if (t.side === 'squad' && i >= 2) out.push(p);
        break;
      }
    }
  }
  return out;
}

/** Every living enemy moves (one at a time, so they block each other) and declares its next strike. */
export function planEnemies(c: Ctx): void {
  c.s.strikes = [];
  const squad = living(c.s, 'squad');
  if (!squad.length) return;
  for (const e of living(c.s, 'enemy')) {
    const def = ENEMIES[e.kind as EnemyKind];
    let options: Pos[] = [{ x: e.x, y: e.y }, ...reachable(c.s, e)].filter((p) => tileAt(c.s, p) !== 'crack');
    if (!options.length) options = [{ x: e.x, y: e.y }];

    let best: { score: number; at: Pos; target?: Pos } | null = null;
    for (const at of options) {
      for (const target of strikeTargetsFrom(c, e, at)) {
        const victim = unitAt(c.s, target)!;
        const score = 100 - victim.hp * 3 + (victim.hp <= def.damage ? 40 : 0) + random(c.s) * 4;
        if (!best || score > best.score) best = { score, at, target };
      }
    }
    if (!best) {
      let bestDist = Infinity;
      for (const at of options) {
        const d = Math.min(...squad.filter((u) => !u.dead).map((u) => Math.abs(u.x - at.x) + Math.abs(u.y - at.y))) + random(c.s) * 0.5;
        if (d < bestDist) {
          bestDist = d;
          best = { score: 0, at };
        }
      }
    }
    if (!best) continue;
    if (best.at.x !== e.x || best.at.y !== e.y) {
      c.events.push({ type: 'enemyMove', unit: e.id, from: { x: e.x, y: e.y }, to: best.at });
      e.x = best.at.x;
      e.y = best.at.y;
    }
    if (best.target) c.s.strikes.push({ by: e.id, from: { ...best.at }, target: best.target, damage: def.damage });
  }
}
