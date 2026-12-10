// Paints a whole battle board as one pixel image, so patterns run across tiles instead of
// stopping at every edge: long planks, connected walls, pits that join into one chasm, and
// shadows cast by walls. Same palette and pixel size as the tiles (16 art pixels per tile).
import type { Theme, Tile } from '../core/types';
import { Grid } from './pixelArt';

const T = 16;

function rng(seed: number) {
  let s = seed % 2147483647 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** Which places are painted whole (the others still use separate tiles). */
export const PAINTED: Theme[] = ['ledges'];

interface Board {
  w: number;
  h: number;
  at: (x: number, y: number) => Tile | 'out';
}

function board(tiles: Tile[][]): Board {
  const h = tiles.length;
  const w = tiles[0].length;
  return { w, h, at: (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 'out' : tiles[y][x]) };
}

const isWall = (b: Board, x: number, y: number) => b.at(x, y) === 'wall';
const isPit = (b: Board, x: number, y: number) => b.at(x, y) === 'pit';

// ---- The tapping ledges ----------------------------------------------------------

/** Timber decking laid over the flesh: long boards with staggered joints, nails, and a few gaps. */
function ledgeFloor(g: Grid, b: Board, seed: number): void {
  const r = rng(seed);
  const W = b.w * T;
  const H = b.h * T;
  // Bare flesh underneath, seen where boards are missing.
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) g.set(x, y, r() < 0.2 ? 'f' : r() < 0.08 ? 'v' : 'F', true);
  // Boards: rows 5 pixels tall (4 of wood, 1 gap), each row split into boards of random length.
  for (let row = 0; row * 5 < H; row++) {
    const y0 = row * 5;
    let x = -Math.floor(r() * 30);
    while (x < W) {
      const len = 22 + Math.floor(r() * 26);
      const missing = r() < 0.06;
      if (!missing) {
        const tone = r() < 0.3 ? 'L' : 'l';
        for (let yy = y0; yy < Math.min(H, y0 + 4); yy++)
          for (let xx = Math.max(0, x); xx < Math.min(W, x + len); xx++) {
            const grain = r();
            g.set(xx, yy, grain < 0.1 ? 'm' : grain < 0.16 ? (tone === 'l' ? 'L' : 'l') : tone, true);
          }
        // The joint and its nails.
        const jx = x + len - 1;
        if (jx >= 0 && jx < W) for (let yy = y0; yy < Math.min(H, y0 + 4); yy++) g.set(jx, yy, 'm', true);
        if (jx - 2 >= 0 && jx - 2 < W) g.set(jx - 2, y0 + 1, 'i', true).set(jx - 2, Math.min(H - 1, y0 + 3), 'i', true);
      }
      for (let xx = Math.max(0, x); xx < Math.min(W, x + len); xx++) if (y0 + 4 < H) g.set(xx, y0 + 4, 'm', true);
      x += len;
    }
  }
  // Tapping pipes: two long runs across the board, with ichor weeping at the joints.
  for (let n = 0; n < 2; n++) {
    const py = Math.floor((0.25 + n * 0.5 + (r() - 0.5) * 0.2) * H);
    for (let x = 0; x < W; x++) {
      g.set(x, py, 'I', true).set(x, py + 1, 'i', true).set(x, py + 2, 'n', true);
      if (x % 37 === 11) g.set(x, py, 'n', true).set(x, py + 3, 'g', true).set(x, py + 4, 'G', true);
    }
  }
}

/** Crates and scaffold timber, joined to their neighbours: one top face across a run. */
function ledgeWalls(g: Grid, b: Board, seed: number): void {
  const r = rng(seed + 7);
  for (let ty = 0; ty < b.h; ty++)
    for (let tx = 0; tx < b.w; tx++) {
      if (!isWall(b, tx, ty)) continue;
      const x0 = tx * T, y0 = ty * T;
      const left = isWall(b, tx - 1, ty), right = isWall(b, tx + 1, ty), up = isWall(b, tx, ty - 1), down = isWall(b, tx, ty + 1);
      for (let y = 0; y < T; y++)
        for (let x = 0; x < T; x++) {
          // The front face shows only where nothing stands in front (below).
          const front = !down && y >= 12;
          const c = front ? (r() < 0.25 ? 'l' : 'd') : r() < 0.12 ? 'b' : r() < 0.05 ? 'W' : 'B';
          g.set(x0 + x, y0 + y, c, true);
        }
      // Edges only where the run ends.
      if (!up) for (let x = 0; x < T; x++) g.set(x0 + x, y0, 'W', true);
      if (!left) for (let y = 0; y < (down ? T : 12); y++) g.set(x0, y0 + y, 'W', true);
      if (!right) for (let y = 0; y < (down ? T : 12); y++) g.set(x0 + T - 1, y0 + y, 'b', true);
      if (!down) for (let x = 0; x < T; x++) g.set(x0 + x, y0 + 11, 'b', true).set(x0 + x, y0 + T - 1, 'm', true);
      // Bracing: one X per crate, nails at its corners.
      const top = down ? T : 12;
      for (let i = 2; i < top - 2; i++) {
        const k = Math.round(((i - 2) / (top - 5)) * 11) + 2;
        g.set(x0 + k, y0 + i, 'd', true).set(x0 + T - 1 - k, y0 + i, 'd', true);
      }
      for (const [nx, ny] of [[2, 2], [13, 2], [2, top - 3], [13, top - 3]]) g.set(x0 + nx, y0 + ny, 'i', true);
    }
}

// ---- Shared: pits, wall shadows ------------------------------------------------------

/** Pits join into one chasm. Where a pit meets floor at its far (top) side, the torn rim and the
 *  drop's far wall show; along its other sides only a dark lip. */
function chasm(g: Grid, b: Board): void {
  for (let ty = 0; ty < b.h; ty++)
    for (let tx = 0; tx < b.w; tx++) {
      if (!isPit(b, tx, ty)) continue;
      const x0 = tx * T, y0 = ty * T;
      const farOpen = !isPit(b, tx, ty - 1);
      for (let y = 0; y < T; y++)
        for (let x = 0; x < T; x++) {
          let c = 'o';
          if (farOpen) {
            const lip = 2 + ((x * 7 + tx * 3) % 3 === 0 ? 1 : 0);
            if (y < lip) continue; // the floor's own edge stays
            if (y === lip) c = 'h';
            else if (y < lip + 4) c = (x + y) % 2 ? 'O' : 'v';
            else if (y < lip + 7) c = (x + y) % 2 ? 'O' : 'o';
          }
          g.set(x0 + x, y0 + y, c, true);
        }
      if (!isPit(b, tx - 1, ty)) for (let y = 0; y < T; y++) g.set(x0, y0 + y, 'j', true);
      if (!isPit(b, tx + 1, ty)) for (let y = 0; y < T; y++) g.set(x0 + T - 1, y0 + y, 'j', true);
      if (farOpen && (tx * 5 + ty) % 3 === 0) g.set(x0 + 11, y0 + 5, 'g', true).set(x0 + 11, y0 + 6, 'g', true);
    }
}

/** Walls throw a short shadow onto the floor in front of them. */
function wallShadows(g: Grid, b: Board): void {
  for (let ty = 0; ty < b.h; ty++)
    for (let tx = 0; tx < b.w; tx++) {
      if (!isWall(b, tx, ty) || b.at(tx, ty + 1) !== 'floor' && b.at(tx, ty + 1) !== 'crack') continue;
      const x0 = tx * T, y0 = (ty + 1) * T;
      for (let y = 0; y < 4; y++)
        for (let x = 0; x < T; x++) if (y < 2 || (x + y) % 2 === 0) g.set(x0 + x, y0 + y, y < 2 ? 'j' : 'f', true);
    }
}

/** The whole board as one grid, or null if this place still uses separate tiles. */
export function paintBoard(theme: Theme, tiles: Tile[][], seed: number): Grid | null {
  if (!PAINTED.includes(theme)) return null;
  const b = board(tiles);
  const g = new Grid(b.w * T, b.h * T);
  ledgeFloor(g, b, seed);
  wallShadows(g, b);
  chasm(g, b);
  ledgeWalls(g, b, seed);
  return g;
}
