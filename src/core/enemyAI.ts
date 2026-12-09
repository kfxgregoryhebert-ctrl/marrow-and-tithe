// Enemy decision-making, as described in the rules sheet's "How enemies choose".
import { DIRS, dist, inBounds, living, neighbours, random, reachable, tileAt, unitAt } from './board';
import { ENEMIES } from './data';
import type { Ctx } from './effects';
import type { EnemyKind, Pos, Unit } from './types';

/** Tiles a straight-line strike could hit from `from`, between min and max tiles away. Stops at walls and the first unit. */
function lineTargets(c: Ctx, e: Unit, from: Pos, min: number, max: number): Pos[] {
  const out: Pos[] = [];
  for (const d of DIRS) {
    for (let i = 1; i <= max; i++) {
      const p = { x: from.x + d.x * i, y: from.y + d.y * i };
      if (!inBounds(c.s, p) || tileAt(c.s, p) === 'wall') break;
      const t = unitAt(c.s, p);
      if (t && t !== e) {
        if (t.side === 'squad' && i >= min) out.push(p);
        break;
      }
    }
  }
  return out;
}

/** Squad units this enemy could strike if it stood at `from`. */
export function strikeTargetsFrom(c: Ctx, e: Unit, from: Pos): Pos[] {
  const def = ENEMIES[e.kind as EnemyKind];
  switch (def.reach) {
    case 'melee':
      return neighbours(from).filter((p) => unitAt(c.s, p)?.side === 'squad');
    case 'line':
      return lineTargets(c, e, from, 2, 3);
    case 'pike':
      return lineTargets(c, e, from, 1, 2);
    case 'chant':
    case 'benediction':
      return living(c.s, 'squad')
        .filter((u) => dist(u, from) <= 3)
        .map((u) => ({ x: u.x, y: u.y }));
  }
}

/** The extra tiles a strike hits around its target. */
function areaOf(kind: EnemyKind, target: Pos, c: Ctx): Pos[] | undefined {
  if (ENEMIES[kind].reach !== 'benediction') return undefined;
  return neighbours(target).filter((p) => inBounds(c.s, p));
}

/** How much an enemy wants to make this strike. Higher is better. */
function scoreStrike(c: Ctx, e: Unit, target: Pos): number {
  const def = ENEMIES[e.kind as EnemyKind];
  const victim = unitAt(c.s, target)!;
  let score = 100 - victim.hp * 3 + random(c.s) * 4;
  if (def.damage && victim.hp <= def.damage) score += 40;
  // Quieting strikes favour whoever is closest to turning to chalk.
  if (def.quieting) score += victim.quieting * 12;
  const area = areaOf(e.kind as EnemyKind, target, c);
  if (area) score += area.filter((p) => unitAt(c.s, p)?.side === 'squad').length * 30;
  return score;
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
        const score = scoreStrike(c, e, target);
        if (!best || score > best.score) best = { score, at, target };
      }
    }
    if (!best) {
      let bestDist = Infinity;
      for (const at of options) {
        const d = Math.min(...squad.filter((u) => !u.dead).map((u) => dist(u, at))) + random(c.s) * 0.5;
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
    if (best.target)
      c.s.strikes.push({
        by: e.id,
        from: { ...best.at },
        target: best.target,
        area: areaOf(e.kind as EnemyKind, best.target, c),
        damage: def.damage,
        quieting: def.quieting ?? 0,
      });
  }
}
