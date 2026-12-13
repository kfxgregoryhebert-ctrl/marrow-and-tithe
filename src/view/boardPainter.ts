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

// ---- Shared: the shapes of pits and walls -------------------------------------------
//
// Pits and walls are worked out per art pixel, not per tile. Each starts as the union of its tiles'
// squares; outer corners are rounded, inner corners filled, and the outline is pushed in and out a
// pixel or two by smooth noise, so a chasm reads as torn flesh and a wall as broken stone. The
// shapes never wander more than about two art pixels (of sixteen) from the grid, so which tile is
// which stays plain. Out past the board's edge, the edge tiles carry on, so nothing rounds off there.

const PAD = 8;

interface Field {
  /** In the shape. */
  in: Uint8Array;
  /** Distance (art pixels) from each pixel outside the shape to it; 0 inside. */
  out: Float32Array;
  /** Distance from each pixel inside the shape to its edge; 0 outside. */
  depth: Float32Array;
  /** Pixels of the shape straight above (0 at its top edge), for the drop's far wall and a wall's top. */
  up: Int16Array;
  /** Pixels of the shape straight below (0 at its bottom edge), for a wall's front face. */
  down: Int16Array;
}

/** Distance to the nearest set pixel, by two passes over the grid (a close match to straight-line distance). */
function distanceTo(mask: Uint8Array, w: number, h: number): Float32Array {
  const INF = 1e6, D = 1, E = Math.SQRT2;
  const d = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) d[i] = mask[i] ? 0 : INF;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (x > 0) d[i] = Math.min(d[i], d[i - 1] + D);
      if (y > 0) {
        d[i] = Math.min(d[i], d[i - w] + D);
        if (x > 0) d[i] = Math.min(d[i], d[i - w - 1] + E);
        if (x < w - 1) d[i] = Math.min(d[i], d[i - w + 1] + E);
      }
    }
  for (let y = h - 1; y >= 0; y--)
    for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x;
      if (x < w - 1) d[i] = Math.min(d[i], d[i + 1] + D);
      if (y < h - 1) {
        d[i] = Math.min(d[i], d[i + w] + D);
        if (x < w - 1) d[i] = Math.min(d[i], d[i + w + 1] + E);
        if (x > 0) d[i] = Math.min(d[i], d[i + w - 1] + E);
      }
    }
  return d;
}

/** Smooth noise in [-1, 1]: random heights on a coarse lattice, blended between. */
function smoothNoise(seed: number, step: number): (x: number, y: number) => number {
  const at = (i: number, j: number) => {
    let h = (i * 374761393 + j * 668265263 + seed * 2246822519) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
    return ((h ^ (h >>> 16)) / 4294967295) * 2 - 1;
  };
  return (x, y) => {
    const fx = x / step, fy = y / step;
    const i = Math.floor(fx), j = Math.floor(fy);
    const u = fx - i, v = fy - j;
    const s = (t: number) => t * t * (3 - 2 * t);
    const a = at(i, j) + (at(i + 1, j) - at(i, j)) * s(u);
    const c = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * s(u);
    return a + (c - a) * s(v);
  };
}

/**
 * The shape of every tile of a kind, per art pixel: corners rounded by `round` pixels outside and
 * `fill` inside, then its outline moved by up to `rough` pixels of noise.
 */
function field(b: Board, is: (t: Tile | 'out') => boolean, seed: number, round: number, fill: number, rough: number, grow = 0): Field {
  const W = b.w * T, H = b.h * T;
  const w = W + PAD * 2, h = H + PAD * 2;
  const tileAt = (px: number, py: number) => {
    const tx = Math.min(b.w - 1, Math.max(0, Math.floor((px - PAD) / T)));
    const ty = Math.min(b.h - 1, Math.max(0, Math.floor((py - PAD) / T)));
    return b.at(tx, ty);
  };
  const m = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) m[y * w + x] = is(tileAt(x, y)) ? 1 : 0;
  const not = (a: Uint8Array) => a.map((v) => 1 - v);
  // Opening (erode, then grow back) rounds the outer corners.
  const toOut = distanceTo(not(m), w, h);
  const core = toOut.map((d) => (d > round ? 1 : 0)) as unknown as Uint8Array;
  const toCore = distanceTo(Uint8Array.from(core), w, h);
  const opened = Uint8Array.from(toCore, (d, i) => (m[i] && d <= round + 0.5 ? 1 : 0));
  // Closing (grow, then erode back) fills the inner corners.
  const toOpened = distanceTo(opened, w, h);
  const grown = Uint8Array.from(toOpened, (d) => (d <= fill ? 1 : 0));
  const toNotGrown = distanceTo(not(grown), w, h);
  const closed = Uint8Array.from(toNotGrown, (d) => (d > fill ? 1 : 0));
  // Rough the outline: a signed distance, moved by noise.
  const dOut = distanceTo(closed, w, h);
  const dIn = distanceTo(not(closed), w, h);
  const nz = smoothNoise(seed, 5);
  const fine = smoothNoise(seed + 11, 2);
  const inner = new Uint8Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const sd = closed[i] ? -dIn[i] + 0.5 : dOut[i] - 0.5;
      inner[i] = sd < (nz(x, y) * 0.75 + fine(x, y) * 0.25) * rough + grow ? 1 : 0;
    }
  const out = distanceTo(inner, w, h);
  const depth = distanceTo(not(inner), w, h);
  // Crop the padding away, and count the shape's pixels above and below each pixel.
  const f: Field = { in: new Uint8Array(W * H), out: new Float32Array(W * H), depth: new Float32Array(W * H), up: new Int16Array(W * H), down: new Int16Array(W * H) };
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = (y + PAD) * w + x + PAD, o = y * W + x;
      f.in[o] = inner[i];
      f.out[o] = out[i];
      f.depth[o] = depth[i];
    }
  for (let x = 0; x < W; x++) {
    let run = 0;
    for (let y = 0; y < H; y++) {
      const o = y * W + x;
      run = f.in[o] ? run + 1 : 0;
      f.up[o] = f.in[o] ? run - 1 : -1;
    }
    run = 0;
    for (let y = H - 1; y >= 0; y--) {
      const o = y * W + x;
      run = f.in[o] ? run + 1 : 0;
      f.down[o] = f.in[o] ? run - 1 : -1;
    }
  }
  return f;
}

/**
 * Pits join into one chasm with a torn rim. Its far (top) side shows the drop's far wall falling away
 * into the dark; its other sides a dark lip. The floor at its rim crumbles a little.
 */
function chasm(g: Grid, b: Board, pits: Field, seed: number): void {
  const W = b.w * T, H = b.h * T;
  const r = rng(seed + 29);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (!pits.in[i]) {
        // Floor at the rim: loose crumbs, and the lit lip where the floor drops away below it.
        const d = pits.out[i];
        if (d < 1.2 && y + 1 < H && pits.in[i + W]) g.set(x, y, r() < 0.75 ? 'h' : 'j', true);
        else if (d < 1.2 && r() < 0.4) g.set(x, y, 'j', true);
        continue;
      }
      const u = pits.up[i];
      const edge = pits.depth[i] < 1.2;
      let c = 'o';
      if (u === 0) c = 'h';
      else if (u < 4) c = (x + y) % 2 ? 'O' : 'v';
      else if (u < 7) c = (x + y) % 2 ? 'O' : 'o';
      else if (u < 10 && (x + y) % 3 === 0) c = 'O';
      if (edge && u > 0) c = 'j';
      g.set(x, y, c, true);
    }
  // Now and then Ichor glints far down.
  for (let ty = 0; ty < b.h; ty++)
    for (let tx = 0; tx < b.w; tx++) {
      if (!isPit(b, tx, ty) || (tx * 5 + ty * 3) % 4) continue;
      const x = tx * T + 6 + ((tx * 7 + ty) % 5), y = ty * T + 9 + ((ty * 3 + tx) % 4);
      if (pits.in[y * W + x] && pits.up[y * W + x] > 6) g.set(x, y, 'g', true).set(x, y + 1, 'G', true);
    }
}

/**
 * Walls: one solid shape per run, with a lit top-left edge, a darker right edge, and a front face where
 * the wall ends toward the viewer. A wall at a pit's edge carries its face on down into the dark.
 * The floor at its foot takes a shadow and a few fallen chips.
 */
function walls(g: Grid, b: Board, wf: Field, pits: Field, seed: number, st: WallStyle): void {
  const W = b.w * T, H = b.h * T;
  const r = rng(seed + 7);
  // The wall's own dressing, painted per tile on a layer, then kept only inside the shape.
  const layer = new Grid(W, H);
  for (let ty = 0; ty < b.h; ty++)
    for (let tx = 0; tx < b.w; tx++) {
      if (!isWall(b, tx, ty)) continue;
      const x0 = tx * T, y0 = ty * T;
      for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) layer.set(x0 + x, y0 + y, pick(r, st.top), true);
      st.dress?.(layer, x0, y0, isWall(b, tx, ty + 1) ? T : 12, r, tx, ty);
    }
  // Shadow and fallen chips on the floor below and around.
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (wf.in[i] || pits.in[i]) continue;
      // How far straight up to the wall, for the cast shadow.
      let k = 0;
      while (k < 4 && y - k - 1 >= 0 && !wf.in[i - (k + 1) * W]) k++;
      const above = k < 4 && y - k - 1 >= 0;
      if (above && k < 2) g.set(x, y, 'j', true);
      else if (above && (x + y) % 2 === 0) g.set(x, y, 'f', true);
      else if (wf.out[i] < 1.2 && r() < 0.2) g.set(x, y, 'j', true);
      // A few chips fallen at the wall's foot.
      if (above && k >= 2 && r() < 0.05) g.set(x, y, pick(r, st.front), true);
    }
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (!wf.in[i]) continue;
      const down = wf.down[i];
      let c = layer.get(x, y) || pick(r, st.top);
      if (down >= 0 && down < 4) c = down === 0 ? 'm' : down === 3 ? st.edge : pick(r, st.front);
      else if (wf.up[i] === 0) c = st.light;
      else if (x === 0 || !wf.in[i - 1]) c = st.light;
      else if (x === W - 1 || !wf.in[i + 1]) c = st.edge;
      g.set(x, y, c, true);
      // A wall on a pit's edge: its face drops on into the chasm, fading to dark.
      if (down === 0)
        for (let k = 1; k <= 7 && y + k < H; k++) {
          const j = i + k * W;
          if (!pits.in[j]) break;
          g.set(x, y + k, k < 3 ? pick(r, st.front) : k < 5 ? ((x + k) % 2 ? 'm' : 'o') : (x + k) % 3 ? 'o' : 'm', true);
        }
    }
}

// ---- Each place's own edges, and the light --------------------------------------------

/** A shade darker, for the dark gathering in corners and at the foot of walls. */
const DARKER: Record<string, string> = {
  F: 'f', f: 'j', h: 'F', v: 'f', V: 'v', l: 'm', L: 'l', m: 'j', n: 'Q', E: 'n', e: 'E', c: 'e', C: 'c',
  B: 'b', b: 'd', d: 'm', i: 'n', I: 'i', M: 'm', N: 'M', Q: 'D', q: 'Q', g: 'm', G: 'g',
};

/**
 * Where the floor meets a pit or a wall, each place breaks up in its own way. `near` is a pixel's
 * distance to a pit, `foot` to a wall; `n` a little noise so the bands wander.
 */
type Dressing = (g: Grid, x: number, y: number, near: number, foot: number, n: number, r: () => number) => void;

const DRESSING: Record<Theme, Dressing> = {
  // Planks stop short of pits and walls, with bare flesh showing at the ends.
  ledges: (g, x, y, near, foot, n, r) => {
    const cut = Math.min(near, foot) - n * 1.2;
    if (cut < 2.2) g.set(x, y, r() < 0.2 ? 'f' : r() < 0.08 ? 'v' : 'F', true);
    else if (cut < 3) g.set(x, y, 'm', true);
  },
  // Flesh tears raw at a pit's rim, and bone chips gather at the foot of bone.
  flesh: (g, x, y, near, foot, n, r) => {
    if (near - n < 2.6 && r() < 0.55) g.set(x, y, r() < 0.3 ? 'V' : 'v', true);
    if (foot < 3.5 && r() < 0.05) g.set(x, y, 'b', true);
  },
  // Flagstones break into rubble at a pit, and grit collects against the walls.
  holdfast: (g, x, y, near, foot, n, r) => {
    if (near - n < 3.5) g.set(x, y, pick(r, [['n', 4], ['E', 2], ['j', 2], ['e', 0.4]]), true);
    else if (foot < 2.5 && r() < 0.25) g.set(x, y, r() < 0.5 ? 'e' : 'E', true);
  },
  // Chalk dust drifts against the statues and lies thick at their feet.
  gallery: (g, x, y, near, foot, n, r) => {
    const drift = foot - n * 1.5;
    if (drift < 2) g.set(x, y, r() < 0.6 ? 'c' : 'e', true);
    else if (drift < 4.5 && r() < (4.5 - drift) / 3.5) g.set(x, y, r() < 0.5 ? 'e' : 'E', true);
    if (near < 2 && r() < 0.3) g.set(x, y, 'E', true);
  },
  // Scrub grows up the verges around boulders; loose soil darkens round a pit.
  road: (g, x, y, near, foot, n, r) => {
    if (foot - n < 3 && r() < 0.35) g.set(x, y, r() < 0.4 ? 'N' : 'M', true);
    if (near - n < 2.8) g.set(x, y, r() < 0.6 ? 'm' : 'l', true);
  },
  // Wax runs out from the altar stones and pools; burnt matches and drips at a pit's rim.
  shrine: (g, x, y, near, foot, n, r) => {
    const wax = foot - n * 1.4;
    if (wax < 1.8) g.set(x, y, r() < 0.7 ? 'c' : 'C', true);
    else if (wax < 3 && r() < 0.3) g.set(x, y, 'c', true);
    if (near - n < 2.4 && r() < 0.4) g.set(x, y, r() < 0.5 ? 'v' : 'V', true);
  },
};

/** The floor's own edges (per place), then the dark gathering at wall feet, in corners and at pit rims. */
function edgesAndLight(g: Grid, b: Board, pits: Field, wf: Field, theme: Theme, seed: number): void {
  const W = b.w * T, H = b.h * T;
  const r = rng(seed + 41);
  const nz = smoothNoise(seed + 5, 4);
  const dress = DRESSING[theme];
  // A pipe or other fixture laid across the floor stays as it is.
  const fixture = new Set(['I', 'i', 'G']);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (pits.in[i] || wf.in[i]) continue;
      const near = pits.out[i], foot = wf.out[i];
      if ((near < 5 || foot < 5) && !fixture.has(g.get(x, y))) dress(g, x, y, near, foot, nz(x, y), r);
      // The dark: strongest at a wall's foot, stronger again where two walls meet, a little at pit rims.
      const corner = foot < 4 ? [[-4, 0], [4, 0], [0, -4], [0, 4]].filter(([dx, dy]) => {
        const xx = x + dx, yy = y + dy;
        return xx >= 0 && yy >= 0 && xx < W && yy < H && wf.in[yy * W + xx];
      }).length : 0;
      const shade = (foot < 4 ? (4 - foot) / 4 : 0) * (corner >= 2 ? 1 : 0.6) + (near < 3 ? (3 - near) / 6 : 0);
      if (shade > 0 && r() < shade) {
        const c = g.get(x, y);
        if (c && DARKER[c] && !fixture.has(c)) g.set(x, y, DARKER[c], true);
      }
    }
}

/** The whole board as one grid, or null if this place still uses separate tiles. */
export function paintBoard(theme: Theme, tiles: Tile[][], seed: number): Grid | null {
  if (!PAINTED.includes(theme)) return null;
  const b = board(tiles);
  const g = new Grid(b.w * T, b.h * T);
  FLOORS[theme](g, b, seed);
  const pits = field(b, (t) => t === 'pit', seed + 1, 2, 2, 1.3, 0.7);
  const wf = field(b, (t) => t === 'wall', seed + 2, 2, 1, 0.9, 0.9);
  edgesAndLight(g, b, pits, wf, theme, seed);
  chasm(g, b, pits, seed);
  walls(g, b, wf, pits, seed, WALLS[theme]);
  return g;
}
