import { createBattle, endTurn, moveTargets, performAbility, type Scenario } from '../src/core/battle';
import {
  CAMPAIGN,
  choose,
  currentStep,
  finishBattle,
  newCampaign,
  skipSetup,
  payTitheBlood,
  recruit,
  skipOptional,
  takeContract,
  tonic,
  tonicCost,
  treatWound,
  type CampaignState, chooseGate, promote, promotionChoices } from '../src/core/campaign';
import { ENEMIES, RULES, SQUAD } from '../src/core/data';
import { kill } from '../src/core/effects';
import { TRAITS } from '../src/core/traits';
import type { BattleState, GameEvent, UnitMods } from '../src/core/types';

/** A new company past the signing (suggested name, Hard), standing at its mother's trade, as before the opening existed. */
function fresh(seed: number): CampaignState {
  const c = newCampaign(seed);
  skipSetup(c);
  return c;
}

/** Walk the opening's lasting choices without keeping their effects, so the numbers stay the plain ones. */
function plainOpening(c: CampaignState): boolean {
  const st = currentStep(c);
  if (st?.kind === 'setup') return skipSetup(c);
  if (st?.kind === 'event' && (st.id === 'background' || st.id === 'keepsake')) {
    choose(c, 0);
    delete c.background;
    delete c.keepsake;
    return true;
  }
  return false;
}


/** A one-row battle: a squad unit of `kind` with `mods`, and enemies placed by the picture. */
function duel(row: string, kind: 'warden' | 'tithe' | 'leech', mods: UnitMods): BattleState {
  const sc: Scenario = { name: 't', map: [row.replace(/[A-Z]/g, '.'), '........', '........'], squad: [], enemies: [], spawnRounds: [] };
  [...row].forEach((ch, x) => {
    if (ch === 'U') sc.squad.push({ kind, x, y: 0 });
    if (ch === 'I') sc.enemies.push({ kind: 'inquisitor', x, y: 0 });
    if (ch === 'H') sc.enemies.push({ kind: 'husk', x, y: 0 });
    if (ch === 'P') sc.enemies.push({ kind: 'penitent', x, y: 0 });
  });
  const hp = kind === 'warden' ? 12 : kind === 'tithe' ? 10 : 9;
  const { state } = createBattle(sc, 1, { members: [{ memberId: 1, kind, hp, maxHp: hp, dread: 0, quieting: 0, mods }] });
  // Put enemies back where drawn and clear the opening plan.
  const drawn = sc.enemies;
  state.units.filter((u) => u.side === 'enemy').forEach((e, i) => Object.assign(e, { x: drawn[i].x, y: drawn[i].y }));
  state.strikes = [];
  return state;
}
const unit = (s: BattleState) => s.units.find((u) => u.side === 'squad')!;
const enemy = (s: BattleState) => s.units.find((u) => u.side === 'enemy')!;

describe('trait and wound modifiers in battle', () => {
  it('a broken arm takes 1 off every attack', () => {
    const s = duel('UI......', 'warden', { damage: -1 });
    performAbility(s, unit(s).id, 'strike', { x: 1, y: 0 });
    expect(enemy(s).hp).toBe(ENEMIES.inquisitor.hp - 1);
  });

  it('a Refinery Hand hits harder with gold abilities only', () => {
    const s = duel('U...H...', 'tithe', { ichorDamage: 1 });
    performAbility(s, unit(s).id, 'toll', { x: 4, y: 0 });
    expect(enemy(s).dead).toBe(true); // 4 + 1 against 4 HP
  });

  it('Pilgrim beads shrug off the first Quieting an enemy gives, and only the first', () => {
    const s = duel('UH......', 'warden', { quietWard: 1 });
    const u = unit(s);
    const e = enemy(s);
    const chant = () => {
      s.strikes = [{ by: e.id, from: { x: e.x, y: e.y }, target: { x: u.x, y: u.y }, damage: 0, quieting: 1 }];
      return endTurn(s);
    };
    const first = chant();
    expect(first.some((ev) => ev.type === 'warded')).toBe(true);
    expect(u.quieting).toBe(0);
    chant();
    expect(u.quieting).toBe(1);
  });

  it('a Tithe Orphan deals +1 to Inquisitors', () => {
    const s = duel('UI......', 'warden', { vsInquisitor: 1 });
    performAbility(s, unit(s).id, 'strike', { x: 1, y: 0 });
    expect(enemy(s).hp).toBe(ENEMIES.inquisitor.hp - 3);
  });

  it('the Faithless take 1 less from Inquisitors', () => {
    const s = duel('UI......', 'warden', { inquisitorWard: 1 });
    s.strikes = [{ by: enemy(s).id, from: { x: 1, y: 0 }, target: { x: 0, y: 0 }, damage: 3, quieting: 0 }];
    endTurn(s);
    expect(unit(s).hp).toBe(12 - 2);
  });

  it('move modifiers change how far a unit can walk', () => {
    const far = duel('U.......', 'warden', { move: 1 });
    expect(moveTargets(far, unit(far).id)).toContainEqual({ x: 4, y: 0 });
    const lame = duel('U.......', 'warden', { move: -1 });
    expect(moveTargets(lame, unit(lame).id)).not.toContainEqual({ x: 3, y: 0 });
  });

  it('a Lapsed Pilgrim is not Quieted by a Chanter, though other Quieting still lands', () => {
    const s = duel('UH......', 'warden', TRAITS.lapsed.mods!);
    const u = unit(s);
    const e = enemy(s);
    e.kind = 'chanter';
    s.strikes = [{ by: e.id, from: { x: e.x, y: e.y }, target: { x: u.x, y: u.y }, damage: 0, quieting: 1 }];
    expect(endTurn(s).some((ev) => ev.type === 'warded')).toBe(true);
    expect(u.quieting).toBe(0);
    e.kind = 'husk';
    s.strikes = [{ by: e.id, from: { x: e.x, y: e.y }, target: { x: u.x, y: u.y }, damage: 0, quieting: 1 }];
    endTurn(s);
    expect(u.quieting).toBe(1);
  });

  it('a Zealot hits Pilgrims harder, and takes Dread when the squad burns Ichor', () => {
    const s = duel('UP......', 'warden', TRAITS.zealot.mods!);
    performAbility(s, unit(s).id, 'strike', { x: 1, y: 0 });
    expect(enemy(s).hp).toBe(ENEMIES.penitent.hp - 3);
    const t = duel('U...H...', 'tithe', TRAITS.zealot.mods!);
    t.ichor = 3;
    performAbility(t, unit(t).id, 'toll', { x: 4, y: 0 });
    expect(unit(t).dread).toBe(1);
  });

  it('a Sleep-talker gets Quieting\'s extra damage at Quieting 1', () => {
    const s = duel('UI......', 'warden', TRAITS.sleeper.mods!);
    unit(s).quieting = 1;
    performAbility(s, unit(s).id, 'strike', { x: 1, y: 0 });
    expect(enemy(s).hp).toBe(ENEMIES.inquisitor.hp - 3);
    const plain = duel('UI......', 'warden', {});
    unit(plain).quieting = 1;
    performAbility(plain, unit(plain).id, 'strike', { x: 1, y: 0 });
    expect(enemy(plain).hp).toBe(ENEMIES.inquisitor.hp - 2);
  });

  it('a Coward runs 1 tile further once below half HP', () => {
    const s = duel('U.......', 'warden', TRAITS.coward.mods!);
    expect(moveTargets(s, unit(s).id)).not.toContainEqual({ x: 4, y: 0 });
    unit(s).hp = 5;
    expect(moveTargets(s, unit(s).id)).toContainEqual({ x: 4, y: 0 });
  });

  it('a Mourner hits 1 harder for the rest of the battle once a friend falls, and takes it harder', () => {
    const sc: Scenario = { name: 't', map: ['........', '........', '........'], squad: [{ kind: 'warden', x: 0, y: 0 }, { kind: 'warden', x: 0, y: 2 }], enemies: [{ kind: 'inquisitor', x: 6, y: 2 }], spawnRounds: [] };
    const { state: s } = createBattle(sc, 1, {
      members: [
        { memberId: 1, kind: 'warden', hp: 12, maxHp: 12, dread: 0, quieting: 0, mods: TRAITS.mourner.mods },
        { memberId: 2, kind: 'warden', hp: 12, maxHp: 12, dread: 0, quieting: 0, mods: {} },
      ],
    });
    const [mourner, friend] = s.units.filter((u) => u.side === 'squad');
    const e = enemy(s);
    Object.assign(mourner, { x: 0, y: 0 });
    Object.assign(e, { x: 1, y: 0 });
    s.strikes = [];
    const events: GameEvent[] = [];
    kill({ s, events, power: false }, friend, 'slain');
    expect(mourner.dread).toBe(RULES.dreadOnAllyLost + 1);
    expect(mourner.grieving).toBe(true);
    expect(events.some((ev) => ev.type === 'grief')).toBe(true);
    performAbility(s, mourner.id, 'strike', { x: 1, y: 0 });
    expect(e.hp).toBe(ENEMIES.inquisitor.hp - 3);
  });
});

describe('traits and wounds in the company', () => {
  /** Reach the first story battle with every member given a trait. */
  function atLedges(trait?: CampaignState['members'][number]['trait']): CampaignState {
    const c = fresh(3);
    choose(c, 1); // the mother's trade
    while (plainOpening(c));
    if (trait) for (const m of c.members) m.trait = trait;
    choose(c, 0); // the signing
    return c;
  }
  function battleOf(c: CampaignState): BattleState {
    const t = takeContract(ready(c), c.offers[0].id)!;
    return createBattle(t.scenario, t.seed, t.options).state;
  }
  function win(b: BattleState): BattleState {
    for (const u of b.units) if (u.side === 'enemy') u.dead = true;
    b.spawns = [];
    b.round = 3;
    b.phase = 'won';
    return b;
  }

  it('every member has a trait, and three candidates wait at the gate', () => {
    const c = fresh(3);
    expect(c.members.every((m) => m.trait)).toBe(true);
    expect(c.candidates).toHaveLength(CAMPAIGN.candidates);
  });

  it('ending a won battle badly hurt leaves a lasting wound; a physician can treat it', () => {
    const c = atLedges();
    const b = battleOf(c);
    const u = b.units.find((x) => x.side === 'squad')!;
    u.hp = 1;
    finishBattle(c, win(b));
    const m = c.members.find((x) => x.id === u.memberId)!;
    expect(m.wounds).toHaveLength(1);
    const maxBefore = m.maxHp;
    c.ichor = 10;
    expect(treatWound(c, m.id, m.wounds[0])).toBe(true);
    expect(m.wounds).toHaveLength(0);
    expect(c.ichor).toBe(10 - CAMPAIGN.treatCost);
    expect(m.maxHp).toBeGreaterThanOrEqual(maxBefore);
  });

  it('a Former Executioner makes the rest of the squad start with +1 Dread, which does not stick after the battle', () => {
    const c = atLedges();
    c.members[0].trait = 'executioner';
    for (const m of c.members.slice(1)) m.trait = 'faithless';
    const b = battleOf(c);
    const others = b.units.filter((u) => u.side === 'squad' && u.memberId !== c.members[0].id);
    expect(others.every((u) => u.dread === 1)).toBe(true);
    expect(b.units.find((u) => u.memberId === c.members[0].id)!.mods?.fearless).toBe(true);
    finishBattle(c, win(b));
    expect(c.members.slice(1).every((m) => m.dread === 0)).toBe(true);
  });

  it('a Drunkard starts the battle with one action more or less', () => {
    const c = atLedges('drunkard');
    const b = battleOf(c);
    for (const u of b.units.filter((x) => x.side === 'squad')) expect([1, 3]).toContain(u.ap);
  });

  it('a Refinery Hand and a Lapsed Pilgrim sign on at Quieting 1, and nobody else does', () => {
    const everyone = Array.from({ length: 30 }, (_, i) => fresh(i + 1)).flatMap((c) => [...c.members, ...c.candidates]);
    expect(everyone.some((m) => m.trait === 'refinery')).toBe(true);
    expect(everyone.some((m) => m.trait === 'lapsed')).toBe(true);
    for (const m of everyone) expect(m.quieting).toBe(m.trait === 'refinery' || m.trait === 'lapsed' ? 1 : 0);
  });

  it('the Church will not take the Faithless as Tithe; a Tithe Orphan takes it hard', () => {
    const c = fresh(3);
    for (let g = 0; g < 30 && currentStep(c)?.kind !== 'tithe'; g++) {
      const st = currentStep(c)!;
      if (plainOpening(c)) continue;
      if (c.gateEvent) chooseGate(c, 0);
      else if (st.kind === 'event') choose(c, st.id === 'origin' ? 1 : 0);
      else if (st.kind === 'optional') skipOptional(c);
      else finishBattle(c, win(battleOf(c)));
    }
    c.members[0].trait = 'faithless';
    c.members[1].trait = 'orphan';
    c.members[2].trait = 'drunkard';
    expect(payTitheBlood(c, c.members[0].id)).toBe(false);
    const orphan = c.members[1];
    const dread = orphan.dread;
    expect(payTitheBlood(c, c.members[2].id)).toBe(true);
    expect(orphan.dread).toBe(Math.min(RULES.maxDread, dread + CAMPAIGN.orphanBloodDread));
  });

  it('Ichor tonics cost the Gutter-Born more', () => {
    const c = fresh(3);
    const m = c.members[0];
    m.trait = 'gutter';
    m.hp = 1;
    expect(tonicCost(m)).toBe(CAMPAIGN.gutterTonicCost);
    const ichor = c.ichor;
    tonic(c, m.id);
    expect(c.ichor).toBe(ichor - CAMPAIGN.gutterTonicCost);
  });

  it('first names are unique across the company and the candidates', () => {
    for (let seed = 1; seed < 40; seed++) {
      const c = newCampaign(seed);
      const firsts = [...c.members, ...c.candidates].map((m) => m.name.split(' ')[0]);
      expect(new Set(firsts).size).toBe(firsts.length);
    }
  });

  it('an Old Soldier signs on with 2 more max HP', () => {
    const everyone = Array.from({ length: 40 }, (_, i) => fresh(i + 1)).flatMap((c) => [...c.members, ...c.candidates]);
    expect(everyone.some((m) => m.trait === 'veteran')).toBe(true);
    for (const m of everyone) expect(m.maxHp).toBe(SQUAD[m.kind].hp + (m.trait === 'veteran' ? 2 : 0));
  });

  it('a Coward starts each battle with +1 Dread, which does not stick', () => {
    const c = atLedges('coward');
    const b = battleOf(c);
    expect(b.units.filter((u) => u.side === 'squad').every((u) => u.dread === 1)).toBe(true);
    finishBattle(c, win(b));
    expect(c.members.every((m) => m.dread === 0)).toBe(true);
  });

  it('a Gambler back from a battle wins or loses 1 Ichor for the company', () => {
    const c = atLedges();
    for (const m of c.members) m.trait = 'faithless';
    c.members[0].trait = 'gambler';
    const b = battleOf(c);
    c.ichor = 5;
    finishBattle(c, win(b));
    const dice = c.report!.dice!;
    expect(dice).toHaveLength(1);
    expect([-1, 1]).toContain(dice[0].ichor);
    expect(c.ichor).toBe(5 + c.report!.pay.total + dice[0].ichor);
  });

  it('a Grave-robber makes salvage pay 2 more, and the Church will not take them as Tithe', () => {
    const c = atLedges();
    for (const m of c.members) m.trait = 'faithless';
    c.members[0].trait = 'graverobber';
    const b = battleOf(c);
    c.active!.objective = { type: 'salvage', tiles: [{ x: 0, y: 0 }] };
    b.salvaged = [{ x: 0, y: 0 }];
    finishBattle(c, win(b));
    expect(c.report!.pay.bonus).toBeGreaterThanOrEqual(CAMPAIGN.graverobberSalvage);
    c.titheDue = true;
    expect(payTitheBlood(c, c.members[0].id)).toBe(false);
  });

  it('a Sleep-talker keeps the rest of the squad awake: +1 Dread each battle, not more with an Executioner too', () => {
    const c = atLedges();
    c.members[0].trait = 'sleeper';
    c.members[1].trait = 'executioner';
    for (const m of c.members.slice(2)) m.trait = 'faithless';
    const b = battleOf(c);
    const of = (i: number) => b.units.find((u) => u.memberId === c.members[i].id)!;
    expect(of(0).dread).toBe(1); // the Executioner unsettles the Sleep-talker
    expect(of(1).dread).toBe(1);
    for (let i = 2; i < c.members.length; i++) if (b.units.some((u) => u.memberId === c.members[i].id)) expect(of(i).dread).toBe(1);
    finishBattle(c, win(b));
    expect(c.members.every((m) => m.dread === 0)).toBe(true);
  });

  it('recruiting signs the chosen candidate', () => {
    const c = fresh(3);
    c.members.pop();
    const pickId = c.candidates[1].id;
    expect(recruit(c, pickId)).toBe(true);
    expect(c.members.some((m) => m.id === pickId)).toBe(true);
    expect(c.candidates.some((m) => m.id === pickId)).toBe(false);
  });
});

/** Pick the first upgrade for anyone with a promotion waiting, so the next battle can be taken. */
function ready(c: CampaignState): CampaignState {
  for (const m of c.members) while (promotionChoices(m).length) promote(c, m.id, promotionChoices(m)[0]);
  return c;
}
