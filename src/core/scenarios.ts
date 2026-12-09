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
