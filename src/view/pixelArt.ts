// Pixel art, painted in code. Each sprite is built from simple shapes on a small grid, then given
// the same light (from the top left), dark outline and limited palette, so every sprite matches.
// Pure TypeScript: no Phaser, so sprites can be previewed or tested outside the game.

/** The palette. Keys are single letters so sprites stay readable; one hex colour each. */
export const PALETTE: Record<string, string> = {
  k: '#140b09', // outline
  // bone
  W: '#f4ead8', B: '#d9cbb4', b: '#a8977d', d: '#6e5d4a',
  // rust cloth
  R: '#9a3a2e', r: '#6b2620', x: '#3d1612',
  // leather
  L: '#6b4c36', l: '#4a3326', m: '#2e1f17',
  // ichor gold
  G: '#f0b72f', g: '#b07d18', Y: '#ffe08a',
  // husk flesh
  P: '#a88a9a', p: '#7a5e72', q: '#4a3346', Q: '#1c1019',
  // chalk
  C: '#f1ebdf', c: '#c9c0b0', e: '#948a7a', E: '#5f574c',
  // floor flesh
  F: '#3e2824', f: '#33211d', h: '#4a312b', j: '#231512', v: '#5c2a22', V: '#7a3527',
  // pit
  o: '#050303', O: '#1d100c',
};

/** Light and shadow versions of each colour that gets shaded. */
const RAMP: Record<string, [string, string]> = {
  B: ['b', 'W'],
  b: ['d', 'B'],
  R: ['r', 'R'],
  r: ['x', 'R'],
  L: ['l', 'L'],
  l: ['m', 'L'],
  P: ['p', 'P'],
  p: ['q', 'P'],
  C: ['c', 'C'],
  c: ['e', 'C'],
};

export class Grid {
  readonly px: string[];
  /** Pixels painted with `fixed` keep their colour through shading. */
  private fixed: boolean[];
  constructor(
    readonly w: number,
    readonly h: number,
  ) {
    this.px = Array(w * h).fill('');
    this.fixed = Array(w * h).fill(false);
  }
  get(x: number, y: number): string {
    return x < 0 || y < 0 || x >= this.w || y >= this.h ? '' : this.px[y * this.w + x];
  }
  set(x: number, y: number, c: string, fixed = false): this {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return this;
    this.px[y * this.w + x] = c;
    this.fixed[y * this.w + x] = fixed;
    return this;
  }
  rect(x: number, y: number, w: number, h: number, c: string, fixed = false): this {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c, fixed);
    return this;
  }
  ellipse(cx: number, cy: number, rx: number, ry: number, c: string, fixed = false): this {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const dx = (x - cx) / (rx + 0.35);
        const dy = (y - cy) / (ry + 0.35);
        if (dx * dx + dy * dy <= 1) this.set(x, y, c, fixed);
      }
    return this;
  }
  line(x0: number, y0: number, x1: number, y1: number, c: string, fixed = false): this {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) this.set(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, c, fixed);
    return this;
  }
  /** Rim light: edges facing up or left get the light colour; edges facing down or right the shadow. */
  shade(): this {
    const out = [...this.px];
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        const c = this.get(x, y);
        const ramp = RAMP[c];
        if (!ramp || this.fixed[y * this.w + x]) continue;
        const differs = (dx: number, dy: number) => this.get(x + dx, y + dy) !== c;
        if (differs(0, 1) || differs(1, 0)) out[y * this.w + x] = ramp[0];
        else if (differs(0, -1) || differs(-1, 0)) out[y * this.w + x] = ramp[1];
      }
    this.px.splice(0, this.px.length, ...out);
    return this;
  }
  /** A one-pixel dark outline around everything painted. */
  outline(): this {
    const add: number[] = [];
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++)
        if (!this.get(x, y) && [this.get(x + 1, y), this.get(x - 1, y), this.get(x, y + 1), this.get(x, y - 1)].some((c) => c && c !== 'k')) add.push(y * this.w + x);
    for (const i of add) this.px[i] = 'k';
    return this;
  }
}

/** Seeded random, so procedural tiles look the same every time. */
function rng(seed: number) {
  let s = seed % 2147483647 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

// ---- Units (24×24) ---------------------------------------------------------

function warden(): Grid {
  const g = new Grid(24, 24);
  // Boots and legs.
  g.rect(9, 18, 2, 4, 'L').rect(13, 18, 2, 4, 'L');
  // Rust tabard over the body, belt.
  g.rect(8, 10, 8, 9, 'R');
  g.line(8, 15, 15, 15, 'l', true);
  // Bone pauldrons and helm.
  g.ellipse(7.5, 10.5, 2.5, 2, 'B').ellipse(16.5, 10.5, 2.5, 2, 'B');
  g.ellipse(12, 5.5, 3.8, 4, 'B');
  // A great club of bone in the right hand.
  g.line(18, 10, 20, 19, 'b').line(19, 10, 21, 19, 'b');
  g.ellipse(18.8, 8.6, 1.8, 1.8, 'B');
  // A tall shield of ribs on the left arm.
  g.ellipse(5.5, 14.5, 4, 6.5, 'B');
  g.shade();
  // Details drawn after shading keep their colour.
  g.line(9, 6, 14, 6, 'x', true);
  g.set(10, 6, 'G', true).set(13, 6, 'G', true);
  for (const y of [11, 14, 17]) g.line(3, y, 8, y, 'd', true);
  g.line(5, 9, 5, 20, 'b', true);
  g.set(5, 14, 'G', true);
  g.line(12, 11, 12, 17, 'x', true);
  return g.outline();
}

function husk(): Grid {
  const g = new Grid(24, 24);
  // Legs, one dragging.
  g.line(10, 17, 9, 22, 'p').line(11, 17, 10, 22, 'p');
  g.line(14, 17, 15, 22, 'p');
  // A hunched body leaning forward.
  g.ellipse(12, 13.5, 5, 4.8, 'P');
  // Long arms reaching down.
  g.line(7, 11, 5, 18, 'p').line(8, 11, 6, 18, 'p');
  g.line(16, 11, 19, 17, 'p').line(17, 11, 20, 17, 'p');
  // A skull of a head, thrust forward.
  g.ellipse(13, 7.5, 3.6, 3.4, 'c');
  g.rect(11, 10, 4, 2, 'c');
  // Rags.
  g.rect(9, 16, 7, 2, 'l');
  g.shade();
  g.set(11, 7, 'Q', true).set(12, 7, 'Q', true).set(14, 7, 'Q', true).set(15, 7, 'Q', true);
  g.set(11, 8, 'Q', true).set(14, 8, 'Q', true);
  g.line(12, 11, 14, 11, 'Q', true);
  for (const y of [12, 14]) g.line(10, y, 14, y, 'q', true);
  g.set(5, 18, 'q', true).set(19, 17, 'q', true).set(20, 18, 'q', true);
  return g.outline();
}

function chalkMother(): Grid {
  const g = new Grid(24, 24);
  // A wide chalk robe, spreading to the ground.
  for (let y = 9; y <= 22; y++) {
    const half = 3 + (y - 9) * 0.6;
    g.rect(Math.round(12 - half), y, Math.round(half * 2), 1, 'C');
  }
  // The hood.
  g.ellipse(12, 8, 4.6, 5, 'C');
  // Hands clasped at the chest.
  g.ellipse(12, 15, 2, 1.4, 'c');
  g.shade();
  // The dark of her face, and two points of ichor-gold.
  g.ellipse(12, 9.6, 2.1, 2.3, 'Q', true);
  g.set(11, 9, 'G', true).set(13, 9, 'G', true);
  // Cracks running through the chalk.
  g.line(7, 18, 9, 21, 'e', true).line(16, 14, 18, 18, 'e', true).line(13, 19, 12, 22, 'e', true);
  g.outline();
  // A halo above the outline, so it floats free.
  for (let a = 0; a < 40; a++) {
    const t = (a / 40) * Math.PI * 2;
    g.set(12 + Math.cos(t) * 6, 2 + Math.sin(t) * 1.4, a % 7 === 0 ? 'Y' : 'G', true);
  }
  return g;
}

export const UNIT_SPRITES: Record<string, () => Grid> = { warden, husk, chalkMother };

// ---- Tiles (16×16) ---------------------------------------------------------

/** Raw flesh: mottled, with veins and the rare fleck of ichor. */
export function floorTile(variant: number): Grid {
  const g = new Grid(16, 16);
  const r = rng(101 + variant * 977);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) g.set(x, y, r() < 0.18 ? 'f' : r() < 0.14 ? 'h' : 'F', true);
  // A vein or two, wandering.
  for (let n = 0; n < 1 + (variant % 2); n++) {
    let x = Math.floor(r() * 16);
    let y = Math.floor(r() * 16);
    for (let i = 0; i < 9; i++) {
      g.set(x, y, i % 4 === 0 ? 'V' : 'v', true);
      x += r() < 0.5 ? 1 : 0;
      y += r() < 0.6 ? 1 : -1;
    }
  }
  if (variant === 3) g.set(Math.floor(r() * 14) + 1, Math.floor(r() * 14) + 1, 'g', true);
  // Darker seams where tiles meet.
  g.line(0, 15, 15, 15, 'j', true).line(15, 0, 15, 15, 'j', true);
  return g;
}

/** A block of bone: a pale top face with cracks, and a shadowed front edge. */
export function wallTile(variant: number): Grid {
  const g = new Grid(16, 16);
  const r = rng(303 + variant * 131);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) g.set(x, y, y >= 12 ? (r() < 0.2 ? 'E' : 'd') : r() < 0.12 ? 'b' : r() < 0.08 ? 'W' : 'B', true);
  g.line(0, 0, 15, 0, 'W', true).line(0, 0, 0, 11, 'W', true);
  g.line(0, 11, 15, 11, 'b', true);
  // Cracks.
  g.line(4 + variant, 2, 6 + variant, 6, 'd', true).line(6 + variant, 6, 5 + variant, 9, 'd', true);
  g.line(11, 4, 13, 7, 'b', true);
  g.line(0, 15, 15, 15, 'j', true);
  return g;
}

/** A hole into the dark below: a rim of torn flesh around nothing. */
export function pitTile(): Grid {
  const g = floorTile(0);
  g.ellipse(7.5, 7.5, 6.2, 6.2, 'O', true);
  g.ellipse(7.5, 8, 5, 5, 'o', true);
  g.set(4, 3, 'v', true).set(11, 3, 'v', true).set(2, 9, 'v', true);
  return g;
}

/** Turn a grid into rows of hex colours ('' for clear), for whatever draws it. */
export function toColors(g: Grid): string[] {
  return g.px.map((c) => (c ? PALETTE[c] : ''));
}
