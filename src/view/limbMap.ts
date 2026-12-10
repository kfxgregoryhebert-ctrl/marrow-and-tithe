// The map of the Limb: a pixel-art painting of the Sleeper's foreleg with the Long Wound cut down it,
// and over it, in HTML and SVG, the places of Act 1, the road the company has taken and where it may
// go next. Geography comes from src/core/atlas.ts (and the World Bible).
import { MAP_H, MAP_W, PLACES, WOUND, placeStates, trailOf, type PlaceId, type PlaceState } from '../core/atlas';
import type { CampaignState } from '../core/campaign';
import { Grid, gridUrl } from './pixelArt';

const esc = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function rng(seed: number) {
  let s = seed % 2147483647 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** Distance from a point to the Wound's course, and how far along it (0 at the gate, 1 at the foot). */
function woundDist(x: number, y: number): { d: number; t: number } {
  let best = { d: Infinity, t: 0 };
  let run = 0;
  const lens: number[] = [];
  for (let i = 1; i < WOUND.length; i++) lens.push(Math.hypot(WOUND[i][0] - WOUND[i - 1][0], WOUND[i][1] - WOUND[i - 1][1]));
  const total = lens.reduce((a, b) => a + b, 0);
  for (let i = 1; i < WOUND.length; i++) {
    const [ax, ay] = WOUND[i - 1];
    const [bx, by] = WOUND[i];
    const L = lens[i - 1];
    const u = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / (L * L)));
    const d = Math.hypot(x - (ax + (bx - ax) * u), y - (ay + (by - ay) * u));
    if (d < best.d) best = { d, t: (run + u * L) / total };
    run += L;
  }
  return best;
}

/** Smooth value noise for the lie of the flesh. */
function lumpy(x: number, y: number): number {
  return Math.sin(x / 13 + Math.sin(y / 9)) + Math.cos(y / 7 - x / 21) * 0.8 + Math.sin((x + y) / 5) * 0.3;
}

function glow(g: Grid, cx: number, cy: number, radius: number, colors: string[]): void {
  for (let y = Math.floor(cy - radius); y <= cy + radius; y++)
    for (let x = Math.floor(cx - radius); x <= cx + radius; x++) {
      const d = Math.hypot(x - cx, y - cy) / radius;
      if (d > 1 || (d > 0.55 && (x + y) % 2)) continue;
      g.set(x, y, colors[Math.min(colors.length - 1, Math.floor((1 - d) * colors.length))], true);
    }
}

/** A rim road: a worn track of packed scar. */
function road(g: Grid, pts: [number, number][]): void {
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1];
    const [bx, by] = pts[i];
    const n = Math.max(Math.abs(bx - ax), Math.abs(by - ay));
    for (let k = 0; k <= n; k++) {
      const x = Math.round(ax + ((bx - ax) * k) / n);
      const y = Math.round(ay + ((by - ay) * k) / n);
      g.set(x, y, 'l', true).set(x, y + 1, (x + k) % 3 ? 'm' : 'l', true);
    }
  }
}

/** The Limb, painted once and cached. */
export function paintLimb(): Grid {
  const g = new Grid(MAP_W, MAP_H);
  const r = rng(77);
  const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

  // Flesh: rust-red and dark, in slow folds, lit a little from the north.
  for (let y = 0; y < MAP_H; y++)
    for (let x = 0; x < MAP_W; x++) {
      const v = lumpy(x, y) * 0.5 + (1 - y / MAP_H) * 0.6 + (r() - 0.5) * 0.35;
      const th = bayer[(x % 4) + (y % 4) * 4] / 16 - 0.5;
      const k = v + th * 0.6;
      g.set(x, y, k > 1.05 ? 'h' : k > 0.45 ? 'F' : k > -0.2 ? 'f' : 'j', true);
      if (r() < 0.012) g.set(x, y, 'v', true);
    }
  // Old scars: pale ridged lines across the flesh.
  for (let i = 0; i < 9; i++) {
    let x = r() * MAP_W, y = r() * MAP_H;
    const a = r() * Math.PI;
    for (let k = 0; k < 18 + r() * 20; k++) {
      x += Math.cos(a + Math.sin(k / 4) * 0.4);
      y += Math.sin(a + Math.sin(k / 4) * 0.4) * 0.6;
      g.set(x, y, 'V', true);
    }
  }
  // Bone breaking the surface along the north edge (the foreleg's long bone) and a knuckle in the south.
  for (let x = 0; x < MAP_W; x++) {
    const top = 2 + Math.round(Math.sin(x / 17) * 1.5 + Math.sin(x / 5) * 0.6);
    if (x % 37 < 24) for (let y = 0; y < top; y++) g.set(x, y, y === top - 1 ? 'd' : y === 0 ? 'b' : 'B', true);
  }
  g.ellipse(18, 112, 10, 6, 'b', true).ellipse(17, 110, 7, 3, 'B', true).ellipse(20, 116, 9, 2, 'd', true);

  // The Long Wound: raw lips, dark depths, ledges in its upper reach, ichor glinting at the bottom.
  for (let y = 0; y < MAP_H; y++)
    for (let x = 0; x < MAP_W; x++) {
      const { d, t } = woundDist(x, y);
      const w = 3 + Math.sin(Math.min(1, t * 1.4) * Math.PI * 0.9) * 6 + t * 3 + Math.sin(t * 40) * 0.6;
      if (d > w + 1.5) continue;
      if (d > w) g.set(x, y, (x + y) % 2 ? 'v' : 'f', true);
      else if (d > w * 0.72) g.set(x, y, 'V', true);
      else if (d > w * 0.4) g.set(x, y, t < 0.36 && Math.round(y + x * 0.35) % 4 === 0 ? 'h' : t < 0.36 ? 'v' : 'j', true);
      else g.set(x, y, d < w * 0.2 ? 'o' : 'O', true);
      if (d < w * 0.25 && r() < 0.05) g.set(x, y, r() < 0.4 ? 'G' : 'g', true);
    }
  // The split at the foot: the Wound torn open sideways, and far below the Gut's lamps.
  for (let k = 0; k < 40; k++) {
    const x = 204 + k * 0.6 + Math.sin(k / 3) * 2;
    const y = 82 - k * 0.55;
    g.set(x, y, 'o', true).set(x + 1, y, 'O', true).set(x, y - 1, 'V', true);
  }
  for (const [x, y] of [[232, 118], [228, 122], [236, 121], [233, 125]]) glow(g, x, y, 2.5, ['g', 'G']);

  // Scrub growing on scar along the south rim: low dark clumps.
  for (let i = 0; i < 70; i++) {
    const x = 10 + r() * 220;
    const y = 84 + r() * 38 - (x > 150 ? 0 : 0);
    if (woundDist(x, y).d < 14) continue;
    for (let k = 0; k < 5; k++) g.set(x + Math.round(r() * 4 - 2), y + Math.round(r() * 2 - 1), k === 0 ? 'L' : r() < 0.5 ? 'l' : 'm', true);
  }
  // Ribs of the Sleeper's foreleg showing through on the north side, faint and long buried.
  for (const bx of [120, 150, 186]) {
    for (let k = 0; k <= 16; k++) {
      const x = bx + k * 1.2;
      const y = 6 + k * 1.6 + Math.sin(k / 3);
      if (woundDist(x, y).d < 12) break;
      g.set(x, y, k % 3 ? 'd' : 'b', true);
    }
  }
  // Roads on the rims: the gate to the holdfast, and the long south road off the Limb.
  road(g, [[26, 16], [44, 12], [70, 10], [92, 12]]);
  road(g, [[22, 24], [16, 44], [22, 66], [42, 86], [70, 100], [110, 108], [160, 112], [206, 110], [239, 114]]);

  // Lantern Gate: the Tithe-house under its lamps.
  glow(g, 24, 15, 9, ['Z', 'z', 'g']);
  g.rect(19, 12, 10, 7, 'm', true).rect(20, 13, 8, 5, 'l', true);
  for (let i = 0; i < 5; i++) g.line(18 + i, 12 - i, 30 - i, 12 - i, i % 2 ? 'k' : 'm', true);
  g.set(22, 14, 'G', true).set(25, 14, 'G', true).rect(23, 16, 2, 3, 'k', true);
  g.line(31, 19, 31, 11, 'i', true);
  glow(g, 31, 10, 3, ['g', 'G', 'Y']);

  // Coyle's holdfast: a walled house with towers, his banner on it.
  g.rect(89, 9, 15, 10, 'n', true).rect(90, 10, 13, 8, 'i', true).rect(93, 12, 7, 6, 'n', true);
  for (const tx of [88, 102]) g.rect(tx, 7, 3, 12, 'n', true).rect(tx, 7, 3, 1, 'I', true);
  g.line(96, 4, 96, 10, 'd', true).rect(97, 4, 3, 2, 'R', true);

  // The ledges: scaffolds along the upper Wound.
  for (const [x, y] of [[48, 33], [56, 38], [62, 41]]) g.line(x, y - 3, x + 2, y + 3, 'L', true).line(x - 1, y, x + 3, y, 'l', true);
  // The Bleeding Steps: old terraces below the gate.
  for (let i = 0; i < 4; i++) g.line(28 + i, 50 + i * 2, 42 - i, 50 + i * 2, i % 2 ? 'h' : 'b', true);
  // Rib Hollow: a rib arching over the Wound.
  for (let k = 0; k <= 20; k++) {
    const t = k / 20;
    const x = 84 + t * 16;
    const y = 54 - Math.sin(t * Math.PI) * 12;
    g.set(x, y, 'B', true).set(x, y + 1, 'd', true);
  }
  // The tapping lines: scaffolds and gold valve wheels.
  for (const [x, y] of [[116, 44], [124, 46], [132, 50], [138, 58], [146, 62]]) {
    g.line(x, y - 6, x + 1, y + 4, 'L', true);
    g.set(x + 2, y - 2, 'G', true).set(x + 3, y - 2, 'g', true);
  }
  g.line(114, 38, 148, 56, 'i', true);
  // The Quieted gallery: pilgrims in chalk along a passage under the shrine.
  for (const [x, y] of [[144, 92], [148, 94], [153, 93], [157, 96], [161, 94], [150, 98]]) g.rect(x, y - 2, 2, 3, 'C', true).set(x, y + 1, 'e', true);
  g.line(142, 97, 166, 99, 'f', true);
  // The Pilgrim shrine: a chalk altar faintly lit by the Quiet.
  glow(g, 176, 66, 7, ['q', 'u']);
  g.rect(171, 63, 11, 5, 'c', true).rect(172, 61, 9, 2, 'C', true).set(176, 59, 'C', true).set(176, 58, 'C', true);
  // The Lantern road's lantern, and the Limb road's marker stone.
  g.line(72, 104, 72, 98, 'i', true);
  glow(g, 72, 97, 2.5, ['g', 'G']);
  g.rect(205, 112, 2, 4, 'c', true).set(205, 112, 'C', true);

  // Darken the edges, so the map sits in the page.
  for (let y = 0; y < MAP_H; y++)
    for (let x = 0; x < MAP_W; x++) {
      const e = Math.min(x, y, MAP_W - 1 - x, MAP_H - 1 - y);
      if (e < 3 && (e === 0 || (x + y) % (e + 1) === 0)) g.set(x, y, e === 0 ? 'D' : 'A', true);
    }
  return g;
}

const STATE_WORD: Record<PlaceState, string> = { visited: 'Been there', next: 'On offer now', ahead: 'The act may lead here', passed: 'A road not taken' };

/**
 * The map with its markers. Places the company has been to or can go to now are named; places
 * further on show only as marks; a road passed by is crossed out. Tapping a mark says what it is.
 */
export function limbMap(c: CampaignState): string {
  const states = placeStates(c);
  const trail = trailOf(c);
  const pct = (x: number, y: number) => `left:${((x / MAP_W) * 100).toFixed(2)}%;top:${((y / MAP_H) * 100).toFixed(2)}%`;
  const P = (id: PlaceId) => PLACES[id];
  // The road taken: from the gate through every battle, in order.
  const route = [P('gate'), ...trail.map((t) => P(t.place))];
  const last = route[route.length - 1];
  const nexts = (Object.keys(states) as PlaceId[]).filter((id) => states[id] === 'next');
  const svg = `<svg class="limb-lines" viewBox="0 0 ${MAP_W} ${MAP_H}" preserveAspectRatio="none" aria-hidden="true">
    ${route.length > 1 ? `<polyline class="taken" points="${route.map((p) => `${p.x},${p.y}`).join(' ')}"/>` : ''}
    ${nexts.map((id) => `<line class="next" x1="${last.x}" y1="${last.y}" x2="${P(id).x}" y2="${P(id).y}"/>`).join('')}
  </svg>`;
  const marks = (Object.keys(PLACES) as PlaceId[])
    .filter((id) => states[id])
    .map((id) => {
      const p = P(id);
      const st = states[id]!;
      const named = id === 'gate' || st === 'visited' || st === 'next';
      const here = trail.filter((t) => t.place === id);
      const tip = `<span class="tip"><b>${esc(named ? p.name : 'Somewhere ahead')}</b>${named ? `<span>${esc(p.blurb)}</span>` : ''}${here.map((t) => `<span class="was">${t.day ? `Day ${t.day}: ` : ''}${esc(t.title)}</span>`).join('')}<i>${id === 'gate' ? 'The Tally\'s base' : STATE_WORD[st]}</i></span>`;
      return `<button type="button" class="mark ${st} ${id === 'gate' ? 'home' : ''} lbl-${p.label} nlbl-${p.labelNarrow ?? p.label} ${p.x < MAP_W * 0.3 ? 'edge-l' : p.x > MAP_W * 0.7 ? 'edge-r' : ''} ${p.y > MAP_H * 0.6 ? 'edge-b' : ''}" style="${pct(p.x, p.y)}" aria-label="${esc(named ? p.name : 'A place ahead')}"><i></i>${named ? `<span class="name">${esc(p.name)}</span>` : ''}${tip}</button>`;
    })
    .join('');
  return `<figure class="limb"><div class="limb-art">
    <img src="${gridUrl('limb-map', paintLimb)}" alt="The Limb: the Long Wound cut down the Sleeper's foreleg, from Lantern Gate to the way down" width="${MAP_W}" height="${MAP_H}">
    ${svg}
    <div class="marks">${marks}</div></div>
    <figcaption><span><i class="k visited"></i>been</span><span><i class="k next"></i>on offer</span><span><i class="k ahead"></i>ahead</span><span><i class="k passed"></i>not taken</span><span class="map-hint">Tap a place to read it</span></figcaption>
  </figure>`;
}
