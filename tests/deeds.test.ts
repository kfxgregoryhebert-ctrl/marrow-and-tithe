import { describe, expect, it } from 'vitest';
import { DEEDS, deedsFrom } from '../src/core/achievements';
import type { HallEntry } from '../src/core/hall';

const e = (over: Partial<HallEntry> = {}): HallEntry => ({ id: 1, founder: 'A', difficulty: 'hard', outcome: 'playing', day: 1, battles: 0, chapter: 1, chapterTitle: 'x', debt: 0, lost: [], company: [], titheIchor: false, updated: 1, ...over });
const lost = [{ name: 'X', kind: 'leech' as const, how: 'h', day: 1, rank: 0 }];

describe('deeds (achievements)', () => {
  it('have unique Steam ids in capitals', () => {
    expect(new Set(DEEDS.map((d) => d.id)).size).toBe(DEEDS.length);
    for (const d of DEEDS) expect(d.id).toMatch(/^[A-Z0-9_]+$/);
  });

  it('are earned from the Hall', () => {
    expect(deedsFrom([e()])).toEqual([]);
    expect(deedsFrom([e({ outcome: 'complete', chapter: 5 })]).sort()).toEqual(['ACT_ONE', 'ACT_ONE_NO_LOSS', 'CHAPTER_THREE']);
    expect(deedsFrom([e({ outcome: 'complete', chapter: 5, difficulty: 'cruel', lost })]).sort()).toEqual(['ACT_ONE', 'ACT_ONE_CRUEL', 'CHAPTER_THREE', 'FIRST_LOSS']);
    expect(deedsFrom([e({ titheIchor: true })])).toEqual(['TITHE_IN_ICHOR']);
    expect(deedsFrom([1, 2, 3, 4, 5].map((id) => e({ id })))).toEqual(['FIVE_COMPANIES']);
  });
});
