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

export const SCENES: Record<string, () => Grid> = { arrival: sceneArrival, skim: sceneSkim, motherFate: sceneMother, actEnd: sceneWayDown };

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

/**
 * Lantern Gate as a place, for the hub: left to right, the Church's notice board, the Tally's house, the Gate
 * itself with the road down, the Tithe-house with its bell, and the Ledger on its lectern. The hub lays its
 * buttons over these (gate.ts, HUB_SPOTS).
 */
export function sceneGateHub(): Grid {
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

  motes(g, 50, 31, 20, 64);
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
