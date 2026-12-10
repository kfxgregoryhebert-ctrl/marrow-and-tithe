// Turns the pixel-art grids into Phaser textures, drawn with hard pixel edges.
import Phaser from 'phaser';
import type { Tile } from '../core/types';
import { UNIT_SPRITES, breathe, lunge, floorTile, pitTile, toColors, wallTile, type Grid } from './pixelArt';

/** Whole-number scales so every art pixel is the same size: 24px units ×3, 16px tiles ×5 (= one 80px tile). */
export const PIXEL_SCALE = { unit: 3, tile: 5 };

function addGrid(scene: Phaser.Scene, key: string, g: Grid): void {
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.createCanvas(key, g.w, g.h);
  if (!tex) return;
  const ctx = tex.getContext();
  toColors(g).forEach((c, i) => {
    if (!c) return;
    ctx.fillStyle = c;
    ctx.fillRect(i % g.w, Math.floor(i / g.w), 1, 1);
  });
  tex.refresh();
  tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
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
}

/** Which tile texture to use at (x, y): floors and walls vary by position, the same every time. */
export function pixelTileKey(tile: Tile, x: number, y: number): string {
  const h = (x * 73 + y * 151 + x * y * 7) % 97;
  if (tile === 'wall') return `pxt-wall-${h % 2}`;
  if (tile === 'pit') return 'pxt-pit';
  return `pxt-floor-${h % 4}`;
}
