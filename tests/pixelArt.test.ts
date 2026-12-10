import { PALETTE, UNIT_SPRITES, floorTile, pitTile, wallTile } from '../src/view/pixelArt';

describe('pixel art', () => {
  it('every unit sprite is 24×24 and uses only palette colours', () => {
    for (const make of Object.values(UNIT_SPRITES)) {
      const g = make();
      expect([g.w, g.h]).toEqual([24, 24]);
      for (const c of g.px) if (c) expect(PALETTE[c]).toBeDefined();
    }
  });

  it('tiles are 16×16, fully painted, and draw the same every time', () => {
    for (const g of [floorTile(0), floorTile(3), wallTile(1), pitTile()]) {
      expect([g.w, g.h]).toEqual([16, 16]);
      expect(g.px.every((c) => c && PALETTE[c])).toBe(true);
    }
    expect(floorTile(2).px).toEqual(floorTile(2).px);
  });
});
