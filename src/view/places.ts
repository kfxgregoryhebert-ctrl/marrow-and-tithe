// The board's look for each place in Act 1: floors, walls and pits painted as 16×16 pixel tiles,
// with the same palette as everything else. A wall always has a pale top face and a dark front
// edge, and a pit is always a drop into black, so every place reads the same way in play.
import type { Theme } from '../core/types';
import { Grid, floorTile, wallTile } from './pixelArt';

function rng(seed: number) {
  let s = seed % 2147483647 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** Fill a tile from a few colours, chosen at random by weight. */
function speckle(g: Grid, seed: number, picks: [string, number][]): void {
  const r = rng(seed);
  const total = picks.reduce((a, [, w]) => a + w, 0);
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      let v = r() * total;
      for (const [c, w] of picks) if ((v -= w) <= 0) {
        g.set(x, y, c, true);
        break;
      }
    }
}

const seams = (g: Grid) => g.line(0, 15, 15, 15, 'j', true).line(15, 0, 15, 15, 'j', true);

// ---- Floors ------------------------------------------------------------------

function ledgesFloor(v: number): Grid {
  // Timber decking over the flesh: planks with gaps and nails; one variant has a tapping pipe.
  const g = new Grid(16, 16);
  speckle(g, 11 + v * 7, [['l', 6], ['L', 1], ['m', 1.5]]);
  for (const y of [4, 9, 14]) g.line(0, y, 15, y, 'm', true);
  const r = rng(31 + v);
  for (const y of [1, 6, 11]) g.set(2 + Math.floor(r() * 3), y, 'i', true).set(10 + Math.floor(r() * 3), y, 'i', true);
  if (v === 2) {
    g.rect(0, 7, 16, 2, 'i', true).line(0, 7, 15, 7, 'I', true).line(0, 8, 15, 8, 'n', true);
    g.set(7, 9, 'g', true).set(7, 10, 'G', true);
  }
  if (v === 3) g.rect(0, 0, 16, 16, 'F', true), speckle(g, 77, [['F', 6], ['f', 2], ['v', 1]]);
  return seams(g);
}

function holdfastFloor(v: number): Grid {
  // Flagstones: four worn stones per tile, dark mortar between.
  const g = new Grid(16, 16);
  speckle(g, 41 + v * 13, [['n', 5], ['E', 3], ['e', 0.3]]);
  const off = v % 2 ? 3 : 8;
  g.line(0, 7, 15, 7, 'j', true).line(off, 0, off, 6, 'j', true).line((off + 6) % 16, 8, (off + 6) % 16, 15, 'j', true);
  if (v === 3) g.line(3, 11, 7, 10, 'L', true).line(4, 12, 8, 12, 'l', true); // straw
  return seams(g);
}

function galleryFloor(v: number): Grid {
  // Pale, chalk-dusted flesh where the Quieted stand.
  const g = new Grid(16, 16);
  speckle(g, 51 + v * 17, [['n', 6], ['Q', 2], ['q', 1.2], ['E', 0.3]]);
  if (v === 2) g.ellipse(6, 9, 2.5, 1.2, 'e', true);
  return seams(g);
}

function roadFloor(v: number): Grid {
  // A rutted cart road over scar: two wheel ruts, pebbles, dry scrub.
  const g = new Grid(16, 16);
  speckle(g, 61 + v * 19, [['l', 5], ['L', 2], ['m', 1]]);
  g.line(0, 4, 15, 4, 'm', true).line(0, 11, 15, 11, 'm', true);
  const r = rng(71 + v);
  for (let i = 0; i < 3; i++) g.set(Math.floor(r() * 16), 1 + Math.floor(r() * 2) * 6 + Math.floor(r() * 2), 'e', true);
  if (v === 3) g.line(2, 14, 4, 13, 'M', true).set(3, 12, 'M', true);
  return seams(g);
}

function shrineFloor(v: number): Grid {
  // Flesh floor marked by the Pilgrims: chalk handprints, a stub of candle.
  const g = floorTile(v);
  if (v === 2) g.rect(5, 7, 3, 2, 'e', true).set(5, 5, 'e', true).set(5, 6, 'e', true).set(7, 5, 'e', true).set(7, 6, 'e', true).set(8, 8, 'e', true);
  if (v === 3) g.rect(11, 9, 2, 4, 'C', true).set(11, 8, 'G', true).set(12, 7, 'Y', true);
  return g;
}

function fleshFloor(v: number): Grid {
  const g = floorTile(v);
  // A few old bones in the flesh on one variant.
  if (v === 2) g.line(4, 11, 7, 10, 'd', true).set(4, 12, 'b', true).set(7, 9, 'b', true);
  return g;
}

// ---- Walls -------------------------------------------------------------------

/** A block with a pale top face (rows 0–11) and a dark front edge (rows 12–15). */
function block(seed: number, top: [string, number][], front: [string, number][], light: string, edge: string): Grid {
  const g = new Grid(16, 16);
  const r = rng(seed);
  const pick = (picks: [string, number][]) => {
    const total = picks.reduce((a, [, w]) => a + w, 0);
    let v = r() * total;
    for (const [c, w] of picks) if ((v -= w) <= 0) return c;
    return picks[0][0];
  };
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) g.set(x, y, y >= 12 ? pick(front) : pick(top), true);
  g.line(0, 0, 15, 0, light, true).line(0, 0, 0, 11, light, true).line(0, 11, 15, 11, edge, true);
  g.line(0, 15, 15, 15, 'j', true);
  return g;
}

function ledgesWall(v: number): Grid {
  // Scaffold: crates and timber.
  const g = block(81 + v, [['B', 5], ['b', 2]], [['d', 3], ['l', 1]], 'W', 'd');
  g.line(1, 1, 14, 10, 'd', true).line(1, 10, 14, 1, 'd', true);
  g.set(2, 2, 'i', true).set(13, 2, 'i', true).set(2, 9, 'i', true).set(13, 9, 'i', true);
  return g;
}

function holdfastWall(v: number): Grid {
  const g = block(91 + v, [['c', 5], ['e', 2]], [['E', 3], ['n', 1]], 'C', 'E');
  g.line(0, 5, 15, 5, 'E', true).line(v ? 5 : 9, 0, v ? 5 : 9, 5, 'E', true).line(v ? 11 : 3, 6, v ? 11 : 3, 11, 'E', true);
  return g;
}

function galleryWall(v: number): Grid {
  // A pillar of old chalk, streaked.
  const g = block(101 + v, [['C', 5], ['c', 2]], [['e', 3], ['E', 1]], 'C', 'e');
  g.line(4 + v * 3, 1, 5 + v * 3, 10, 'c', true).line(11, 2, 11, 7, 'e', true);
  return g;
}

function roadWall(v: number): Grid {
  // Boulders with scrub.
  const g = block(111 + v, [['e', 4], ['E', 2], ['c', 1]], [['E', 3], ['n', 1]], 'c', 'E');
  g.line(2, 10, 5, 8, 'M', true).set(3, 7, 'N', true).line(12, 10, 14, 9, 'M', true);
  return g;
}

function shrineWall(v: number): Grid {
  // A chalk altar stone, with drips and a burnt-down candle.
  const g = block(121 + v, [['C', 5], ['c', 2]], [['e', 3], ['E', 1]], 'C', 'e');
  g.line(3, 11, 3, 14, 'c', true).line(9, 11, 9, 13, 'c', true);
  if (v === 0) g.rect(7, 3, 2, 4, 'B', true).set(7, 2, 'G', true).set(8, 1, 'Y', true);
  return g;
}

// ---- Pits ----------------------------------------------------------------------

/** A drop into the dark: the floor's near lip, a torn rim, then black with dithered depth. */
function pitFrom(floor: Grid): Grid {
  const g = new Grid(16, 16);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) g.set(x, y, floor.get(x, y), true);
  const r = rng(5);
  for (let x = 0; x < 16; x++) {
    const lip = 2 + Math.round(r() * 1.4);
    g.set(x, lip, 'h', true);
    for (let y = lip + 1; y < 16; y++) {
      const depth = (y - lip) / (16 - lip);
      g.set(x, y, depth < 0.25 ? ((x + y) % 2 ? 'O' : 'v') : depth < 0.5 ? ((x + y) % 2 ? 'O' : 'o') : 'o', true);
    }
  }
  // A thread of ichor running down into the dark.
  g.set(11, 5, 'g', true).set(11, 6, 'g', true).set(11, 7, 'O', true);
  return g;
}

// ---- The sets ------------------------------------------------------------------

export interface TileSet {
  floors: Grid[];
  walls: Grid[];
  pit: Grid;
}

const FLOORS: Record<Theme, (v: number) => Grid> = { flesh: fleshFloor, ledges: ledgesFloor, holdfast: holdfastFloor, gallery: galleryFloor, road: roadFloor, shrine: shrineFloor };
const WALLS: Record<Theme, (v: number) => Grid> = { flesh: wallTile, ledges: ledgesWall, holdfast: holdfastWall, gallery: galleryWall, road: roadWall, shrine: shrineWall };

export const THEMES: Theme[] = ['flesh', 'ledges', 'holdfast', 'gallery', 'road', 'shrine'];

export function tileSet(theme: Theme): TileSet {
  const floors = [0, 1, 2, 3].map((v) => FLOORS[theme](v));
  return { floors, walls: [0, 1].map((v) => WALLS[theme](v)), pit: pitFrom(theme === 'ledges' ? ledgesFloor(3) : floors[0]) };
}
