import { describe, expect, it } from 'vitest';
import { createBattle } from '../src/core/battle';
import type { BattleState } from '../src/core/types';
import { ending } from '../src/view/aftermath';

const names = { 1: 'Hester Grieve', 2: 'Tobin Hale', 3: 'Aldo Marl' };

function field(objective: BattleState['objective'] = { type: 'rout' }): BattleState {
  const { state: s } = createBattle(
    {
      name: 't',
      map: ['......', '......', '......'],
      squad: [{ kind: 'warden', x: 0, y: 0 }, { kind: 'leech', x: 1, y: 0 }, { kind: 'tithe', x: 2, y: 0 }],
      enemies: [{ kind: 'husk', x: 5, y: 2 }],
      spawnRounds: [],
      objective,
    },
    1,
  );
  s.units.filter((u) => u.side === 'squad').forEach((u, i) => (u.memberId = i + 1));
  return s;
}

describe('the end of a battle in words', () => {
  it('names who struck the last blow, and everyone who fell, in order', () => {
    const s = field();
    const [a, b, c] = s.units.filter((u) => u.side === 'squad');
    Object.assign(b, { dead: true, deathCause: 'quiet', diedRound: 4 });
    Object.assign(c, { dead: true, deathCause: 'fell', diedRound: 2 });
    s.phase = 'won';
    s.lastBlow = { by: a.id, round: 6, what: 'kill' };
    const e = ending(s, names);
    expect(e.title).toBe('The field is quiet');
    expect(e.line).toBe('Hester struck the last blow on round 6. Aldo fell into the Wound on round 2. Tobin turned to chalk on round 4.');
  });

  it('keeps how each member ended the fight: Quieting, Dread and kills, the fallen too', () => {
    const s = field();
    const [a, b] = s.units.filter((u) => u.side === 'squad');
    Object.assign(a, { quieting: 3, dread: 2, kills: 2 });
    Object.assign(b, { dead: true, deathCause: 'fell', diedRound: 3, kills: 1 });
    s.phase = 'won';
    const e = ending(s, names);
    expect(e.stats?.['Hester Grieve']).toEqual({ quieting: 3, dread: 2, kills: 2 });
    expect(e.stats?.['Tobin Hale']?.kills).toBe(1);
    expect(e.hp['Tobin Hale']).toBeUndefined();
  });

  it('says everyone came back, and who shut the last valve', () => {
    const s = field({ type: 'valves', tiles: [{ x: 3, y: 1 }] });
    s.phase = 'won';
    s.lastBlow = { by: s.units[1].id, round: 9, what: 'valve' };
    expect(ending(s, names).line).toBe('Tobin shut the last valve on round 9. All three came back.');
  });

  it('a lost company: the last to fall', () => {
    const s = field();
    s.units.filter((u) => u.side === 'squad').forEach((u, i) => Object.assign(u, { dead: true, deathCause: 'slain', diedRound: 3 + i }));
    s.phase = 'lost';
    const e = ending(s, names);
    expect(e.title).toBe('The company is gone');
    expect(e.line).toBe('Aldo was the last to fall, on round 5. Hester did not get up on round 3. Tobin did not get up on round 4.');
  });
});
