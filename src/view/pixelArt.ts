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
  // skin
  S: '#c99f7f', s: '#8e6a52', t: '#5a4034',
  // iron
  I: '#9a9890', i: '#5f5d57', n: '#3a3935',
  // bile
  N: '#9bbf3a', M: '#5d7a1f',
  // night and backdrop
  D: '#0b0706', A: '#170e0b', a: '#24140f', Z: '#3b1d12', z: '#5a2a18',
  // the Quiet (purple)
  U: '#b493de', u: '#6f4f9a',
};

/** Light and shadow versions of each colour that gets shaded. */
const RAMP: Record<string, [string, string]> = {
  B: ['b', 'W'],
  b: ['d', 'B'],
  R: ['r', 'R'],
  r: ['x', 'R'],
  x: ['m', 'r'],
  L: ['l', 'L'],
  l: ['m', 'L'],
  P: ['p', 'P'],
  p: ['q', 'P'],
  C: ['c', 'C'],
  c: ['e', 'C'],
  S: ['s', 'S'],
  s: ['t', 'S'],
  I: ['i', 'I'],
  i: ['n', 'I'],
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
  /** Paint another grid onto this one at (x, y), skipping its clear pixels. */
  stamp(src: Grid, x: number, y: number, flip = false): this {
    for (let j = 0; j < src.h; j++)
      for (let i = 0; i < src.w; i++) {
        const c = src.get(flip ? src.w - 1 - i : i, j);
        if (c) this.set(x + i, y + j, c, true);
      }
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

function leech(): Grid {
  const g = new Grid(24, 24);
  // A long leather coat and hood.
  for (let y = 9; y <= 21; y++) {
    const half = 3.5 + (y - 9) * 0.3;
    g.rect(Math.round(12 - half), y, Math.round(half * 2), 1, 'L');
  }
  g.rect(9, 21, 2, 2, 'l').rect(13, 21, 2, 2, 'l');
  g.ellipse(12, 6.5, 3.8, 4, 'L');
  // A bone mask with a long beak.
  g.ellipse(12.5, 7, 2.4, 2.4, 'B');
  g.line(14, 8, 18, 10, 'B').line(14, 9, 17, 10, 'B');
  // A stained apron.
  g.rect(10, 12, 5, 9, 'c');
  // A glass jar of leeches, held out.
  g.ellipse(7, 15, 2, 2.6, 'C');
  g.shade();
  g.set(11, 6, 'x', true).set(13, 6, 'x', true).set(11, 6, 'G', true);
  for (const [x, y] of [[11, 14], [13, 16], [12, 18], [10, 19]]) g.set(x, y, 'r', true);
  g.rect(6, 14, 3, 3, 'G', true);
  g.set(7, 15, 'q', true).set(6, 16, 'q', true);
  g.line(6, 12, 8, 12, 'b', true);
  return g.outline();
}

function tithe(): Grid {
  const g = new Grid(24, 24);
  // A rust coat, belted, and boots.
  g.rect(8, 10, 7, 10, 'R');
  g.rect(9, 20, 2, 3, 'l').rect(12, 20, 2, 3, 'l');
  // Head under a wide collector's hat.
  g.ellipse(11.5, 7, 2.6, 2.6, 'S');
  g.ellipse(11.5, 4.4, 5.2, 1.3, 'l');
  g.rect(9, 1, 5, 3, 'l');
  // A ledger under one arm.
  g.rect(5, 12, 3, 5, 'L');
  // The chain and hook, swung out.
  g.line(15, 12, 19, 15, 'i');
  g.ellipse(20, 17, 1.6, 1.6, 'I');
  g.shade();
  g.line(9, 4, 13, 4, 'G', true);
  g.set(10, 7, 'k', true).set(12, 7, 'k', true);
  g.line(8, 15, 14, 15, 'l', true);
  g.set(11, 15, 'G', true);
  for (let i = 0; i < 4; i++) g.set(15 + i, 12 + i * 0.75, i % 2 ? 'I' : 'i', true);
  g.line(21, 16, 21, 19, 'I', true).set(20, 19, 'I', true).set(19, 18, 'W', true);
  g.line(6, 13, 6, 16, 'b', true);
  return g.outline();
}

function spitter(): Grid {
  const g = new Grid(24, 24);
  // A swollen sac of flesh on stumpy legs.
  g.rect(8, 19, 2, 3, 'p').rect(14, 19, 2, 3, 'p');
  g.ellipse(12, 13, 7, 6.5, 'P');
  // Eye stalks.
  g.line(9, 7, 8, 4, 'p').line(15, 7, 16, 4, 'p');
  g.shade();
  // A wide wet mouth with teeth, and bile.
  g.ellipse(12, 15, 4, 2.6, 'Q', true);
  for (let x = 9; x <= 15; x += 2) g.set(x, 13, 'W', true).set(x + 1, 17, 'W', true);
  g.set(8, 3, 'N', true).set(16, 3, 'N', true);
  g.line(11, 17, 11, 21, 'N', true).set(11, 22, 'M', true).set(14, 18, 'N', true).set(14, 19, 'M', true);
  g.set(6, 10, 'q', true).set(17, 9, 'q', true).set(15, 10, 'q', true);
  return g.outline();
}

function penitent(): Grid {
  const g = new Grid(24, 24);
  // A heavy pilgrim's robe, chalk creeping up it.
  for (let y = 9; y <= 22; y++) {
    const half = 4 + (y - 9) * 0.35;
    g.rect(Math.round(12 - half), y, Math.round(half * 2), 1, 'l');
  }
  g.ellipse(12, 6.5, 4, 4.2, 'l');
  // A stone flail, hanging heavy.
  g.line(17, 13, 19, 17, 'i');
  g.ellipse(19.5, 18.5, 2, 2, 'c');
  g.shade();
  // Chalk patches where the Quieting has taken hold.
  g.rect(8, 16, 4, 6, 'C', true).rect(13, 12, 3, 3, 'c', true).rect(9, 11, 2, 2, 'C', true);
  g.set(12, 15, 'C', true).set(14, 19, 'C', true);
  // A face half turned to chalk.
  g.ellipse(12, 7.5, 2.2, 2.4, 'S', true);
  g.rect(12, 6, 2, 4, 'C', true);
  g.set(11, 7, 'k', true).set(13, 7, 'E', true);
  return g.outline();
}

function inquisitor(): Grid {
  const g = new Grid(24, 24);
  // A black coat to the ground.
  for (let y = 10; y <= 22; y++) {
    const half = 3.5 + (y - 10) * 0.35;
    g.rect(Math.round(12 - half), y, Math.round(half * 2), 1, 'x');
  }
  // A tall rust mitre over a shadowed face.
  g.rect(9, 1, 6, 6, 'R');
  g.set(9, 1, '').set(14, 1, '');
  g.ellipse(12, 8, 2.6, 2.2, 'S');
  // A long blade.
  g.line(17, 6, 17, 18, 'I');
  g.line(15, 16, 19, 16, 'i');
  g.shade();
  g.line(12, 2, 12, 5, 'G', true).line(11, 3, 13, 3, 'G', true);
  g.rect(10, 7, 5, 2, 'Q', true);
  g.set(11, 8, 'G', true).set(13, 8, 'G', true);
  g.line(12, 11, 12, 21, 'm', true);
  g.line(10, 12, 14, 12, 'R', true);
  g.set(17, 5, 'W', true).line(18, 7, 18, 14, 'W', true);
  return g.outline();
}

function pikeman(): Grid {
  const g = new Grid(24, 24);
  // Legs and a rust-brown tabard.
  g.rect(9, 18, 2, 4, 'l').rect(13, 18, 2, 4, 'l');
  g.rect(8, 10, 8, 9, 'L');
  // An iron kettle helm.
  g.ellipse(12, 7, 2.6, 2.4, 'S');
  g.ellipse(12, 4.6, 5, 1.5, 'I');
  g.ellipse(12, 3.6, 2.8, 1.8, 'I');
  g.shade();
  // A long pike held across the body, its iron point high.
  g.line(5, 21, 18, 3, 'b', true).line(6, 21, 19, 3, 'd', true);
  g.line(18, 1, 20, 3, 'W', true).set(20, 1, 'I', true).set(19, 2, 'I', true);
  g.set(11, 7, 'k', true).set(13, 7, 'k', true);
  g.line(8, 14, 15, 14, 'm', true);
  g.rect(11, 11, 2, 2, 'G', true);
  return g.outline();
}

function hireling(): Grid {
  const g = new Grid(24, 24);
  // A Lantern hireling: a long dark coat, an open-faced iron cap, a pike.
  g.rect(9, 18, 2, 4, 'm').rect(13, 18, 2, 4, 'm');
  for (let y = 10; y <= 19; y++) g.rect(8, y, 8, 1, 'x');
  g.ellipse(12, 7, 2.6, 2.4, 'S');
  g.ellipse(12, 4.4, 3.2, 1.8, 'i');
  g.shade();
  g.line(5, 21, 18, 3, 'b', true).line(6, 21, 19, 3, 'd', true);
  g.line(18, 1, 20, 3, 'W', true).set(20, 1, 'I', true).set(19, 2, 'I', true);
  g.set(11, 7, 'k', true).set(13, 7, 'k', true);
  // The Lanterns' badge: a small gold lamp on the breast.
  g.rect(10, 11, 2, 3, 'G', true).set(10, 10, 'Y', true).set(11, 14, 'g', true);
  g.line(8, 15, 15, 15, 'L', true);
  return g.outline();
}

function churchPike(): Grid {
  const g = new Grid(24, 24);
  // A Tithe-house guard: a bone-white tabard over dark mail, an iron cap, a pike.
  g.rect(9, 18, 2, 4, 'm').rect(13, 18, 2, 4, 'm');
  g.rect(8, 10, 8, 9, 'n');
  g.rect(9, 10, 6, 9, 'B');
  g.ellipse(12, 7, 2.6, 2.4, 'S');
  g.ellipse(12, 4.6, 3, 2, 'I');
  g.shade();
  g.line(5, 21, 18, 3, 'b', true).line(6, 21, 19, 3, 'd', true);
  g.line(18, 1, 20, 3, 'W', true).set(20, 1, 'I', true).set(19, 2, 'I', true);
  g.set(11, 7, 'k', true).set(13, 7, 'k', true);
  g.line(9, 10, 14, 10, 'x', true);
  // The Church's mark: a gold drop on the breast.
  g.set(11, 13, 'G', true).rect(10, 14, 3, 2, 'G', true).set(11, 16, 'g', true);
  return g.outline();
}

function cart(): Grid {
  const g = new Grid(24, 24);
  // A covered handcart: a canvas hood, a barrel's end, two wheels.
  g.rect(3, 12, 18, 6, 'L');
  g.ellipse(12, 11, 9, 5, 'c');
  g.ellipse(6, 19, 2.6, 2.6, 'l').ellipse(18, 19, 2.6, 2.6, 'l');
  g.shade();
  g.ellipse(6, 19, 1, 1, 'd', true).ellipse(18, 19, 1, 1, 'd', true);
  g.line(3, 15, 20, 15, 'm', true);
  // Wren's face at the opening, and a gold seep from a barrel.
  g.ellipse(15, 11, 1.6, 1.8, 'S', true).set(15, 10, 'm', true).set(14, 10, 'm', true);
  g.rect(6, 12, 3, 3, 'l', true).set(7, 13, 'G', true);
  g.line(21, 14, 23, 13, 'd', true);
  return g.outline();
}

function barrel(): Grid {
  const g = new Grid(24, 24);
  // An unsealed barrel of ichor, a gold rim where the lid sits badly.
  g.ellipse(12, 14, 6, 7.5, 'L');
  g.shade();
  g.line(6, 10, 18, 10, 'i', true).line(6, 18, 18, 18, 'i', true);
  g.ellipse(12, 7.5, 5, 1.6, 'G', true);
  g.ellipse(12, 7.5, 3, 0.8, 'Y', true);
  g.line(10, 19, 10, 21, 'G', true).set(10, 22, 'g', true);
  return g.outline();
}

function statue(): Grid {
  const g = new Grid(24, 24);
  // A pilgrim gone fully to chalk, kneeling, hands together, face lifted.
  g.rect(6, 19, 12, 3, 'c');
  for (let y = 10; y <= 19; y++) {
    const half = 3 + (y - 10) * 0.32;
    g.rect(Math.round(12 - half), y, Math.round(half * 2), 1, 'C');
  }
  g.ellipse(12, 6.5, 3, 3.3, 'C');
  g.rect(11, 11, 2, 4, 'c');
  g.shade();
  // Hairline cracks and the closed eyes.
  g.line(9, 13, 10, 17, 'e', true).line(15, 12, 14, 15, 'e', true).set(13, 4, 'e', true).set(12, 5, 'e', true);
  g.set(11, 7, 'E', true).set(13, 7, 'E', true);
  g.line(6, 21, 17, 21, 'E', true);
  return g.outline();
}

function chanter(): Grid {
  const g = new Grid(24, 24);
  // A thin pale pilgrim in a narrow robe.
  for (let y = 9; y <= 22; y++) {
    const half = 2.5 + (y - 9) * 0.28;
    g.rect(Math.round(12 - half), y, Math.round(half * 2), 1, 'C');
  }
  g.ellipse(12, 6.5, 3, 3.4, 'C');
  g.ellipse(12, 7, 1.8, 2.2, 'S');
  // Arms raised in song.
  g.line(9, 11, 6, 6, 'c').line(15, 11, 18, 6, 'c');
  g.shade();
  g.set(11, 6, 'k', true).set(13, 6, 'k', true);
  g.ellipse(12, 8.5, 0.8, 1, 'Q', true);
  g.line(12, 12, 12, 21, 'e', true);
  g.outline();
  // Notes of the Quiet drifting up.
  for (const [x, y] of [[4, 3], [5, 2], [19, 3], [20, 4], [3, 8], [21, 9], [6, 0], [18, 0]]) g.set(x, y, (x + y) % 2 ? 'U' : 'u', true);
  return g;
}

function tapper(): Grid {
  const g = new Grid(24, 24);
  // A hunched labourer in a brown hood.
  g.rect(9, 19, 2, 3, 'l').rect(13, 19, 2, 3, 'l');
  g.ellipse(11.5, 14, 4.5, 5, 'L');
  g.ellipse(11, 8, 3.4, 3.4, 'l');
  g.ellipse(11.5, 8.5, 1.8, 2, 'S');
  // His bucket of ichor.
  g.rect(15, 15, 5, 5, 'I');
  g.shade();
  g.rect(16, 15, 3, 1, 'G', true);
  g.line(15, 13, 19, 13, 'n', true).set(15, 14, 'n', true).set(19, 14, 'n', true);
  g.set(11, 8, 'k', true).set(12, 8, 'k', true);
  g.line(10, 10, 12, 10, 't', true);
  g.set(16, 18, 'g', true);
  return g.outline();
}

function wren(): Grid {
  const g = new Grid(24, 24);
  // A thin girl in a plain rust dress, a grey shawl over her shoulders.
  for (let y = 11; y <= 21; y++) {
    const half = 2.6 + (y - 11) * 0.28;
    g.rect(Math.round(12 - half), y, Math.round(half * 2), 1, 'R');
  }
  g.rect(10, 21, 1, 2, 'l').rect(13, 21, 1, 2, 'l');
  g.ellipse(12, 11.5, 4.2, 2, 'e');
  // Dark hair, a pale face.
  g.ellipse(12, 6.5, 3.3, 3.6, 'm');
  g.ellipse(12, 7.3, 2.2, 2.5, 'S');
  // Arms at her sides: the hands already chalk.
  g.rect(7, 12, 2, 6, 'e').rect(15, 12, 2, 6, 'e');
  g.shade();
  g.rect(7, 17, 2, 2, 'C', true).rect(15, 17, 2, 2, 'C', true);
  g.set(7, 16, 'c', true).set(16, 16, 'c', true);
  g.set(11, 7, 'k', true).set(13, 7, 'k', true);
  g.set(12, 9, 't', true);
  // A thread of chalk at the throat.
  g.set(12, 10, 'c', true);
  return g.outline();
}

function gunner(): Grid {
  const g = new Grid(24, 24);
  // A tapper in a short leather jerkin and wrapped legs, built for scaffolds.
  g.rect(9, 18, 2, 4, 'l').rect(13, 18, 2, 4, 'l');
  g.rect(8, 10, 8, 9, 'L');
  // A round leather cap with ear flaps.
  g.ellipse(12, 7, 2.6, 2.6, 'S');
  g.ellipse(12, 5, 3.4, 2, 'l');
  // The bolt-gun: a long iron barrel on a bone stock, braced on the shoulder.
  g.rect(3, 9, 15, 2, 'i');
  g.rect(13, 10, 5, 3, 'b');
  // Rope coiled over the other shoulder.
  g.ellipse(9, 13, 2.2, 2.2, 'B');
  g.shade();
  g.line(3, 9, 17, 9, 'I', true);
  g.set(2, 9, 'n', true).set(2, 10, 'n', true);
  g.set(11, 7, 'k', true).set(13, 7, 'k', true);
  g.line(8, 15, 15, 15, 'x', true);
  // A powder horn and a bolt in the belt.
  g.rect(14, 15, 2, 3, 'B', true).set(15, 18, 'd', true);
  g.set(9, 13, 'd', true).set(10, 12, 'd', true);
  g.set(5, 10, 'G', true);
  return g.outline();
}

function binder(): Grid {
  const g = new Grid(24, 24);
  // A Pilgrim's robe, turned back: chalk at the hem, rust cord tied tight above it.
  for (let y = 9; y <= 21; y++) {
    const half = 3.2 + (y - 9) * 0.35;
    g.rect(Math.round(12 - half), y, Math.round(half * 2), 1, 'c');
  }
  g.rect(9, 21, 2, 2, 'e').rect(13, 21, 2, 2, 'e');
  // A hood thrown back, a shaved head.
  g.ellipse(12, 8.5, 4.2, 2.4, 'e');
  g.ellipse(12, 6.5, 2.6, 2.8, 'S');
  // Hands out, chalk running up from them.
  g.ellipse(5.5, 13, 1.6, 1.6, 'C').ellipse(18.5, 13, 1.6, 1.6, 'C');
  g.line(7, 12, 9, 11, 'c').line(17, 12, 15, 11, 'c');
  g.shade();
  g.set(11, 6, 'k', true).set(13, 6, 'k', true);
  // The cord binding the chalk below the waist.
  g.line(8, 15, 15, 15, 'R', true).set(12, 16, 'R', true).set(12, 17, 'r', true);
  // Chalk-streaks on the robe, purple where the Quiet sits in it.
  g.line(9, 18, 10, 21, 'E', true).line(15, 17, 14, 20, 'E', true);
  g.set(5, 12, 'U', true).set(19, 12, 'U', true).set(12, 4, 'u', true);
  return g.outline();
}

function lamplighter(): Grid {
  const g = new Grid(24, 24);
  // A Lantern coat, its badge cut away, and a long pole with a lamp on the end.
  g.rect(9, 18, 2, 4, 'm').rect(13, 18, 2, 4, 'm');
  for (let y = 10; y <= 19; y++) g.rect(8, y, 8, 1, 'x');
  g.ellipse(12, 7, 2.6, 2.4, 'S');
  // A wide-brimmed hat.
  g.ellipse(12, 5, 4.4, 1.2, 'l');
  g.rect(10, 2, 4, 3, 'l');
  g.shade();
  // The pole, and the lamp hung from its hook.
  g.line(6, 21, 18, 4, 'b', true).line(7, 21, 19, 4, 'd', true);
  g.line(19, 3, 21, 3, 'i', true).set(21, 4, 'i', true);
  g.rect(20, 5, 3, 4, 'G', true).set(21, 6, 'Y', true).set(21, 7, 'Y', true);
  g.line(20, 9, 22, 9, 'i', true).line(20, 5, 22, 5, 'i', true);
  g.set(11, 7, 'k', true).set(13, 7, 'k', true);
  // Where the badge was: a ragged patch of darker cloth.
  g.rect(10, 11, 2, 3, 'm', true).set(10, 10, 'r', true);
  g.line(8, 15, 15, 15, 'L', true);
  return g.outline();
}


function hound(): Grid {
  const g = new Grid(24, 24);
  // A low, long hound of skinned flesh, all ribs, mid-lope.
  g.line(5, 16, 3, 22, 'p').line(6, 16, 4, 22, 'p');
  g.line(9, 17, 10, 22, 'p');
  g.line(15, 17, 14, 22, 'p');
  g.line(18, 16, 20, 22, 'p').line(17, 16, 19, 22, 'p');
  g.ellipse(11.5, 14, 7.5, 3.6, 'P');
  // A tail like a whip.
  g.line(4, 13, 1, 9, 'p');
  // A long bone skull of a head, low and reaching.
  g.ellipse(18.5, 11, 2.8, 2.6, 'c');
  g.rect(19, 11, 5, 2, 'c');
  g.line(17, 8, 16, 6, 'p').line(18, 8, 17, 6, 'p');
  g.shade();
  for (const x of [8, 10, 12, 14]) g.line(x, 12, x, 16, 'q', true);
  g.set(19, 10, 'G', true).set(18, 10, 'Q', true);
  g.line(20, 13, 23, 13, 'Q', true);
  g.set(21, 13, 'W', true).set(23, 12, 'W', true);
  g.set(3, 22, 'q', true).set(20, 22, 'q', true);
  return g.outline();
}

function ringer(): Grid {
  const g = new Grid(24, 24);
  // A hunched bell-ringer in a rust robe, hauling a great iron bell.
  for (let y = 10; y <= 22; y++) {
    const half = 3 + (y - 10) * 0.3;
    g.rect(Math.round(9 - half), y, Math.round(half * 2), 1, 'r');
  }
  g.ellipse(9, 7, 3, 3.2, 'r');
  g.ellipse(9.5, 7.5, 1.6, 1.8, 'S');
  // The bell, slung from a yoke.
  g.line(10, 4, 18, 4, 'b');
  g.line(17, 4, 17, 8, 'i');
  for (let y = 9; y <= 19; y++) {
    const half = 2 + (y - 9) * 0.38;
    g.rect(Math.round(17.5 - half), y, Math.round(half * 2), 1, 'I');
  }
  g.shade();
  g.line(13, 19, 22, 19, 'n', true);
  g.rect(16, 20, 2, 2, 'i', true);
  g.line(15, 11, 15, 16, 'W', true);
  g.set(9, 7, 'k', true).set(10, 7, 'k', true);
  g.line(6, 14, 11, 14, 'x', true);
  g.outline();
  // The toll, rippling out.
  for (const [x, y] of [[23, 13], [23, 15], [22, 11], [22, 17], [1, 3], [3, 2]]) g.set(x, y, 'c', true);
  return g;
}

function knife(): Grid {
  const g = new Grid(24, 24);
  // A lean gutter knife in a ragged hood, crouched to spring.
  g.line(9, 17, 7, 22, 'm').line(10, 17, 8, 22, 'm');
  g.line(14, 17, 16, 22, 'm').line(13, 17, 15, 22, 'm');
  g.ellipse(11.5, 13, 4, 4.8, 'l');
  g.ellipse(12, 7, 3.4, 3.4, 'l');
  g.ellipse(12.8, 7.6, 1.8, 2, 'S');
  // One arm low with the blade, one clutching a pouch.
  g.line(15, 12, 19, 15, 'l');
  g.line(8, 12, 6, 16, 'l');
  g.shade();
  g.line(19, 15, 22, 12, 'I', true).set(22, 11, 'W', true);
  g.ellipse(6, 17, 1.6, 1.4, 'G', true).set(6, 18, 'g', true);
  g.set(12, 7, 'k', true).set(14, 7, 'k', true);
  g.line(12, 9, 14, 9, 't', true);
  g.line(9, 15, 14, 15, 'x', true);
  return g.outline();
}

/** A heap of crusted flesh. The small one is what's left when it bursts. */
function scabGrid(small: boolean): Grid {
  const g = new Grid(24, 24);
  const k = small ? 0.62 : 1;
  const cx = 12, base = 22;
  g.ellipse(cx, base - 6 * k, 8 * k, 6.5 * k, 'P');
  g.ellipse(cx - 2 * k, base - 11 * k, 5 * k, 4 * k, 'P');
  // Stubby claws at the foot.
  g.line(cx - 7 * k, base - 2, cx - 9 * k, base, 'p').line(cx + 7 * k, base - 2, cx + 9 * k, base, 'p');
  g.shade();
  // Dark scab plates, cracked, oozing gold.
  const plates = small ? [[11, 16], [14, 18]] : [[8, 12], [13, 9], [15, 15], [9, 17], [12, 14]];
  for (const [x, y] of plates) g.ellipse(x, y, 1.8 * k + 0.4, 1.2 * k + 0.4, 'x', true).set(x, y, 'r', true);
  const cracks = small ? [[12, 18]] : [[10, 14], [14, 12], [12, 18]];
  for (const [x, y] of cracks) g.set(x, y, 'G', true);
  g.set(Math.round(cx - 3 * k), Math.round(base - 11 * k), 'G', true).set(Math.round(cx - 1 * k), Math.round(base - 11 * k), 'G', true);
  return g.outline();
}
const scab = () => scabGrid(false);
const scabling = () => scabGrid(true);

export const UNIT_SPRITES: Record<string, () => Grid> = { warden, leech, tithe, gunner, binder, lamplighter, husk, spitter, penitent, inquisitor, pikeman, chanter, chalkMother, tapper, wren, hireling, statue, churchPike, cart, barrel, hound, ringer, knife, scab, scabling };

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

/** Turn a grid into rows of hex colours ('' for clear), for whatever draws it; `swap` recolours some keys. */
export function toColors(g: Grid, swap?: Record<string, string>): string[] {
  return g.px.map((c) => (c ? swap?.[c] ?? PALETTE[c] : ''));
}

// ---- A member's own look ---------------------------------------------------------------------------
// Two Bone-Wardens shouldn't be twins. Each member's cloth, skin and leather are drawn from a few
// ramps, chosen from their name, so the same member looks the same on every page and on the board.
// Index 0 of each list is the palette's own colours.

/** Cloth (the palette's rust R, r, x). */
const CLOTH: ([string, string, string] | null)[] = [
  null,
  ['#5a6a7a', '#3e4a58', '#232a33'], // ash blue
  ['#5e6b3a', '#414a26', '#252a15'], // moss
  ['#9a7a3a', '#6b5326', '#3d2e14'], // ochre
  ['#6e3a5a', '#4c263e', '#2b1523'], // plum
  ['#857563', '#5f5446', '#352e26'], // undyed
];
/** Skin (S, s, t). */
const SKIN: ([string, string, string] | null)[] = [
  null,
  ['#dcb79a', '#a8826a', '#6e5040'],
  ['#a0714f', '#704c35', '#47301f'],
  ['#6e4a33', '#4c3222', '#2e1e14'],
];
/** Leather (L, l, m). */
const LEATHER: ([string, string, string] | null)[] = [null, ['#3a3230', '#26201e', '#151110'], ['#8a6a48', '#5e4630', '#3a2a1c']];

/** A member's look, as one number, from their name: the same name always gives the same look. */
export function lookOf(name: string): number {
  let h = 2166136261;
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619);
  h >>>= 0;
  return (h % CLOTH.length) + CLOTH.length * ((Math.floor(h / 7) % SKIN.length) + SKIN.length * (Math.floor(h / 101) % LEATHER.length));
}

/** The colours a look changes, for toColors. */
export function lookSwap(look: number): Record<string, string> | undefined {
  const cloth = CLOTH[look % CLOTH.length];
  const skin = SKIN[Math.floor(look / CLOTH.length) % SKIN.length];
  const leather = LEATHER[Math.floor(look / (CLOTH.length * SKIN.length)) % LEATHER.length];
  if (!cloth && !skin && !leather) return undefined;
  const out: Record<string, string> = {};
  const put = (keys: string, ramp: [string, string, string] | null) => ramp && [...keys].forEach((k, i) => (out[k] = ramp[i]));
  put('Rrx', cloth);
  put('Sst', skin);
  put('Llm', leather);
  return out;
}

const urlCache = new Map<string, string>();

/** Any grid as an image URL, for the page around the board. Browser only; cached by key. */
export function gridUrl(key: string, make: () => Grid, swap?: Record<string, string>): string {
  const cached = urlCache.get(key);
  if (cached) return cached;
  if (typeof document === 'undefined') return '';
  const g = make();
  const canvas = document.createElement('canvas');
  canvas.width = g.w;
  canvas.height = g.h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  toColors(g, swap).forEach((c, i) => {
    if (!c) return;
    ctx.fillStyle = c;
    ctx.fillRect(i % g.w, Math.floor(i / g.w), 1, 1);
  });
  const url = canvas.toDataURL('image/png');
  urlCache.set(key, url);
  return url;
}

/** A unit's sprite as an image URL (member cards); with a member's name, in that member's own look. */
export function spriteUrl(kind: string, name?: string): string {
  const make = UNIT_SPRITES[kind];
  if (!make) return '';
  const look = name ? lookOf(name) : 0;
  return look ? gridUrl(`unit-${kind}-v${look}`, make, lookSwap(look)) : gridUrl(`unit-${kind}`, make);
}

/**
 * The second idle frame: the upper body sinks one pixel, as if breathing out,
 * while the feet stay planted. Alternating the two frames makes units look alive.
 */
export function breathe(src: Grid): Grid {
  let top = src.h;
  let bottom = 0;
  for (let y = 0; y < src.h; y++)
    for (let x = 0; x < src.w; x++)
      if (src.get(x, y)) {
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
  const split = Math.round(top + (bottom - top) * 0.62);
  const g = new Grid(src.w, src.h);
  for (let y = 0; y < src.h; y++)
    for (let x = 0; x < src.w; x++) {
      const from = y <= split && y > top ? y - 1 : y === top ? -1 : y;
      const c = from >= 0 ? src.get(x, from) : '';
      if (c) g.set(x, y, c, true);
    }
  return g;
}

/**
 * The attack pose: the body leans into the blow. Rows above the hips shift forward (right)
 * by up to two pixels, more toward the head, while the feet stay planted. Flipped at runtime
 * when the target is to the left.
 */
export function lunge(src: Grid): Grid {
  let top = src.h;
  let bottom = 0;
  for (let y = 0; y < src.h; y++)
    for (let x = 0; x < src.w; x++)
      if (src.get(x, y)) {
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
  const hips = Math.round(top + (bottom - top) * 0.65);
  const g = new Grid(src.w, src.h);
  for (let y = 0; y < src.h; y++) {
    const shift = y >= hips ? 0 : y >= top + (hips - top) / 2 ? 1 : 2;
    for (let x = 0; x < src.w; x++) {
      const c = src.get(x - shift, y);
      if (c) g.set(x, y, c, true);
    }
  }
  return g;
}
