// The primitive things that happen to units: damage, healing, death, being pushed or dragged.
// Each records GameEvents so the view can animate them in order.
import { inBounds, living, neighbours, tileAt, unitAt } from './board';
import { ELITE_HP, ENEMIES, NEUTRALS, RULES, sideOf, unitHp } from './data';
import type { BattleState, DeathCause, Elite, EnemyKind, GameEvent, NeutralKind, Pos, Unit, UnitKind } from './types';

export interface Ctx {
  s: BattleState;
  events: GameEvent[];
  /** The ability being used has Ichor burnt into it (its empowered form). */
  power?: boolean;
}

/** A new unit, at full health. An elite enemy is tougher and carries its extra. */
export function makeUnit(s: BattleState, kind: UnitKind, x: number, y: number, elite?: Elite): Unit {
  const side = sideOf(kind);
  const hp = unitHp(kind) + (elite ? ELITE_HP : 0);
  return {
    id: s.nextId++,
    kind,
    side,
    x,
    y,
    hp,
    maxHp: hp,
    ap: side === 'squad' ? RULES.actionsPerRound : 0,
    dread: 0,
    quieting: 0,
    halfHpTriggered: false,
    dead: false,
    ...(elite ? { elite } : {}),
  };
}

/** The nearest open floor tiles to `from`, nearest first, walking out from it (up to `n`). */
export function openNear(s: BattleState, from: Pos, n: number): Pos[] {
  const out: Pos[] = [];
  const seen = new Set([`${from.x},${from.y}`]);
  const queue = [{ x: from.x, y: from.y }];
  while (queue.length && out.length < n) {
    const p = queue.shift()!;
    for (const q of neighbours(p)) {
      const k = `${q.x},${q.y}`;
      if (seen.has(k) || !inBounds(s, q) || tileAt(s, q) === 'wall' || tileAt(s, q) === 'pit') continue;
      seen.add(k);
      queue.push(q);
      if (tileAt(s, q) === 'floor' && !unitAt(s, q)) out.push(q);
      if (out.length >= n) break;
    }
  }
  return out;
}

export function damage(c: Ctx, u: Unit | undefined, amount: number): void {
  if (!u || u.dead || amount <= 0) return;
  // An armoured elite takes 1 less from each hit, but never less than 1.
  if (u.elite === 'armoured') amount = Math.max(1, amount - 1);
  u.hp -= amount;
  c.events.push({ type: 'damage', unit: u.id, amount, hpAfter: Math.max(0, u.hp) });
  if (u.hp <= 0) {
    kill(c, u, 'slain');
    return;
  }
  if (u.side === 'squad' && u.hp <= u.maxHp / 2 && !u.halfHpTriggered) {
    u.halfHpTriggered = true;
    addDread(u, RULES.dreadOnHalfHp);
  }
  // The Chalk Mother, brought to half health, calls a Chanter to her side, once.
  if (u.kind === 'chalkMother' && !u.rallied && u.hp <= u.maxHp / 2) {
    u.rallied = true;
    const called: number[] = [];
    for (const p of openNear(c.s, u, RULES.motherRally)) {
      const p2 = makeUnit(c.s, 'chanter', p.x, p.y);
      c.s.units.push(p2);
      called.push(p2.id);
    }
    c.events.push({ type: 'rallied', unit: u.id, called });
  }
}

export function heal(c: Ctx, u: Unit, amount: number): void {
  const before = u.hp;
  u.hp = Math.min(u.maxHp, u.hp + amount);
  if (u.hp > u.maxHp / 2) u.halfHpTriggered = false;
  if (u.hp > before) c.events.push({ type: 'heal', unit: u.id, amount: u.hp - before, hpAfter: u.hp });
}

/** Add Quieting to a squad unit. At the maximum it turns to chalk where it stands and becomes a wall. */
export function addQuieting(c: Ctx, u: Unit, amount: number, byEnemy = false): void {
  if (u.dead || u.side !== 'squad' || amount <= 0) return;
  // Enemies can quiet a member by at most RULES.enemyQuietingPerRound each round, however many chant at them.
  if (byEnemy) {
    const had = u.quietedRound === c.s.round ? u.quietedBy ?? 0 : 0;
    amount = Math.min(amount, RULES.enemyQuietingPerRound - had);
    if (amount <= 0) return;
    u.quietedRound = c.s.round;
    u.quietedBy = had + amount;
  }
  u.quieting = Math.min(RULES.maxQuieting, u.quieting + amount);
  c.events.push({ type: 'quieting', unit: u.id, level: u.quieting, byEnemy });
  if (u.quieting >= RULES.maxQuieting) {
    c.s.tiles[u.y][u.x] = 'wall';
    // The wall is them: the board draws it as a chalk statue of who stood there.
    (c.s.chalked ??= []).push({ x: u.x, y: u.y, kind: u.kind, unit: u.id });
    kill(c, u, 'quiet');
  }
}

export const isHeavy = (u: Unit) => u.side === 'enemy' && !!ENEMIES[u.kind as EnemyKind].heavy;

export function addDread(u: Unit, amount: number): void {
  u.dread = Math.max(0, Math.min(RULES.maxDread, u.dread + amount));
}

export function kill(c: Ctx, u: Unit, cause: DeathCause): void {
  if (u.dead) return;
  // Some protected people are wanted alive: struck down, they are carried off instead.
  if (cause === 'slain' && u.side === 'neutral' && (NEUTRALS[u.kind as NeutralKind].carried || u.carriedOff)) cause = 'taken';
  u.dead = true;
  u.deathCause = cause;
  u.diedRound = c.s.round;
  c.s.strikes = c.s.strikes.filter((st) => st.by !== u.id);
  c.events.push({ type: 'death', unit: u.id, cause });
  if (u.side === 'enemy') {
    const def = ENEMIES[u.kind as EnemyKind];
    // A Gutter Knife bleeds back what it stole.
    if (u.stolen) {
      const back = Math.min(u.stolen, RULES.ichorPool - c.s.ichor);
      if (back > 0) {
        c.s.ichor += back;
        c.events.push({ type: 'ichorGain', unit: u.id, amount: back });
      }
    }
    // A Scab cut down splits in two; one that falls into the Wound is gone.
    if (def.splits && cause === 'slain') {
      const into: number[] = [];
      for (const p of openNear(c.s, u, 2)) {
        const n = makeUnit(c.s, def.splits, p.x, p.y);
        c.s.units.push(n);
        into.push(n.id);
      }
      if (into.length) c.events.push({ type: 'split', unit: u.id, into });
    }
  }
  if (u.side === 'squad') {
    for (const a of living(c.s, 'squad')) {
      if (a.mods?.grief) {
        if (!a.grieving) c.events.push({ type: 'grief', unit: a.id });
        a.grieving = true;
      }
      if (!a.mods?.fearless) addDread(a, RULES.dreadOnAllyLost + (a.mods?.grief ? 1 : 0));
    }
  } else if (u.side === 'neutral') {
    for (const a of living(c.s, 'squad')) if (!a.mods?.fearless) addDread(a, RULES.dreadOnProtectedLost);
  } else {
    for (const a of living(c.s, 'squad')) addDread(a, RULES.dreadOnEnemyKilled);
    // Every kill bleeds a little Ichor the squad can use this battle.
    const gain = Math.min(RULES.ichorPerKill, RULES.ichorPool - c.s.ichor);
    if (gain > 0) {
      c.s.ichor += gain;
      c.events.push({ type: 'ichorGain', unit: u.id, amount: gain });
    }
  }
}

/**
 * Move a unit by force (push or drag); onto a pit, anything falls. An enemy's declared strike moves with it,
 * keeping its aim: pushed one tile east, it lands one tile east of where it would have. A strike moved into a
 * wall or off the board is lost.
 */
export function displace(c: Ctx, u: Unit, to: Pos): void {
  const from = { x: u.x, y: u.y };
  u.x = to.x;
  u.y = to.y;
  c.events.push({ type: 'move', unit: u.id, from, to, forced: true });
  u.movedRound = c.s.round;
  const st = u.side === 'enemy' ? c.s.strikes.find((k) => k.by === u.id) : undefined;
  if (st && tileAt(c.s, to) !== 'pit') {
    const dx = to.x - from.x, dy = to.y - from.y;
    const target = { x: st.target.x + dx, y: st.target.y + dy };
    if (!inBounds(c.s, target) || tileAt(c.s, target) === 'wall') {
      c.s.strikes = c.s.strikes.filter((k) => k !== st);
      c.events.push({ type: 'strikeCancelled', by: u.id });
    } else {
      c.events.push({ type: 'strikeTurned', by: u.id, from: st.target, to: target, carried: true });
      st.target = target;
      st.from = { x: st.from.x + dx, y: st.from.y + dy };
      if (st.area) st.area = st.area.map((q) => ({ x: q.x + dx, y: q.y + dy }));
    }
  }
  if (tileAt(c.s, to) === 'pit') kill(c, u, 'fell');
}

/** Push one tile in direction (dx, dy). Walls and the edge deal bump damage; a unit in the way takes it too. */
export function push(c: Ctx, u: Unit, dx: number, dy: number): void {
  const to = { x: u.x + dx, y: u.y + dy };
  if (isHeavy(u)) {
    c.events.push({ type: 'unmoved', unit: u.id });
    damage(c, u, RULES.bumpDamage);
    return;
  }
  if (!inBounds(c.s, to) || tileAt(c.s, to) === 'wall') {
    c.events.push({ type: 'bump', unit: u.id, into: to });
    damage(c, u, RULES.bumpDamage);
    return;
  }
  const other = unitAt(c.s, to);
  if (other) {
    c.events.push({ type: 'bump', unit: u.id, into: to });
    damage(c, u, RULES.bumpDamage);
    damage(c, other, RULES.bumpDamage);
    return;
  }
  displace(c, u, to);
}

/** Drag `u` toward `toward` one tile at a time until adjacent or blocked. Pits on the way swallow it. */
export function drag(c: Ctx, u: Unit, toward: Pos): void {
  if (isHeavy(u)) {
    c.events.push({ type: 'unmoved', unit: u.id });
    return;
  }
  const dx = Math.sign(toward.x - u.x);
  const dy = Math.sign(toward.y - u.y);
  while (!u.dead && Math.abs(toward.x - u.x) + Math.abs(toward.y - u.y) > 1) {
    const next = { x: u.x + dx, y: u.y + dy };
    if (!inBounds(c.s, next) || tileAt(c.s, next) === 'wall' || unitAt(c.s, next)) break;
    displace(c, u, next);
  }
}
