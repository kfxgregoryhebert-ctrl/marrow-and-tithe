import { abilityTargets, createBattle, endTurn, moveTargets, performAbility, performMove, type Scenario } from '../src/core/battle';
import { living, unitAt } from '../src/core/board';
import { RULES } from '../src/core/data';
import { DEFAULT_SEED, RIB_HOLLOW } from '../src/core/scenarios';
import type { BattleState, EnemyKind, SquadKind, Unit } from '../src/core/types';

const SQUAD_CH: Record<string, SquadKind> = { W: 'warden', L: 'leech', T: 'tithe' };
const ENEMY_CH: Record<string, EnemyKind> = { H: 'husk', S: 'spitter', P: 'penitent', I: 'inquisitor' };

/** Build a scenario from a picture: . floor, # wall, O pit, W/L/T squad, H/S/P/I enemies. */
function scenario(rows: string[], spawnRounds: number[] = []): Scenario {
  const sc: Scenario = { name: 'test', map: [], squad: [], enemies: [], spawnRounds };
  rows.forEach((row, y) => {
    sc.map.push([...row].map((ch) => (ch === '#' || ch === 'O' ? ch : '.')).join(''));
    [...row].forEach((ch, x) => {
      if (SQUAD_CH[ch]) sc.squad.push({ kind: SQUAD_CH[ch], x, y });
      if (ENEMY_CH[ch]) sc.enemies.push({ kind: ENEMY_CH[ch], x, y });
    });
  });
  return sc;
}

/** Create a battle without the opening enemy move, so tests control positions exactly. */
function battle(rows: string[], spawnRounds: number[] = []): BattleState {
  const { state } = createBattle(scenario(rows, spawnRounds), 1);
  // createBattle plans enemies; restore the drawn positions and clear strikes.
  const sc = scenario(rows, spawnRounds);
  const enemies = state.units.filter((u) => u.side === 'enemy');
  enemies.forEach((e, i) => {
    e.x = sc.enemies[i].x;
    e.y = sc.enemies[i].y;
  });
  state.strikes = [];
  return state;
}

const first = (s: BattleState, kind: string): Unit => s.units.find((u) => u.kind === kind)!;

describe('movement', () => {
  it('moves within range and spends an action', () => {
    const s = battle(['W.....', '......', '.....H']);
    const w = first(s, 'warden');
    expect(moveTargets(s, w.id)).toContainEqual({ x: 3, y: 0 });
    expect(moveTargets(s, w.id)).not.toContainEqual({ x: 4, y: 0 });
    performMove(s, w.id, { x: 3, y: 0 });
    expect([w.x, w.y, w.ap]).toEqual([3, 0, 1]);
  });

  it('cannot walk through walls or pits', () => {
    const s = battle(['W#O...', '.#....', '.....H']);
    const targets = moveTargets(s, first(s, 'warden').id);
    expect(targets).not.toContainEqual({ x: 1, y: 0 });
    expect(targets).not.toContainEqual({ x: 2, y: 0 });
  });
});

describe('displacement', () => {
  it('a shove into a pit kills the enemy', () => {
    const s = battle(['WHO...', '......', '.....H']);
    const w = first(s, 'warden');
    performAbility(s, w.id, 'shove', { x: 1, y: 0 });
    const husk = s.units.find((u) => u.kind === 'husk' && u.x === 2)!;
    expect(husk.dead).toBe(true);
    expect(husk.deathCause).toBe('fell');
  });

  it('a shove into a wall deals bump damage and the enemy stays', () => {
    const s = battle(['WH#...', '......', '.....H']);
    performAbility(s, first(s, 'warden').id, 'shove', { x: 1, y: 0 });
    const husk = unitAt(s, { x: 1, y: 0 })!;
    expect(husk.hp).toBe(husk.maxHp - RULES.bumpDamage);
  });

  it('a displaced enemy loses its telegraphed strike', () => {
    const s = battle(['......', 'WH....', '......', '.....I']);
    const husk = first(s, 'husk');
    s.strikes = [{ by: husk.id, from: { x: 1, y: 1 }, target: { x: 0, y: 1 }, damage: 2 }];
    performAbility(s, first(s, 'warden').id, 'shove', { x: 1, y: 1 });
    expect(s.strikes).toHaveLength(0);
  });

  it('hook drags across a pit and the target falls', () => {
    const s = battle(['T.O.H...', '........', '.......I']);
    const t = first(s, 'tithe');
    expect(abilityTargets(s, t.id, 'hook')).toContainEqual({ x: 4, y: 0 });
    performAbility(s, t.id, 'hook', { x: 4, y: 0 });
    expect(first(s, 'husk').deathCause).toBe('fell');
  });
});

describe('enemy phase', () => {
  it('a strike lands on whoever stands on the tile, even another enemy', () => {
    const s = battle(['W.....', '.HI...', '......', '......']);
    const inq = first(s, 'inquisitor');
    const husk = first(s, 'husk');
    s.strikes = [{ by: inq.id, from: { x: 2, y: 1 }, target: { x: 1, y: 1 }, damage: 3 }];
    endTurn(s);
    expect(husk.hp).toBe(husk.maxHp - 3);
  });

  it('cracks appear with one round of warning and collapse on the Spasm', () => {
    const { state: s } = createBattle(RIB_HOLLOW, DEFAULT_SEED);
    endTurn(s); // spasmIn 3 -> 2
    expect(s.tiles.flat()).not.toContain('crack');
    endTurn(s); // 2 -> 1: cracks appear
    if (s.phase !== 'player') return;
    expect(s.tiles.flat().filter((t) => t === 'crack')).toHaveLength(RULES.cracksPerSpasm);
    const pitsBefore = s.tiles.flat().filter((t) => t === 'pit').length;
    endTurn(s); // 1 -> 0: collapse
    expect(s.tiles.flat().filter((t) => t === 'pit').length).toBe(pitsBefore + RULES.cracksPerSpasm);
    expect(s.tiles.flat()).not.toContain('crack');
  });

  it('standing on a spawn tile blocks it and costs 1 HP', () => {
    const s = battle(['......', '.W....', '......', '.....H'], []);
    const w = first(s, 'warden');
    s.spawns = [{ at: { x: 1, y: 1 }, kind: 'husk' }];
    const before = w.hp;
    endTurn(s);
    expect(w.hp).toBe(before - RULES.spawnBlockDamage);
    expect(living(s, 'enemy')).toHaveLength(1);
  });
});

describe('Ichor, Quieting and Dread', () => {
  it('Ichor abilities spend Ichor and add Quieting; at the maximum the unit becomes a wall', () => {
    const s = battle(['T...H...', '........', '.......I']);
    const t = first(s, 'tithe');
    t.quieting = RULES.maxQuieting - 1;
    performAbility(s, t.id, 'toll', { x: 4, y: 0 });
    expect(s.ichor).toBe(RULES.ichorPool - 1);
    expect(t.dead).toBe(true);
    expect(t.deathCause).toBe('quiet');
    expect(s.tiles[0][0]).toBe('wall');
  });

  it('Quieting 2 adds a point of damage', () => {
    const s = battle(['WI......', '........', '.......H']);
    const w = first(s, 'warden');
    w.quieting = RULES.quietingBonusAt;
    performAbility(s, w.id, 'strike', { x: 1, y: 0 });
    expect(first(s, 'inquisitor').hp).toBe(6 - 4);
  });

  it('a shaken unit gets one action per round', () => {
    const s = battle(['W.......', '........', '.......H']);
    const w = first(s, 'warden');
    w.dread = RULES.shakenAt;
    endTurn(s);
    expect(w.ap).toBe(RULES.shakenActions);
  });

  it('losing an ally raises Dread in the survivors', () => {
    const s = battle(['WL......', '........', '.......H']);
    const l = first(s, 'leech');
    l.hp = 1;
    s.strikes = [{ by: first(s, 'husk').id, from: { x: 7, y: 2 }, target: { x: 1, y: 0 }, damage: 2 }];
    endTurn(s);
    expect(l.dead).toBe(true);
    expect(first(s, 'warden').dread).toBe(RULES.dreadOnAllyLost);
  });
});

describe('the Rib Hollow scenario', () => {
  it('is deterministic for a given seed', () => {
    const a = createBattle(RIB_HOLLOW, DEFAULT_SEED).state;
    const b = createBattle(RIB_HOLLOW, DEFAULT_SEED).state;
    for (let i = 0; i < 4; i++) {
      endTurn(a);
      endTurn(b);
    }
    expect(a).toEqual(b);
  });

  it('a squad that never acts is wiped out', () => {
    const { state: s } = createBattle(RIB_HOLLOW, DEFAULT_SEED);
    let rounds = 0;
    while (s.phase === 'player' && rounds < 30) {
      endTurn(s);
      rounds++;
    }
    expect(s.phase).toBe('lost');
  });

  it('clearing the board early does not win before every reinforcement has arrived', () => {
    const s = battle(['WH......', '........', '........'], [2]);
    first(s, 'husk').hp = 1;
    performAbility(s, first(s, 'warden').id, 'strike', { x: 1, y: 0 });
    expect(living(s, 'enemy')).toHaveLength(0);
    expect(s.phase).toBe('player');
    endTurn(s); // round 2: the reinforcement is marked
    expect(s.spawns).toHaveLength(1);
    endTurn(s); // it arrives
    expect(living(s, 'enemy')).toHaveLength(1);
  });
});
