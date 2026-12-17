// Pixel-art scenes for the story events and the title screen, painted with the same palette and
// tools as the unit sprites (pixelArt.ts). Pure TypeScript: scenes are grids of palette keys.
import { Grid, UNIT_SPRITES } from './pixelArt';

function rng(seed: number) {
  let s = seed % 2147483647 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** A night sky that darkens toward the top, banded with ordered dithering between palette colours. */
function backdrop(g: Grid, bands: string[], from = 0, to = g.h): void {
  const bayer = [0, 2, 3, 1];
  for (let y = from; y < to; y++) {
    const t = ((y - from) / Math.max(1, to - from)) * (bands.length - 1);
    const i = Math.floor(t);
    const frac = t - i;
    for (let x = 0; x < g.w; x++) {
      const threshold = (bayer[(x % 2) + (y % 2) * 2] + 0.5) / 4;
      g.set(x, y, frac > threshold ? bands[Math.min(i + 1, bands.length - 1)] : bands[i], true);
    }
  }
}

/** A curving rib of the Sleeper, rising out of the ground and bending over. */
function rib(g: Grid, x0: number, base: number, height: number, lean: number, width: number, color: string): void {
  const steps = Math.ceil(height * 3);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = x0 + lean * t * t * 1.3;
    const y = base - height * Math.sin(t * Math.PI * 0.55);
    for (let w = 0; w < width * (1 - t * 0.5); w++) g.set(x + w, y, color, true);
  }
}

/** Uneven ground of dark flesh along the bottom of a scene. */
function ground(g: Grid, top: number, seed: number): void {
  const r = rng(seed);
  for (let x = 0; x < g.w; x++) {
    const h = top + Math.round(Math.sin(x / 7) * 1.5 + r() * 1.2);
    for (let y = h; y < g.h; y++) g.set(x, y, y === h ? 'h' : r() < 0.15 ? 'f' : r() < 0.06 ? 'v' : 'F', true);
  }
}

function motes(g: Grid, n: number, seed: number, top: number, bottom: number, colors = ['G', 'g']): void {
  const r = rng(seed);
  for (let i = 0; i < n; i++) g.set(Math.floor(r() * g.w), top + Math.floor(r() * (bottom - top)), colors[i % colors.length], true);
}

/** A glow: rings of dithered colour around a point, brightest at the centre. */
function glow(g: Grid, cx: number, cy: number, radius: number, colors: string[]): void {
  for (let y = Math.floor(cy - radius); y <= cy + radius; y++)
    for (let x = Math.floor(cx - radius); x <= cx + radius; x++) {
      const d = Math.hypot(x - cx, (y - cy) * 1.3) / radius;
      if (d > 1) continue;
      const band = Math.floor((1 - d) * colors.length);
      if (band <= 0 || (d > 0.6 && (x + y) % 2)) continue;
      g.set(x, y, colors[Math.min(band, colors.length) - 1], true);
    }
}

// ---- Story scenes (112×56) -------------------------------------------------

/** Lantern Gate at night: the Church's Tithe-house at the mouth of the Wound, under the ribs. */
export function sceneArrival(): Grid {
  const g = new Grid(112, 56);
  backdrop(g, ['D', 'A', 'a', 'Z'], 0, 44);
  glow(g, 56, 36, 22, ['Z', 'z', 'g']);
  for (let i = 0; i < 6; i++) rib(g, 4 + i * 20, 44, 30 + (i % 2) * 6, 10, 3, i % 2 ? 'd' : 'b');
  ground(g, 43, 5);
  // The Tithe-house: dark stone, a steep roof, a lit window and a lantern on a pole.
  g.rect(44, 24, 24, 20, 'm', true).rect(45, 25, 22, 18, 'l', true);
  for (let i = 0; i < 14; i++) g.line(42 + i, 24 - i * 0.7, 70 - i, 24 - i * 0.7, i % 3 ? 'm' : 'k', true);
  g.rect(52, 33, 8, 11, 'k', true).rect(53, 34, 6, 10, 'A', true);
  g.rect(47, 28, 3, 3, 'G', true).rect(62, 28, 3, 3, 'g', true);
  g.line(70, 44, 70, 18, 'i', true).line(70, 18, 74, 18, 'i', true);
  glow(g, 74, 20, 6, ['g', 'G', 'Y']);
  g.set(74, 20, 'Y', true);
  motes(g, 30, 9, 8, 42);
  return g;
}

/** Coyle's barrels: untithed ichor hidden on the ledges, one barrel weeping gold, and the Baron's man. */
export function sceneSkim(): Grid {
  const g = new Grid(112, 56);
  backdrop(g, ['D', 'A', 'a'], 0, 40);
  // A wall of raw flesh with tapping lines running into it.
  for (let x = 0; x < 112; x++) for (let y = 14 + Math.round(Math.sin(x / 9) * 2); y < 40; y++) g.set(x, y, (x * 7 + y * 3) % 11 === 0 ? 'v' : y % 5 === 0 ? 'f' : 'F', true);
  for (const x of [12, 40, 90]) g.line(x, 14, x + 6, 40, 'i', true);
  ground(g, 40, 7);
  // Barrels.
  const barrel = (x: number, y: number) => {
    g.rect(x, y, 12, 14, 'L', true);
    g.rect(x + 1, y, 1, 14, 'l', true).rect(x + 10, y, 1, 14, 'l', true);
    g.line(x, y + 3, x + 11, y + 3, 'i', true).line(x, y + 10, x + 11, y + 10, 'i', true);
    g.line(x, y, x + 11, y, 'k', true);
  };
  barrel(30, 30);
  barrel(44, 28);
  barrel(58, 30);
  barrel(38, 18);
  barrel(52, 17);
  // One leaking gold into a pool.
  g.line(66, 38, 68, 44, 'G', true).line(67, 38, 69, 44, 'g', true);
  g.ellipse(70, 46, 6, 1.5, 'G', true).ellipse(70, 46, 3, 0.8, 'Y', true);
  // The Baron's man, watching.
  g.stamp(UNIT_SPRITES.pikeman(), 82, 22);
  motes(g, 12, 3, 4, 14);
  return g;
}

/** The Chalk Mother on her knees at the altar, chalk creeping up her throat. */
export function sceneMother(): Grid {
  const g = new Grid(112, 56);
  backdrop(g, ['D', 'A', 'a'], 0, 42);
  glow(g, 56, 22, 26, ['A', 'a', 'Z']);
  // The chalk altar.
  g.rect(36, 34, 40, 8, 'c', true).rect(36, 34, 40, 1, 'C', true).rect(36, 41, 40, 1, 'e', true);
  g.rect(40, 26, 32, 8, 'C', true).rect(40, 26, 32, 1, 'C', true).line(40, 33, 71, 33, 'e', true);
  for (const x of [44, 52, 63]) g.line(x, 27, x + 2, 32, 'e', true);
  ground(g, 42, 11);
  // Her, kneeling: only the top of her sprite shows above the altar's edge.
  const mother = UNIT_SPRITES.chalkMother();
  for (let y = 0; y < 18; y++) for (let x = 0; x < 24; x++) {
    const c = mother.get(x, y);
    if (c) g.set(44 + x, 8 + y, c, true);
  }
  // Chalk dust drifting.
  motes(g, 40, 21, 4, 40, ['C', 'c', 'e']);
  return g;
}

/** The way down: the Limb split open, and far below, the lamps of the Gut. */
export function sceneWayDown(): Grid {
  const g = new Grid(112, 56);
  backdrop(g, ['D', 'A', 'a'], 0, 30);
  for (let i = 0; i < 6; i++) rib(g, 2 + i * 20, 30, 24, 12, 3, 'd');
  // The split: torn flesh on both sides of a deep chasm.
  const r = rng(41);
  for (let y = 22; y < 56; y++) {
    const left = 44 - (y - 22) * 0.25 + Math.sin(y / 3) * 1.5;
    const right = 68 + (y - 22) * 0.25 + Math.cos(y / 4) * 1.5;
    for (let x = 0; x < 112; x++) {
      if (x < left || x > right) g.set(x, y, r() < 0.05 ? 'v' : r() < 0.15 ? 'h' : r() < 0.2 ? 'f' : 'F', true);
      else g.set(x, y, y > 40 ? 'A' : 'D', true);
    }
    g.set(Math.round(left), y, 'V', true).set(Math.round(right), y, 'V', true);
  }
  // Lamps of the Gut, far below.
  for (const [x, y] of [[52, 48], [58, 51], [63, 47], [55, 53], [61, 54]]) {
    glow(g, x, y, 3, ['g', 'G']);
    g.set(x, y, 'Y', true);
  }
  motes(g, 20, 31, 30, 52);
  return g;
}

// ---- Scene kit: people, places and things the story scenes share ----------------------------------

/** A standing person (14×24): hood or hair, a face, a robe or coat; shaded and outlined like the units. */
function figure(o: { robe: string; skin?: string; hood?: string; arms?: 'down' | 'out' | 'held'; small?: boolean; hat?: string }): Grid {
  const g = new Grid(14, 24);
  const top = o.small ? 9 : 2;
  const skin = o.skin ?? 'S';
  // The robe, wider at the hem.
  for (let y = top + 7; y < 23; y++) {
    const half = 2.5 + ((y - top - 7) / (23 - top - 7)) * 2.5;
    for (let x = Math.round(7 - half); x <= Math.round(6 + half); x++) g.set(x, y, o.robe);
  }
  g.ellipse(6.5, top + 3.5, 2.6, 3, skin);
  if (o.hood) g.ellipse(6.5, top + 2.6, 3.2, 2.8, o.hood).rect(4, top + 3, 6, 3, skin);
  if (o.hat) g.rect(3, top, 8, 2, o.hat).rect(1, top + 2, 12, 1, o.hat);
  if (o.arms === 'out') g.line(3, top + 9, 0, top + 12, o.robe).line(10, top + 9, 13, top + 12, o.robe).set(0, top + 12, skin).set(13, top + 12, skin);
  if (o.arms === 'held') g.rect(5, top + 11, 4, 2, skin);
  g.shade();
  g.set(5, top + 3, 'k', true).set(8, top + 3, 'k', true);
  return g.outline();
}

/** Every painted pixel of a sprite in one dark colour: a figure in shadow. */
function silhouette(src: Grid, c = 'm'): Grid {
  const g = new Grid(src.w, src.h);
  for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) if (src.get(x, y)) g.set(x, y, src.get(x, y) === 'k' ? 'k' : c, true);
  return g;
}

/** The Rib Quarter's roofs against the sky: lean-tos of bone and hide, a few windows lit. */
function shanties(g: Grid, base: number, seed: number): void {
  const r = rng(seed);
  for (let x = 0; x < g.w; ) {
    const w = 8 + Math.floor(r() * 10);
    const h = 6 + Math.floor(r() * 8);
    for (let i = 0; i < w; i++) for (let y = base - h + Math.abs(i - w / 2) * 0.5; y < base; y++) g.set(x + i, y, 'm', true);
    if (r() < 0.6) g.rect(x + 2 + Math.floor(r() * (w - 4)), base - h + 4, 2, 2, r() < 0.5 ? 'G' : 'g', true);
    x += w + 1;
  }
}

/** Inside a room of hide and bone: a dark wall, a plank floor, a lamp's light. */
function room(g: Grid, floor: number, lampX: number, seed: number): void {
  const r = rng(seed);
  for (let y = 0; y < floor; y++) for (let x = 0; x < g.w; x++) g.set(x, y, (x + Math.floor(y / 3)) % 13 === 0 ? 'm' : r() < 0.05 ? 'x' : 'l', true);
  for (let y = floor; y < g.h; y++) for (let x = 0; x < g.w; x++) g.set(x, y, y === floor ? 'm' : (x + y * 3) % 17 === 0 ? 'l' : 'L', true);
  glow(g, lampX, floor - 28, 12, ['x', 'Z']);
  g.line(lampX, 0, lampX, floor - 30, 'n', true);
  glow(g, lampX, floor - 28, 4, ['g', 'G', 'Y']);
}

/** The gate's arch and lantern, standing at `x`. */
function gateArch(g: Grid, x: number, ground: number): void {
  g.rect(x, ground - 26, 22, 26, 'm', true).rect(x + 2, ground - 24, 18, 24, 'l', true);
  for (let i = 0; i < 10; i++) g.line(x - 2 + i, ground - 26 - i * 0.8, x + 24 - i, ground - 26 - i * 0.8, i % 3 ? 'm' : 'k', true);
  g.rect(x + 5, ground - 16, 12, 16, 'A', true).line(x + 11, ground - 16, x + 11, ground - 1, 'm', true);
  g.line(x + 11, ground - 34, x + 11, ground - 40, 'i', true);
  glow(g, x + 11, ground - 42, 6, ['g', 'G', 'Y']);
  g.set(x + 11, ground - 42, 'Y', true);
}

/** A lantern on a pole: the Lanterns' sign, or the gate's own. */
function lanternPole(g: Grid, x: number, ground: number, h: number): void {
  g.line(x, ground, x, ground - h, 'i', true).line(x, ground - h, x + 3, ground - h, 'i', true);
  glow(g, x + 3, ground - h + 2, 5, ['g', 'G', 'Y']);
  g.set(x + 3, ground - h + 2, 'Y', true);
}

// ---- Story scenes for every event (112×56) ------------------------------------------------------

/** Your mother's grave in the Rib Quarter: a fresh mound, a bone marker, one candle. */
export function sceneOrigin(): Grid {
  const g = new Grid(112, 56);
  backdrop(g, ['D', 'A', 'a', 'Z'], 0, 40);
  for (let i = 0; i < 5; i++) rib(g, 2 + i * 24, 40, 26, 10, 3, i % 2 ? 'd' : 'b');
  shanties(g, 40, 3);
  ground(g, 39, 17);
  // Older graves, sunk and marked with bone.
  for (const x of [12, 26, 86, 100]) g.line(x, 36, x, 42, 'd', true).line(x - 2, 38, x + 2, 38, 'd', true);
  // Hers: fresh earth, a marker of rib, a name scratched in chalk.
  g.ellipse(56, 45, 16, 4, 'v', true).ellipse(56, 44, 14, 3, 'V', true).ellipse(56, 43, 10, 2, 'h', true);
  g.rect(55, 28, 3, 15, 'B', true).rect(51, 31, 11, 2, 'B', true).line(57, 28, 57, 42, 'b', true);
  g.line(52, 35, 54, 35, 'C', true).line(52, 37, 53, 37, 'C', true);
  // A candle at its foot.
  g.rect(66, 41, 2, 3, 'W', true);
  glow(g, 67, 39, 6, ['z', 'g', 'G']);
  g.set(67, 39, 'Y', true);
  motes(g, 14, 5, 4, 30);
  return g;
}

/** What you were: the tools of the trades a founder might have had, hung on a wall by the cot. */
export function sceneBackground(): Grid {
  const g = new Grid(112, 56);
  room(g, 44, 88, 23);
  // A peg rail.
  g.line(6, 12, 80, 12, 'm', true);
  for (const x of [10, 22, 34, 46, 58, 70]) g.set(x, 13, 'k', true);
  // A splint and bandage, a counting-board, a spade, a Baron's sword, a slate, the watch's rattle.
  g.rect(8, 14, 2, 14, 'B', true).rect(11, 14, 2, 14, 'B', true).line(7, 18, 13, 18, 'C', true).line(7, 24, 13, 24, 'C', true);
  g.rect(18, 14, 9, 11, 'L', true);
  for (let r = 0; r < 4; r++) for (let b = 0; b < 3; b++) g.set(19 + b * 3, 16 + r * 2, b === r % 3 ? 'G' : 'B', true);
  g.line(34, 14, 34, 30, 'l', true).rect(32, 30, 5, 6, 'I', true).line(32, 35, 36, 35, 'i', true);
  g.line(46, 14, 46, 34, 'I', true).line(44, 17, 48, 17, 'L', true).set(46, 35, 'i', true);
  g.rect(55, 14, 8, 6, 'E', true).line(56, 16, 61, 16, 'C', true).line(56, 18, 59, 18, 'C', true);
  g.rect(68, 14, 4, 6, 'L', true).line(70, 20, 70, 26, 'l', true);
  // The cot below, unmade.
  g.rect(10, 38, 50, 6, 'L', true).rect(12, 36, 46, 3, 'R', true).rect(12, 36, 8, 2, 'c', true);
  return g;
}

/** What you kept of hers: her things laid out on the cot, the clerks' tally beside them. */
export function sceneKeepsake(): Grid {
  const g = new Grid(112, 56);
  room(g, 30, 20, 37);
  // The cot's blanket filling the foreground.
  for (let y = 30; y < 56; y++) for (let x = 0; x < 112; x++) g.set(x, y, (x + y) % 9 === 0 ? 'r' : (x * 3 + y) % 23 === 0 ? 'x' : 'R', true);
  // Her tapping knife.
  g.line(14, 42, 30, 38, 'I', true).line(14, 43, 30, 39, 'i', true).rect(30, 37, 6, 3, 'L', true);
  // Her lamp, a thumb of Ichor in it.
  g.ellipse(48, 44, 5, 3, 'g', true).ellipse(48, 43, 3, 1.5, 'G', true).line(48, 38, 48, 41, 'i', true);
  glow(g, 48, 37, 4, ['g', 'G']);
  // Pilgrim beads, chalk-white.
  for (let i = 0; i < 14; i++) g.set(62 + Math.round(Math.cos(i / 2.2) * 6), 42 + Math.round(Math.sin(i / 2.2) * 4), i % 4 ? 'C' : 'c', true);
  // Her account book.
  g.rect(76, 37, 14, 10, 'x', true).rect(77, 38, 12, 8, 'C', true).line(83, 38, 83, 45, 'e', true);
  for (const y of [40, 42, 44]) g.line(78, y, 81, y, 'e', true).line(85, y, 88, y, 'e', true);
  // Prayer-bones in red thread.
  for (const [x, y] of [[96, 40], [99, 43], [95, 45]]) g.ellipse(x, y, 2, 1, 'B', true);
  g.line(94, 41, 100, 44, 'R', true);
  // The clerks' tally slip, weighed against all of it.
  g.rect(40, 50, 18, 5, 'c', true).line(41, 52, 56, 52, 'E', true);
  return g;
}

/** The foundling house: a barred window, a small face counting, and the chalk drawings under it. */
export function sceneFoundling(): Grid {
  const g = new Grid(112, 56);
  backdrop(g, ['D', 'A', 'a'], 0, 12);
  // The Church's white wall.
  for (let y = 8; y < 48; y++) for (let x = 0; x < 112; x++) g.set(x, y, (x * 5 + y * 7) % 31 === 0 ? 'E' : y % 9 === 0 ? 'e' : 'c', true);
  g.rect(0, 8, 112, 2, 'E', true);
  ground(g, 47, 19);
  // The window, lit, with bars and Ness behind them.
  g.rect(40, 14, 26, 18, 'E', true).rect(42, 16, 22, 14, 'z', true);
  glow(g, 53, 23, 10, ['z', 'g', 'G']);
  const ness = figure({ robe: 'c', hood: 'l', small: true });
  for (let y = 0; y < 22; y++) for (let x = 0; x < 14; x++) {
    const c = ness.get(x, y);
    if (c && 6 + y < 30) g.set(46 + x, 6 + y, c, true);
  }
  for (const x of [45, 50, 55, 60]) g.line(x, 16, x, 29, 'n', true);
  g.rect(40, 30, 26, 2, 'e', true);
  // Chalk on the wall below: the Tally, counted, one figure for each.
  for (let i = 0; i < 7; i++) {
    const x = 14 + i * 13;
    g.ellipse(x, 37, 1.5, 1.5, 'E', true).line(x, 39, x, 43, 'E', true).line(x - 2, 40, x + 2, 40, 'E', true).line(x, 43, x - 2, 46, 'E', true).line(x, 43, x + 2, 46, 'E', true);
  }
  return g;
}

/** Tam Coyle at the gate, his tapping hook over his shoulder. */
export function sceneTamAsk(): Grid {
  const g = new Grid(112, 56);
  backdrop(g, ['D', 'A', 'a', 'Z'], 0, 44);
  for (let i = 0; i < 6; i++) rib(g, 4 + i * 20, 44, 26, 10, 3, i % 2 ? 'd' : 'b');
  ground(g, 43, 23);
  gateArch(g, 70, 44);
  g.stamp(UNIT_SPRITES.leech(), 36, 22);
  // The hook over his shoulder, and the Baron's mark on his coat.
  g.line(40, 20, 52, 34, 'i', true).line(52, 34, 54, 32, 'i', true);
  g.set(46, 33, 'G', true);
  motes(g, 16, 13, 6, 40);
  return g;
}

/** Brannoc Reede at the gate: a Lantern coat with the badge cut off, palms up. */
export function sceneDeserter(): Grid {
  const g = new Grid(112, 56);
  backdrop(g, ['D', 'A', 'a', 'Z'], 0, 44);
  for (let i = 0; i < 6; i++) rib(g, 8 + i * 20, 44, 28, -8, 3, i % 2 ? 'd' : 'b');
  ground(g, 43, 41);
  gateArch(g, 14, 44);
  lanternPole(g, 92, 44, 26);
  g.stamp(UNIT_SPRITES.warden(), 56, 20);
  // Where the lamp badge was: torn threads.
  g.set(67, 31, 'g', true).set(68, 32, 'g', true);
  motes(g, 12, 47, 6, 40);
  return g;
}

/** Vell's Lanterns at Rib Hollow before you: lamps on poles, gold cloth, their hirelings in line. */
export function sceneLanternsFirst(): Grid {
  const g = new Grid(112, 56);
  backdrop(g, ['D', 'A', 'a', 'Z'], 0, 42);
  for (let i = 0; i < 6; i++) rib(g, 2 + i * 20, 42, 30, 12, 3, i % 2 ? 'd' : 'b');
  ground(g, 41, 53);
  for (const x of [8, 40, 74, 104]) lanternPole(g, x, 42, 24);
  // Their banner: gold, a lamp sewn on.
  g.line(22, 42, 22, 12, 'l', true).rect(23, 12, 12, 14, 'g', true).rect(24, 13, 10, 12, 'G', true).ellipse(29, 19, 2, 3, 'Y', true);
  for (const x of [44, 60, 76]) g.stamp(UNIT_SPRITES.hireling(), x, 18);
  motes(g, 20, 59, 4, 38);
  return g;
}

/** The leak: a letter with a red seal on a table, and someone in the doorway, in shadow. */
export function sceneLeak(): Grid {
  const g = new Grid(112, 56);
  room(g, 42, 30, 61);
  // The doorway, black, and the figure in it.
  g.rect(74, 8, 22, 34, 'D', true).rect(73, 7, 24, 1, 'm', true);
  g.stamp(silhouette(UNIT_SPRITES.hireling(), 'a'), 74, 18);
  // A table, a candle, the letter.
  g.rect(16, 36, 40, 3, 'L', true).line(18, 39, 18, 48, 'l', true).line(53, 39, 53, 48, 'l', true);
  g.rect(28, 32, 14, 4, 'C', true).line(29, 34, 39, 34, 'e', true).ellipse(40, 34, 1.5, 1.5, 'R', true);
  g.rect(20, 32, 2, 4, 'W', true);
  glow(g, 21, 30, 5, ['g', 'G']);
  g.set(21, 30, 'Y', true);
  return g;
}

/** Brannoc, palms up, and the inquisitor waiting behind him. */
export function sceneBrannocFate(): Grid {
  const g = new Grid(112, 56);
  backdrop(g, ['D', 'A', 'a', 'Z'], 0, 44);
  for (let i = 0; i < 6; i++) rib(g, 4 + i * 20, 44, 24, 10, 3, i % 2 ? 'd' : 'b');
  ground(g, 43, 67);
  lanternPole(g, 30, 44, 28);
  g.stamp(UNIT_SPRITES.warden(), 42, 20);
  g.stamp(silhouette(UNIT_SPRITES.inquisitor(), 'a'), 80, 20, true);
  g.set(88, 26, 'C', true).set(89, 26, 'C', true);
  motes(g, 10, 71, 6, 40);
  return g;
}

/** Penn's own copy: a locked drawer pulled open, a smaller ledger, a key, his lamp. */
export function scenePennLedger(): Grid {
  const g = new Grid(112, 56);
  room(g, 30, 80, 83);
  // His desk, close.
  for (let y = 30; y < 56; y++) for (let x = 0; x < 112; x++) g.set(x, y, Math.sin(y * 0.9 + x * 0.05) > 0.6 ? 'L' : 'l', true);
  // The drawer, pulled out, and what was in it.
  g.rect(20, 40, 46, 14, 'm', true).rect(22, 41, 42, 12, 'A', true).rect(40, 38, 6, 2, 'I', true);
  g.rect(28, 42, 24, 9, 'x', true).rect(29, 43, 22, 7, 'C', true).line(40, 43, 40, 49, 'e', true);
  for (const y of [44, 46, 48]) g.line(30, y, 38, y, 'E', true).line(42, y, 49, y, 'E', true);
  // The figure that was true, ringed.
  g.ellipse(45, 46, 4, 2, 'R', true).ellipse(45, 46, 3, 1, 'C', true).line(43, 46, 47, 46, 'E', true);
  // The key.
  g.ellipse(74, 46, 2, 2, 'G', true).ellipse(74, 46, 1, 1, 'l', true).line(76, 46, 84, 46, 'G', true).line(82, 47, 82, 48, 'G', true);
  // The Church's ledger, shut, beside it.
  g.rect(78, 32, 22, 7, 'r', true).rect(79, 33, 20, 5, 'x', true).line(79, 35, 98, 35, 'G', true);
  return g;
}

/** The Tithe: the Church's book open on the gate-post, the collector's cart, the foundling-house window. */
export function sceneTithe(): Grid {
  const g = new Grid(112, 56);
  backdrop(g, ['D', 'A', 'a'], 0, 44);
  // The Tithe-house wall behind, white, the foundling window lit.
  g.rect(60, 10, 52, 34, 'c', true).rect(60, 10, 52, 2, 'E', true);
  g.rect(86, 18, 10, 9, 'z', true).ellipse(91, 23, 2, 2.5, 'S', true);
  for (const x of [88, 91, 94]) g.line(x, 18, x, 26, 'n', true);
  ground(g, 43, 73);
  // The gate-post and the book.
  g.rect(18, 26, 4, 18, 'l', true).rect(12, 22, 16, 5, 'x', true).rect(13, 22, 7, 4, 'C', true).rect(21, 22, 7, 4, 'C', true);
  g.line(14, 24, 18, 24, 'e', true).line(22, 24, 26, 24, 'e', true);
  // The collector's cart: barrels and a chain.
  g.rect(34, 32, 22, 8, 'L', true).ellipse(38, 41, 3, 3, 'm', true).ellipse(52, 41, 3, 3, 'm', true);
  for (const x of [36, 43, 50]) g.rect(x, 25, 5, 7, 'l', true).line(x, 27, x + 4, 27, 'i', true);
  g.line(56, 34, 62, 40, 'i', true).line(57, 34, 63, 40, 'n', true);
  g.stamp(UNIT_SPRITES.churchPike(), 62, 20);
  motes(g, 12, 79, 4, 40);
  return g;
}

// ---- Small scenes at the gate between contracts (112×56) -----------------------------------------

/** A man waiting by the Tally's door with his hat in his hands. */
export function sceneGateDebtor(): Grid {
  const g = new Grid(112, 56);
  backdrop(g, ['D', 'A', 'a', 'Z'], 0, 44);
  shanties(g, 44, 89);
  ground(g, 43, 97);
  g.rect(40, 18, 34, 26, 'F', true).rect(41, 19, 32, 25, 'h', true).rect(46, 28, 8, 16, 'O', true).rect(62, 26, 6, 5, 'G', true);
  for (let i = 0; i < 7; i++) g.line(37 + i, 18 - i, 77 - i, 18 - i, i % 3 ? 'v' : 'x', true);
  g.stamp(figure({ robe: 'E', hood: 'l', arms: 'held' }), 78, 20);
  g.rect(82, 30, 6, 2, 'm', true);
  return g;
}

/** A fight in the Rib Quarter: two men locked together in a tavern's spilled light, a stool overturned. */
export function sceneGateBrawl(): Grid {
  const g = new Grid(112, 56);
  backdrop(g, ['D', 'A', 'a'], 0, 44);
  shanties(g, 44, 101);
  ground(g, 43, 103);
  g.rect(70, 14, 30, 30, 'm', true).rect(76, 24, 12, 20, 'z', true);
  glow(g, 82, 40, 18, ['z', 'g']);
  g.stamp(figure({ robe: 'R', arms: 'out' }), 44, 20).stamp(figure({ robe: 'L', hood: 'm', arms: 'out' }), 54, 20, true);
  g.line(30, 42, 36, 38, 'L', true).line(34, 43, 38, 40, 'L', true).rect(32, 36, 6, 2, 'L', true);
  return g;
}

/** A Church audit: a clerk in white with the book, and a guard at the door. */
export function sceneGateAudit(): Grid {
  const g = new Grid(112, 56);
  room(g, 44, 56, 107);
  g.rect(10, 10, 16, 34, 'D', true);
  g.stamp(figure({ robe: 'C', hood: 'c', arms: 'held' }), 46, 20);
  g.rect(48, 30, 10, 4, 'x', true).rect(49, 30, 8, 3, 'C', true);
  g.stamp(UNIT_SPRITES.churchPike(), 6, 20);
  g.rect(70, 34, 30, 3, 'L', true).rect(74, 30, 6, 4, 'G', true).rect(84, 31, 8, 3, 'c', true);
  return g;
}

/** A widow at the door with a bundle: her husband's things, for sale. */
export function sceneGateWidow(): Grid {
  const g = new Grid(112, 56);
  backdrop(g, ['D', 'A', 'a', 'Z'], 0, 44);
  shanties(g, 44, 109);
  ground(g, 43, 113);
  g.stamp(figure({ robe: 'n', hood: 'k', arms: 'held' }), 48, 20);
  g.rect(52, 30, 7, 6, 'L', true).line(52, 30, 58, 35, 'l', true);
  g.rect(70, 36, 24, 3, 'L', true);
  g.line(72, 35, 78, 33, 'I', true).ellipse(84, 35, 2, 1, 'G', true).rect(88, 33, 4, 3, 'B', true);
  lanternPole(g, 20, 44, 24);
  return g;
}

/** Pilgrims at the cistern, singing over water gone chalk-white. */
export function sceneGateCistern(): Grid {
  const g = new Grid(112, 56);
  backdrop(g, ['D', 'A', 'a'], 0, 44);
  glow(g, 56, 40, 24, ['A', 'a', 'Z']);
  ground(g, 43, 127);
  g.ellipse(56, 44, 20, 5, 'E', true).ellipse(56, 43, 17, 3.5, 'C', true).ellipse(56, 43, 10, 2, 'c', true);
  for (const [x, flip] of [[22, false], [76, true]] as const) g.stamp(UNIT_SPRITES.chanter(), x, 18, flip);
  motes(g, 30, 131, 6, 40, ['C', 'c', 'e']);
  return g;
}

/** A physician's apprentice at the gate, bag open: bandages, bottles, a bone saw. */
export function sceneGateApprentice(): Grid {
  const g = new Grid(112, 56);
  room(g, 44, 24, 137);
  g.stamp(figure({ robe: 'L', hood: 'l', arms: 'held', small: true }), 40, 20);
  g.rect(60, 36, 24, 8, 'L', true).rect(61, 34, 22, 3, 'l', true);
  g.rect(63, 30, 3, 6, 'N', true).rect(68, 29, 3, 7, 'G', true).rect(73, 31, 3, 5, 'U', true);
  g.rect(77, 32, 6, 2, 'C', true).line(86, 40, 96, 36, 'I', true).line(86, 41, 96, 37, 'i', true);
  return g;
}

/** The collector's runner: a boy with a slate, running, the Tithe-house behind. */
export function sceneGateRunner(): Grid {
  const g = new Grid(112, 56);
  backdrop(g, ['D', 'A', 'a'], 0, 44);
  g.rect(64, 12, 48, 32, 'c', true).rect(64, 12, 48, 2, 'E', true).rect(80, 28, 10, 16, 'O', true);
  ground(g, 43, 139);
  const boy = figure({ robe: 'R', small: true });
  g.stamp(boy, 34, 22);
  g.line(36, 43, 32, 45, 'R', true).line(44, 43, 48, 44, 'R', true);
  g.rect(46, 30, 6, 5, 'E', true).line(47, 32, 50, 32, 'C', true);
  for (const y of [32, 36, 40]) g.line(20, y, 28, y, 'e', true);
  return g;
}

/** A loud night: the Sleeper's heart beating under the ground, the cups shaking on the table. */
export function sceneGateLoudNight(): Grid {
  const g = new Grid(112, 56);
  backdrop(g, ['D', 'A', 'a'], 0, 36);
  for (let i = 0; i < 6; i++) rib(g, 2 + i * 20, 36, 26, 12, 3, i % 2 ? 'd' : 'b');
  for (let y = 36; y < 56; y++) for (let x = 0; x < 112; x++) g.set(x, y, 'F', true);
  // The heartbeat, a red glow under the floor, in rings.
  glow(g, 56, 56, 30, ['x', 'r', 'v', 'V']);
  for (const r of [18, 24]) for (let a = 0; a < 60; a++) g.set(56 + Math.cos((a / 60) * Math.PI) * r * 1.6, 56 - Math.sin((a / 60) * Math.PI) * r * 0.5, 'V', true);
  // A table with cups, rattling.
  g.rect(36, 34, 40, 3, 'L', true).line(40, 37, 40, 46, 'l', true).line(72, 37, 72, 46, 'l', true);
  for (const x of [44, 54, 64]) g.rect(x, 30, 4, 4, 'B', true).set(x - 1, 29, 'e', true).set(x + 4, 31, 'e', true);
  return g;
}

export const SCENES: Record<string, () => Grid> = {
  arrival: sceneArrival,
  skim: sceneSkim,
  motherFate: sceneMother,
  actEnd: sceneWayDown,
  origin: sceneOrigin,
  background: sceneBackground,
  keepsake: sceneKeepsake,
  foundling: sceneFoundling,
  tamAsk: sceneTamAsk,
  deserter: sceneDeserter,
  lanternsFirst: sceneLanternsFirst,
  leak: sceneLeak,
  brannocFate: sceneBrannocFate,
  pennLedger: scenePennLedger,
  tithe: sceneTithe,
};

/** The small scenes at the gate between contracts, by gate event. */
export const GATE_SCENES: Record<string, () => Grid> = {
  debtor: sceneGateDebtor,
  brawl: sceneGateBrawl,
  audit: sceneGateAudit,
  widow: sceneGateWidow,
  cistern: sceneGateCistern,
  apprentice: sceneGateApprentice,
  runner: sceneGateRunner,
  loudNight: sceneGateLoudNight,
};

// ---- Title (192×96) --------------------------------------------------------

/** The title scene: the Sleeper's ribcage against the night, the Wound glowing gold, Lantern Gate at its mouth. */
export function sceneTitle(): Grid {
  const g = new Grid(192, 96);
  backdrop(g, ['D', 'D', 'A', 'a', 'Z'], 0, 82);
  glow(g, 96, 84, 46, ['Z', 'z', 'g', 'G']);
  // The spine overhead.
  for (let x = 0; x < 192; x++) {
    const y = 30 - Math.sin((x / 192) * Math.PI) * 14;
    for (let w = 0; w < 4; w++) g.set(x, y + w, w === 0 ? 'b' : 'd', true);
  }
  // Ribs, larger toward the middle.
  for (let i = 0; i < 9; i++) {
    const x = 6 + i * 22;
    const h = 46 + Math.sin((i / 8) * Math.PI) * 18;
    rib(g, x, 84, h, 14 - i * 2, 5, i % 2 ? 'B' : 'b');
  }
  ground(g, 82, 13);
  // The Wound: a gold seam in the ground.
  g.ellipse(96, 88, 30, 3, 'z', true).ellipse(96, 88, 20, 2, 'g', true).ellipse(96, 88, 10, 1, 'G', true);
  for (const x of [80, 88, 104, 111]) g.line(x, 84, x, 90 + (x % 3), 'G', true);
  // Lantern Gate.
  g.rect(88, 64, 16, 20, 'm', true).rect(89, 65, 14, 18, 'l', true);
  for (let i = 0; i < 10; i++) g.line(86 + i, 64 - i * 0.8, 106 - i, 64 - i * 0.8, i % 3 ? 'm' : 'k', true);
  g.rect(93, 72, 6, 12, 'A', true);
  g.rect(91, 68, 2, 2, 'G', true);
  g.line(96, 57, 96, 50, 'i', true);
  glow(g, 96, 48, 7, ['g', 'G', 'Y']);
  g.set(96, 48, 'Y', true);
  motes(g, 70, 17, 34, 82);
  return g;
}

/** What the gate shows of the story so far (gate.ts works it out from the company). */
export interface GateLook {
  /** The act's chapter, 1 to 5. */
  chapter: number;
  /** A lamp on the Tally's eaves for each member. */
  lamps: number;
  /** Vell's Lanterns have been at the gate: their banner by the notice board. */
  lanterns?: boolean;
  /** The Tithe is due: the bell rings and the collector's cart waits. */
  titheDue?: boolean;
  /** Someone was given to the Church: a black cloth on the Tally's door. */
  blood?: boolean;
}

/** A key for a look, for caching its picture. */
export const gateLookKey = (l: GateLook): string => `gate-hub-${l.chapter}-${l.lamps}-${l.lanterns ? 1 : 0}${l.titheDue ? 1 : 0}${l.blood ? 1 : 0}`;

/**
 * Lantern Gate as a place, for the hub: left to right, the Church's notice board, the Tally's house, the Gate
 * itself with the road down, the Tithe-house with its bell, and the Ledger on its lectern. The hub lays its
 * buttons over these (gate.ts, HUB_SPOTS). With a look, it changes as the story goes on: chalk in the
 * streets in the Chalk Mother's chapter, the bell and the collector at the Tithe, the Wound glowing red at
 * the end, a lamp lit on the Tally's house for each member.
 */
export function sceneGateHub(look: GateLook = { chapter: 1, lamps: 0 }): Grid {
  const g = new Grid(240, 80);
  backdrop(g, ['D', 'A', 'a', 'Z'], 0, 64);
  glow(g, 120, 66, 40, ['Z', 'z', 'g']);
  // The spine and ribs, far overhead.
  for (let x = 0; x < 240; x++) {
    const y = 16 - Math.sin((x / 240) * Math.PI) * 9;
    for (let w = 0; w < 3; w++) g.set(x, y + w, w === 0 ? 'b' : 'd', true);
  }
  for (let i = 0; i < 11; i++) rib(g, 4 + i * 23, 64, 34 + Math.sin((i / 10) * Math.PI) * 10, 10 - i * 2, 4, i % 2 ? 'd' : 'b');
  ground(g, 64, 29);

  // The notice board: two posts, a roof, papers nailed on.
  g.rect(18, 40, 2, 24, 'l', true).rect(42, 40, 2, 24, 'l', true);
  g.rect(16, 36, 30, 3, 'm', true).line(15, 36, 47, 36, 'k', true);
  g.rect(20, 40, 22, 16, 'L', true).rect(21, 41, 20, 14, 'l', true);
  for (const [x, y, w, h] of [[22, 42, 6, 5], [30, 42, 9, 4], [23, 49, 7, 5], [32, 48, 7, 6]]) g.rect(x, y, w, h, 'c', true).set(x + 1, y + 1, 'e', true).set(x + w - 2, y + 1, 'R', true);

  // The Tally's house: a lean-to of bone and hide, a lit window, smoke.
  g.rect(58, 44, 30, 20, 'F', true).rect(59, 45, 28, 19, 'h', true);
  for (let i = 0; i < 9; i++) g.line(55 + i, 44 - i, 91 - i, 44 - i, i % 3 ? 'v' : 'x', true);
  g.rect(64, 52, 7, 12, 'O', true).rect(77, 50, 6, 5, 'G', true).set(79, 52, 'Y', true);
  g.line(84, 34, 84, 28, 'E', true).set(85, 26, 'e', true).set(83, 23, 'E', true);

  // Lantern Gate: the arch, the doors, the lantern on its pole.
  g.rect(108, 34, 24, 30, 'm', true).rect(110, 36, 20, 28, 'l', true);
  for (let i = 0; i < 12; i++) g.line(105 + i, 34 - i * 0.8, 135 - i, 34 - i * 0.8, i % 3 ? 'm' : 'k', true);
  g.rect(114, 44, 12, 20, 'A', true).line(120, 44, 120, 63, 'm', true);
  g.line(120, 25, 120, 16, 'i', true);
  glow(g, 120, 14, 6, ['g', 'G', 'Y']);
  g.set(120, 14, 'Y', true);
  // The road down, past the gate: a gold seam.
  g.ellipse(120, 70, 22, 2, 'z', true).ellipse(120, 70, 12, 1, 'g', true);

  // The Tithe-house: white walls, a bell in its tower.
  g.rect(152, 40, 34, 24, 'B', true).rect(153, 41, 32, 23, 'c', true);
  for (let i = 0; i < 10; i++) g.line(149 + i, 40 - i * 0.7, 189 - i, 40 - i * 0.7, i % 3 ? 'e' : 'E', true);
  g.rect(162, 22, 12, 12, 'c', true).rect(163, 23, 10, 10, 'E', true);
  g.ellipse(168, 28, 3, 3, 'I', true).set(168, 31, 'n', true);
  for (let i = 0; i < 4; i++) g.line(160 + i, 22 - i, 176 - i, 22 - i, 'e', true);
  g.rect(164, 50, 8, 14, 'O', true).rect(156, 46, 4, 6, 'u', true).rect(178, 46, 4, 6, 'u', true);

  // The Ledger on its lectern, under a lamp.
  g.line(212, 46, 212, 64, 'l', true).line(206, 64, 218, 64, 'l', true);
  g.rect(203, 42, 18, 5, 'L', true);
  g.rect(204, 38, 8, 5, 'C', true).rect(213, 38, 8, 5, 'C', true).line(212, 38, 212, 43, 'r', true);
  for (const y of [39, 41]) g.line(205, y, 210, y, 'e', true).line(214, y, 219, y, 'e', true);
  g.line(224, 30, 224, 64, 'i', true);
  glow(g, 224, 28, 4, ['g', 'G']);

  // ---- The story so far ----
  // A lamp on the Tally's eaves for every member: fewer as they fall, more as they sign.
  for (let i = 0; i < Math.min(look.lamps, 8); i++) {
    const x = 59 + i * 4;
    g.set(x, 44, 'n', true).set(x, 45, 'G', true).set(x, 46, 'g', true);
  }
  // Someone given in blood: a black cloth over the Tally's door.
  if (look.blood) g.rect(63, 51, 9, 3, 'k', true).line(64, 54, 64, 58, 'k', true).line(70, 54, 70, 57, 'k', true);
  // Vell's Lanterns have been here: their gold banner on a pole by the board, a lamp sewn on.
  if (look.lanterns) {
    g.line(50, 64, 50, 30, 'l', true).rect(51, 30, 6, 9, 'g', true).rect(52, 31, 4, 7, 'G', true).set(53, 34, 'Y', true).set(54, 34, 'Y', true);
  }
  // The Chalk Mother's chapter: chalk in the streets and up the walls.
  if (look.chapter === 3) {
    const r = rng(43);
    for (let i = 0; i < 140; i++) g.set(Math.floor(r() * 240), 64 + Math.floor(r() * 16), r() < 0.5 ? 'C' : 'c', true);
    for (const x of [24, 66, 112, 158, 206]) for (let y = 0; y < 8; y++) g.set(x + (y % 2), 63 - y * 2, 'c', true);
  }
  // The Tithe: the bell swinging, its ringing in the air, the collector's cart at the door.
  if (look.titheDue || look.chapter === 4) {
    g.ellipse(166, 28, 3, 3, 'G', true).set(166, 31, 'g', true);
    for (const [x, y] of [[158, 24], [156, 28], [158, 32], [178, 24], [180, 28], [178, 32]]) g.set(x, y, 'Y', true);
    if (look.titheDue) {
      g.rect(188, 54, 14, 6, 'L', true).ellipse(191, 61, 2, 2, 'm', true).ellipse(199, 61, 2, 2, 'm', true);
      for (const x of [189, 194]) g.rect(x, 49, 4, 5, 'l', true).line(x, 51, x + 3, 51, 'i', true);
    }
  }
  // The way down: the Sleeper stirring, the road's seam gone red, the ground cracked.
  if (look.chapter >= 5) {
    g.ellipse(120, 70, 44, 5, 'x', true).ellipse(120, 70, 32, 3, 'r', true).ellipse(120, 70, 22, 2, 'v', true).ellipse(120, 70, 12, 1, 'V', true);
    for (let x = 80; x < 160; x += 2) if ((x * 13) % 7 < 3) g.set(x, 65 - ((x * 5) % 3), 'v', true);
    for (const [x0, x1] of [[60, 96], [140, 180], [20, 44], [196, 232]]) {
      let y = 66;
      for (let x = x0; x < x1; x++) {
        y = Math.max(65, Math.min(78, y + ((x * 7) % 5) - 2));
        g.set(x, y, 'V', true);
      }
    }
  }

  motes(g, 50, 31, 20, 64, look.chapter === 3 ? ['C', 'c'] : look.chapter >= 5 ? ['V', 'G'] : ['G', 'g']);
  return g;
}

// ---- Ness's chalk wall (gate.ts) -----------------------------------------------------------------

/**
 * How a nine-year-old draws someone in chalk: the outline of their sprite, with gaps where the chalk
 * skipped (24×24). `seed` keeps each drawing the same every time. Without a kind, the founder: a plain
 * figure in a robe.
 */
export function chalkDrawing(kind: string | null, seed: number): Grid {
  const src = kind && UNIT_SPRITES[kind] ? UNIT_SPRITES[kind]() : (() => { const s = new Grid(24, 24); s.stamp(figure({ robe: 'R', hood: 'l' }), 5, 0); return s; })();
  const g = new Grid(24, 24);
  const r = rng(seed * 31 + 7);
  for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) if (src.get(x, y) === 'k' && r() > 0.12) g.set(x, y, r() < 0.8 ? 'C' : 'c', true);
  return g;
}

// ---- The signing (signing.ts) -------------------------------------------------

/**
 * The Ledger open on Penn's desk under an Ichor lamp, seen from above (200×112): two ruled pages, the
 * left headed in the Church's print with a column of debtors' tally marks, the right blank for the new
 * debt. signing.ts writes the words over it.
 */
export function sceneLedgerOpen(): Grid {
  const g = new Grid(200, 112);
  const r = rng(29);
  // The desk: dark wood, grain running across.
  for (let y = 0; y < 112; y++)
    for (let x = 0; x < 200; x++) {
      const grain = Math.sin(y * 0.9 + Math.sin(x * 0.05 + y * 0.3) * 2);
      g.set(x, y, grain > 0.75 ? 'L' : grain > -0.2 ? 'l' : 'm', true);
    }
  // The lamp's light pooled on the desk, warmest at the top left.
  glow(g, 24, 10, 60, ['z', 'Z']);
  // The book's shadow, then its leather boards showing round the pages.
  g.rect(21, 13, 163, 90, 'j', true);
  g.rect(18, 10, 164, 90, 'x', true).rect(19, 11, 162, 88, 'r', true);
  // The two pages, bowed toward the spine.
  for (const [x0, x1] of [[24, 98], [102, 176]] as const)
    for (let x = x0; x <= x1; x++) {
      const toSpine = x0 === 24 ? (x - x0) / (x1 - x0) : 1 - (x - x0) / (x1 - x0);
      const lift = Math.round(Math.sin(toSpine * Math.PI * 0.5) * 2);
      for (let y = 14 - lift; y <= 95 + Math.round(lift / 2); y++) {
        const shade = toSpine > 0.95 ? 'b' : (x + y) % 2 && toSpine > 0.88 ? 'b' : 'B';
        g.set(x, y, shade, true);
      }
    }
  // The spine's gutter.
  g.rect(99, 12, 3, 85, 'd', true).line(100, 12, 100, 96, 's', true);
  // Ruled lines on both pages.
  for (let y = 26; y <= 90; y += 8) {
    g.line(28, y, 95, y, 'c', true);
    g.line(105, y, 172, y, 'c', true);
  }
  // Left page: the Church's printed head and a column of earlier debtors, each with its tally scratches.
  for (let y = 33; y <= 89; y += 8) {
    const len = 18 + Math.floor(r() * 22);
    for (let x = 30; x < 30 + len; x++) if (r() < 0.7) g.set(x, y - 2, 'e', true);
    const marks = 1 + Math.floor(r() * 5);
    for (let m = 0; m < marks; m++) g.line(76 + m * 3, y - 4, 77 + m * 3, y - 1, 'E', true);
    if (marks === 5) g.line(75, y - 2, 89, y - 3, 'E', true);
  }
  // Foxing: a few spots of age.
  for (let i = 0; i < 26; i++) g.set(26 + Math.floor(r() * 148), 16 + Math.floor(r() * 78), 'c', true);
  // The ink pot and the lamp's base, cut off at the edges.
  g.ellipse(188, 92, 8, 6, 'k', true).ellipse(188, 91, 6, 4, 'n', true).ellipse(188, 90, 3, 2, 'o', true);
  g.ellipse(8, 6, 10, 8, 'g', true).ellipse(8, 5, 7, 5, 'G', true).ellipse(7, 4, 3, 2, 'Y', true);
  return g;
}

/** Penn's quill, nib at the bottom left (16×24). */
export function quillSprite(): Grid {
  const g = new Grid(16, 24);
  g.line(1, 23, 14, 1, 'd', true);
  for (let i = 0; i < 15; i++) {
    const x = 5 + i * 0.62;
    const y = 15 - i * 0.95;
    g.line(x, y, x - 3 + i * 0.1, y - 2, i % 3 ? 'W' : 'B', true);
    g.line(x + 1, y + 1, x + 4, y + 1 - i * 0.05, i % 2 ? 'B' : 'W', true);
  }
  g.line(1, 23, 3, 20, 'k', true).set(1, 23, 'o', true);
  return g;
}

/** A thumb pressed in red wax (20×16). */
export function thumbSprite(): Grid {
  const g = new Grid(20, 16);
  g.ellipse(10, 8, 9, 7, 'x', true).ellipse(10, 8, 8, 6, 'r', true);
  // The whorl: rings, outside in.
  for (let k = 3; k >= 0; k--) g.ellipse(10 - k * 0.2, 8, 1 + k * 1.8, 0.8 + k * 1.3, k % 2 ? 'R' : 'r', true);
  g.set(10, 8, 'R', true).set(4, 5, 'W', true).set(5, 4, 'R', true);
  return g;
}
