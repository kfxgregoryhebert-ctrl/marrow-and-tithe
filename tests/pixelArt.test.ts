import { PALETTE, UNIT_SPRITES, breathe, floorTile, pitTile, wallTile } from '../src/view/pixelArt';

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

describe('idle frame', () => {
  it('moves the upper body but keeps the feet planted', () => {
    for (const [kind, make] of Object.entries(UNIT_SPRITES)) {
      const g = make();
      const b = breathe(g);
      let bottom = 0;
      let diff = 0;
      for (let y = 0; y < g.h; y++)
        for (let x = 0; x < g.w; x++) {
          if (g.get(x, y)) bottom = y;
          if (g.get(x, y) !== b.get(x, y)) diff++;
        }
      expect(diff, kind).toBeGreaterThan(0);
      for (let x = 0; x < g.w; x++) expect(b.get(x, bottom), kind).toBe(g.get(x, bottom));
    }
  });
});

describe('portraits', () => {
  it('every portrait is 24×24 in palette colours, and every scene portrait exists', async () => {
    const { PORTRAITS, EVENT_PORTRAIT } = await import('../src/view/portraits');
    for (const [who, make] of Object.entries(PORTRAITS)) {
      const g = make();
      expect([g.w, g.h], who).toEqual([24, 24]);
      for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
        const c = g.get(x, y);
        if (c) expect(PALETTE[c], `${who} ${c}`).toBeDefined();
      }
    }
    for (const who of Object.values(EVENT_PORTRAIT)) expect(PORTRAITS[who]).toBeDefined();
  });
});

describe('places', () => {
  it('every place has 16×16 floors, walls and a pit in palette colours, and every map names a place that exists', async () => {
    const { THEMES, tileSet } = await import('../src/view/places');
    const { MAPS } = await import('../src/core/scenarios');
    for (const th of THEMES) {
      const set = tileSet(th);
      for (const g of [...set.floors, ...set.walls, set.pit]) {
        expect([g.w, g.h]).toEqual([16, 16]);
        for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
          const c = g.get(x, y);
          expect(c, th).toBeTruthy();
          expect(PALETTE[c], `${th} ${c}`).toBeDefined();
        }
      }
    }
    for (const m of MAPS) if (m.theme) expect(THEMES).toContain(m.theme);
  });
});

describe('painted boards', () => {
  it('every place paints a whole board in palette colours, the same every time', async () => {
    const { paintBoard, PAINTED } = await import('../src/view/boardPainter');
    const tiles = ['..#.O.', '.##.OO', '......'].map((r) => [...r].map((c) => (c === '#' ? 'wall' : c === 'O' ? 'pit' : 'floor'))) as never;
    for (const th of PAINTED) {
      const a = paintBoard(th, tiles, 5)!;
      const b = paintBoard(th, tiles, 5)!;
      expect([a.w, a.h]).toEqual([6 * 16, 3 * 16]);
      expect(a.px.join()).toBe(b.px.join());
      for (const c of a.px) {
        expect(c, th).toBeTruthy();
        expect(PALETTE[c], `${th} ${c}`).toBeDefined();
      }
    }
  });
});
