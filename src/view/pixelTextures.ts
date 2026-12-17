// Turns the pixel-art grids into Phaser textures, drawn with hard pixel edges.
import Phaser from 'phaser';
import type { Theme, Tile } from '../core/types';
import { THEMES, tileSet } from './places';
import { UNIT_SPRITES, breathe, lookSwap, lunge, floorTile, pitTile, toColors, wallTile, type Grid } from './pixelArt';

/** Whole-number scales so every art pixel is the same size: 24px units ×3, 16px tiles ×5 (= one 80px tile). */
export const PIXEL_SCALE = { unit: 3, tile: 5 };

function addGrid(scene: Phaser.Scene, key: string, g: Grid, swap?: Record<string, string>): void {
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.createCanvas(key, g.w, g.h);
  if (!tex) return;
  const ctx = tex.getContext();
  toColors(g, swap).forEach((c, i) => {
    if (!c) return;
    ctx.fillStyle = c;
    ctx.fillRect(i % g.w, Math.floor(i / g.w), 1, 1);
  });
  tex.refresh();
  tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
}

/** A member's own look on the board: its three frames, made the first time they're needed. Returns the base key. */
export function lookTextures(scene: Phaser.Scene, kind: string, look: number): string | null {
  const make = UNIT_SPRITES[kind];
  const swap = lookSwap(look);
  if (!make || !swap) return null;
  const key = `px-${kind}-v${look}`;
  if (!scene.textures.exists(key)) {
    const g = make();
    addGrid(scene, key, g, swap);
    addGrid(scene, `${key}-b`, breathe(g), swap);
    addGrid(scene, `${key}-atk`, lunge(g), swap);
  }
  return key;
}

export function makePixelTextures(scene: Phaser.Scene): void {
  for (const [kind, make] of Object.entries(UNIT_SPRITES)) {
    const g = make();
    addGrid(scene, `px-${kind}`, g);
    addGrid(scene, `px-${kind}-b`, breathe(g));
    addGrid(scene, `px-${kind}-atk`, lunge(g));
  }
  for (let v = 0; v < 4; v++) addGrid(scene, `pxt-floor-${v}`, floorTile(v));
  for (let v = 0; v < 2; v++) addGrid(scene, `pxt-wall-${v}`, wallTile(v));
  addGrid(scene, 'pxt-pit', pitTile());
  // Each place's own tiles.
  for (const theme of THEMES) {
    const set = tileSet(theme);
    set.floors.forEach((g, v) => addGrid(scene, `pxt-${theme}-floor-${v}`, g));
    set.walls.forEach((g, v) => addGrid(scene, `pxt-${theme}-wall-${v}`, g));
    addGrid(scene, `pxt-${theme}-pit`, set.pit);
  }
}

/** Which tile texture to use at (x, y): floors and walls vary by position, the same every time. */
export function pixelTileKey(tile: Tile, x: number, y: number, theme: Theme = 'flesh'): string {
  const h = (x * 73 + y * 151 + x * y * 7) % 97;
  if (tile === 'wall') return `pxt-${theme}-wall-${h % 2}`;
  if (tile === 'pit') return `pxt-${theme}-pit`;
  // The plainer floors are more common; the ones with props turn up now and then.
  const v = h % 7;
  return `pxt-${theme}-floor-${v < 5 ? v % 2 : v === 5 ? 2 : 3}`;
}
