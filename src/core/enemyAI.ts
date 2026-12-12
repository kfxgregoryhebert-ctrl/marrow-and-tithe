// Enemy decision-making, as described in the rules sheet's "How enemies choose".
//
// Each enemy, in turn, considers every tile it can reach this turn and every strike it could
// declare from there, and picks the best by score. What it likes:
// - hitting a low-HP unit, and above all finishing one off together with strikes already declared;
// - hitting people who cannot dodge (tappers and other neutrals);
// - when a squad unit is already targeted, covering the tiles it would step to, so dodging costs something;
// - Quieting strikes on whoever is closest to turning to chalk; area strikes that catch several units.
// What it avoids: standing next to pits or cracks (an easy shove), ranged enemies standing next to the squad,
// and piling more damage onto a unit that is already sure to die.
import { DIRS, dist, inBounds, isOpen, living, neighbours, random, reachable, tileAt, unitAt } from './board';
import { ENEMIES, NEUTRALS } from './data';
import type { Ctx } from './effects';
import type { BattleState, EnemyKind, NeutralKind, Pos, Unit } from './types';

/** Weights for the choices above. Tune here; the rules sheet describes them in words. */
export const AI = {
  baseSquad: 100,
  baseNeutral: 85,
  perHp: 3,
  kill: 40,
  overkill: -30,
  quietingPerLevel: 12,
  areaPerUnit: 30,
  cover: 72,
  besidePit: -12,
  rangedBesideSquad: -15,
  jitter: 4,
};

/** The Quieted (chalk statues) are neutral but never a target. */
const isIgnored = (u: Unit) => u.side === 'neutral' && !!NEUTRALS[u.kind as NeutralKind].ignored;
const canBeStruck = (u: Unit | undefined, quietOnly: boolean) => !!u && !u.dead && (u.side === 'squad' || (!quietOnly && u.side === 'neutral' && !isIgnored(u)));

/** Tiles this enemy could strike from `from`, occupied or not. */
function reachTiles(s: BattleState, e: Unit, from: Pos): Pos[] {
  const def = ENEMIES[e.kind as EnemyKind];
  const line = (min: number, max: number) => {
    const out: Pos[] = [];
    for (const d of DIRS) {
      for (let i = 1; i <= max; i++) {
        const p = { x: from.x + d.x * i, y: from.y + d.y * i };
        if (!inBounds(s, p) || tileAt(s, p) === 'wall') break;
        const t = unitAt(s, p);
        if (i >= min) out.push(p);
        if (t && t !== e) break;
      }
    }
    return out;
  };
  switch (def.reach) {
    case 'melee':
      return neighbours(from).filter((p) => inBounds(s, p) && tileAt(s, p) !== 'wall');
    case 'line':
      return line(2, 3);
    case 'pike':
      return line(1, 2);
    case 'chant':
    case 'benediction':
      return living(s, 'squad')
        .filter((u) => dist(u, from) <= 3)
        .map((u) => ({ x: u.x, y: u.y }));
  }
}

/** Units this enemy could strike if it stood at `from`. */
export function strikeTargetsFrom(c: Ctx, e: Unit, from: Pos): Pos[] {
  const quietOnly = !ENEMIES[e.kind as EnemyKind].damage;
  return reachTiles(c.s, e, from).filter((p) => canBeStruck(unitAt(c.s, p), quietOnly));
}

/** Open tiles next to squad units that are already targeted: where they would step to dodge. */
function escapeTiles(c: Ctx): Pos[] {
  const out: Pos[] = [];
  for (const st of c.s.strikes) {
    if (!st.damage) continue;
    const v = unitAt(c.s, st.target);
    if (v?.side !== 'squad') continue;
    for (const p of neighbours(v)) if (isOpen(c.s, p) && !out.some((q) => q.x === p.x && q.y === p.y)) out.push(p);
  }
  return out;
}

function areaOf(kind: EnemyKind, target: Pos, c: Ctx): Pos[] | undefined {
  if (ENEMIES[kind].reach !== 'benediction') return undefined;
  return neighbours(target).filter((p) => inBounds(c.s, p));
}

/** Damage already declared against a tile this round. */
const planned = (c: Ctx, p: Pos) => c.s.strikes.filter((st) => st.target.x === p.x && st.target.y === p.y).reduce((n, st) => n + st.damage, 0);

function scoreStrike(c: Ctx, e: Unit, target: Pos): number {
  const def = ENEMIES[e.kind as EnemyKind];
  const victim = unitAt(c.s, target)!;
  let score = (victim.side === 'neutral' ? AI.baseNeutral : AI.baseSquad) - victim.hp * AI.perHp + random(c.s) * AI.jitter;
  if (def.damage) {
    const before = planned(c, target);
    if (before >= victim.hp) score += AI.overkill;
    else if (before + def.damage >= victim.hp) score += AI.kill;
  }
  if (def.quieting) score += victim.quieting * AI.quietingPerLevel;
  const area = areaOf(e.kind as EnemyKind, target, c);
  if (area) score += area.filter((p) => unitAt(c.s, p)?.side === 'squad').length * AI.areaPerUnit;
  return score;
}

/** How good a tile is to stand on, apart from the strike made from it. */
function scorePlace(c: Ctx, e: Unit, at: Pos): number {
  const def = ENEMIES[e.kind as EnemyKind];
  let score = 0;
  if (!def.heavy && neighbours(at).some((p) => inBounds(c.s, p) && (tileAt(c.s, p) === 'pit' || tileAt(c.s, p) === 'crack'))) score += AI.besidePit;
  if ((def.reach === 'line' || def.reach === 'pike') && neighbours(at).some((p) => unitAt(c.s, p)?.side === 'squad')) score += AI.rangedBesideSquad;
  return score;
}

/** Every living enemy moves (one at a time, so they block each other) and declares its next strike. */
export function planEnemies(c: Ctx): void {
  c.s.strikes = [];
  const targets = c.s.units.filter((u) => !u.dead && (u.side === 'squad' || (u.side === 'neutral' && !isIgnored(u))));
  if (!living(c.s, 'squad').length) return;
  for (const e of living(c.s, 'enemy')) {
    const def = ENEMIES[e.kind as EnemyKind];
    let options: Pos[] = [{ x: e.x, y: e.y }, ...reachable(c.s, e)].filter((p) => tileAt(c.s, p) !== 'crack');
    if (!options.length || e.hushed) options = [{ x: e.x, y: e.y }];
    // A Hush holds for one enemy phase (two, from a Hardened Binder).
    if (e.hushed) e.hushed--;
    const cover = def.damage && def.reach !== 'chant' && def.reach !== 'benediction' ? escapeTiles(c) : [];

    let best: { score: number; at: Pos; target?: Pos } | null = null;
    // Score as if the enemy already stood on each tile, so lines of sight account for its own move.
    const home = { x: e.x, y: e.y };
    for (const at of options) {
      e.x = at.x;
      e.y = at.y;
      const place = scorePlace(c, e, at);
      for (const target of strikeTargetsFrom(c, e, at)) {
        const score = scoreStrike(c, e, target) + place;
        if (!best || score > best.score) best = { score, at, target };
      }
      if (cover.length) {
        for (const p of reachTiles(c.s, e, at)) {
          if (!cover.some((q) => q.x === p.x && q.y === p.y)) continue;
          const score = AI.cover + place + random(c.s) * AI.jitter;
          if (!best || score > best.score) best = { score, at, target: p };
        }
      }
    }
    e.x = home.x;
    e.y = home.y;
    if (!best) {
      let bestScore = -Infinity;
      for (const at of options) {
        const near = Math.min(...targets.map((u) => dist(u, at)));
        const score = -near + scorePlace(c, e, at) / 6 + random(c.s) * 0.5;
        if (score > bestScore) {
          bestScore = score;
          best = { score, at };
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

/**
 * Every tile some enemy could strike next round, if it moved first and then struck: the "danger zone".
 * Leaves out the Quieted and chant reach that only ever names squad units, which is shown as range 3.
 */
export function dangerZone(s: BattleState): Pos[] {
  const seen = new Set<string>();
  const out: Pos[] = [];
  const add = (p: Pos) => {
    const k = `${p.x},${p.y}`;
    if (!inBounds(s, p) || tileAt(s, p) === 'wall' || seen.has(k)) return;
    seen.add(k);
    out.push(p);
  };
  for (const e of living(s, 'enemy')) {
    const def = ENEMIES[e.kind as EnemyKind];
    const home = { x: e.x, y: e.y };
    for (const at of [home, ...reachable(s, e)]) {
      if (def.reach === 'chant' || def.reach === 'benediction') {
        for (let y = at.y - 3; y <= at.y + 3; y++)
          for (let x = at.x - 3; x <= at.x + 3; x++) if (dist({ x, y }, at) <= 3) add({ x, y });
        continue;
      }
      e.x = at.x;
      e.y = at.y;
      for (const p of reachTiles(s, e, at)) add(p);
    }
    e.x = home.x;
    e.y = home.y;
  }
  return out;
}
