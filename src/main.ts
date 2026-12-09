import Phaser from 'phaser';
import './style.css';
import { DEFAULT_SEED, RIB_HOLLOW } from './core/scenarios';
import type { BattleState } from './core/types';
import { BattleScene, TILE } from './view/BattleScene';
import { Controller } from './view/controller';
import { bindPanel } from './view/panel';

const scene = new BattleScene();
const size = TILE * RIB_HOLLOW.map.length;

new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'board',
  width: size,
  height: size,
  backgroundColor: '#0b0807',
  scene,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.NO_CENTER },
  render: { antialias: true },
  banner: false,
});

// Hot-reload support for the published page: keep the battle across reloads of the same build.
type Hot = { snapshot?: (fn: () => unknown) => void; ready?: (fn: (d: unknown) => void) => void; data?: unknown };
const hot = (window as unknown as { claude?: { hot?: Hot } }).claude?.hot;

scene.whenReady().then(() => {
  const ctl = new Controller(scene, RIB_HOLLOW, DEFAULT_SEED);
  scene.onTileClick = (p) => void ctl.clickTile(p);
  bindPanel(ctl, () => ctl.start());
  hot?.snapshot?.(() => ctl.state);
  const boot = (d: unknown) => {
    const saved = d && typeof d === 'object' && 'units' in d ? (d as BattleState) : undefined;
    ctl.start(saved);
  };
  if (hot?.ready) hot.ready(boot);
  else boot(hot?.data);
});
