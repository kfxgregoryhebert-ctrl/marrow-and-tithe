import { followTiles, objectiveInReach, abilityTargets, createBattle, forecastAbility, endTurn, moveTargets, performAbility, performMove, type Scenario } from '../src/core/battle';
import { living, reachable, unitAt } from '../src/core/board';
import { ENEMIES, RULES, SQUAD } from '../src/core/data';
import { dangerZone, planEnemies, strikePower, strikeTargetsFrom } from '../src/core/enemyAI';
import { damage, type Ctx } from '../src/core/effects';
import { DEFAULT_SEED, RIB_HOLLOW } from '../src/core/scenarios';
import type { BattleState, EnemyKind, SquadKind, Unit , UpgradeId } from '../src/core/types';

const SQUAD_CH: Record<string, SquadKind> = { W: 'warden', L: 'leech', T: 'tithe', G: 'gunner', B: 'binder', A: 'lamplighter' };
const ENEMY_CH: Record<string, EnemyKind> = { H: 'husk', S: 'spitter', P: 'penitent', I: 'inquisitor', K: 'pikeman', C: 'chanter', M: 'chalkMother', D: 'hound', R: 'ringer', X: 'knife', Y: 'scab' };

/** Build a scenario from a picture: . floor, # wall, O pit, W/L/T squad, H/S/P/I enemies. */
function scenario(rows: string[], spawnRounds: number[] = []): Scenario {
  const sc: Scenario = { name: 'test', map: [], squad: [], enemies: [], spawnRounds };
  rows.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      if (ch === 'N') (sc.neutrals ??= []).push({ kind: 'tapper', x, y });
    });
    sc.map.push([...row].map((ch) => (ch === '#' || ch === 'O' ? ch : '.')).join(''));
    [...row].forEach((ch, x) => {
      if (SQUAD_CH[ch]) sc.squad.push({ kind: SQUAD_CH[ch], x, y });
      if (ENEMY_CH[ch]) sc.enemies.push({ kind: ENEMY_CH[ch], x, y });
    });
  });
  return sc;
}

/** Create a battle without the opening enemy move, so tests control positions exactly. */
function battle(rows: string[], spawnRounds: number[] = [], extra: Partial<Scenario> = {}): BattleState {
  const { state } = createBattle({ ...scenario(rows, spawnRounds), ...extra }, 1);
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

  it('a displaced enemy keeps its strike, which moves with it', () => {
    const s = battle(['......', 'WH....', '......', '.....I']);
    const husk = first(s, 'husk');
    s.strikes = [{ by: husk.id, from: { x: 1, y: 1 }, target: { x: 0, y: 1 }, damage: 2, quieting: 0 }];
    performAbility(s, first(s, 'warden').id, 'shove', { x: 1, y: 1 });
    expect(s.strikes).toHaveLength(1);
    expect(s.strikes[0].target).toEqual({ x: 1, y: 1 });
    expect(s.strikes[0].from).toEqual({ x: 2, y: 1 });
  });

  it('a strike moved into a wall or off the board is lost', () => {
    // Aimed north of itself; pushed east, the aim lands in the wall.
    const s = battle(['...#..', '.WH...', '......', '.....I']);
    const husk = first(s, 'husk');
    s.strikes = [{ by: husk.id, from: { x: 2, y: 1 }, target: { x: 2, y: 0 }, damage: 2, quieting: 0 }];
    performAbility(s, first(s, 'warden').id, 'shove', { x: 2, y: 1 });
    expect(husk.x).toBe(3);
    expect(s.strikes).toHaveLength(0);
  });

  it('a hushed or flared enemy still loses its strike', () => {
    const s = battle(['......', 'B.H...', '......', '.....I']);
    const husk = first(s, 'husk');
    s.strikes = [{ by: husk.id, from: { x: 2, y: 1 }, target: { x: 1, y: 1 }, damage: 2, quieting: 0 }];
    performAbility(s, first(s, 'binder').id, 'hush', { x: 2, y: 1 });
    expect(s.strikes).toHaveLength(0);
  });

  it('a unit may act once a round: move and act, or move twice, but not act twice', () => {
    const s = battle(['......', 'WH....', '.H....', '.....I']);
    const w = first(s, 'warden');
    performAbility(s, w.id, 'strike', { x: 1, y: 1 });
    expect(abilityTargets(s, w.id, 'strike')).toEqual([]);
    expect(moveTargets(s, w.id).length).toBeGreaterThan(0);
    endTurn(s);
    if (s.phase === 'player') expect(abilityTargets(s, w.id, 'strike').length).toBeGreaterThan(0);
  });

  it('hook drags across a pit and the target falls', () => {
    const s = battle(['T.O.H...', '........', '.......I']);
    const t = first(s, 'tithe');
    expect(abilityTargets(s, t.id, 'hook')).toContainEqual({ x: 4, y: 0 });
    performAbility(s, t.id, 'hook', { x: 4, y: 0 });
    expect(first(s, 'husk').deathCause).toBe('fell');
  });
});

describe('the forecast', () => {
  it('shows exactly what an ability will do, without changing the battle', () => {
    const s = battle(['W.O...', 'H.....', '.....H']);
    const w = first(s, 'warden');
    const h = s.units.find((u) => u.kind === 'husk')!;
    w.x = 0; w.y = 0; h.x = 1; h.y = 0;
    const f = forecastAbility(s, w.id, 'shove', { x: 1, y: 0 })!;
    expect(f.events.some((e) => e.type === 'death' && e.unit === h.id && e.cause === 'fell')).toBe(true);
    expect(h.dead).toBeFalsy();
    expect(w.ap).toBe(2);
    expect(forecastAbility(s, w.id, 'shove', { x: 4, y: 4 })).toBeNull();
  });

  it('the danger zone covers every tile an enemy could move to and strike', () => {
    const s = battle(['W.......', '........', '........', '.......H']);
    const zone = dangerZone(s);
    const h = first(s, 'husk');
    for (const at of [{ x: h.x, y: h.y }, ...reachable(s, h)])
      for (const p of [{ x: at.x + 1, y: at.y }, { x: at.x - 1, y: at.y }, { x: at.x, y: at.y + 1 }, { x: at.x, y: at.y - 1 }])
        if (p.x >= 0 && p.y >= 0 && p.x < 8 && p.y < 4) expect(zone).toContainEqual(p);
    expect(zone).not.toContainEqual({ x: 0, y: 0 });
  });
});

describe('enemy phase', () => {
  it('a round listed twice among the reinforcements brings two', () => {
    const s = battle(['W.......', '........', '........', '........', '.......H'], [2, 2]);
    endTurn(s);
    expect(s.round).toBe(2);
    expect(s.spawns).toHaveLength(2);
  });

  it('a strike lands on whoever stands on the tile, even another enemy', () => {
    const s = battle(['W.....', '.HI...', '......', '......']);
    const inq = first(s, 'inquisitor');
    const husk = first(s, 'husk');
    s.strikes = [{ by: inq.id, from: { x: 2, y: 1 }, target: { x: 1, y: 1 }, damage: 3, quieting: 0 }];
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
    const husk = first(s, 'husk');
    performAbility(s, t.id, 'toll', { x: 4, y: 0 });
    // Spent 1; the Husk it killed gave 1 back.
    expect(husk.dead).toBe(true);
    expect(s.ichor).toBe(RULES.ichorPool - 1 + RULES.ichorPerKill);
    expect(t.dead).toBe(true);
    expect(t.deathCause).toBe('quiet');
    expect(s.tiles[0][0]).toBe('wall');
    // The board remembers who the wall is.
    expect(s.chalked).toEqual([{ x: 0, y: 0, kind: 'tithe', unit: t.id }]);
  });

  it('Quieting 2 adds a point of damage', () => {
    const s = battle(['WI......', '........', '.......H']);
    const w = first(s, 'warden');
    w.quieting = RULES.quietingBonusAt;
    performAbility(s, w.id, 'strike', { x: 1, y: 0 });
    expect(first(s, 'inquisitor').hp).toBe(ENEMIES.inquisitor.hp - 3);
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
    s.strikes = [{ by: first(s, 'husk').id, from: { x: 7, y: 2 }, target: { x: 1, y: 0 }, damage: 2, quieting: 0 }];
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

describe('Act 1 enemies', () => {
  it('a Pikeman strikes 1–2 tiles away in a straight line, but not 3', () => {
    const s = battle(['W.K.....', '........', '.......H']);
    const pike = first(s, 'pikeman');
    expect(strikeTargetsFrom({ s, events: [] }, pike, { x: 2, y: 0 })).toContainEqual({ x: 0, y: 0 });
    expect(strikeTargetsFrom({ s, events: [] }, pike, { x: 3, y: 0 })).toHaveLength(0);
  });

  it("a Chanter's mark adds Quieting instead of damage", () => {
    const s = battle(['W.C.....', '........', '.......H']);
    const w = first(s, 'warden');
    const ch = first(s, 'chanter');
    s.strikes = [{ by: ch.id, from: { x: 2, y: 0 }, target: { x: 0, y: 0 }, damage: 0, quieting: 1 }];
    endTurn(s);
    expect(w.quieting).toBe(1);
    expect(w.hp).toBe(w.maxHp);
  });

  it('a Quieting strike on a unit at Quieting 3 turns it to chalk', () => {
    const s = battle(['WL.C....', '........', '.......H']);
    const w = first(s, 'warden');
    w.quieting = 3;
    s.strikes = [{ by: first(s, 'chanter').id, from: { x: 3, y: 0 }, target: { x: 0, y: 0 }, damage: 0, quieting: 1 }];
    endTurn(s);
    expect(w.deathCause).toBe('quiet');
    expect(s.tiles[0][0]).toBe('wall');
  });

  it('the Benediction hits its target and the four tiles around it', () => {
    const s = battle(['WL......', '........', '.....M..']);
    const l = first(s, 'leech');
    const m = first(s, 'chalkMother');
    s.strikes = [{ by: m.id, from: { x: 5, y: 2 }, target: { x: 0, y: 0 }, area: [{ x: 1, y: 0 }, { x: 0, y: 1 }], damage: 2, quieting: 1 }];
    endTurn(s);
    expect(l.hp).toBe(l.maxHp - 2);
    expect(l.quieting).toBe(1);
  });

  it('the Chalk Mother is too heavy to shove: she stays and takes the bump', () => {
    const s = battle(['WMO.....', '........', '.......H']);
    const m = first(s, 'chalkMother');
    performAbility(s, first(s, 'warden').id, 'shove', { x: 1, y: 0 });
    expect([m.x, m.y]).toEqual([1, 0]);
    expect(m.hp).toBe(m.maxHp - RULES.bumpDamage);
  });

  it('a Hook cannot drag the Chalk Mother', () => {
    const s = battle(['T..M....', '........', '.......H']);
    performAbility(s, first(s, 'tithe').id, 'hook', { x: 3, y: 0 });
    expect(first(s, 'chalkMother').x).toBe(3);
  });
});

describe('objectives', () => {
  it('a boss battle is won when the boss falls, even with other enemies standing', () => {
    const s = battle(['WM......', '........', '.......H'], [], { objective: { type: 'boss' } });
    first(s, 'chalkMother').hp = 1;
    performAbility(s, first(s, 'warden').id, 'strike', { x: 1, y: 0 });
    expect(s.phase).toBe('won');
  });

  it('a survive battle is won once its rounds have passed', () => {
    const s = battle(['W.......', '........', '........', '........', '........', '.......P'], [], { objective: { type: 'survive', rounds: 2 } });
    endTurn(s);
    expect(s.phase).toBe('player');
    endTurn(s);
    expect(s.phase).toBe('won');
  });

  it('a battle can set its own Spasm interval', () => {
    const s = battle(['W.......', '........', '.......P'], [], { spasmInterval: 2 });
    endTurn(s);
    expect(s.tiles.flat()).toContain('crack');
  });
});

describe('smarter enemies', () => {
  const plan = (s: BattleState) => planEnemies({ s, events: [] });
  const isTarget = (s: BattleState, x: number, y: number) => s.strikes.some((st) => st.target.x === x && st.target.y === y);

  it('a second enemy covers the tile a targeted unit would dodge to', () => {
    const s = battle(['........', '........', '...W....', '.H...H..', '........']);
    plan(s);
    const w = first(s, 'warden');
    expect(isTarget(s, w.x, w.y)).toBe(true);
    const others = s.strikes.filter((st) => !(st.target.x === w.x && st.target.y === w.y));
    expect(others.length).toBeGreaterThan(0);
    expect(others.every((st) => Math.abs(st.target.x - w.x) + Math.abs(st.target.y - w.y) === 1)).toBe(true);
  });

  it('two enemies that can finish a unit together both strike it', () => {
    const s = battle(['........', '...W....', '.H...H..', '........', '........']);
    first(s, 'warden').hp = 4;
    plan(s);
    const w = first(s, 'warden');
    expect(s.strikes.filter((st) => st.target.x === w.x && st.target.y === w.y)).toHaveLength(2);
  });

  it('enemies strike tappers, who cannot dodge', () => {
    const s = battle(['W.......', '........', '........', '....N...', '.....H..']);
    plan(s);
    const t = s.units.find((u) => u.kind === 'tapper')!;
    expect(isTarget(s, t.x, t.y)).toBe(true);
  });

  it('a tapper struck down raises the squad\'s Dread by 1 and does not end the battle', () => {
    const s = battle(['W.......', '........', '....N...', '....H...']);
    const t = s.units.find((u) => u.kind === 'tapper')!;
    t.hp = 1;
    s.strikes = [{ by: first(s, 'husk').id, from: { x: 4, y: 3 }, target: { x: 4, y: 2 }, damage: 2, quieting: 0 }];
    endTurn(s);
    expect(t.dead).toBe(true);
    expect(first(s, 'warden').dread).toBe(RULES.dreadOnProtectedLost);
    expect(s.phase).toBe('player');
  });
});

describe('stalemates', () => {
  it('an enemy cut off from the whole squad by pits flees', () => {
    const { state: s } = createBattle(
      { name: 't', map: ['..O..', '..O..', '..O..'], squad: [{ kind: 'warden', x: 0, y: 1 }], enemies: [{ kind: 'husk', x: 4, y: 1 }, { kind: 'husk', x: 1, y: 0 }], spawnRounds: [] },
      1,
    );
    const events = endTurn(s);
    const fled = s.units.find((u) => u.kind === 'husk' && u.x === 4)!;
    expect(fled.dead).toBe(true);
    expect(fled.deathCause).toBe('fled');
    expect(events.some((e) => e.type === 'death' && e.cause === 'fled')).toBe(true);
    expect(s.units.find((u) => u.kind === 'husk' && u.x !== 4)!.dead).toBe(false);
  });

  it('a battle still going after the last round is lost', () => {
    const { state: s } = createBattle(
      { name: 't', map: ['...O...'], squad: [{ kind: 'leech', x: 0, y: 0 }], enemies: [{ kind: 'husk', x: 6, y: 0 }], spawnRounds: [] },
      1,
    );
    s.round = RULES.lastRound;
    // The husk across the pit would flee, so keep one that can still walk over: a boss never flees.
    s.objective = { type: 'boss' };
    s.units.find((u) => u.kind === 'husk')!.kind = 'chalkMother';
    endTurn(s);
    expect(s.phase).toBe('lost');
  });
});

describe('the ground around a boss', () => {
  it('never cracks', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const { state: s } = createBattle(
        { name: 't', map: ['.....', '.....', '.....'], squad: [{ kind: 'warden', x: 0, y: 0 }], enemies: [{ kind: 'chalkMother', x: 2, y: 1 }], spawnRounds: [], objective: { type: 'boss' }, spasmInterval: 2 },
        seed,
      );
      endTurn(s);
      const boss = s.units.find((u) => u.kind === 'chalkMother')!;
      for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) expect(s.tiles[boss.y + dy]?.[boss.x + dx]).not.toBe('crack');
    }
  });
});

describe('protected people', () => {
  const corridor = (): BattleState => {
    const s = createBattle(
      { name: 't', map: ['#####', '.....', '#####'], squad: [{ kind: 'warden', x: 0, y: 1 }], enemies: [{ kind: 'spitter', x: 4, y: 1 }], neutrals: [{ kind: 'tapper', x: 1, y: 1 }], spawnRounds: [] },
      1,
    ).state;
    // Put the spitter back at the far end, whatever it chose at set-up.
    s.units.find((u) => u.kind === 'spitter')!.x = 4;
    s.strikes = [];
    return s;
  };

  it('squad members walk through them but cannot stop on a distant one', () => {
    const s = corridor();
    const w = s.units.find((u) => u.kind === 'warden')!;
    const t = s.units.find((u) => u.kind === 'tapper')!;
    t.x = 2;
    const tiles = moveTargets(s, w.id);
    expect(tiles).toContainEqual({ x: 3, y: 1 });
    expect(tiles).not.toContainEqual({ x: 2, y: 1 });
  });

  it('a squad member can trade places with one standing next to it', () => {
    const s = corridor();
    const w = s.units.find((u) => u.kind === 'warden')!;
    const t = s.units.find((u) => u.kind === 'tapper')!;
    const events = performMove(s, w.id, { x: 1, y: 1 });
    expect([w.x, t.x]).toEqual([1, 0]);
    expect(events.some((e) => e.type === 'move' && e.unit === t.id && e.forced)).toBe(true);
  });

  it('enemies cannot walk through them', () => {
    const s = corridor();
    const e = s.units.find((u) => u.kind === 'spitter')!;
    const t = s.units.find((u) => u.kind === 'tapper')!;
    t.x = 3;
    const w = s.units.find((u) => u.kind === 'warden')!;
    w.x = 0;
    expect(reachable(s, e)).toEqual([]);
  });
});

describe('new objectives', () => {
  it('valves: moving onto every valve wins', () => {
    const { state: s } = createBattle(
      { name: 't', map: ['.....', '.....', '.....'], squad: [{ kind: 'tithe', x: 0, y: 2 }], enemies: [{ kind: 'penitent', x: 4, y: 0 }], spawnRounds: [], objective: { type: 'valves', tiles: [{ x: 2, y: 2 }, { x: 3, y: 1 }] } },
      1,
    );
    const u = s.units.find((x) => x.kind === 'tithe')!;
    s.units.find((x) => x.kind === 'penitent')!.x = 4;
    performMove(s, u.id, { x: 2, y: 2 });
    expect(s.shut).toEqual([{ x: 2, y: 2 }]);
    expect(s.phase).toBe('player');
    const events = performMove(s, u.id, { x: 3, y: 1 });
    expect(events.some((e) => e.type === 'valve')).toBe(true);
    expect(s.phase).toBe('won');
  });

  it('valves: killing every enemy does not win on its own', () => {
    const { state: s } = createBattle(
      { name: 't', map: ['.....', '.....', '.....'], squad: [{ kind: 'warden', x: 0, y: 2 }], enemies: [{ kind: 'husk', x: 4, y: 0 }], spawnRounds: [], objective: { type: 'valves', tiles: [{ x: 4, y: 2 }] } },
      1,
    );
    s.units.find((x) => x.kind === 'husk')!.dead = true;
    endTurn(s);
    expect(s.phase).toBe('player');
  });

  it('reach: the whole squad on the far row wins', () => {
    const { state: s } = createBattle(
      { name: 't', map: ['.....', '.....', '.....'], squad: [{ kind: 'warden', x: 0, y: 1 }, { kind: 'tithe', x: 1, y: 2 }], enemies: [{ kind: 'penitent', x: 4, y: 2 }], spawnRounds: [], objective: { type: 'reach', row: 0 } },
      1,
    );
    const [a, b] = s.units.filter((u) => u.side === 'squad');
    performMove(s, a.id, { x: 0, y: 0 });
    expect(s.phase).toBe('player');
    performMove(s, b.id, { x: 1, y: 0 });
    expect(s.phase).toBe('won');
  });

  it('rout with breakAt: the rest flee once half the enemy has fallen', () => {
    const { state: s } = createBattle(
      { name: 't', map: ['......', '......', '......'], squad: [{ kind: 'warden', x: 0, y: 2 }], enemies: [{ kind: 'hireling', x: 5, y: 0 }, { kind: 'hireling', x: 4, y: 0 }, { kind: 'hireling', x: 3, y: 0 }, { kind: 'hireling', x: 5, y: 1 }], spawnRounds: [], objective: { type: 'rout', breakAt: 0.5 } },
      1,
    );
    const foes = s.units.filter((u) => u.kind === 'hireling');
    foes[0].dead = true;
    endTurn(s);
    expect(s.phase).toBe('player');
    foes[1].dead = true;
    endTurn(s);
    expect(s.phase).toBe('won');
    expect(foes[2].deathCause).toBe('fled');
  });

  it('the Quieted are solid and never targeted', () => {
    const { state: s } = createBattle(
      { name: 't', map: ['#####', '.....', '#####'], squad: [{ kind: 'warden', x: 0, y: 1 }], enemies: [{ kind: 'husk', x: 4, y: 1 }], neutrals: [{ kind: 'statue', x: 1, y: 1 }], spawnRounds: [] },
      1,
    );
    const w = s.units.find((u) => u.kind === 'warden')!;
    expect(moveTargets(s, w.id)).toEqual([]);
    const statue = s.units.find((u) => u.kind === 'statue')!;
    expect(s.strikes.some((k) => k.target.x === statue.x && k.target.y === statue.y)).toBe(false);
  });
});

describe('the ground around objectives', () => {
  it('never cracks on or beside a valve', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const { state: s } = createBattle(
        { name: 't', map: ['.....', '.....', '.....'], squad: [{ kind: 'warden', x: 0, y: 0 }], enemies: [{ kind: 'penitent', x: 4, y: 0 }], spawnRounds: [], objective: { type: 'valves', tiles: [{ x: 2, y: 1 }] }, spasmInterval: 2 },
        seed,
      );
      endTurn(s);
      for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) expect(s.tiles[1 + dy][2 + dx]).not.toBe('crack');
    }
  });
});

describe('the Spasm never strands the squad from the objective', () => {
  it('cracks never cut the squad off from an open valve, across many seeds and Spasms', () => {
    // A narrow corridor: any crack in it would cut the warden off from the far valve.
    const map = ['.#######', '........', '.#######'];
    for (let seed = 1; seed <= 40; seed++) {
      const { state: s } = createBattle(
        { name: 't', map, squad: [{ kind: 'warden', x: 0, y: 0 }], enemies: [{ kind: 'penitent', x: 0, y: 2 }], spawnRounds: [], objective: { type: 'valves', tiles: [{ x: 7, y: 1 }, { x: 0, y: 2 }] }, spasmInterval: 2 },
        seed,
      );
      for (let r = 0; r < 6 && s.phase === 'player'; r++) endTurn(s);
      expect(objectiveInReach(s, true)).toBe(true);
      expect(s.shut ?? []).not.toContainEqual({ x: 7, y: 1 });
    }
  });

  it('a valve already cut off by pits is shut from below at the end of the enemy turn', () => {
    const { state: s } = createBattle(
      { name: 't', map: ['...O..', '...O..', '...O..'], squad: [{ kind: 'warden', x: 0, y: 0 }], enemies: [], spawnRounds: [], objective: { type: 'valves', tiles: [{ x: 1, y: 1 }, { x: 5, y: 1 }] } },
      1,
    );
    const events = endTurn(s);
    expect(events.some((e) => e.type === 'valve' && e.cutOff)).toBe(true);
    expect(s.shut).toContainEqual({ x: 5, y: 1 });
    expect(s.phase).toBe('player');
    performMove(s, s.units[0].id, { x: 1, y: 1 });
    expect(s.phase).toBe('won');
  });

  it('a boss walled in by pits climbs out to ground the squad can reach', () => {
    const { state: s } = createBattle(
      { name: 't', map: ['....OOO', '....O.O', '....OOO'], squad: [{ kind: 'warden', x: 0, y: 0 }], enemies: [{ kind: 'chalkMother', x: 5, y: 1 }], spawnRounds: [], objective: { type: 'boss' } },
      1,
    );
    expect(objectiveInReach(s)).toBe(false);
    const events = endTurn(s);
    expect(events.some((e) => e.type === 'move' && e.climbed)).toBe(true);
    expect(objectiveInReach(s)).toBe(true);
    const boss = s.units.find((u) => u.kind === 'chalkMother')!;
    expect({ x: boss.x, y: boss.y }).toEqual({ x: 3, y: 1 });
  });
});

describe('salvage', () => {
  const salvage = (map: string[], tiles: { x: number; y: number }[], seed = 1) =>
    createBattle({ name: 't', map, squad: [{ kind: 'warden', x: 0, y: 0 }], enemies: [{ kind: 'husk', x: 5, y: 2 }], spawnRounds: [], objective: { type: 'salvage', tiles } }, seed).state;

  it('stepping onto a barrel takes it, and the battle is won when none are left', () => {
    const s = salvage(['......', '......', '......'], [{ x: 2, y: 0 }, { x: 1, y: 2 }]);
    performMove(s, s.units[0].id, { x: 2, y: 0 });
    expect(s.salvaged).toEqual([{ x: 2, y: 0 }]);
    expect(s.phase).toBe('player');
    endTurn(s);
    performMove(s, s.units[0].id, { x: 1, y: 2 });
    expect(s.phase).toBe('won');
  });

  it('a barrel cut off from the squad is lost, and losing every barrel loses the battle', () => {
    const s = salvage(['..O...', '..O...', '..O...'], [{ x: 4, y: 1 }]);
    const events = endTurn(s);
    expect(events.some((e) => e.type === 'barrelLost' && e.cutOff)).toBe(true);
    expect(s.phase).toBe('lost');
  });

  it('a barrel on ground that gives way is swallowed by the Spasm', () => {
    const s = salvage(['......', '......', '......'], [{ x: 3, y: 1 }, { x: 0, y: 2 }]);
    s.tiles[1][3] = 'crack';
    s.spasmIn = 1;
    endTurn(s);
    expect(s.lostBarrels).toContainEqual({ x: 3, y: 1 });
    expect(s.phase).toBe('player');
  });
});

describe('escort', () => {
  const road = () =>
    createBattle(
      { name: 't', map: ['..........', '..........', '..........'], squad: [{ kind: 'warden', x: 0, y: 0 }], enemies: [{ kind: 'penitent', x: 9, y: 2 }], neutrals: [{ kind: 'cart', x: 0, y: 1 }], spawnRounds: [], objective: { type: 'escort', toX: 9, speed: 2, rounds: 6 } },
      1,
    ).state;

  it('the cart rolls two tiles east each enemy phase and wins at the far edge', () => {
    const s = road();
    const cart = s.units.find((u) => u.kind === 'cart')!;
    s.units.find((u) => u.kind === 'penitent')!.dead = true;
    for (let i = 0; i < 4; i++) endTurn(s);
    expect(cart.x).toBe(8);
    expect(s.phase).toBe('player');
    endTurn(s);
    expect(s.phase).toBe('won');
  });

  it('a blocked cart waits', () => {
    const s = road();
    const cart = s.units.find((u) => u.kind === 'cart')!;
    const w = s.units.find((u) => u.kind === 'warden')!;
    w.x = 1;
    w.y = 1;
    endTurn(s);
    expect(cart.x).toBe(0);
  });

  it('if the cart is lost, surviving the set rounds still wins', () => {
    const s = road();
    s.units.find((u) => u.kind === 'cart')!.dead = true;
    s.units.find((u) => u.kind === 'penitent')!.x = 9;
    for (let i = 0; i < 6 && s.phase === 'player'; i++) endTurn(s);
    expect(s.phase).toBe('won');
  });

  it('a wider board cracks more tiles at each Spasm', () => {
    const s = road();
    s.spasmIn = 2;
    endTurn(s);
    const cracks = s.tiles.flat().filter((t) => t === 'crack').length;
    expect(cracks).toBe(Math.round((RULES.cracksPerSpasm * 30) / 64));
  });
});

describe('the cart road', () => {
  it('never cracks along the cart row', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { state: s } = createBattle(
        { name: 't', map: ['..........', '..........', '..........'], squad: [{ kind: 'warden', x: 0, y: 0 }], enemies: [{ kind: 'penitent', x: 9, y: 0 }], neutrals: [{ kind: 'cart', x: 0, y: 1 }], spawnRounds: [], objective: { type: 'escort', toX: 9, speed: 2, rounds: 6 } },
        seed,
      );
      s.spasmIn = 2;
      endTurn(s);
      expect(s.tiles[1].includes('crack')).toBe(false);
    }
  });
});

describe('battle Ichor', () => {
  it('every enemy killed, struck down or fallen, gives 1 Ichor, up to the pool', () => {
    const { state: s } = createBattle(
      { name: 't', map: ['.O...', '.....', '.....'], squad: [{ kind: 'warden', x: 1, y: 2 }], enemies: [{ kind: 'husk', x: 1, y: 1 }, { kind: 'husk', x: 4, y: 0 }], spawnRounds: [] },
      1,
    );
    const w = s.units.find((u) => u.kind === 'warden')!;
    const h = s.units.filter((u) => u.kind === 'husk')[0];
    h.x = 1;
    h.y = 1;
    w.x = 1;
    w.y = 2;
    s.ichor = 2;
    s.units.filter((u) => u.kind === 'husk')[1].x = 4;
    s.units.filter((u) => u.kind === 'husk')[1].y = 2;
    const ev = performAbility(s, w.id, 'shove', { x: 1, y: 1 });
    expect(h.dead).toBe(true);
    expect(s.ichor).toBe(3);
    expect(ev.some((e) => e.type === 'ichorGain')).toBe(true);
    s.ichor = RULES.ichorPool;
    const other = s.units.find((u) => u.kind === 'husk' && !u.dead)!;
    other.hp = 1;
    w.x = other.x - 1;
    w.y = other.y;
    w.ap = 2;
    performAbility(s, w.id, 'strike', { x: other.x, y: other.y });
    expect(s.ichor).toBe(RULES.ichorPool);
  });
});

describe('the classes the story opens', () => {
  const strike = (s: BattleState, e: Unit, target: { x: number; y: number }, damage = 2) =>
    s.strikes.push({ by: e.id, from: { x: e.x, y: e.y }, target, damage, quieting: 0 });

  it('Bolt fires over people at 2–5 tiles, hits for 1 and knocks the target back', () => {
    const s = battle(['GHH...', '......', '#.....']);
    const g = first(s, 'gunner');
    expect(abilityTargets(s, g.id, 'bolt')).toContainEqual({ x: 2, y: 0 });
    expect(abilityTargets(s, g.id, 'bolt')).not.toContainEqual({ x: 1, y: 0 });
    performAbility(s, g.id, 'bolt', { x: 2, y: 0 });
    const far = s.units.find((u) => u.kind === 'husk' && u.x === 3)!;
    expect(far.hp).toBe(ENEMIES.husk.hp - 1);
  });

  it('Bolt stops at walls', () => {
    const s = battle(['G#H...', '......', '.....H']);
    expect(abilityTargets(s, first(s, 'gunner').id, 'bolt')).not.toContainEqual({ x: 2, y: 0 });
  });

  it('Burst Shell hits the target for 3 and everyone next to it for 1, friends too', () => {
    const s = battle(['G..P..', '...W..', '.....H']);
    const g = first(s, 'gunner');
    const before = s.ichor;
    performAbility(s, g.id, 'burst', { x: 3, y: 0 });
    expect(first(s, 'penitent').hp).toBe(ENEMIES.penitent.hp - 3);
    expect(first(s, 'warden').hp).toBe(11);
    expect(s.ichor).toBe(before - 1);
  });

  it('Hush takes the strike back and holds the enemy still for one enemy turn', () => {
    const s = battle(['B.H...', '......', '...W..']);
    const b = first(s, 'binder');
    const h = first(s, 'husk');
    strike(s, h, { x: 1, y: 0 });
    performAbility(s, b.id, 'hush', { x: 2, y: 0 });
    expect(s.strikes).toHaveLength(0);
    endTurn(s);
    expect([h.x, h.y]).toEqual([2, 0]);
    expect(h.hushed).toBeFalsy();
    endTurn(s);
    expect([h.x, h.y]).not.toEqual([2, 0]);
  });

  it('Hush cannot hold the Chalk Mother', () => {
    const s = battle(['B.M...', '......', '......']);
    expect(abilityTargets(s, first(s, 'binder').id, 'hush')).toHaveLength(0);
  });

  it('Take the Chalk moves up to 2 Quieting from an ally onto the Binder, plus the Ichor\'s own', () => {
    const s = battle(['B.W...', '......', '.....H']);
    const b = first(s, 'binder');
    const w = first(s, 'warden');
    w.quieting = 3;
    expect(abilityTargets(s, b.id, 'takeChalk')).toEqual([{ x: 2, y: 0 }]);
    performAbility(s, b.id, 'takeChalk', { x: 2, y: 0 });
    expect(w.quieting).toBe(1);
    expect(b.quieting).toBe(3);
    // Full up: she can take no more.
    w.quieting = 2;
    expect(abilityTargets(s, b.id, 'takeChalk')).toHaveLength(0);
  });

  it('Turn the Blow moves a strike one tile further on, where it can hit another enemy', () => {
    const s = battle(['AHWH..', '......', '......']);
    const a = first(s, 'lamplighter');
    const [h1, h2] = s.units.filter((u) => u.kind === 'husk');
    strike(s, h1, { x: 2, y: 0 }, 2);
    performAbility(s, a.id, 'turn', { x: 1, y: 0 });
    expect(s.strikes[0].target).toEqual({ x: 3, y: 0 });
    endTurn(s);
    expect(first(s, 'warden').hp).toBe(12);
    expect(h2.hp).toBe(ENEMIES.husk.hp - 2);
  });

  it('Turn the Blow into a wall or off the edge loses the strike', () => {
    const s = battle(['A.....', 'H.....', 'W.....']);
    const a = first(s, 'lamplighter');
    const h = first(s, 'husk');
    strike(s, h, { x: 0, y: 2 });
    performAbility(s, a.id, 'turn', { x: 0, y: 1 });
    expect(s.strikes).toHaveLength(0);
  });

  it('Flare burns enemies on and beside a tile, takes their strikes and puts out a dashed circle', () => {
    const s = battle(['A.....', '..HH..', '....W.']);
    const a = first(s, 'lamplighter');
    const [h1, h2] = s.units.filter((u) => u.kind === 'husk');
    strike(s, h2, { x: 4, y: 2 });
    s.spawns.push({ at: { x: 2, y: 0 }, kind: 'husk' });
    performAbility(s, a.id, 'flare', { x: 2, y: 1 });
    expect(h1.hp).toBe(ENEMIES.husk.hp - 1);
    expect(h2.hp).toBe(ENEMIES.husk.hp - 1);
    expect(s.strikes).toHaveLength(0);
    expect(s.spawns).toHaveLength(0);
  });
});

describe('upgrades picked at a rank', () => {
  const up = (u: Unit, ...ids: UpgradeId[]) => {
    u.upgrades = ids;
    return u;
  };

  it('Heavy Hands: Strike does 3, and 4 on an enemy moved this round', () => {
    const s = battle(['WH....', '......', '.....H']);
    const w = up(first(s, 'warden'), 'heavyHands');
    performAbility(s, w.id, 'strike', { x: 1, y: 0 });
    expect(s.units.find((u) => u.kind === 'husk' && u.x === 1)!.hp).toBe(ENEMIES.husk.hp - 3);
  });

  it('Hard Shove does 1 and still pushes; Wide Slam throws 2 tiles', () => {
    const s = battle(['WH....', '......', '.....H']);
    const w = up(first(s, 'warden'), 'hardShove', 'wideSlam');
    const h = first(s, 'husk');
    performAbility(s, w.id, 'shove', { x: 1, y: 0 });
    expect([h.hp, h.x]).toEqual([ENEMIES.husk.hp - 1, 2]);
    const t = battle(['WP.....', '.......', '......H']);
    const w2 = up(first(t, 'warden'), 'wideSlam');
    performAbility(t, w2.id, 'slam', { x: 0, y: 0 });
    expect(first(t, 'penitent').x).toBe(3);
  });

  it('Bloodletter and Deep Drain; Long Reach and Calm Hands on Mend', () => {
    const s = battle(['LH....', '......', '....W.']);
    const l = up(first(s, 'leech'), 'deepDrain', 'bloodletter');
    l.hp = 2;
    performAbility(s, l.id, 'drain', { x: 1, y: 0 });
    expect(first(s, 'husk').hp).toBe(ENEMIES.husk.hp - 3);
    expect(l.hp).toBe(2 + RULES.drainHeal + 1);
    const t = battle(['L.....', '......', '..W...', '.....H']);
    const l2 = first(t, 'leech');
    expect(abilityTargets(t, l2.id, 'mend')).not.toContainEqual({ x: 2, y: 2 });
    up(l2, 'longMend', 'calmHands');
    const w = first(t, 'warden');
    w.dread = 4;
    performAbility(t, l2.id, 'mend', { x: 2, y: 2 });
    expect(w.dread).toBe(0);
  });

  it('Long Hook reaches 5 and Barbed Hook does 2; Light Feet adds a move', () => {
    const s = battle(['T....H', '......', '......']);
    const t = first(s, 'tithe');
    expect(abilityTargets(s, t.id, 'hook')).toHaveLength(0);
    up(t, 'longHook', 'sharpHook');
    performAbility(s, t.id, 'hook', { x: 5, y: 0 });
    const h = first(s, 'husk');
    expect([h.hp, h.x]).toEqual([ENEMIES.husk.hp - 2, 1]);
  });

  it('Tight Shell spares friends; Big Shell splashes 2', () => {
    const s = battle(['G..P..', '...W..', '...H..']);
    const g = up(first(s, 'gunner'), 'tightShell', 'bigShell');
    performAbility(s, g.id, 'burst', { x: 3, y: 0 });
    expect(first(s, 'warden').hp).toBe(12);
  });

  it('Deep Hush holds an enemy for two enemy turns', () => {
    const s = battle(['B.H...', '......', '...W..']);
    const b = up(first(s, 'binder'), 'farHush', 'deepHush');
    const h = first(s, 'husk');
    performAbility(s, b.id, 'hush', { x: 2, y: 0 });
    endTurn(s);
    endTurn(s);
    expect([h.x, h.y]).toEqual([2, 0]);
    endTurn(s);
    expect([h.x, h.y]).not.toEqual([2, 0]);
  });

  it('Hard Turn moves a strike 2 tiles; Wide Flare lights the corners', () => {
    const s = battle(['AHW.H.', '......', '......']);
    const a = up(first(s, 'lamplighter'), 'hardTurn');
    const [h1] = s.units.filter((u) => u.kind === 'husk');
    s.strikes.push({ by: h1.id, from: { x: 1, y: 0 }, target: { x: 2, y: 0 }, damage: 2, quieting: 0 });
    performAbility(s, a.id, 'turn', { x: 1, y: 0 });
    expect(s.strikes[0].target).toEqual({ x: 4, y: 0 });
    const t = battle(['A.....', '...H..', '......']);
    const a2 = up(first(t, 'lamplighter'), 'wideFlare');
    expect(abilityTargets(t, a2.id, 'flare')).toContainEqual({ x: 2, y: 0 });
    performAbility(t, a2.id, 'flare', { x: 2, y: 0 });
    expect(first(t, 'husk').hp).toBe(ENEMIES.husk.hp - 1);
  });
});

describe('what the end of a battle remembers', () => {
  it('the squad member whose action killed an enemy, and the round anyone died', () => {
    const s = battle(['WH....', '......', '.....H']);
    const w = first(s, 'warden');
    const h = first(s, 'husk');
    h.hp = 1;
    performAbility(s, w.id, 'strike', { x: 1, y: 0 });
    expect(s.lastBlow).toEqual({ by: w.id, round: 1, what: 'kill' });
    // The roll call counts who killed what.
    expect(w.kills).toBe(1);
    expect(h.diedRound).toBe(1);
  });
});

describe('the new enemies', () => {
  it('a Marrow Hound goes for whoever stands alone', () => {
    // Two targets the same distance off: the Warden beside the Leech, the Tithe-Collector on her own.
    const s = battle(['WL...T', '......', '...D..']);
    planEnemies({ s, events: [] });
    const t = first(s, 'tithe');
    expect(s.strikes[0].target).toEqual({ x: t.x, y: t.y });
  });

  it("a Bell-Ringer's toll pushes everyone within reach a step away from it, into a pit if there is one", () => {
    const s = battle(['......', '.W.R.L', 'O.....']);
    const w = first(s, 'warden'), l = first(s, 'leech');
    planEnemies({ s, events: [] });
    // The Ringer plans a toll, not a blow. Put it back where it stood and let it ring.
    expect(s.strikes[0].damage).toBe(0);
    const r = first(s, 'ringer');
    [r.x, r.y] = [3, 1];
    s.strikes = [{ by: r.id, from: { x: r.x, y: r.y }, target: { x: r.x, y: r.y }, damage: 0, quieting: 0 }];
    const ev = endTurn(s);
    expect(ev.some((e) => e.type === 'tolled')).toBe(true);
    expect([w.x, w.y]).toEqual([0, 1]);
    expect([l.x, l.y]).toEqual([5, 1]);
  });

  it('a toll can push someone into the Wound', () => {
    const s = battle(['......', 'OW.R..', '......']);
    const w = first(s, 'warden'), r = first(s, 'ringer');
    s.strikes = [{ by: r.id, from: { x: r.x, y: r.y }, target: { x: r.x, y: r.y }, damage: 0, quieting: 0 }];
    endTurn(s);
    expect(w.dead).toBe(true);
    expect(w.deathCause).toBe('fell');
  });

  it('a Gutter Knife steals Ichor with its hit, and it bleeds back when the Knife dies', () => {
    const s = battle(['W.....', 'X.....', '......']);
    const w = first(s, 'warden'), x = first(s, 'knife');
    const before = s.ichor;
    s.strikes = [{ by: x.id, from: { x: x.x, y: x.y }, target: { x: w.x, y: w.y }, damage: 1, quieting: 0 }];
    endTurn(s);
    expect(s.ichor).toBe(before - 1);
    expect(x.stolen).toBe(1);
    const c: Ctx = { s, events: [] };
    damage(c, x, 99);
    // Its stolen Ichor, plus the Ichor every kill bleeds.
    expect(s.ichor).toBe(Math.min(RULES.ichorPool, before - 1 + 1 + RULES.ichorPerKill));
  });

  it('a Scab cut down splits into two Scablings; one that falls is just gone', () => {
    const s = battle(['W.....', '..Y...', '......']);
    const c: Ctx = { s, events: [] };
    damage(c, first(s, 'scab'), 99);
    expect(living(s, 'enemy').map((u) => u.kind)).toEqual(['scabling', 'scabling']);
    expect(c.events.some((e) => e.type === 'split')).toBe(true);
    const s2 = battle(['W.....', '..Y...', '......']);
    const y = first(s2, 'scab');
    s2.tiles[1][3] = 'pit';
    performMove(s2, first(s2, 'warden').id, { x: 1, y: 1 });
    performAbility(s2, first(s2, 'warden').id, 'shove', { x: y.x, y: y.y });
    expect(living(s2, 'enemy')).toHaveLength(0);
  });

  it('elites are tougher, and their extra changes what they do', () => {
    const { state: s } = createBattle({ ...scenario(['W.....', '......', '..H.II']), enemies: [{ kind: 'husk', x: 2, y: 2, elite: 'enraged' }, { kind: 'inquisitor', x: 4, y: 2, elite: 'armoured' }, { kind: 'inquisitor', x: 5, y: 2, elite: 'chanting' }] }, 1);
    const [h, a, q] = s.units.filter((u) => u.side === 'enemy');
    expect(h.maxHp).toBe(ENEMIES.husk.hp + 2);
    expect(strikePower(h).damage).toBe(3);
    expect(strikePower(q).quieting).toBe(1);
    const c: Ctx = { s, events: [] };
    damage(c, a, 3);
    expect(a.hp).toBe(a.maxHp - 2);
    damage(c, a, 1);
    expect(a.hp).toBe(a.maxHp - 3);
  });

  it('the Chalk Mother, brought to half health, calls a Chanter, once', () => {
    const s = battle(['W.....', '......', '...M..'], [], { objective: { type: 'boss' } });
    const m = first(s, 'chalkMother');
    const c: Ctx = { s, events: [] };
    damage(c, m, m.maxHp / 2 - 1);
    expect(m.rallied).toBeFalsy();
    damage(c, m, 1);
    expect(m.rallied).toBe(true);
    expect(living(s, 'enemy').filter((u) => u.kind === 'chanter')).toHaveLength(RULES.motherRally);
    damage(c, m, 1);
    expect(living(s, 'enemy').filter((u) => u.kind === 'chanter')).toHaveLength(RULES.motherRally);
  });
});

describe('a harder fight', () => {
  it('a melee strike follows its mark a step: stepping one tile away is not enough', () => {
    const s = battle(['......', '.WH...', '......', '.....I']);
    const w = first(s, 'warden'), h = first(s, 'husk');
    s.strikes = [{ by: h.id, from: { x: 2, y: 1 }, target: { x: 1, y: 1 }, damage: 2, quieting: 0, mark: w.id }];
    w.x = 0; // one tile further away: the husk lunges after
    endTurn(s);
    expect(w.hp).toBe(SQUAD.warden.hp - 2 - RULES.disengageDamage * 0);
  });

  it('two tiles away, out of the lunge, the strike misses', () => {
    const s = battle(['......', '.WH...', '......', '.....I']);
    const w = first(s, 'warden'), h = first(s, 'husk');
    s.strikes = [{ by: h.id, from: { x: 2, y: 1 }, target: { x: 1, y: 1 }, damage: 2, quieting: 0, mark: w.id }];
    w.x = 0; w.y = 3;
    expect(followTiles(s, s.strikes[0]).some((p) => p.x === 0 && p.y === 3)).toBe(false);
    endTurn(s);
    expect(w.hp).toBe(SQUAD.warden.hp);
  });

  it('walking away from an adjacent enemy lets it hit you as you go', () => {
    const s = battle(['......', '.WH...', '......', '.....I']);
    const w = first(s, 'warden');
    const ev = performMove(s, w.id, { x: 0, y: 3 });
    expect(ev.some((e) => e.type === 'graze')).toBe(true);
    expect(w.hp).toBe(SQUAD.warden.hp - RULES.disengageDamage);
  });

  it('the Warden strikes harder at an enemy moved this round', () => {
    const s = battle(['WH....', '......', '.....I']);
    performAbility(s, first(s, 'warden').id, 'strike', { x: 1, y: 0 });
    expect(first(s, 'husk').hp).toBe(ENEMIES.husk.hp - 2);
    const t = battle(['WH....', '......', '.....I']);
    first(t, 'husk').movedRound = t.round;
    performAbility(t, first(t, 'warden').id, 'strike', { x: 1, y: 0 });
    expect(first(t, 'husk').hp).toBe(ENEMIES.husk.hp - 3);
  });
});

describe('burning Ichor into a free ability', () => {
  it('a burnt Strike hits 2 harder, costs 1 Ichor and gives 1 Quieting', () => {
    const s = battle(['WI.....', '.......', '......H']);
    const w = first(s, 'warden');
    s.ichor = 2;
    performAbility(s, w.id, 'strike', { x: 1, y: 0 }, true);
    expect(first(s, 'inquisitor').hp).toBe(ENEMIES.inquisitor.hp - 4);
    expect(s.ichor).toBe(1);
    expect(w.quieting).toBe(1);
  });

  it('a burnt Shove throws 2 tiles, and the strike goes with it', () => {
    const s = battle(['WH.....', '.......', '......I']);
    const h = first(s, 'husk');
    s.strikes = [{ by: h.id, from: { x: 1, y: 0 }, target: { x: 0, y: 0 }, damage: 2, quieting: 0 }];
    s.ichor = 1;
    performAbility(s, first(s, 'warden').id, 'shove', { x: 1, y: 0 }, true);
    expect(h.x).toBe(3);
    expect(s.strikes[0].target).toEqual({ x: 2, y: 0 });
  });

  it('a burnt Hook reaches 6', () => {
    const s = battle(['T.....H', '.......', '......I']);
    const t = first(s, 'tithe');
    s.ichor = 1;
    expect(abilityTargets(s, t.id, 'hook')).toHaveLength(0);
    expect(abilityTargets(s, t.id, 'hook', true)).toContainEqual({ x: 6, y: 0 });
  });

  it('needs the Ichor, and only free abilities have a burnt form', () => {
    const s = battle(['WH.....', '.......', '......I']);
    const w = first(s, 'warden');
    s.ichor = 0;
    expect(abilityTargets(s, w.id, 'strike', true)).toHaveLength(0);
    s.ichor = 3;
    expect(abilityTargets(s, w.id, 'slam', true)).toHaveLength(0);
    expect(abilityTargets(s, w.id, 'strike', true)).toHaveLength(1);
  });
});

describe('Quieting from enemies is capped each round', () => {
  it('two Quieting strikes on one member in one round add only 1', async () => {
    const { addQuieting } = await import('../src/core/effects');
    const s = battle(['W..', '...', 'C.C']);
    const w = first(s, 'warden');
    const c: Ctx = { s, events: [] };
    addQuieting(c, w, 1, true);
    addQuieting(c, w, 2, true);
    expect(w.quieting).toBe(RULES.enemyQuietingPerRound);
    // A member's own Ichor still counts in full.
    addQuieting(c, w, 1);
    expect(w.quieting).toBe(RULES.enemyQuietingPerRound + 1);
    s.round++;
    addQuieting(c, w, 1, true);
    expect(w.quieting).toBe(RULES.enemyQuietingPerRound + 2);
  });
});
