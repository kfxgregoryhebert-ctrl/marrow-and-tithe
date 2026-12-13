import Phaser from 'phaser';
import './style.css';
import { App } from './app';
import { loadSettings, saveSettings, sound, type Sfx } from './audio';
import { ABILITIES } from './core/data';
import type { GameEvent } from './core/types';
import { BattleScene, TILE } from './view/BattleScene';
import { Controller } from './view/controller';
import { statusCard, bindPanel } from './view/panel';
import { unitAt } from './core/board';
import { ICHOR_TIP, SPASM_TIP } from './view/tips';

const scene = new BattleScene();
const size = TILE * 8; // most maps are 8×8; the scene resizes for wider ones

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

/** Which sound each battle event makes. */
function sfxFor(e: GameEvent): Sfx | null {
  switch (e.type) {
    case 'move':
    case 'enemyMove':
      return 'move';
    case 'bump':
    case 'damage':
      return 'hit';
    case 'strikeLands':
      return 'strike';
    case 'heal':
      return 'heal';
    case 'death':
      return e.cause === 'fell' ? 'fall' : e.cause === 'quiet' ? 'quiet' : e.cause === 'fled' || e.cause === 'taken' ? null : 'death';
    case 'quieting':
      return e.byEnemy ? 'quiet' : null;
    case 'ability':
      return ABILITIES[e.ability].ichor ? 'ichor' : null;
    case 'collapse':
      return 'spasm';
    case 'barrelLost':
      return 'fall';
    case 'valve':
    case 'barrel':
    case 'ichorGain':
      return 'ichor';
    case 'crack':
      return 'crack';
    case 'spawn':
      return 'spawn';
    case 'phase':
      return null; // the aftermath plays the end of a battle
    default:
      return null;
  }
}

sound.enabled = loadSettings().sound;
scene.art = loadSettings().art;

// The pixel-art sample can be switched off to compare with the original drawn art.
const artBtn = document.getElementById('art-btn')!;
const showArt = () => (artBtn.textContent = `Art: ${scene.art === 'pixel' ? 'pixel' : 'old'}`);
showArt();
artBtn.addEventListener('click', () => {
  const st = loadSettings();
  st.art = st.art === 'pixel' ? 'classic' : 'pixel';
  saveSettings(st);
  scene.setArt(st.art);
  showArt();
});
// Battle animation speed.
const speedBtn = document.getElementById('speed-btn')!;
const SPEEDS = { normal: 1, fast: 0.45, slow: 2 } as const;
const applySpeed = () => {
  const s = loadSettings().speed ?? 'normal';
  scene.speed = SPEEDS[s] ?? 1;
  speedBtn.textContent = `Speed: ${s}`;
};
applySpeed();
speedBtn.addEventListener('click', () => {
  const st = loadSettings();
  st.speed = st.speed === 'normal' ? 'fast' : st.speed === 'fast' ? 'slow' : 'normal';
  saveSettings(st);
  applySpeed();
});
// How to play: an overlay over any screen.
const help = (open: boolean) => document.body.classList.toggle('help-open', open);
document.getElementById('help-btn')!.addEventListener('click', () => help(true));
document.getElementById('help-close')!.addEventListener('click', () => help(false));
document.getElementById('help-back')!.addEventListener('click', () => help(false));
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') help(false);
  // Enter in the founder's name writes it in.
  if (e.key === 'Enter' && (e.target as HTMLElement).id === 'founder-name') document.querySelector<HTMLButtonElement>('[data-sign]')?.click();
});
// On a phone in battle the header's links fold into a Menu button.
const header = document.querySelector('.site-head')!;
const menuBtn = document.getElementById('hdr-menu')!;
menuBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  menuBtn.setAttribute('aria-expanded', String(header.classList.toggle('menu-open')));
});
document.addEventListener('click', (e) => {
  if (!header.classList.contains('menu-open') || (e.target as HTMLElement).closest('#hdr-menu')) return;
  header.classList.remove('menu-open');
  menuBtn.setAttribute('aria-expanded', 'false');
});
// Browsers allow sound only after a click or tap.
window.addEventListener('pointerdown', () => sound.unlock(), { capture: true });
scene.onEvent = (e) => {
  const s = sfxFor(e);
  if (s) sound.play(s);
};

scene.whenReady().then(() => {
  const ctl = new Controller(scene);
  const app = new App(ctl);
  scene.onTileClick = (p, touch) => {
    if (document.body.dataset.screen === 'battle') void ctl.clickTile(p, touch);
  };
  scene.onTileHover = (p) => {
    if (document.body.dataset.screen === 'battle') ctl.hover(p);
  };
  // Press and hold a unit (right-click with a mouse) for everything about it, in a card by the finger.
  const pop = document.createElement('div');
  pop.id = 'status-pop';
  pop.hidden = true;
  pop.setAttribute('role', 'dialog');
  document.body.append(pop);
  // opening: the finger that opened it is still down. open: the next touch anywhere only closes it.
  let popState: 'closed' | 'opening' | 'open' | 'closing' = 'closed';
  let swallowClickUntil = 0;
  scene.onTileHold = (p, at) => {
    if (document.body.dataset.screen !== 'battle') return;
    const u = unitAt(ctl.state, p);
    const html = u ? statusCard(ctl, u.id) : '';
    if (!html) return;
    pop.innerHTML = html;
    pop.hidden = false;
    navigator.vibrate?.(12);
    const r = pop.getBoundingClientRect();
    const x = Math.max(8, Math.min(window.innerWidth - r.width - 8, at.x - r.width / 2));
    const above = at.y - r.height - 28;
    const y = above > 8 ? above : Math.min(window.innerHeight - r.height - 8, at.y + 28);
    pop.style.left = `${x}px`;
    pop.style.top = `${y}px`;
    popState = 'opening';
  };
  const closePop = () => {
    pop.hidden = true;
    popState = 'closed';
  };
  document.addEventListener('pointerup', (e) => {
    if (popState === 'opening') popState = 'open';
    else if (popState === 'closing') {
      e.stopPropagation();
      closePop();
      swallowClickUntil = performance.now() + 400;
    }
  }, true);
  document.addEventListener('pointerdown', (e) => {
    if (popState !== 'open') return;
    e.stopPropagation();
    popState = 'closing';
  }, true);
  document.addEventListener('click', (e) => {
    if (performance.now() < swallowClickUntil) {
      e.stopPropagation();
      e.preventDefault();
    }
  }, true);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !pop.hidden) closePop();
  });
  ctl.onChange(() => {
    if (ctl.busy || document.body.dataset.screen !== 'battle') closePop();
  });
  bindPanel(ctl);
  app.board = { moment: (won, ms) => scene.endMoment(won, ms), dim: (a) => scene.endDimTo(a), speed: () => scene.speed };
  const sfx = scene.onEvent;
  scene.onEvent = (e) => {
    sfx(e);
    if (e.type === 'crack') app.guide.tip(SPASM_TIP);
    if (e.type === 'quieting' && !e.byEnemy && e.level > 0) app.guide.tip(ICHOR_TIP);
  };
  hot?.snapshot?.(() => app.snapshot());
  if (hot?.ready) hot.ready((d) => app.boot(d));
  else app.boot(hot?.data);
});

// Pages that fit the window (a battle, the report, a scene) size themselves to the room actually left
// for them: the window's height less any padding the host page puts on the root for a phone's notch,
// status bar or its own toolbar. 100dvh alone overflows there and hides the action bar.
{
  const fitHeight = () => {
    const root = document.documentElement;
    const cs = getComputedStyle(root);
    const pad = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
    const h = Math.min(window.innerHeight, window.visualViewport?.height ?? Infinity) - pad;
    root.style.setProperty('--app-h', `${Math.max(320, Math.floor(h))}px`);
    // A page that can't scroll must start at the top.
    if (document.body.dataset.screen === 'battle' || document.body.dataset.fit !== undefined) window.scrollTo(0, 0);
  };
  fitHeight();
  window.addEventListener('resize', fitHeight);
  window.visualViewport?.addEventListener('resize', fitHeight);
  new MutationObserver(fitHeight).observe(document.body, { attributes: true, attributeFilter: ['data-screen', 'data-fit'] });
}
