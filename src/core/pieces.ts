// Side-job boards put together from hand-made pieces: a band of enemy ground at the top, a hazard across the
// middle, and the squad's footing at the bottom. Each set belongs to a place on the Limb and wears its look.
// Every board is checked before it is used: all its floor joined up, room for the enemies, and the squad's
// tiles open. Pure rules: no Phaser, no DOM.
import type { BattleMap } from './scenarios';
import type { Theme } from './types';

export type PieceSet = 'hollow' | 'ledge' | 'gallery' | 'pumps';

interface SetDef {
  /** The hand-made map whose place this board stands in (for the map of the Limb and the Ledger). */
  near: string;
  theme: Theme;
  /** Names for a board from this set, picked at random. */
  names: string[];
  blurb: string;
  /** Three rows of enemy ground. */
  tops: string[][];
  /** Two rows: the hazard between the sides. */
  middles: string[][];
  /** Three rows of the squad's footing; (2,6), (4,7) and (5,6) must be floor. */
  bottoms: string[][];
}

export const PIECE_SETS: Record<PieceSet, SetDef> = {
  hollow: {
    near: 'rib-hollow',
    theme: 'flesh',
    names: ['A side hollow', 'A gristle pocket', 'The under-rib'],
    blurb: 'A pocket of raw flesh off the Wound, soft underfoot and full of holes.',
    tops: [
      ['........', '..#...#.', '........'],
      ['.#......', '.....O..', '..#.....'],
      ['........', '.O....#.', '....#...'],
    ],
    middles: [
      ['...O....', '.#....O.'],
      ['.O..#...', '.....O..'],
      ['....O...', '.#.O....'],
    ],
    bottoms: [
      ['........', '.......#', '........'],
      ['#.......', '........', '.#......'],
    ],
  },
  ledge: {
    near: 'tapping-ledges',
    theme: 'ledges',
    names: ['A cut ledge', 'The lower terraces', 'A tappers\' shelf'],
    blurb: 'A terrace cut into the Wound\'s wall: a drop on either hand and a gap across the middle.',
    tops: [
      ['........', '.#....#.', '........'],
      ['..O.....', '........', '.....#..'],
      ['........', '...##...', 'O......O'],
    ],
    middles: [
      ['O..OO..O', '........'],
      ['OO....OO', '...O....'],
      ['O.......', '..O..O.O'],
    ],
    bottoms: [
      ['........', '........', '..#....#'],
      ['O.......', '........', '........'],
    ],
  },
  gallery: {
    near: 'quieted-gallery',
    theme: 'gallery',
    names: ['A side gallery', 'The chalk aisle', 'A quiet chapel'],
    blurb: 'A side passage of the gallery, its pillars the Quieted who stood here last.',
    tops: [
      ['........', '.#..#.#.', '........'],
      ['.#......', '....#...', '.#....#.'],
      ['........', '#..##..#', '........'],
    ],
    middles: [
      ['.#.#..#.', '........'],
      ['........', '#.#..#.#'],
      ['..#..#..', '........'],
    ],
    bottoms: [
      ['........', '#......#', '........'],
      ['.#......', '........', '......#.'],
    ],
  },
  pumps: {
    near: 'coyles-holdfast',
    theme: 'holdfast',
    names: ['A pump room', 'The sump', 'A valve hall'],
    blurb: 'A Baron\'s pump room: iron works to hide behind and a sump channel to fall into.',
    tops: [
      ['##......', '##..##..', '........'],
      ['......##', '.##...##', '........'],
      ['...##...', '...##...', '........'],
    ],
    middles: [
      ['.OOO.OO.', '........'],
      ['....##..', '.O......'],
      ['##..##..', '........'],
    ],
    bottoms: [
      ['........', '........', '##....##'],
      ['.......#', '........', '#......#'],
    ],
  },
};

const SQUAD = [
  { x: 2, y: 6 },
  { x: 4, y: 7 },
  { x: 5, y: 6 },
];

/** Floor tiles in the enemy's rows: a board needs this many for any job's enemies. */
export const MIN_ENEMY_SLOTS = 10;

/** Is this board fit to fight on? Every floor tile joined to the squad's start, room for enemies, the squad on floor. */
export function boardOk(map: string[]): boolean {
  const h = map.length;
  const floor = (x: number, y: number) => map[y]?.[x] === '.';
  if (!SQUAD.every((p) => floor(p.x, p.y))) return false;
  let total = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < map[y].length; x++) if (floor(x, y)) total++;
  const seen = new Set([`${SQUAD[0].x},${SQUAD[0].y}`]);
  const queue = [SQUAD[0]];
  while (queue.length) {
    const p = queue.shift()!;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const q = { x: p.x + dx, y: p.y + dy };
      if (floor(q.x, q.y) && !seen.has(`${q.x},${q.y}`)) seen.add(`${q.x},${q.y}`), queue.push(q);
    }
  }
  if (seen.size !== total) return false;
  let slots = 0;
  for (const y of [0, 1, 2]) for (let x = 0; x < map[y].length; x++) if (floor(x, y)) slots++;
  return slots >= MIN_ENEMY_SLOTS;
}

const mirror = (rows: string[]) => rows.map((r) => [...r].reverse().join(''));

/**
 * A board from `set`'s pieces. `rand` gives numbers in [0, 1). Each band may be mirrored on its own, so the same
 * pieces make many boards. A combination that fails the checks is thrown away; if luck runs out, the first pieces
 * unmirrored are used, which always pass.
 */
export function buildLayout(set: PieceSet, rand: () => number): BattleMap {
  const def = PIECE_SETS[set];
  const one = <T>(list: T[]) => list[Math.floor(rand() * list.length)];
  const band = (list: string[][], keepSquad = false) => {
    const rows = one(list);
    // The squad's band keeps its own facing, so their tiles stay where the board expects them.
    return !keepSquad && rand() < 0.5 ? mirror(rows) : rows;
  };
  let map: string[] = [];
  for (let tries = 0; tries < 24; tries++) {
    map = [...band(def.tops), ...band(def.middles), ...band(def.bottoms, true)];
    if (boardOk(map)) break;
    map = [];
  }
  if (!map.length) map = [...def.tops[0], ...def.middles[0], ...def.bottoms[0]];
  return {
    id: def.near,
    name: one(def.names),
    blurb: def.blurb,
    map,
    squad: SQUAD.map((p) => ({ ...p })),
    enemyRows: [0, 1, 2],
    theme: def.theme,
  };
}

/** Which sets can host side work: those whose place the company has fought at, or whose place is open to all. */
export function setsOpen(open: (mapId: string) => boolean): PieceSet[] {
  return (Object.keys(PIECE_SETS) as PieceSet[]).filter((k) => open(PIECE_SETS[k].near));
}
