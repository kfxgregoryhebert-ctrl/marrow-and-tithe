// What each squad ability can target and what it does. Numbers come from data.ts.
import { DIRS, dist, inBounds, living, neighbours, tileAt, unitAt } from './board';
import { RULES } from './data';
import { damage, drag, heal, push, type Ctx } from './effects';
import type { AbilityId, BattleState, Pos, Unit } from './types';

/** Damage an attack by `u` deals to whoever stands at `p`: base, plus Quieting, trait and wound modifiers. */
function hit(c: Ctx, u: Unit, p: Pos, base: number, ichor = false): void {
  const target = unitAt(c.s, p);
  if (!target) return;
  const m = u.mods ?? {};
  let n = base + (u.quieting >= RULES.quietingBonusAt ? RULES.quietingDamageBonus : 0) + (m.damage ?? 0);
  if (ichor) n += m.ichorDamage ?? 0;
  if (target.kind === 'inquisitor') n += m.vsInquisitor ?? 0;
  damage(c, target, Math.max(0, n));
}

function adjacentEnemies(s: BattleState, u: Unit): Pos[] {
  return neighbours(u).filter((p) => unitAt(s, p)?.side === 'enemy');
}

/** Enemies in a straight line from `u`, between min and max tiles. The line stops at walls and units; pits don't block it. */
export function lineTargets(s: BattleState, u: Unit, min: number, max: number): Pos[] {
  const out: Pos[] = [];
  for (const d of DIRS) {
    for (let i = 1; i <= max; i++) {
      const p = { x: u.x + d.x * i, y: u.y + d.y * i };
      if (!inBounds(s, p) || tileAt(s, p) === 'wall') break;
      const t = unitAt(s, p);
      if (t) {
        if (t.side === 'enemy' && i >= min) out.push(p);
        break;
      }
    }
  }
  return out;
}

const away = (from: Unit, target: Unit) => [Math.sign(target.x - from.x), Math.sign(target.y - from.y)] as const;

interface AbilityImpl {
  targets(s: BattleState, u: Unit): Pos[];
  apply(c: Ctx, u: Unit, target: Pos): void;
}

export const ABILITY_IMPL: Record<AbilityId, AbilityImpl> = {
  strike: {
    targets: adjacentEnemies,
    apply: (c, u, p) => hit(c, u, p, 3),
  },
  shove: {
    targets: adjacentEnemies,
    apply: (c, u, p) => {
      const t = unitAt(c.s, p);
      if (t) push(c, t, ...away(u, t));
    },
  },
  slam: {
    targets: (s, u) => (adjacentEnemies(s, u).length ? [{ x: u.x, y: u.y }] : []),
    apply: (c, u) => {
      for (const p of adjacentEnemies(c.s, u)) {
        const t = unitAt(c.s, p);
        if (!t) continue;
        hit(c, u, p, 2, true);
        if (!t.dead) push(c, t, ...away(u, t));
      }
    },
  },
  drain: {
    targets: adjacentEnemies,
    apply: (c, u, p) => {
      hit(c, u, p, 2);
      heal(c, u, RULES.drainHeal);
    },
  },
  mend: {
    targets: (s, u) => living(s, 'squad').filter((a) => dist(a, u) <= 3).map((a) => ({ x: a.x, y: a.y })),
    apply: (c, _u, p) => {
      const a = unitAt(c.s, p);
      if (!a) return;
      heal(c, a, RULES.mendHeal);
      a.dread = Math.max(0, a.dread - RULES.mendDread);
    },
  },
  hook: {
    targets: (s, u) => lineTargets(s, u, 2, 4),
    apply: (c, u, p) => {
      const t = unitAt(c.s, p);
      if (!t) return;
      hit(c, u, p, 1);
      if (!t.dead) drag(c, t, u);
    },
  },
  lash: {
    targets: adjacentEnemies,
    apply: (c, u, p) => hit(c, u, p, 2),
  },
  toll: {
    targets: (s, u) => lineTargets(s, u, 1, 4),
    apply: (c, u, p) => hit(c, u, p, 4, true),
  },
};
