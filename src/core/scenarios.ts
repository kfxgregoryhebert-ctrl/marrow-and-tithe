import type { Scenario } from './battle';

/** Scenario v1 from the Combat Rules Sheet. */
export const RIB_HOLLOW: Scenario = {
  name: 'The Rib Hollow',
  map: [
    '..#.....',
    '......#.',
    '.#......',
    '...O....',
    '....O.#.',
    '.#......',
    '........',
    '......#.',
  ],
  squad: [
    { kind: 'warden', x: 2, y: 6 },
    { kind: 'leech', x: 3, y: 7 },
    { kind: 'tithe', x: 5, y: 6 },
  ],
  enemies: [
    { kind: 'husk', x: 0, y: 0 },
    { kind: 'husk', x: 6, y: 0 },
    { kind: 'spitter', x: 4, y: 0 },
    { kind: 'penitent', x: 3, y: 2 },
    { kind: 'inquisitor', x: 7, y: 1 },
  ],
  spawnRounds: [2, 4],
};

export const DEFAULT_SEED = 20261203;

/** A battlefield without fixed enemies: contracts fill in enemies by difficulty. */
export interface BattleMap {
  id: string;
  name: string;
  blurb: string;
  map: string[];
  /** Squad start tiles, in roster order. */
  squad: { x: number; y: number }[];
  /** Enemies start on floor tiles in these rows. */
  enemyRows: number[];
  /** Used only by story battles, never by optional contracts. */
  storyOnly?: boolean;
}

export const MAPS: BattleMap[] = [
  {
    id: 'rib-hollow',
    name: 'The Rib Hollow',
    blurb: 'A hollow between two ribs, its floor already giving way.',
    map: RIB_HOLLOW.map,
    squad: [
      { x: 2, y: 6 },
      { x: 3, y: 7 },
      { x: 5, y: 6 },
    ],
    enemyRows: [0, 1, 2],
  },
  {
    id: 'tapping-ledges',
    name: 'The Tapping Ledges',
    blurb: 'Narrow terraces cut into the wound, pits along every edge.',
    map: [
      '........',
      '.##..##.',
      '........',
      'O..O...O',
      '........',
      '..#..#..',
      '........',
      '........',
    ],
    squad: [
      { x: 2, y: 7 },
      { x: 4, y: 7 },
      { x: 6, y: 6 },
    ],
    enemyRows: [0, 2],
  },
  {
    id: 'bleeding-steps',
    name: 'The Bleeding Steps',
    blurb: 'Stairs of raw muscle running down toward the Gut.',
    map: [
      '...#....',
      '.O....O.',
      '...##...',
      '........',
      '#..O....',
      '......#.',
      '.O......',
      '........',
    ],
    squad: [
      { x: 1, y: 7 },
      { x: 3, y: 7 },
      { x: 5, y: 7 },
    ],
    enemyRows: [0, 1, 3],
  },
  {
    id: 'coyles-holdfast',
    name: 'Coyle\'s Holdfast',
    blurb: 'A stone house on a shelf of the Limb, with a cellar full of things the Church has not seen.',
    map: [
      '........',
      '..O..O..',
      '........',
      '.##.###.',
      '.#....#.',
      '.#....#.',
      '.##..##.',
      '........',
    ],
    squad: [
      { x: 2, y: 7 },
      { x: 4, y: 7 },
      { x: 5, y: 7 },
    ],
    enemyRows: [0, 1],
    storyOnly: true,
  },
  {
    id: 'pilgrim-shrine',
    name: 'The Pilgrim Shrine',
    blurb: 'A chalk altar on a ledge of white, still flesh, where the Pilgrims sing the Quiet.',
    map: [
      '..#..#..',
      '........',
      '.O....O.',
      '...##...',
      '........',
      '.#....#.',
      '........',
      '........',
    ],
    squad: [
      { x: 2, y: 7 },
      { x: 4, y: 7 },
      { x: 5, y: 6 },
    ],
    enemyRows: [0, 1],
    storyOnly: true,
  },
  {
    id: 'spasm-split',
    name: 'The Split',
    blurb: 'The Limb tears open as the Sleeper convulses. The ground will not hold for long.',
    map: [
      '........',
      '..O..O..',
      '........',
      '#......#',
      '...OO...',
      '........',
      '.#....#.',
      '........',
    ],
    squad: [
      { x: 1, y: 7 },
      { x: 3, y: 7 },
      { x: 6, y: 7 },
    ],
    enemyRows: [0, 2],
    storyOnly: true,
  },
];
