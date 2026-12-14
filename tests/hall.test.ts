import { describe, expect, it } from 'vitest';
import { HALL_MAX, fallenToCarry, hallEntry, hallSummary, recordInHall, unlocksFrom, type HallEntry } from '../src/core/hall';
import { CAMPAIGN, choose, currentStep, finishBattle, newCampaign, payTitheIchor, skipSetup, takeContract, tithe, type CampaignState } from '../src/core/campaign';
import { EVENTS } from '../src/core/act1';
import { createBattle } from '../src/core/battle';

const base = (over: Partial<HallEntry> = {}): HallEntry => ({ id: 1, founder: 'A', difficulty: 'hard', outcome: 'playing', day: 1, battles: 0, chapter: 1, chapterTitle: 'x', debt: 0, lost: [], company: [], titheIchor: false, updated: 1, ...over });

describe('the Hall of the Fallen', () => {
  it('keeps one line per company, newest first; a finished line is never reopened', () => {
    let h = recordInHall([], base({ id: 1, updated: 1 }));
    h = recordInHall(h, base({ id: 2, updated: 2 }));
    h = recordInHall(h, base({ id: 1, updated: 3, outcome: 'fell' }));
    expect(h.map((e) => e.id)).toEqual([1, 2]);
    h = recordInHall(h, base({ id: 1, updated: 4, outcome: 'playing' }));
    expect(h[0].outcome).toBe('fell');
  });

  it('holds at most HALL_MAX companies, dropping the oldest finished one first', () => {
    let h: HallEntry[] = [base({ id: 0, updated: 0, outcome: 'playing' })];
    for (let i = 1; i <= HALL_MAX; i++) h = recordInHall(h, base({ id: i, updated: i, outcome: 'fell' }));
    expect(h).toHaveLength(HALL_MAX);
    expect(h.some((e) => e.id === 0)).toBe(true);
    expect(h.some((e) => e.id === 1)).toBe(false);
  });

  it('writes a company as it stands: founder, chapter, losses, how it ended', () => {
    const c = newCampaign(9);
    skipSetup(c);
    c.gone = [{ name: 'Sabe Ash', kind: 'warden', rank: 1, battles: 3, day: 7, how: 'fell into the Wound' }];
    c.phase = 'over';
    const e = hallEntry(c, 100);
    expect(e.outcome).toBe('fell');
    expect(e.lost[0].name).toBe('Sabe Ash');
    expect(e.id).toBe(9);
    expect(hallSummary(e)).toMatch(/^Fell/);
    expect(hallEntry(c, 100, 'abandoned').outcome).toBe('abandoned');
  });
});

describe('what earlier companies open', () => {
  it('each unlock is earned by its milestone', () => {
    expect(unlocksFrom([base()])).toEqual([]);
    expect(unlocksFrom([base({ titheIchor: true })])).toEqual(['runner']);
    expect(unlocksFrom([base({ chapter: 3 })])).toEqual(['bones']);
    expect(unlocksFrom([base({ outcome: 'complete', chapter: 5 })]).sort()).toEqual(['bones', 'watchman']);
    expect(unlocksFrom([base({ lost: [{ name: 'X', kind: 'leech', how: 'h', day: 1, rank: 0 }] })])).toEqual(['fallenKeepsake']);
  });

  it('locked trades and keepsakes are not offered; unlocked ones are', () => {
    const plain = newCampaign(3);
    const open = newCampaign(3, [], ['runner', 'watchman', 'bones']);
    const offered = (c: CampaignState, id: 'background' | 'keepsake') => EVENTS[id].choices.filter((ch) => !ch.when || ch.when(c.flags)).length;
    expect(offered(plain, 'background')).toBe(4);
    expect(offered(open, 'background')).toBe(6);
    expect(offered(plain, 'keepsake')).toBe(4);
    expect(offered(open, 'keepsake')).toBe(5);
  });

  it('a Tithe-runner pays 2 less; a Watchman heals more at rest; the prayer-bones take more Dread', () => {
    const c = newCampaign(4);
    const due = tithe(c);
    c.background = 'runner';
    expect(tithe(c)).toBe(due - CAMPAIGN.runnerTitheOff);
    // Rest after a battle.
    const run = (setup: (c: CampaignState) => void) => {
      const k = newCampaign(5);
      for (let i = 0; i < 12 && currentStep(k)?.kind !== 'story'; i++) if (!skipSetup(k)) choose(k, 0);
      delete k.background;
      delete k.keepsake;
      setup(k);
      const t = takeContract(k, k.offers[0].id)!;
      const b = createBattle(t.scenario, t.seed, t.options).state;
      for (const u of b.units) {
        if (u.side === 'enemy') u.dead = true;
        if (u.side === 'squad') (u.hp = 2), (u.dread = 3);
      }
      b.phase = 'won';
      finishBattle(k, b);
      return k.members[0];
    };
    const plain = run(() => {});
    const watch = run((k) => (k.background = 'watchman'));
    const bones = run((k) => (k.keepsake = 'bones'));
    expect(watch.hp).toBeGreaterThan(plain.hp);
    expect(bones.dread).toBe(plain.dread - 1);
  });

  it('paying a Tithe in Ichor is remembered', () => {
    const c = newCampaign(6);
    c.titheDue = true;
    c.ichor = 99;
    payTitheIchor(c);
    expect(c.flags.titheIchor).toBe(true);
  });

  it('a new company carries a keepsake of the last debtor lost before it, once that is opened', () => {
    const hall = [base({ updated: 1, lost: [{ name: 'Old One', kind: 'leech', how: 'h', day: 1, rank: 0 }] }), base({ id: 2, updated: 5, lost: [{ name: 'Wenna Holt', kind: 'warden', how: 'h', day: 3, rank: 0 }] })];
    expect(fallenToCarry(hall)?.name).toBe('Wenna Holt');
    const c = newCampaign(7, [], ['fallenKeepsake'], fallenToCarry(hall));
    expect(c.relics[0]).toMatch(/of Wenna Holt$/);
    for (let i = 0; i < 12 && currentStep(c)?.kind !== 'story'; i++) if (!skipSetup(c)) choose(c, 0);
    expect(c.members[0].relic).toMatch(/of Wenna Holt$/);
    expect(c.ledger.some((l) => /left by a company that fell/.test(l.text))).toBe(true);
    expect(newCampaign(7, [], [], fallenToCarry(hall)).relics).toEqual([]);
  });
});
