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
export const PAINTED: Theme[] = ['flesh', 'ledges', 'holdfast', 'gallery', 'road', 'shrine'];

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

/** How a run of joined wall tiles is coloured and dressed. */
interface WallStyle {
  top: [string, number][];
  front: [string, number][];
  light: string;
  edge: string;
  /** Draw details on one tile of the run; `top` is how many rows the top face takes (12, or 16 when another wall stands in front). */
  dress?: (g: Grid, x0: number, y0: number, top: number, r: () => number, tx: number, ty: number) => void;
}

function pick(r: () => number, picks: [string, number][]): string {
  const total = picks.reduce((a, [, w]) => a + w, 0);
  let v = r() * total;
  for (const [c, w] of picks) if ((v -= w) <= 0) return c;
  return picks[0][0];
}

/** Walls joined to their neighbours: one top face across a run, edges only where it ends. */
function joinedWalls(g: Grid, b: Board, seed: number, st: WallStyle): void {
  const r = rng(seed + 7);
  for (let ty = 0; ty < b.h; ty++)
    for (let tx = 0; tx < b.w; tx++) {
      if (!isWall(b, tx, ty)) continue;
      const x0 = tx * T, y0 = ty * T;
      const left = isWall(b, tx - 1, ty), right = isWall(b, tx + 1, ty), up = isWall(b, tx, ty - 1), down = isWall(b, tx, ty + 1);
      for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) g.set(x0 + x, y0 + y, !down && y >= 12 ? pick(r, st.front) : pick(r, st.top), true);
      const top = down ? T : 12;
      st.dress?.(g, x0, y0, top, r, tx, ty);
      if (!up) for (let x = 0; x < T; x++) g.set(x0 + x, y0, st.light, true);
      if (!left) for (let y = 0; y < top; y++) g.set(x0, y0 + y, st.light, true);
      if (!right) for (let y = 0; y < top; y++) g.set(x0 + T - 1, y0 + y, st.edge, true);
      if (!down) for (let x = 0; x < T; x++) g.set(x0 + x, y0 + 11, st.edge, true).set(x0 + x, y0 + T - 1, 'm', true);
    }
}

const WALLS: Record<Theme, WallStyle> = {
  // Crates and scaffold timber: an X brace and four nails per crate.
  ledges: {
    top: [['B', 8], ['b', 1.5], ['W', 0.5]],
    front: [['d', 3], ['l', 1]],
    light: 'W',
    edge: 'b',
    dress: (g, x0, y0, top) => {
      for (let i = 2; i < top - 2; i++) {
        const k = Math.round(((i - 2) / (top - 5)) * 11) + 2;
        g.set(x0 + k, y0 + i, 'd', true).set(x0 + T - 1 - k, y0 + i, 'd', true);
      }
      for (const [nx, ny] of [[2, 2], [13, 2], [2, top - 3], [13, top - 3]]) g.set(x0 + nx, y0 + ny, 'i', true);
    },
  },
  // Bone, cracked.
  flesh: {
    top: [['B', 8], ['b', 1.5], ['W', 0.6]],
    front: [['d', 3], ['E', 1]],
    light: 'W',
    edge: 'b',
    dress: (g, x0, y0, top, r) => {
      const cx = 3 + Math.floor(r() * 9);
      g.line(x0 + cx, y0 + 2, x0 + cx + 2, y0 + 6, 'd', true).line(x0 + cx + 2, y0 + 6, x0 + cx + 1, y0 + Math.min(top - 2, 9), 'd', true);
    },
  },
  // Dressed stone in courses that run on across the wall.
  holdfast: {
    top: [['c', 6], ['e', 2]],
    front: [['E', 3], ['n', 1]],
    light: 'C',
    edge: 'E',
    dress: (g, x0, y0, top, _r, tx, ty) => {
      for (let y = 4; y < top; y += 4) for (let x = 0; x < T; x++) g.set(x0 + x, y0 + y, 'E', true);
      for (let y = 0; y < top; y += 4) {
        const jx = ((y / 4 + tx + ty) % 2 ? 4 : 11);
        for (let k = 1; k < 4 && y + k < top; k++) g.set(x0 + jx, y0 + y + k, 'E', true);
      }
    },
  },
  // Chalk pillars, streaked down their length.
  gallery: {
    top: [['C', 6], ['c', 2]],
    front: [['e', 3], ['E', 1]],
    light: 'C',
    edge: 'e',
    dress: (g, x0, y0, top, r) => {
      for (let n = 0; n < 2; n++) {
        const x = 2 + Math.floor(r() * 12);
        for (let y = 1; y < top; y++) if (r() < 0.8) g.set(x0 + x, y0 + y, 'c', true);
      }
    },
  },
  // Boulders with moss and scrub.
  road: {
    top: [['e', 5], ['E', 2], ['c', 0.8]],
    front: [['E', 3], ['n', 1]],
    light: 'c',
    edge: 'E',
    dress: (g, x0, y0, top, r) => {
      for (let n = 0; n < 4; n++) g.set(x0 + 1 + Math.floor(r() * 14), y0 + 1 + Math.floor(r() * (top - 2)), r() < 0.5 ? 'M' : 'N', true);
      g.line(x0 + 2, y0 + top - 2, x0 + 5, y0 + top - 4, 'M', true);
    },
  },
  // Chalk altar stones with drips, and now and then a candle.
  shrine: {
    top: [['C', 6], ['c', 2]],
    front: [['e', 3], ['E', 1]],
    light: 'C',
    edge: 'e',
    dress: (g, x0, y0, top, r) => {
      if (top === 12) for (const dx of [3, 9, 12]) for (let k = 0; k < 2 + Math.floor(r() * 3); k++) g.set(x0 + dx, y0 + 12 + k, 'c', true);
      if (r() < 0.5) g.rect(x0 + 7, y0 + 3, 2, 4, 'B', true).set(x0 + 7, y0 + 2, 'G', true).set(x0 + 8, y0 + 1, 'Y', true);
    },
  },
};

// ---- Floors for the other places -------------------------------------------------

/** Bare flesh with long veins wandering across it, and a few old bones. */
function fleshFloor(g: Grid, b: Board, seed: number): void {
  const r = rng(seed);
  const W = b.w * T, H = b.h * T;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) g.set(x, y, r() < 0.18 ? 'f' : r() < 0.12 ? 'h' : 'F', true);
  for (let n = 0; n < b.w + 2; n++) {
    let x = Math.floor(r() * W), y = Math.floor(r() * H);
    for (let i = 0; i < 40 + r() * 40; i++) {
      if (x >= 0 && y >= 0 && x < W && y < H) g.set(x, y, i % 6 === 0 ? 'V' : 'v', true);
      x += r() < 0.55 ? 1 : r() < 0.5 ? 0 : -1;
      y += r() < 0.5 ? 1 : r() < 0.5 ? -1 : 0;
    }
  }
  for (let n = 0; n < 4; n++) {
    const x = Math.floor(r() * (W - 8)), y = Math.floor(r() * (H - 4));
    g.line(x, y + 2, x + 5, y, 'd', true).set(x, y + 3, 'b', true).set(x + 5, y - 1, 'b', true);
  }
}

/** Flagstones laid in staggered courses of uneven stones. */
function holdfastFloor(g: Grid, b: Board, seed: number): void {
  const r = rng(seed);
  const W = b.w * T, H = b.h * T;
  let y = 0;
  while (y < H) {
    const rowH = 7 + Math.floor(r() * 4);
    let x = -Math.floor(r() * 10);
    while (x < W) {
      const w = 9 + Math.floor(r() * 9);
      const tone: [string, number][] = r() < 0.5 ? [['n', 5], ['E', 2], ['e', 0.3]] : [['E', 4], ['n', 3], ['e', 0.3]];
      for (let yy = y; yy < Math.min(H, y + rowH); yy++)
        for (let xx = Math.max(0, x); xx < Math.min(W, x + w); xx++) g.set(xx, yy, yy === y + rowH - 1 || xx === x + w - 1 ? 'j' : pick(r, tone), true);
      if (r() < 0.15) g.line(Math.max(0, x + 2), y + 1, Math.max(0, x + 5), Math.min(H - 1, y + rowH - 2), 'j', true);
      x += w;
    }
    y += rowH;
  }
  for (let n = 0; n < 5; n++) {
    const x = Math.floor(r() * (W - 6)), yy = Math.floor(r() * (H - 2));
    g.line(x, yy, x + 4, yy - 1, 'L', true).line(x + 1, yy + 1, x + 5, yy + 1, 'l', true);
  }
}

/** Cold grey flesh, mottled, with drifts of chalk dust blown along it. */
function galleryFloor(g: Grid, b: Board, seed: number): void {
  const r = rng(seed);
  const W = b.w * T, H = b.h * T;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) g.set(x, y, pick(r, [['n', 6], ['Q', 2], ['q', 1]]), true);
  // Soft mottling in larger patches.
  for (let n = 0; n < b.w * b.h; n++) {
    const cx = r() * W, cy = r() * H, rad = 3 + r() * 5;
    for (let y = Math.floor(cy - rad); y < cy + rad; y++)
      for (let x = Math.floor(cx - rad); x < cx + rad; x++)
        if (x >= 0 && y >= 0 && x < W && y < H && (x - cx) ** 2 + (y - cy) ** 2 < rad * rad && r() < 0.6) g.set(x, y, 'Q', true);
  }
  // Chalk drifts: long, thin, diagonal.
  for (let n = 0; n < b.w; n++) {
    let x = r() * W, y = r() * H;
    for (let i = 0; i < 30; i++) {
      const xi = Math.floor(x), yi = Math.floor(y);
      if (xi >= 0 && yi >= 0 && xi < W && yi < H) g.set(xi, yi, r() < 0.25 ? 'e' : 'E', true);
      x += 1;
      y += r() < 0.35 ? 1 : 0;
    }
  }
}

/** A cart road: packed earth with two ruts running the full length of every lane. */
function roadFloor(g: Grid, b: Board, seed: number): void {
  const r = rng(seed);
  const W = b.w * T, H = b.h * T;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) g.set(x, y, pick(r, [['l', 6], ['L', 1.5], ['m', 1]]), true);
  for (let ty = 0; ty < b.h; ty++)
    for (const off of [4, 11]) {
      let y = ty * T + off;
      for (let x = 0; x < W; x++) {
        if (r() < 0.04) y += r() < 0.5 ? 1 : -1;
        y = Math.max(ty * T + off - 1, Math.min(ty * T + off + 1, y));
        g.set(x, y, 'm', true);
        if (r() < 0.5) g.set(x, y + 1, 'm', true);
      }
    }
  for (let n = 0; n < b.w * b.h; n++) g.set(Math.floor(r() * W), Math.floor(r() * H), 'e', true);
  for (let n = 0; n < b.w + 4; n++) {
    const x = Math.floor(r() * (W - 4)), y = Math.floor(r() * (H - 3)) + 2;
    g.line(x, y, x + 2, y - 2, 'M', true).set(x + 3, y - 1, 'M', true).set(x + 1, y - 2, 'N', true);
  }
}

/** The shrine: flesh marked by the Pilgrims, chalk handprints and burnt-down candles. */
function shrineFloor(g: Grid, b: Board, seed: number): void {
  fleshFloor(g, b, seed);
  const r = rng(seed + 3);
  const W = b.w * T, H = b.h * T;
  for (let n = 0; n < b.w; n++) {
    const x = Math.floor(r() * (W - 6)), y = Math.floor(r() * (H - 7)) + 3;
    g.rect(x, y + 2, 3, 2, 'e', true).set(x, y, 'e', true).set(x, y + 1, 'e', true).set(x + 2, y, 'e', true).set(x + 2, y + 1, 'e', true).set(x + 3, y + 3, 'e', true);
  }
  for (let n = 0; n < Math.ceil(b.w / 2); n++) {
    const x = Math.floor(r() * (W - 3)), y = Math.floor(r() * (H - 6)) + 2;
    g.rect(x, y + 1, 2, 3, 'C', true).set(x, y, 'G', true).set(x + 1, y - 1, 'Y', true);
  }
}

const FLOORS: Record<Theme, (g: Grid, b: Board, seed: number) => void> = {
  flesh: fleshFloor,
  ledges: (g, b, s) => ledgeFloor(g, b, s),
  holdfast: holdfastFloor,
  gallery: galleryFloor,
  road: roadFloor,
  shrine: shrineFloor,
};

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
  FLOORS[theme](g, b, seed);
  wallShadows(g, b);
  chasm(g, b);
  joinedWalls(g, b, seed, WALLS[theme]);
  return g;
}
