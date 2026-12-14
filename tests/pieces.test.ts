import { describe, expect, it } from 'vitest';
import { PIECE_SETS, boardOk, buildLayout, setsOpen, type PieceSet } from '../src/core/pieces';
import { MAPS } from '../src/core/scenarios';
import { createBattle } from '../src/core/battle';

const seeded = (seed: number) => {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
};

describe('boards from pieces', () => {
  it('every combination of every set, either way round, is a fit board', () => {
    const mirror = (rows: string[]) => rows.map((r) => [...r].reverse().join(''));
    for (const d of Object.values(PIECE_SETS))
      for (const t of d.tops) for (const m of d.middles) for (const b of d.bottoms) for (const f of [0, 1, 2, 3]) {
        const map = [...(f & 1 ? mirror(t) : t), ...(f & 2 ? mirror(m) : m), ...b];
        expect(map.every((r) => r.length === 8)).toBe(true);
        expect(boardOk(map)).toBe(true);
      }
  });

  it('a board that leaves floor cut off, or the squad on a wall, is refused', () => {
    expect(boardOk(['........', '........', '........', 'OOOOOOOO', '........', '........', '........', '........'])).toBe(false);
    expect(boardOk(['........', '........', '........', '........', '........', '........', '..#.....', '........'])).toBe(false);
  });

  it('a built board stands in its place, wears its look, and a battle can be made on it', () => {
    for (const set of Object.keys(PIECE_SETS) as PieceSet[]) {
      const rand = seeded(7);
      for (let i = 0; i < 20; i++) {
        const b = buildLayout(set, rand);
        expect(boardOk(b.map)).toBe(true);
        expect(MAPS.some((m) => m.id === b.id)).toBe(true);
        expect(b.theme).toBe(PIECE_SETS[set].theme);
        const st = createBattle(
          { name: b.name, map: b.map, squad: [{ kind: 'warden', ...b.squad[0] }, { kind: 'leech', ...b.squad[1] }, { kind: 'tithe', ...b.squad[2] }], enemies: [{ kind: 'husk', x: b.map[0].indexOf('.'), y: 0 }], spawnRounds: [] },
          1,
        ).state;
        expect(st.units.filter((u) => u.side === 'squad')).toHaveLength(3);
      }
    }
  });

  it('only sets from places the company may work in are open', () => {
    expect(setsOpen((id) => id === 'tapping-ledges' || id === 'rib-hollow').sort()).toEqual(['hollow', 'ledge']);
  });
});
