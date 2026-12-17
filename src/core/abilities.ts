// What each squad ability can target and what it does. Numbers come from data.ts.
import { DIRS, dist, inBounds, living, neighbours, samePos, tileAt, unitAt, unitById } from './board';
import { RULES } from './data';
import { addQuieting, damage, drag, heal, isHeavy, push, type Ctx } from './effects';
import { PILGRIM_KINDS } from './traits';
import type { AbilityId, BattleState, Pos, Unit, UpgradeId } from './types';

/** Whether this unit's member has picked an upgrade. */
const has = (u: Unit, id: UpgradeId) => !!u.upgrades?.includes(id);

/** Damage an attack by `u` deals to whoever stands at `p`: base, plus Quieting, trait and wound modifiers. */
function hit(c: Ctx, u: Unit, p: Pos, base: number, ichor = false): void {
  const target = unitAt(c.s, p);
  if (!target) return;
  const m = u.mods ?? {};
  let n = base + (u.quieting >= RULES.quietingBonusAt - (m.quietEarly ?? 0) ? RULES.quietingDamageBonus : 0) + (m.damage ?? 0);
  if (ichor) n += m.ichorDamage ?? 0;
  if (target.kind === 'inquisitor') n += m.vsInquisitor ?? 0;
  if ((PILGRIM_KINDS as readonly string[]).includes(target.kind)) n += m.vsPilgrim ?? 0;
  if (u.grieving) n += 1;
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

/** Enemies in a straight line from `u`, between min and max tiles, fired over people: only walls stop it. */
export function arcTargets(s: BattleState, u: Unit, min: number, max: number): Pos[] {
  const out: Pos[] = [];
  for (const d of DIRS) {
    for (let i = 1; i <= max; i++) {
      const p = { x: u.x + d.x * i, y: u.y + d.y * i };
      if (!inBounds(s, p) || tileAt(s, p) === 'wall') break;
      if (i >= min && unitAt(s, p)?.side === 'enemy') out.push(p);
    }
  }
  return out;
}

/** Take back an enemy's declared strike. */
function cancelStrike(c: Ctx, e: Unit): void {
  if (!c.s.strikes.some((st) => st.by === e.id)) return;
  c.s.strikes = c.s.strikes.filter((st) => st.by !== e.id);
  c.events.push({ type: 'strikeCancelled', by: e.id });
}

/** The way a strike travels: from the striker toward its target, along the longer axis. */
export function strikeHeading(from: Pos, to: Pos): Pos {
  const dx = to.x - from.x, dy = to.y - from.y;
  return Math.abs(dx) >= Math.abs(dy) ? { x: Math.sign(dx), y: 0 } : { x: 0, y: Math.sign(dy) };
}

/** How much Quieting a Chalk-Binder can take on: never enough, with the Ichor's own, to take her past 3. */
const chalkRoom = (u: Unit) => Math.max(0, RULES.maxQuieting - 2 - u.quieting);

/** A tile and the four around it: the Flare's light. */
const plus = (p: Pos): Pos[] => [{ x: p.x, y: p.y }, ...neighbours(p)];

/** What a Flare lights: the tile and the four around it, or the whole 3×3 square for a Hardened Lamplighter. */
const light = (u: Unit, p: Pos): Pos[] =>
  has(u, 'wideFlare') ? [-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => ({ x: p.x + dx, y: p.y + dy }))) : plus(p);

const away = (from: Unit, target: Unit) => [Math.sign(target.x - from.x), Math.sign(target.y - from.y)] as const;

interface AbilityImpl {
  /** `power`: the Ichor-burnt form, which may reach further. */
  targets(s: BattleState, u: Unit, power?: boolean): Pos[];
  apply(c: Ctx, u: Unit, target: Pos): void;
}

/** Extra from burning Ichor into a free ability: `n` when empowered, else 0. */
const more = (c: Ctx, n: number) => (c.power ? n : 0);

export const ABILITY_IMPL: Record<AbilityId, AbilityImpl> = {
  strike: {
    targets: adjacentEnemies,
    // 2, or 3 with Heavy Hands; 1 more on an enemy that was pushed or dragged this round (a set-up blow).
    apply: (c, u, p) => {
      const e = unitAt(c.s, p);
      hit(c, u, p, (has(u, 'heavyHands') ? 3 : 2) + (e?.movedRound === c.s.round ? 1 : 0) + more(c, 2), c.power);
    },
  },
  shove: {
    targets: adjacentEnemies,
    apply: (c, u, p) => {
      const t = unitAt(c.s, p);
      if (!t) return;
      if (has(u, 'hardShove')) hit(c, u, p, 1);
      const [dx, dy] = away(u, t);
      const was = { x: t.x, y: t.y };
      if (!t.dead) push(c, t, dx, dy);
      // Burnt Ichor throws it a second tile, if the first one moved it.
      if (c.power && !t.dead && !samePos(t, was)) push(c, t, dx, dy);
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
        // A Hardened Warden's slam throws them a second tile.
        if (!t.dead && has(u, 'wideSlam')) push(c, t, ...away(u, t));
      }
    },
  },
  drain: {
    targets: adjacentEnemies,
    apply: (c, u, p) => {
      hit(c, u, p, (has(u, 'bloodletter') ? 3 : 2) + more(c, 1), c.power);
      heal(c, u, RULES.drainHeal + (has(u, 'deepDrain') ? 1 : 0) + more(c, 2));
    },
  },
  mend: {
    targets: (s, u) => living(s, 'squad').filter((a) => dist(a, u) <= (has(u, 'longMend') ? 4 : 3)).map((a) => ({ x: a.x, y: a.y })),
    apply: (c, u, p) => {
      const a = unitAt(c.s, p);
      if (!a) return;
      heal(c, a, RULES.mendHeal);
      a.dread = has(u, 'calmHands') ? 0 : Math.max(0, a.dread - RULES.mendDread);
    },
  },
  hook: {
    targets: (s, u, power) => lineTargets(s, u, 2, power ? 6 : has(u, 'longHook') ? 5 : 4),
    apply: (c, u, p) => {
      const t = unitAt(c.s, p);
      if (!t) return;
      hit(c, u, p, (has(u, 'sharpHook') ? 2 : 1) + more(c, 1), c.power);
      if (!t.dead) drag(c, t, u);
    },
  },
  lash: {
    targets: adjacentEnemies,
    apply: (c, u, p) => hit(c, u, p, 2 + more(c, 2), c.power),
  },
  toll: {
    targets: (s, u) => lineTargets(s, u, 1, has(u, 'longToll') ? 5 : 4),
    apply: (c, u, p) => hit(c, u, p, 4, true),
  },
  bolt: {
    targets: (s, u) => arcTargets(s, u, 2, has(u, 'longBarrel') ? 6 : 5),
    apply: (c, u, p) => {
      const t = unitAt(c.s, p);
      if (!t) return;
      hit(c, u, p, (has(u, 'heavyBolt') ? 2 : 1) + more(c, 1), c.power);
      const [dx, dy] = away(u, t);
      const was = { x: t.x, y: t.y };
      if (!t.dead) push(c, t, dx, dy);
      // Burnt Ichor throws it a second tile, if the first one moved it.
      if (c.power && !t.dead && !samePos(t, was)) push(c, t, dx, dy);
    },
  },
  burst: {
    targets: (s, u) => arcTargets(s, u, 2, has(u, 'longBarrel') ? 6 : 5),
    apply: (c, u, p) => {
      hit(c, u, p, 3, true);
      // The shell bursts: shrapnel for everyone around it, whichever side (a tight shell spares friends).
      for (const q of neighbours(p)) {
        const v = unitAt(c.s, q);
        if (v && !(has(u, 'tightShell') && v.side !== 'enemy')) damage(c, v, has(u, 'bigShell') ? 2 : 1);
      }
    },
  },
  hush: {
    targets: (s, u, power) => living(s, 'enemy').filter((e) => dist(e, u) <= (has(u, 'farHush') ? 3 : 2) + (power ? 1 : 0) && !isHeavy(e)).map((e) => ({ x: e.x, y: e.y })),
    apply: (c, u, p) => {
      const e = unitAt(c.s, p);
      if (!e) return;
      hit(c, u, p, has(u, 'sharpHush') ? 2 : 1, c.power);
      if (e.dead) return;
      cancelStrike(c, e);
      e.hushed = has(u, 'deepHush') || c.power ? 2 : 1;
      c.events.push({ type: 'hushed', unit: e.id });
    },
  },
  takeChalk: {
    targets: (s, u) => (chalkRoom(u) > 0 ? living(s, 'squad').filter((a) => a.id !== u.id && a.quieting > 0 && dist(a, u) <= 3).map((a) => ({ x: a.x, y: a.y })) : []),
    apply: (c, u, p) => {
      const a = unitAt(c.s, p);
      if (!a) return;
      const n = Math.min(has(u, 'broadBack') ? 3 : 2, a.quieting, chalkRoom(u));
      a.quieting -= n;
      c.events.push({ type: 'quieting', unit: a.id, level: a.quieting });
      addQuieting(c, u, n);
    },
  },
  pole: {
    targets: (s, u) => lineTargets(s, u, 1, 2),
    apply: (c, u, p) => {
      const t = unitAt(c.s, p);
      hit(c, u, p, (has(u, 'hotPole') ? 3 : 2) + more(c, 1), c.power);
      if (c.power && t && !t.dead) push(c, t, ...away(u, t));
    },
  },
  turn: {
    targets: (s, u) =>
      s.strikes
        .map((st) => unitById(s, st.by))
        .filter((e): e is Unit => !!e && !e.dead && dist(e, u) <= (has(u, 'farTurn') ? 5 : 4))
        .map((e) => ({ x: e.x, y: e.y })),
    apply: (c, u, p) => {
      const e = unitAt(c.s, p);
      const st = e && c.s.strikes.find((k) => k.by === e.id);
      if (!e || !st) return;
      const d = strikeHeading(st.from, st.target);
      // A Hardened Lamplighter turns it two tiles; a wall or the edge on the way still loses it.
      const steps = (has(u, 'hardTurn') ? 2 : 1) + more(c, 1);
      let to = st.target;
      for (let i = 0; i < steps; i++) {
        to = { x: to.x + d.x, y: to.y + d.y };
        if (!inBounds(c.s, to) || tileAt(c.s, to) === 'wall' || samePos(to, st.from)) {
          cancelStrike(c, e);
          return;
        }
      }
      c.events.push({ type: 'strikeTurned', by: e.id, from: st.target, to });
      st.target = to;
      if (st.area) st.area = st.area.map((q) => ({ x: q.x + d.x * steps, y: q.y + d.y * steps }));
    },
  },
  flare: {
    targets: (s, u) => {
      const out: Pos[] = [];
      for (let y = u.y - 4; y <= u.y + 4; y++)
        for (let x = u.x - 4; x <= u.x + 4; x++) {
          const p = { x, y };
          if (!inBounds(s, p) || dist(p, u) > 4 || tileAt(s, p) === 'wall') continue;
          const lit = light(u, p);
          if (lit.some((q) => unitAt(s, q)?.side === 'enemy' || s.spawns.some((sp) => samePos(sp.at, q)))) out.push(p);
        }
      return out;
    },
    apply: (c, u, p) => {
      const lit = light(u, p).filter((q) => inBounds(c.s, q));
      for (const q of lit) {
        const e = unitAt(c.s, q);
        if (e?.side !== 'enemy') continue;
        hit(c, u, q, 1, true);
        if (!e.dead) cancelStrike(c, e);
      }
      for (const sp of c.s.spawns.filter((sp) => lit.some((q) => samePos(q, sp.at)))) c.events.push({ type: 'snuffed', at: sp.at });
      c.s.spawns = c.s.spawns.filter((sp) => !lit.some((q) => samePos(q, sp.at)));
    },
  },
};
