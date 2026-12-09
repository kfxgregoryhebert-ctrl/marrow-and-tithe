// Placeholder unit art, drawn in code so the build has no image files.
// Swap these for real sprites later by loading images under the same keys.
import Phaser from 'phaser';
import type { UnitKind } from '../core/types';

export const TEX = 128; // texture size; tokens are scaled down to fit a tile

const BONE = 0xd9cbb4;
const DARK = 0x2a1d19;
const BRUISE = 0x7a5070;
const BRUISE_DARK = 0x1a0f14;
const ICHOR = 0xf0b72f;
const RUST = 0x7d2f2a;
const CHALK = 0xcfc6b8;

type Draw = (g: Phaser.GameObjects.Graphics) => void;
const s = (n: number) => (n / 40) * TEX; // author in a 40-unit box like the prototype's SVGs

const pts = (...xy: number[]) => {
  const out: Phaser.Math.Vector2[] = [];
  for (let i = 0; i < xy.length; i += 2) out.push(new Phaser.Math.Vector2(s(xy[i]), s(xy[i + 1])));
  return out;
};

const DRAW: Record<UnitKind, Draw> = {
  warden: (g) => {
    g.fillStyle(BONE).lineStyle(s(2), DARK);
    const shield = pts(20, 4, 34, 9, 34, 20, 31, 28, 20, 37, 9, 28, 6, 20, 6, 9);
    g.fillPoints(shield, true).strokePoints(shield, true);
    g.lineStyle(s(3), 0x6b5246).lineBetween(s(20), s(9), s(20), s(33)).lineBetween(s(12), s(18), s(28), s(18));
  },
  leech: (g) => {
    g.fillStyle(BONE).lineStyle(s(2), DARK);
    g.fillCircle(s(20), s(26), s(12)).strokeCircle(s(20), s(26), s(12));
    const tip = pts(20, 3, 30, 20, 10, 20);
    g.fillPoints(tip, true);
    g.fillStyle(ICHOR).fillCircle(s(20), s(26), s(5));
  },
  tithe: (g) => {
    g.fillStyle(BONE).lineStyle(s(2), DARK).fillCircle(s(20), s(20), s(15)).strokeCircle(s(20), s(20), s(15));
    g.lineStyle(s(3), DARK).strokeCircle(s(15), s(15), s(5.5));
    g.beginPath().arc(s(22), s(25), s(5), Math.PI * 1.2, Math.PI * 0.6, false).strokePath();
  },
  husk: (g) => {
    g.fillStyle(0x8a6a7f).lineStyle(s(2), BRUISE_DARK);
    g.fillRoundedRect(s(14), s(26), s(12), s(9), s(2)).strokeRoundedRect(s(14), s(26), s(12), s(9), s(2));
    g.fillCircle(s(20), s(18), s(13)).strokeCircle(s(20), s(18), s(13));
    g.fillStyle(BRUISE_DARK).fillCircle(s(15), s(18), s(3.5)).fillCircle(s(25), s(18), s(3.5));
  },
  spitter: (g) => {
    g.fillStyle(BRUISE).lineStyle(s(2), BRUISE_DARK).fillEllipse(s(20), s(21), s(30), s(26)).strokeEllipse(s(20), s(21), s(30), s(26));
    g.fillStyle(BRUISE_DARK).fillEllipse(s(20), s(23), s(16), s(12));
    g.lineStyle(s(1.5), 0xe8dccb).strokePoints(pts(14, 19, 16, 22, 18, 19, 20, 22, 22, 19, 24, 22, 26, 19));
    g.fillStyle(0x9bbf3a).fillCircle(s(30), s(10), s(3));
  },
  penitent: (g) => {
    g.fillStyle(CHALK).lineStyle(s(2), BRUISE_DARK);
    g.fillRect(s(7), s(20), s(26), s(17)).strokeRect(s(7), s(20), s(26), s(17));
    g.fillCircle(s(20), s(17), s(13)).strokeCircle(s(20), s(17), s(13));
    g.fillRect(s(8), s(18), s(24), s(18));
    g.fillStyle(BRUISE_DARK).fillEllipse(s(20), s(20), s(14), s(18));
    g.fillStyle(CHALK).fillCircle(s(17), s(19), s(1.5)).fillCircle(s(23), s(19), s(1.5));
  },
  inquisitor: (g) => {
    g.fillStyle(RUST).lineStyle(s(2), BRUISE_DARK);
    const mitre = pts(8, 36, 8, 16, 20, 4, 32, 16, 32, 36);
    g.fillPoints(mitre, true).strokePoints(mitre, true);
    g.lineStyle(s(3), ICHOR).lineBetween(s(20), s(10), s(20), s(30)).lineBetween(s(14), s(17), s(26), s(17));
  },
};

export function makeUnitTextures(scene: Phaser.Scene): void {
  for (const kind of Object.keys(DRAW) as UnitKind[]) {
    const key = `unit-${kind}`;
    if (scene.textures.exists(key)) continue;
    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    DRAW[kind](g);
    g.generateTexture(key, TEX, TEX);
    g.destroy();
  }
}
