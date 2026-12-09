import Phaser from 'phaser';
import './style.css';
import { App } from './app';
import { BattleScene, TILE } from './view/BattleScene';
import { Controller } from './view/controller';
import { bindPanel } from './view/panel';

const scene = new BattleScene();
const size = TILE * 8; // every battle map is 8×8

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

// Hot-reload support for the published page: keep the company across reloads of the same build.
type Hot = { snapshot?: (fn: () => unknown) => void; ready?: (fn: (d: unknown) => void) => void; data?: unknown };
const hot = (window as unknown as { claude?: { hot?: Hot } }).claude?.hot;

scene.whenReady().then(() => {
  const ctl = new Controller(scene);
  const app = new App(ctl);
  scene.onTileClick = (p) => {
    if (document.body.dataset.screen === 'battle') void ctl.clickTile(p);
  };
  bindPanel(ctl, () => app.returnFromBattle());
  hot?.snapshot?.(() => app.snapshot());
  if (hot?.ready) hot.ready((d) => app.boot(d));
  else app.boot(hot?.data);
});
