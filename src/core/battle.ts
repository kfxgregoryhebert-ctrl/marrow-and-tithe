// The battle state machine: set-up, player actions and the enemy phase.
// Every function that changes the state returns the events it caused, in order.
import { ABILITY_IMPL } from './abilities';
import { dist, hasPos, inBounds, isOpen, key, living, neighbours, random, reachable, samePos, tileAt, unitAt, unitById } from './board';
import { ABILITIES, ENEMIES, RULES, SQUAD } from './data';
import { addDread, addQuieting, damage, displace, kill, makeUnit, type Ctx } from './effects';
import { planEnemies } from './enemyAI';
import type { AbilityId, BattleState, Elite, EnemyKind, GameEvent, NeutralKind, Objective, Pos, SquadKind, Strike, Tile, Unit, UnitMods, UpgradeId, Theme } from './types';

export interface Scenario {
  name: string;
  /** Rows of the map: '.' floor, '#' bone wall, 'O' pit. */
  map: string[];
  squad: { kind: SquadKind; x: number; y: number }[];
  enemies: { kind: EnemyKind; x: number; y: number; elite?: Elite }[];
  /** People to protect, who never move or act. */
  /** `carried`: struck down, this one is carried off hurt instead of killed. */
  neutrals?: { kind: NeutralKind; x: number; y: number; carried?: boolean }[];
  /** Rounds at whose start a reinforcement is marked; it arrives in the following enemy phase. */
  spawnRounds: number[];
  /** What a reinforcement can be. Default: Husk or Inquisitor. */
  spawnKinds?: EnemyKind[];
  /** Default: rout (kill everything). */
  objective?: Objective;
  /** Enemy phases between Spasms. Default RULES.spasmInterval. */
  spasmInterval?: number;
  /** The look of the place (art only). */
  theme?: Theme;
}

/** Campaign carry-over: the squad's current condition and the Ichor brought into battle. */
export interface BattleOptions {
  ichor?: number;
  /** One entry per scenario squad slot, in order. */
  members?: { memberId: number; kind: SquadKind; hp: number; maxHp: number; dread: number; quieting: number; mods?: UnitMods; apDelta?: number; upgrades?: UpgradeId[] }[];
}

export function createBattle(sc: Scenario, seed: number, opts: BattleOptions = {}): { state: BattleState; events: GameEvent[] } {
  const tiles: Tile[][] = sc.map.map((row) => [...row].map((ch) => (ch === '#' ? 'wall' : ch === 'O' ? 'pit' : 'floor')));
  const s: BattleState = {
    width: tiles[0].length,
    height: tiles.length,
    tiles,
    units: [],
    strikes: [],
    spawns: [],
    round: 1,
    ichor: opts.ichor ?? RULES.ichorPool,
    spasmIn: sc.spasmInterval ?? RULES.spasmInterval,
    phase: 'player',
    spawnRounds: [...sc.spawnRounds],
    spawnKinds: sc.spawnKinds ?? ['husk', 'inquisitor'],
    spasmInterval: sc.spasmInterval ?? RULES.spasmInterval,
    objective: sc.objective ?? { type: 'rout' },
    theme: sc.theme,
    rng: (Math.abs(Math.floor(seed)) % 2147483646) + 1,
    nextId: 1,
  };
  if (opts.members) {
    opts.members.forEach((m, i) => {
      const slot = sc.squad[i];
      if (!slot) return;
      const u = makeUnit(s, m.kind, slot.x, slot.y);
      Object.assign(u, { hp: m.hp, maxHp: m.maxHp, dread: Math.min(RULES.maxDread, m.dread), quieting: m.quieting, memberId: m.memberId, halfHpTriggered: m.hp <= m.maxHp / 2, mods: m.mods, upgrades: m.upgrades?.length ? [...m.upgrades] : undefined });
      u.ap = Math.max(1, (u.dread >= RULES.shakenAt ? RULES.shakenActions : RULES.actionsPerRound) + (m.apDelta ?? 0));
      s.units.push(u);
    });
  } else for (const u of sc.squad) s.units.push(makeUnit(s, u.kind, u.x, u.y));
  for (const e of sc.enemies) s.units.push(makeUnit(s, e.kind, e.x, e.y, e.elite));
  for (const n of sc.neutrals ?? []) {
    const u = makeUnit(s, n.kind, n.x, n.y);
    if (n.carried) u.carriedOff = true;
    s.units.push(u);
  }
  s.startEnemies = sc.enemies.length;
  if (s.objective.type === 'valves') s.shut = [];
  if (s.objective.type === 'salvage') (s.salvaged = []), (s.lostBarrels = []);
  const c: Ctx = { s, events: [] };
  planEnemies(c);
  return { state: s, events: c.events };
}

export function cloneState(s: BattleState): BattleState {
  return structuredClone(s);
}

// ---- Queries -------------------------------------------------------------

export function canAct(s: BattleState, u: Unit | undefined): u is Unit {
  return !!u && !u.dead && u.side === 'squad' && u.ap > 0 && s.phase === 'player';
}

export function moveTargets(s: BattleState, unitId: number): Pos[] {
  const u = unitById(s, unitId);
  return canAct(s, u) ? reachable(s, u) : [];
}

/** What using this ability costs in battle Ichor: its own price, or the price of burning Ichor into a free one. */
export function abilityCost(ability: AbilityId, power = false): number {
  return ABILITIES[ability].ichor + (power ? RULES.empowerCost : 0);
}

/** Whether this ability has an Ichor-burnt form. */
export const canEmpower = (ability: AbilityId) => !!ABILITIES[ability].empowered;

/** Tiles this ability can be used on; `power` asks for its Ichor-burnt form (none if it has none). */
export function abilityTargets(s: BattleState, unitId: number, ability: AbilityId, power = false): Pos[] {
  const u = unitById(s, unitId);
  if (!canAct(s, u) || (u.acted && RULES.oneAbilityPerRound)) return [];
  if (!(SQUAD[u.kind as SquadKind]?.abilities as AbilityId[] | undefined)?.includes(ability)) return [];
  if (power && !canEmpower(ability)) return [];
  if (abilityCost(ability, power) > s.ichor) return [];
  return ABILITY_IMPL[ability].targets(s, u, power);
}

/** What an ability would do, worked out on a copy of the battle: the events, and the battle after. Exact, since randomness is part of the copy. */
export function forecastAbility(s: BattleState, unitId: number, ability: AbilityId, target: Pos, power = false): { events: GameEvent[]; after: BattleState } | null {
  const after = cloneState(s);
  const events = performAbility(after, unitId, ability, target, power);
  return events.length ? { events, after } : null;
}

export function enemiesRemaining(s: BattleState): number {
  return living(s, 'enemy').length + s.spawns.length;
}

// ---- Player actions ------------------------------------------------------

export function performMove(s: BattleState, unitId: number, to: Pos): GameEvent[] {
  const u = unitById(s, unitId);
  if (!canAct(s, u) || !hasPos(reachable(s, u), to)) return [];
  const from = { x: u.x, y: u.y };
  // Trading places with a protected person next to you: they step into your tile.
  const other = unitAt(s, to);
  // Stepping away from an enemy that can hit lets each one hit you as you go.
  const graze = RULES.disengageDamage ? disengagers(s, u) : [];
  u.x = to.x;
  u.y = to.y;
  u.ap--;
  const c: Ctx = { s, events: [{ type: 'move', unit: u.id, from, to, forced: false }] };
  for (const e of graze) {
    if (u.dead) break;
    c.events.push({ type: 'graze', by: e.id, unit: u.id });
    damage(c, u, RULES.disengageDamage);
  }
  if (other && other.side === 'neutral') {
    other.x = from.x;
    other.y = from.y;
    c.events.push({ type: 'move', unit: other.id, from: to, to: from, forced: true });
  }
  // Stepping onto an open valve shuts it.
  const o = s.objective;
  if (o.type === 'valves' && hasPos(o.tiles, to) && !hasPos(s.shut ?? [], to)) {
    (s.shut ??= []).push({ ...to });
    c.events.push({ type: 'valve', at: { ...to } });
    s.lastBlow = { by: u.id, round: s.round, what: 'valve' };
  }
  // Stepping onto a barrel takes it.
  if (o.type === 'salvage' && barrelsLeft(s).some((b) => samePos(b, to))) {
    (s.salvaged ??= []).push({ ...to });
    c.events.push({ type: 'barrel', at: { ...to }, by: u.id });
    s.lastBlow = { by: u.id, round: s.round, what: 'barrel' };
  }
  checkEnd(c);
  return c.events;
}

export function performAbility(s: BattleState, unitId: number, ability: AbilityId, target: Pos, power = false): GameEvent[] {
  const u = unitById(s, unitId);
  if (!canAct(s, u) || !hasPos(abilityTargets(s, unitId, ability, power), target)) return [];
  const c: Ctx = { s, events: [{ type: 'ability', unit: u.id, ability, target, ...(power ? { power: true } : {}) }], power };
  u.ap--;
  u.acted = true;
  const cost = abilityCost(ability, power);
  s.ichor -= cost;
  const before = living(s, 'enemy').length;
  ABILITY_IMPL[ability].apply(c, u, target);
  const killed = before - living(s, 'enemy').length;
  if (killed > 0) {
    s.lastBlow = { by: u.id, round: s.round, what: 'kill' };
    u.kills = (u.kills ?? 0) + killed;
  }
  if (cost && !u.dead) addQuieting(c, u, 1);
  // A Zealot can't bear to watch the Sleeper's blood burnt.
  if (cost) for (const z of living(s, 'squad')) if (z.mods?.ichorDread) addDread(z, z.mods.ichorDread);
  checkEnd(c);
  return c.events;
}

// ---- Enemy phase ---------------------------------------------------------

/** Enemies next to a squad unit that would hit it if it walked away: those that can hit, not hushed. */
export function disengagers(s: BattleState, u: Unit): Unit[] {
  return living(s, 'enemy').filter((e) => dist(e, u) === 1 && !e.hushed && ((ENEMIES[e.kind as EnemyKind]?.damage ?? 0) > 0));
}

/**
 * Where the marked person of a melee strike would still be hit if they stood there when it lands: next to the
 * striker, or next to an open tile the striker could lunge onto. Empty for strikes that keep to their tile.
 */
export function followTiles(s: BattleState, st: Strike): Pos[] {
  const by = unitById(s, st.by);
  if (st.mark === undefined || !by || by.dead || !RULES.lunge) return [];
  const out: Pos[] = [];
  for (let y = by.y - 2; y <= by.y + 2; y++)
    for (let x = by.x - 2; x <= by.x + 2; x++) {
      const p = { x, y };
      const d = dist(p, by);
      if (!inBounds(s, p) || d < 1 || d > 2) continue;
      if (d === 1 || [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
        const q = { x: by.x + dx, y: by.y + dy };
        return inBounds(s, q) && (tileAt(s, q) === 'floor' || tileAt(s, q) === 'crack') && (!unitAt(s, q) || unitAt(s, q)!.id === st.mark) && dist(q, p) === 1;
      })) out.push(p);
    }
  return out;
}

/** Where a melee striker can step (one tile, onto open ground) to stand next to its mark; none if already next to them. */
function lungeStep(s: BattleState, by: Unit, mark: Unit): Pos | null {
  if (dist(by, mark) === 1) return null;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const p = { x: by.x + dx, y: by.y + dy };
    if (!inBounds(s, p) || tileAt(s, p) !== 'floor' && tileAt(s, p) !== 'crack' || unitAt(s, p) || dist(p, mark) !== 1) continue;
    return p;
  }
  return null;
}

export function endTurn(s: BattleState): GameEvent[] {
  if (s.phase !== 'player') return [];
  const c: Ctx = { s, events: [] };

  // 1. Strikes land on whatever stands on the target tiles.
  for (const st of [...s.strikes]) {
    const by = unitById(s, st.by);
    if (!by || by.dead || !samePos(by, st.from)) continue;
    // A Bell-Ringer's toll: every squad unit within 3 is pushed a step straight away from it.
    if (ENEMIES[by.kind as EnemyKind]?.reach === 'toll') {
      c.events.push({ type: 'strikeLands', by: st.by, target: st.target, hit: null });
      tollBell(c, by);
      continue;
    }
    // A melee strike follows its mark: if they have stepped away but are still a step from the striker's reach,
    // the striker lunges one tile after them and strikes where they stand now.
    const mark = st.mark !== undefined ? unitById(s, st.mark) : undefined;
    if (RULES.lunge && mark && !mark.dead && !samePos(mark, st.target)) {
      const step = lungeStep(s, by, mark);
      if (step) {
        c.events.push({ type: 'enemyMove', unit: by.id, from: { x: by.x, y: by.y }, to: step });
        by.x = step.x;
        by.y = step.y;
        st.target = { x: mark.x, y: mark.y };
        if (tileAt(s, step) === 'pit') continue;
      }
    }
    const victim = unitAt(s, st.target);
    c.events.push({ type: 'strikeLands', by: st.by, target: st.target, hit: victim?.id ?? null, area: st.area });
    // A Gutter Knife's hit on a squad unit takes 1 Ichor from the pool.
    if (ENEMIES[by.kind as EnemyKind]?.thief && victim?.side === 'squad' && s.ichor > 0) {
      s.ichor--;
      by.stolen = (by.stolen ?? 0) + 1;
      c.events.push({ type: 'stolen', by: by.id, from: victim.id });
    }
    for (const p of [st.target, ...(st.area ?? [])]) {
      const v = unitAt(s, p);
      if (!v) continue;
      const ward = by.kind === 'inquisitor' ? v.mods?.inquisitorWard ?? 0 : 0;
      damage(c, v, Math.max(0, st.damage - ward));
      if (st.quieting && !v.dead) {
        // Pilgrim beads: the first Quieting from an enemy in a battle slides off.
        // A Lapsed Pilgrim knows the Chanters' hymns.
        if (v.mods?.chantWard && by.kind === 'chanter') c.events.push({ type: 'warded', unit: v.id, by: 'hymn' });
        else if ((v.mods?.quietWard ?? 0) > (v.wardsUsed ?? (v.wardUsed ? 1 : 0))) {
          v.wardsUsed = (v.wardsUsed ?? (v.wardUsed ? 1 : 0)) + 1;
          c.events.push({ type: 'warded', unit: v.id });
        } else addQuieting(c, v, st.quieting, true);
      }
    }
  }
  s.strikes = [];

  // 1b. An escorted cart rolls on, as far as its speed and the open road allow.
  rollCart(c);
  if (checkEnd(c)) return c.events;

  // 2. Spasm: cracked tiles collapse into pits.
  s.spasmIn--;
  if (s.spasmIn <= 0) {
    const collapsed: Pos[] = [];
    for (let y = 0; y < s.height; y++)
      for (let x = 0; x < s.width; x++)
        if (s.tiles[y][x] === 'crack') {
          s.tiles[y][x] = 'pit';
          collapsed.push({ x, y });
        }
    c.events.push({ type: 'collapse', tiles: collapsed });
    for (const b of barrelsLeft(s)) if (hasPos(collapsed, b)) loseBarrel(c, b);
    for (const p of collapsed) {
      const u = unitAt(s, p);
      if (u) kill(c, u, 'fell');
    }
    s.spasmIn = s.spasmInterval;
  }

  // 3. Reinforcements claw out, unless someone stands on the wound.
  for (const sp of s.spawns) {
    const blocker = unitAt(s, sp.at);
    if (blocker) {
      c.events.push({ type: 'spawnBlocked', at: sp.at, by: blocker.id });
      damage(c, blocker, RULES.spawnBlockDamage);
    } else {
      const u = makeUnit(s, sp.kind, sp.at.x, sp.at.y);
      s.units.push(u);
      c.events.push({ type: 'spawn', unit: u.id });
    }
  }
  s.spawns = [];
  if (checkEnd(c)) return c.events;

  // 4. Enemies move and declare their next strikes.
  planEnemies(c);

  // 4b. Enemies the Wound has cut off from the whole squad flee, and cut-off valves are shut from below,
  // so a battle can't stall.
  strandedFlee(c);
  strandedValves(c);
  strandedBoss(c);
  strandedBarrels(c);
  if (checkEnd(c)) return c.events;

  // 5. Cracks appear one full round before the Spasm.
  if (s.spasmIn === 1) crackTiles(c);

  // 6. New round.
  s.round++;
  c.events.push({ type: 'round', round: s.round });
  const o = s.objective;
  const cartLost = o.type === 'escort' && !s.units.some((u) => u.kind === 'cart' && !u.dead);
  if ((o.type === 'survive' || cartLost) && s.round > (o as { rounds: number }).rounds && living(s, 'squad').length) {
    s.phase = 'won';
    c.events.push({ type: 'phase', phase: 'won' });
    return c.events;
  }
  if (s.round > RULES.lastRound) {
    s.phase = 'lost';
    c.events.push({ type: 'phase', phase: 'lost' });
    return c.events;
  }
  // A round listed twice brings two reinforcements.
  for (const r of s.spawnRounds) if (r === s.round) markSpawn(c);
  for (const u of living(s, 'squad')) {
    u.ap = u.dread >= RULES.shakenAt ? RULES.shakenActions : RULES.actionsPerRound;
    u.acted = false;
  }
  checkEnd(c);
  return c.events;
}

/** The escorted cart rolls east, one tile at a time, until it is blocked or has gone its distance. */
function rollCart(c: Ctx): void {
  const s = c.s;
  const o = s.objective;
  if (o.type !== 'escort') return;
  const cart = s.units.find((u) => u.kind === 'cart' && !u.dead);
  if (!cart) return;
  const from = { x: cart.x, y: cart.y };
  for (let i = 0; i < o.speed; i++) {
    const next = { x: cart.x + 1, y: cart.y };
    if (!isOpen(s, next)) break;
    cart.x = next.x;
  }
  if (cart.x !== from.x) c.events.push({ type: 'move', unit: cart.id, from, to: { x: cart.x, y: cart.y }, forced: false });
}

/** Once enough of them have fallen, the rest of the enemy gives up and leaves the field. */
function breakEnemy(c: Ctx, share: number): void {
  const s = c.s;
  const fallen = s.units.filter((u) => u.side === 'enemy' && u.dead && u.deathCause !== 'fled').length;
  if (fallen < Math.ceil((s.startEnemies ?? 0) * share)) return;
  for (const e of living(s, 'enemy')) {
    e.dead = true;
    e.deathCause = 'fled';
    c.events.push({ type: 'death', unit: e.id, cause: 'fled' });
  }
  s.strikes = [];
  s.spawns = [];
  s.spawnRounds = [];
}

/**
 * Floor tiles reachable on foot from `from`, ignoring who stands where. Cracked tiles count as ground,
 * unless `cracksBlock`: they will be pits after the next Spasm.
 */
function walkRegion(s: BattleState, from: Pos, cracksBlock = false): Set<string> {
  const seen = new Set<string>([key(from)]);
  const queue: Pos[] = [from];
  while (queue.length) {
    const p = queue.shift()!;
    for (const n of neighbours(p)) {
      const t = inBounds(s, n) ? s.tiles[n.y][n.x] : 'wall';
      if ((t === 'floor' || (t === 'crack' && !cracksBlock)) && !seen.has(key(n))) {
        seen.add(key(n));
        queue.push(n);
      }
    }
  }
  return seen;
}

/**
 * Whether the squad can still do what the battle asks on foot: every open valve, and the row to reach,
 * within walking distance of the squad (every member, for the row), and a tile beside the boss.
 */
export function objectiveInReach(s: BattleState, cracksBlock = false): boolean {
  const squad = living(s, 'squad');
  if (!squad.length) return true;
  const regions = squad.map((u) => walkRegion(s, u, cracksBlock));
  const o = s.objective;
  if (o.type === 'valves') return o.tiles.every((v) => hasPos(s.shut ?? [], v) || regions.some((r) => r.has(key(v))));
  if (o.type === 'reach') return regions.every((r) => [...r].some((k) => Number(k.split(',')[1]) === o.row));
  const boss = bossOf(s);
  if (o.type === 'boss' && boss && !boss.dead) return regions.some((r) => neighbours(boss).some((n) => r.has(key(n))));
  return true;
}

/**
 * A valve the Spasms have cut off from the whole squad is shut from below by the tappers, so a battle
 * can't be left with no way to win.
 */
export function strandedValves(c: Ctx): void {
  const s = c.s;
  const o = s.objective;
  if (o.type !== 'valves') return;
  const squad = living(s, 'squad');
  if (!squad.length) return;
  const regions = squad.map((u) => walkRegion(s, u));
  for (const v of o.tiles) {
    if (hasPos(s.shut ?? [], v) || regions.some((r) => r.has(key(v)))) continue;
    (s.shut ??= []).push({ ...v });
    c.events.push({ type: 'valve', at: { ...v }, cutOff: true });
  }
}

/**
 * The toll: each squad unit within 3 of the Ringer moves 1 tile straight away from it (along the longer
 * axis), farthest first so those behind make room. A wall, the edge or someone in the way holds them;
 * a pit takes them.
 */
function tollBell(c: Ctx, by: Unit): void {
  const s = c.s;
  const pushed: number[] = [];
  const near = living(s, 'squad').filter((u) => dist(u, by) <= RULES.tollReach).sort((a, b) => dist(b, by) - dist(a, by));
  for (const u of near) {
    const dx = u.x - by.x, dy = u.y - by.y;
    const step = Math.abs(dx) >= Math.abs(dy) ? { x: Math.sign(dx), y: 0 } : { x: 0, y: Math.sign(dy) };
    if (!step.x && !step.y) continue;
    const to = { x: u.x + step.x, y: u.y + step.y };
    if (!inBounds(s, to) || tileAt(s, to) === 'wall' || unitAt(s, to)) continue;
    displace(c, u, to);
    pushed.push(u.id);
  }
  c.events.push({ type: 'tolled', by: by.id, pushed });
}

/** Barrels still on the ground in a salvage battle. */
export function barrelsLeft(s: BattleState): Pos[] {
  const o = s.objective;
  if (o.type !== 'salvage') return [];
  return o.tiles.filter((b) => !hasPos(s.salvaged ?? [], b) && !hasPos(s.lostBarrels ?? [], b));
}

function loseBarrel(c: Ctx, b: Pos, cutOff = false): void {
  (c.s.lostBarrels ??= []).push({ ...b });
  c.events.push({ type: 'barrelLost', at: { ...b }, ...(cutOff ? { cutOff } : {}) });
}

/** A barrel the Wound has cut off from the whole squad slides into the deep: it is lost. */
export function strandedBarrels(c: Ctx): void {
  const s = c.s;
  const squad = living(s, 'squad');
  if (!squad.length) return;
  const reach = new Set<string>();
  for (const u of squad) for (const k of walkRegion(s, u)) reach.add(k);
  for (const b of barrelsLeft(s)) if (!reach.has(key(b))) loseBarrel(c, b, true);
}

/**
 * A boss the Spasms have walled in, with no tile beside it the squad can walk to, climbs out to the
 * nearest open ground the squad can reach, so a boss battle can't be left with no way to win.
 */
export function strandedBoss(c: Ctx): void {
  const s = c.s;
  if (s.objective.type !== 'boss') return;
  const boss = bossOf(s);
  const squad = living(s, 'squad');
  if (!boss || boss.dead || !squad.length) return;
  const reach = new Set<string>();
  for (const u of squad) for (const k of walkRegion(s, u)) reach.add(k);
  if (neighbours(boss).some((n) => reach.has(key(n)))) return;
  let best: Pos | undefined;
  let bestD = Infinity;
  for (let y = 0; y < s.height; y++)
    for (let x = 0; x < s.width; x++) {
      const p = { x, y };
      if (s.tiles[y][x] !== 'floor' || unitAt(s, p) || !neighbours(p).some((n) => reach.has(key(n)))) continue;
      const d = Math.abs(x - boss.x) + Math.abs(y - boss.y);
      if (d < bestD) (best = p), (bestD = d);
    }
  if (!best) {
    // Nowhere the squad can reach touches open ground near her: it's the squad that's walled in. Whoever
    // has nowhere at all to step climbs out to the nearest open ground with room around it, then she's checked again.
    let moved = false;
    for (const u of squad) {
      if (walkRegion(s, u).size > 1) continue;
      let to: Pos | undefined;
      let d0 = Infinity;
      for (let y = 0; y < s.height; y++)
        for (let x = 0; x < s.width; x++) {
          const p = { x, y };
          if (s.tiles[y][x] !== 'floor' || unitAt(s, p) || !neighbours(p).some((n) => s.tiles[n.y]?.[n.x] === 'floor' && !unitAt(s, n))) continue;
          const d = Math.abs(x - u.x) + Math.abs(y - u.y);
          if (d < d0) (to = p), (d0 = d);
        }
      if (!to) continue;
      const from = { x: u.x, y: u.y };
      u.x = to.x;
      u.y = to.y;
      c.events.push({ type: 'move', unit: u.id, from, to: { ...to }, forced: false, climbed: true });
      moved = true;
    }
    if (moved) strandedBoss(c);
    return;
  }
  const from = { x: boss.x, y: boss.y };
  boss.x = best.x;
  boss.y = best.y;
  // Its strikes were aimed from where it was; it spends the turn climbing.
  s.strikes = s.strikes.filter((k) => k.by !== boss.id);
  c.events.push({ type: 'move', unit: boss.id, from, to: { ...best }, forced: false, climbed: true });
}

/**
 * An enemy (never the boss) that can't walk to any tile beside a living squad member,
 * and that no squad member can walk to, has been cut off by the Spasms. It flees.
 */
export function strandedFlee(c: Ctx): void {
  const s = c.s;
  const squad = living(s, 'squad');
  if (!squad.length) return;
  const reach = new Set<string>();
  for (const u of squad) for (const k of walkRegion(s, u)) reach.add(k);
  for (const u of squad) for (const n of neighbours(u)) reach.add(key(n));
  const boss = bossOf(s);
  for (const e of living(s, 'enemy')) {
    if (e === boss) continue;
    const region = walkRegion(s, e);
    if ([...region].some((k) => reach.has(k))) continue;
    e.dead = true;
    e.deathCause = 'fled';
    s.strikes = s.strikes.filter((k) => k.by !== e.id);
    c.events.push({ type: 'death', unit: e.id, cause: 'fled' });
  }
}

function crackTiles(c: Ctx): void {
  const s = c.s;
  const candidates: Pos[] = [];
  // The ground around a boss holds, so the squad can always get to it.
  const boss = bossOf(s);
  const nearBoss = (p: Pos) => !!boss && !boss.dead && Math.abs(p.x - boss.x) + Math.abs(p.y - boss.y) <= 1;
  // Nor does the ground on or beside an objective: open valves, or the row the squad must reach.
  const o = s.objective;
  const cart = o.type === 'escort' ? s.units.find((u) => u.kind === 'cart' && !u.dead) : undefined;
  const nearObjective = (p: Pos) =>
    (o.type === 'valves' && o.tiles.some((v) => Math.abs(p.x - v.x) + Math.abs(p.y - v.y) <= 1)) ||
    (o.type === 'reach' && Math.abs(p.y - o.row) <= 1) ||
    (!!cart && p.y === cart.y);
  for (let y = 0; y < s.height; y++)
    for (let x = 0; x < s.width; x++) if (s.tiles[y][x] === 'floor' && !unitAt(s, { x, y }) && !nearBoss({ x, y }) && !nearObjective({ x, y })) candidates.push({ x, y });
  const picked: Pos[] = [];
  // Bigger boards crack more: the count is set for 8×8.
  const count = Math.round((RULES.cracksPerSpasm * s.width * s.height) / 64);
  // A crack never cuts the squad off from what the battle asks of it (valves, the row, the boss).
  const guard = objectiveInReach(s, true);
  while (picked.length < count && candidates.length) {
    const p = candidates.splice(Math.floor(random(s) * candidates.length), 1)[0];
    s.tiles[p.y][p.x] = 'crack';
    if (guard && !objectiveInReach(s, true)) {
      s.tiles[p.y][p.x] = 'floor';
      continue;
    }
    picked.push(p);
  }
  c.events.push({ type: 'crack', tiles: picked });
}

function markSpawn(c: Ctx): void {
  const s = c.s;
  const edge: Pos[] = [];
  for (let y = 0; y < s.height; y++)
    for (let x = 0; x < s.width; x++)
      if ((y === 0 || x === 0 || x === s.width - 1) && s.tiles[y][x] === 'floor' && isOpen(s, { x, y })) edge.push({ x, y });
  if (!edge.length) return;
  const at = edge[Math.floor(random(s) * edge.length)];
  const kind = s.spawnKinds[Math.floor(random(s) * s.spawnKinds.length)];
  s.spawns.push({ at, kind });
  c.events.push({ type: 'spawnMarked', at });
}

/** The boss of a boss battle, if there is one. */
export function bossOf(s: BattleState): Unit | undefined {
  return s.objective.type === 'boss' ? s.units.find((u) => u.side === 'enemy' && ENEMIES[u.kind as EnemyKind].heavy) : undefined;
}

/**
 * Lose when the whole squad is gone. Win by the objective: rout when no enemies and no reinforcements remain;
 * boss when the boss falls (the rest scatter); survive when the set number of rounds has passed (checked in endTurn).
 */
function checkEnd(c: Ctx): boolean {
  const s = c.s;
  if (s.phase !== 'player') return true;
  const boss = bossOf(s);
  const o = s.objective;
  if (o.type === 'rout' && o.breakAt) breakEnemy(c, o.breakAt);
  const squad = living(s, 'squad');
  if (!squad.length) s.phase = 'lost';
  else if (boss && boss.dead) s.phase = 'won';
  else if (o.type === 'valves' && o.tiles.every((p) => hasPos(s.shut ?? [], p))) s.phase = 'won';
  else if (o.type === 'salvage' && !barrelsLeft(s).length) s.phase = (s.salvaged ?? []).length ? 'won' : 'lost';
  else if (o.type === 'reach' && squad.every((u) => u.y === o.row)) s.phase = 'won';
  else if (o.type === 'escort' && s.units.some((u) => u.kind === 'cart' && !u.dead && u.x >= o.toX)) s.phase = 'won';
  else if (o.type !== 'valves' && o.type !== 'reach' && o.type !== 'escort' && o.type !== 'salvage' && !enemiesRemaining(s) && !s.spawnRounds.some((r) => r > s.round)) s.phase = 'won';
  else return false;
  c.events.push({ type: 'phase', phase: s.phase });
  return true;
}
