// Renders every battle map's painted board, as it starts and after a few Spasms, to image files for
// review (and three boards from each set of pieces): `npx vite-node scripts/boards.ts <out-dir>`. Writes one .ppm per board plus index.json.
import { mkdirSync, writeFileSync } from 'fs';
import { MAPS } from '../src/core/scenarios';
import { PIECE_SETS, buildLayout, type PieceSet } from '../src/core/pieces';
import type { Theme, Tile } from '../src/core/types';
import { paintBoard } from '../src/view/boardPainter';
import { PALETTE, toColors } from '../src/view/pixelArt';

const out = process.argv[2] ?? 'boards';
mkdirSync(out, { recursive: true });
const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const index: { file: string; label: string }[] = [];

function seedOf(tiles: Tile[][]): number {
  let seed = 7;
  tiles.forEach((row, y) => row.forEach((t, x) => t === 'wall' && (seed = (seed * 31 + x * 17 + y * 131) % 2147483647)));
  return seed;
}

function write(name: string, label: string, theme: Theme, tiles: Tile[][]) {
  const g = paintBoard(theme, tiles, seedOf(tiles));
  if (!g) return;
  const cols = toColors(g);
  const buf = Buffer.alloc(g.w * g.h * 3);
  cols.forEach((c, i) => hex(c || PALETTE.D).forEach((v, k) => (buf[i * 3 + k] = v)));
  writeFileSync(`${out}/${name}.ppm`, Buffer.concat([Buffer.from(`P6 ${g.w} ${g.h} 255\n`), buf]));
  index.push({ file: `${name}.ppm`, label });
}

for (const m of MAPS) {
  const theme = m.theme ?? 'flesh';
  const tiles: Tile[][] = m.map.map((row) => [...row].map((ch) => (ch === '#' ? 'wall' : ch === 'O' ? 'pit' : 'floor')));
  write(`${m.id}-start`, `${m.name} (${theme})`, theme, tiles);
  // After a few Spasms: some floor turned to pit, some cracked, picked the same way every time.
  const later = tiles.map((r) => [...r]);
  let k = 0;
  later.forEach((row, y) => row.forEach((t, x) => {
    if (t !== 'floor') return;
    const h = (x * 37 + y * 101 + x * y * 13) % 23;
    if (h === 0 || h === 11) later[y][x] = 'pit';
    else if (h === 5 || h === 17) later[y][x] = 'crack';
    k++;
  }));
  write(`${m.id}-later`, `${m.name}, after Spasms`, theme, later);
}
// A few boards put together from each set's pieces.
for (const set of Object.keys(PIECE_SETS) as PieceSet[]) {
  let n = 1;
  const rand = () => ((n = (n * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  for (let i = 0; i < 3; i++) {
    const b = buildLayout(set, rand);
    const tiles: Tile[][] = b.map.map((row) => [...row].map((ch) => (ch === '#' ? 'wall' : ch === 'O' ? 'pit' : 'floor')));
    write(`pieced-${set}-${i}`, `${b.name} (pieced ${set})`, b.theme ?? 'flesh', tiles);
  }
}
writeFileSync(`${out}/index.json`, JSON.stringify(index));
console.log(`${index.length} boards in ${out}`);
