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
  gunner: (g) => {
    g.fillStyle(BONE).lineStyle(s(2), DARK).fillCircle(s(20), s(20), s(15)).strokeCircle(s(20), s(20), s(15));
    g.fillStyle(DARK).fillRect(s(8), s(17), s(24), s(5));
    g.fillStyle(ICHOR).fillCircle(s(30), s(19.5), s(2.5));
  },
  binder: (g) => {
    g.fillStyle(CHALK).lineStyle(s(2), DARK).fillCircle(s(20), s(20), s(15)).strokeCircle(s(20), s(20), s(15));
    g.lineStyle(s(3), RUST).lineBetween(s(8), s(24), s(32), s(24));
    g.fillStyle(BRUISE).fillCircle(s(20), s(15), s(4));
  },
  lamplighter: (g) => {
    g.fillStyle(BONE).lineStyle(s(2), DARK).fillCircle(s(20), s(20), s(15)).strokeCircle(s(20), s(20), s(15));
    g.lineStyle(s(3), DARK).lineBetween(s(12), s(32), s(26), s(10));
    g.fillStyle(ICHOR).fillCircle(s(27), s(12), s(4));
  },
  husk: (g) => {
    g.fillStyle(0x8a6a7f).lineStyle(s(2), BRUISE_DARK);
    g.fillRoundedRect(s(14), s(26), s(12), s(9), s(2)).strokeRoundedRect(s(14), s(26), s(12), s(9), s(2));
    g.fillCircle(s(20), s(18), s(13)).strokeCircle(s(20), s(18), s(13));
    g.fillStyle(BRUISE_DARK).fillCircle(s(15), s(18), s(3.5)).fillCircle(s(25), s(18), s(3.5));
  },
  hound: (g) => {
    // A long low hound of bruised flesh, a bone skull reaching forward.
    g.fillStyle(BRUISE).lineStyle(s(2), BRUISE_DARK).fillEllipse(s(17), s(23), s(24), s(12)).strokeEllipse(s(17), s(23), s(24), s(12));
    g.fillStyle(BONE).fillEllipse(s(31), s(18), s(11), s(8)).strokeEllipse(s(31), s(18), s(11), s(8));
    g.lineStyle(s(2.5), BRUISE_DARK).lineBetween(s(9), s(27), s(7), s(36)).lineBetween(s(25), s(27), s(27), s(36));
    g.fillStyle(ICHOR).fillCircle(s(31), s(16.5), s(1.6));
  },
  ringer: (g) => {
    // A great iron bell under a rust yoke.
    g.lineStyle(s(3), RUST).lineBetween(s(8), s(7), s(32), s(7));
    g.fillStyle(0x8e8c84).lineStyle(s(2), DARK);
    const bell = pts(14, 10, 26, 10, 29, 28, 33, 32, 7, 32, 11, 28);
    g.fillPoints(bell, true).strokePoints(bell, true);
    g.fillStyle(DARK).fillCircle(s(20), s(34), s(2.5));
    g.lineStyle(s(1.5), CHALK, 0.8).strokeCircle(s(20), s(22), s(18));
  },
  knife: (g) => {
    // A dark hood and a bright blade, a pouch of stolen gold.
    g.fillStyle(0x4a3326).lineStyle(s(2), DARK);
    const hood = pts(20, 5, 31, 34, 9, 34);
    g.fillPoints(hood, true).strokePoints(hood, true);
    g.fillStyle(0xc99f7f).fillEllipse(s(20), s(16), s(7), s(8));
    g.lineStyle(s(2.5), 0xe8e6de).lineBetween(s(27), s(28), s(35), s(18));
    g.fillStyle(ICHOR).fillCircle(s(9), s(30), s(3.5));
  },
  scab: (g) => {
    g.fillStyle(BRUISE).lineStyle(s(2), BRUISE_DARK).fillEllipse(s(20), s(24), s(30), s(24)).strokeEllipse(s(20), s(24), s(30), s(24));
    g.fillStyle(RUST).fillEllipse(s(14), s(20), s(8), s(5)).fillEllipse(s(25), s(18), s(8), s(5)).fillEllipse(s(21), s(29), s(9), s(5));
    g.fillStyle(ICHOR).fillCircle(s(19), s(23), s(1.5));
  },
  scabling: (g) => {
    g.fillStyle(BRUISE).lineStyle(s(2), BRUISE_DARK).fillEllipse(s(20), s(28), s(18), s(14)).strokeEllipse(s(20), s(28), s(18), s(14));
    g.fillStyle(RUST).fillEllipse(s(17), s(26), s(6), s(4)).fillEllipse(s(24), s(30), s(5), s(3));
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
  pikeman: (g) => {
    // A Baron soldier: kettle helm over a rust tabard, a pike slanting behind.
    g.lineStyle(s(2.5), 0x8a7a63).lineBetween(s(31), s(3), s(12), s(37));
    g.fillStyle(0xb7b0a2).fillTriangle(s(31), s(1), s(34), s(6), s(28), s(6));
    g.fillStyle(RUST).lineStyle(s(2), BRUISE_DARK);
    g.fillRoundedRect(s(10), s(20), s(20), s(17), s(3)).strokeRoundedRect(s(10), s(20), s(20), s(17), s(3));
    g.fillStyle(0x9a948a).fillEllipse(s(20), s(15), s(24), s(8)).strokeEllipse(s(20), s(15), s(24), s(8));
    g.fillCircle(s(20), s(12), s(7));
    g.fillStyle(BRUISE_DARK).fillRect(s(15), s(17), s(10), s(3));
  },
  hireling: (g) => {
    // A Lantern hireling: dark coat, iron cap, a gold lamp badge, a pike.
    g.lineStyle(s(2.5), 0x8a7a63).lineBetween(s(31), s(3), s(12), s(37));
    g.fillStyle(0xb7b0a2).fillTriangle(s(31), s(1), s(34), s(6), s(28), s(6));
    g.fillStyle(0x3d1612).lineStyle(s(2), DARK);
    g.fillRoundedRect(s(10), s(20), s(20), s(17), s(3)).strokeRoundedRect(s(10), s(20), s(20), s(17), s(3));
    g.fillStyle(0xc99f7f).fillCircle(s(20), s(14), s(6)).strokeCircle(s(20), s(14), s(6));
    g.fillStyle(0x5f5d57).fillEllipse(s(20), s(9), s(14), s(6));
    g.fillStyle(ICHOR).fillRect(s(15), s(23), s(4), s(5));
  },
  churchPike: (g) => {
    g.lineStyle(s(2.5), 0x8a7a63).lineBetween(s(31), s(3), s(12), s(37));
    g.fillStyle(0xb7b0a2).fillTriangle(s(31), s(1), s(34), s(6), s(28), s(6));
    g.fillStyle(0x1e1412).lineStyle(s(2), DARK);
    g.fillRoundedRect(s(10), s(20), s(20), s(17), s(3)).strokeRoundedRect(s(10), s(20), s(20), s(17), s(3));
    g.fillStyle(0x9a948a).fillCircle(s(20), s(12), s(7)).strokeCircle(s(20), s(12), s(7));
    g.fillStyle(ICHOR).fillCircle(s(20), s(27), s(2.5));
  },
  cart: (g) => {
    g.fillStyle(0x6b4c36).lineStyle(s(2), DARK);
    g.fillRect(s(4), s(18), s(32), s(10)).strokeRect(s(4), s(18), s(32), s(10));
    g.fillStyle(CHALK).fillEllipse(s(20), s(17), s(30), s(14));
    g.fillStyle(0x2e1f17).fillCircle(s(10), s(31), s(4)).fillCircle(s(30), s(31), s(4));
  },
  barrel: (g) => {
    g.fillStyle(0x6b4c36).lineStyle(s(2), DARK);
    g.fillEllipse(s(20), s(22), s(20), s(26)).strokeEllipse(s(20), s(22), s(20), s(26));
    g.fillStyle(ICHOR).fillEllipse(s(20), s(11), s(16), s(5));
  },
  statue: (g) => {
    // A kneeling chalk figure.
    g.fillStyle(CHALK).lineStyle(s(2), 0x5f574c);
    const body = pts(10, 36, 14, 18, 26, 18, 30, 36);
    g.fillPoints(body, true).strokePoints(body, true);
    g.fillCircle(s(20), s(12), s(6)).strokeCircle(s(20), s(12), s(6));
  },
  chanter: (g) => {
    // A thin pale pilgrim, mouth open in song, ringed by the Quiet.
    g.lineStyle(s(1.5), 0xb9a6d1, 0.9).strokeCircle(s(20), s(19), s(17));
    g.fillStyle(CHALK).lineStyle(s(2), BRUISE_DARK);
    const robe = pts(20, 6, 30, 36, 10, 36);
    g.fillPoints(robe, true).strokePoints(robe, true);
    g.fillCircle(s(20), s(13), s(7)).strokeCircle(s(20), s(13), s(7));
    g.fillStyle(BRUISE_DARK).fillEllipse(s(20), s(15), s(4), s(5)).fillCircle(s(17.5), s(11.5), s(1.2)).fillCircle(s(22.5), s(11.5), s(1.2));
  },
  tapper: (g) => {
    // A tapper crouched over his bucket of ichor: brown hood, bone face, a gold-filled pail.
    g.fillStyle(0x5a4636).lineStyle(s(2), DARK);
    const body = pts(9, 36, 12, 18, 28, 18, 31, 36);
    g.fillPoints(body, true).strokePoints(body, true);
    g.fillStyle(0x6b5442).fillCircle(s(20), s(14), s(8)).strokeCircle(s(20), s(14), s(8));
    g.fillStyle(BONE).fillCircle(s(20), s(15), s(5));
    g.fillStyle(0x8a7a63).fillRect(s(22), s(26), s(12), s(11)).strokeRect(s(22), s(26), s(12), s(11));
    g.fillStyle(ICHOR).fillRect(s(23), s(27), s(10), s(3));
  },
  wren: (g) => {
    // The Baron's daughter: a small rust dress, a pale face, chalk-white hands.
    g.fillStyle(0x7a2f26).lineStyle(s(2), DARK);
    const dress = pts(13, 36, 16, 18, 24, 18, 27, 36);
    g.fillPoints(dress, true).strokePoints(dress, true);
    g.fillStyle(0x2e1f17).fillCircle(s(20), s(12), s(6)).strokeCircle(s(20), s(12), s(6));
    g.fillStyle(0xc99f7f).fillCircle(s(20), s(13), s(4));
    g.fillStyle(CHALK).fillCircle(s(13), s(28), s(2.5)).fillCircle(s(27), s(28), s(2.5));
  },
  chalkMother: (g) => {
    // The Pilgrims' leader: a broad chalk figure under a halo of ichor-gold.
    g.lineStyle(s(2), ICHOR).strokeEllipse(s(20), s(7), s(22), s(6));
    g.fillStyle(0xe8e2d6).lineStyle(s(2), BRUISE_DARK);
    g.fillRoundedRect(s(5), s(20), s(30), s(18), s(4)).strokeRoundedRect(s(5), s(20), s(30), s(18), s(4));
    g.fillCircle(s(20), s(19), s(12)).strokeCircle(s(20), s(19), s(12));
    g.fillRect(s(6), s(21), s(28), s(15));
    g.fillStyle(BRUISE_DARK).fillEllipse(s(20), s(21), s(12), s(15));
    g.fillStyle(ICHOR).fillCircle(s(17), s(19), s(1.6)).fillCircle(s(23), s(19), s(1.6));
    g.lineStyle(s(1.2), 0xb0a796).lineBetween(s(10), s(26), s(13), s(34)).lineBetween(s(30), s(25), s(27), s(33));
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
