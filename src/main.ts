import Phaser from 'phaser';
import './fonts.css';
import './style.css';
import { bindGamepad } from './gamepad';
import { actionFor, bindKey, resetKeys, type KeyAction } from './keys';
import { bindGameFeel, showSplash } from './gameFeel';
import { bindPause } from './view/pause';
import { initTermTips } from './view/termTip';
import { canFullscreen, hydrateFromDisk, isDesktop, isFullscreen, openSavesFolder, reportDeeds, savesPath, setWindowSize, toggleFullscreen } from './desktop';
import { deedsFrom } from './core/achievements';
import { loadHall } from './hallStore';
import { App } from './app';
import { loadSettings, saveSettings, sound, type Sfx } from './audio';
import { ABILITIES, RULES, SQUAD } from './core/data';
import type { AbilityId, GameEvent } from './core/types';
import { BattleScene, TILE } from './view/BattleScene';
import { Controller } from './view/controller';
import { statusCard, bindPanel } from './view/panel';
import { unitAt } from './core/board';
import { ICHOR_TIP, SPASM_TIP } from './view/tips';
import { settingsHtml, type SettingsView } from './view/settings';
import { readSaveFile, saveFileName, saveFileText } from './saveFile';
import type { SaveData } from './app';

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
  // All sound is the game's own (audio.ts); Phaser's sound system isn't in the build.
  audio: { noAudio: true },
  banner: false,
});

bindGamepad();
bindGameFeel();
bindPause(() => document.getElementById('menu-btn')!.click());
initTermTips();

// Hot-reload support for the published page: keep the company across reloads of the same build.
type Hot = { snapshot?: (fn: () => unknown) => void; ready?: (fn: (d: unknown) => void) => void; data?: unknown };
const hot = (window as unknown as { claude?: { hot?: Hot } }).claude?.hot;

/** Which sound each battle event makes. */
/** The sound of each class's actions. */
const CLASS_SOUND: Record<AbilityId, Sfx> = {
  strike: 'bone', shove: 'bone', slam: 'bone',
  drain: 'leech', mend: 'leech',
  hook: 'chain', lash: 'chain', toll: 'chain',
  bolt: 'gun', burst: 'gun',
  hush: 'chalk', takeChalk: 'chalk',
  pole: 'lamp', turn: 'lamp', flare: 'lamp',
};

function sfxFor(e: GameEvent): Sfx | Sfx[] | null {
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
      // Each class has its own voice; an Ichor ability adds the Ichor's ring.
      return ABILITIES[e.ability].ichor || e.power ? [CLASS_SOUND[e.ability], 'ichor'] : CLASS_SOUND[e.ability];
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
    case 'rallied':
      return 'spawn';
    case 'tolled':
      return 'bell';
    case 'graze':
      return 'hit';
    case 'stolen':
      return 'steal';
    case 'split':
      return 'split';
    case 'round':
      return 'beat';
    case 'phase':
      return null; // the aftermath plays the end of a battle
    default:
      return null;
  }
}

sound.enabled = loadSettings().sound;
scene.art = loadSettings().art;

// How to play: an overlay over any screen.
let helpFrom: HTMLElement | null = null;
const help = (open: boolean) => {
  if (open === document.body.classList.contains('help-open')) return;
  document.body.classList.toggle('help-open', open);
  // Keyboard focus goes into the guide, and back to where it was when it closes.
  if (open) {
    helpFrom = document.activeElement as HTMLElement | null;
    document.getElementById('help-close')?.focus();
  } else helpFrom?.focus();
};
document.getElementById('help-btn')!.addEventListener('click', () => help(true));
document.getElementById('help-close')!.addEventListener('click', () => help(false));
document.getElementById('help-back')!.addEventListener('click', () => help(false));
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') help(false);
  // Enter in the founder's name writes it in.
  if (e.key === 'Enter' && (e.target as HTMLElement).id === 'founder-name') document.querySelector<HTMLButtonElement>('[data-sign]')?.click();
});
// Browsers allow sound only after a click or tap.
window.addEventListener('pointerdown', () => sound.unlock(), { capture: true });
scene.onEvent = (e) => {
  const s = sfxFor(e);
  for (const x of Array.isArray(s) ? s : s ? [s] : []) sound.play(x);
};

/** The app, once the board is ready (the settings dialog needs it for the save file). */
let appRef: App | null = null;

// On the desktop the saves come off disk first; in a browser that is nothing to wait for.
Promise.all([scene.whenReady(), hydrateFromDisk(), isDesktop ? showSplash() : Promise.resolve()]).then(() => {
  if (isDesktop) {
    applySettings();
    scene.art = loadSettings().art;
    reportDeeds(deedsFrom(loadHall()));
  }
  const ctl = new Controller(scene);
  const app = new App(ctl);
  appRef = app;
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
  // I: everything about the unit under the keyboard's aim, as a press-and-hold shows it.
  // Esc closes the card first (before it can back out of anything else or open the menu).
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !pop.hidden) {
      e.stopImmediatePropagation();
      closePop();
    }
  }, true);
  document.addEventListener('keydown', (e) => {
    if (document.body.dataset.screen !== 'battle' || actionFor(e.key) !== 'info' || e.metaKey || e.ctrlKey || e.altKey) return;
    if (!pop.hidden) return closePop();
    const sel = ctl.selected !== null ? ctl.state.units.find((u) => u.id === ctl.selected) : undefined;
    const p = ctl.cursor ?? (sel ? { x: sel.x, y: sel.y } : null);
    const canvas = document.querySelector<HTMLCanvasElement>('#board canvas');
    if (!p || !canvas) return;
    const r = canvas.getBoundingClientRect();
    scene.onTileHold?.(p, { x: r.left + ((p.x + 0.5) / ctl.state.width) * r.width, y: r.top + ((p.y + 0.5) / ctl.state.height) * r.height });
    popState = 'open';
  });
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
    // The music tightens when the fight turns dangerous: someone low, or a Spasm due; more when someone is about to fall.
    const s = ctl.state;
    if (document.body.dataset.screen !== 'battle' || s.phase !== 'player') return sound.setTension(0);
    const squad = s.units.filter((u) => u.side === 'squad' && !u.dead && u.kind in SQUAD);
    const brink = squad.some((u) => u.hp <= 2 || u.quieting >= RULES.maxQuieting - 1);
    const low = squad.some((u) => u.hp <= u.maxHp * 0.35) || s.spasmIn === 1;
    sound.setTension(brink ? 2 : low ? 1 : 0);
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
    // With larger text the page is zoomed: its own pixels are bigger, so the same room holds fewer of them.
    const zoom = parseFloat(cs.getPropertyValue('--zoom')) || 1;
    root.style.setProperty('--app-h', `${Math.max(320, Math.floor(h / zoom))}px`);
    // A page that can't scroll must start at the top.
    if (document.body.dataset.screen === 'battle' || document.body.dataset.fit !== undefined) window.scrollTo(0, 0);
  };
  fitHeight();
  window.addEventListener('resize', fitHeight);
  window.visualViewport?.addEventListener('resize', fitHeight);
  new MutationObserver(fitHeight).observe(document.body, { attributes: true, attributeFilter: ['data-screen', 'data-fit'] });
}

// ---- Settings: one dialog over any screen -------------------------------------------------------

const SPEEDS = { normal: 1, fast: 0.45, slow: 2 } as const;
const TEXT_ZOOM = { normal: 1, large: 1.15, larger: 1.3 } as const;

/** Put every setting into effect: speed, sound, motion and text size. */
function applySettings(): void {
  const st = loadSettings();
  scene.speed = SPEEDS[st.speed ?? 'normal'] ?? 1;
  sound.setEnabled(st.sound);
  sound.setVolume(st.volume ?? 80);
  sound.setMix(st.music ?? 100, st.effects ?? 100);
  document.body.classList.toggle('reduce-motion', st.motion === 'reduce');
  // Larger text zooms the whole page; the fitted pages divide their height by it (see fitHeight).
  const z = TEXT_ZOOM[st.textSize ?? 'normal'] ?? 1;
  const root = document.documentElement;
  root.style.zoom = z === 1 ? '' : String(z);
  root.style.setProperty('--zoom', String(z));
  window.dispatchEvent(new Event('resize'));
}
applySettings();

// The viewer's file saving, when this page is opened in one that offers it; elsewhere a plain download.
type Downloads = { save(r: { filename: string; data: string }): Promise<{ status: string }> };
let downloads: Downloads | null = null;
{
  const host = (window as unknown as { claude?: { use?: (n: string) => Promise<unknown> } }).claude;
  host?.use?.('downloads').then((d) => (downloads = (d as Downloads | null) ?? null)).catch(() => {});
}

{
  const dlg = document.getElementById('settings')!;
  const back = document.getElementById('settings-back')!;
  let view: Omit<SettingsView, 'settings' | 'canFullscreen' | 'isFullscreen' | 'company'> = {};
  let pendingSave: SaveData | null = null;
  let opener: HTMLElement | null = null;

  const who = (d: SaveData | null) => {
    if (!d) return null;
    const c = d.campaign;
    const where = c.phase === 'complete' ? 'Act 1 complete' : c.phase === 'over' ? 'fallen' : `day ${c.day}`;
    return `${c.founder ?? 'the Tally'} (${where})`;
  };
  let savesFolder = '';
  let fullNow = false;
  void isFullscreen().then((f) => (fullNow = f));
  void savesPath().then((p) => (savesFolder = p));
  const render = () => {
    const keep = (document.activeElement as HTMLElement | null)?.dataset;
    const focusKey = keep ? Object.entries(keep).map(([k, v]) => `[data-${k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase())}="${v}"]`).join('') : '';
    const save = (appRef?.companySave() ?? null);
    dlg.innerHTML = settingsHtml({
      ...view,
      settings: loadSettings(),
      canFullscreen: canFullscreen(),
      isFullscreen: fullNow,
      company: save && save.campaign.founder ? save.campaign.founder : save ? 'the company' : null,
      savesFolder,
    });
    // Keep the keyboard where it was across a re-render.
    if (focusKey) (dlg.querySelector<HTMLElement>(focusKey) ?? null)?.focus();
  };
  const open = (keys = false) => {
    opener = document.activeElement as HTMLElement | null;
    view = {};
    pendingSave = null;
    render();
    dlg.hidden = false;
    document.body.classList.add('settings-open');
    if (keys) dlg.querySelector('.set-keys')?.scrollIntoView({ block: 'start' });
    else dlg.scrollTop = 0;
    dlg.querySelector<HTMLElement>('[data-set-close]')?.focus();
  };
  const close = () => {
    dlg.hidden = true;
    document.body.classList.remove('settings-open');
    opener?.focus?.();
  };
  const note = (text: string, bad = false) => {
    view = { ...view, note: { text, bad } };
    render();
  };

  document.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('[data-open-settings]')) open();
  });
  back.addEventListener('click', close);
  document.addEventListener('keydown', (e) => {
    const typing = (e.target as HTMLElement).closest?.('input[type=text], input:not([type]), textarea');
    // Changing a battle key: the next key pressed is the new one (Esc keeps the old).
    if (view.listening && !dlg.hidden) {
      e.preventDefault();
      e.stopImmediatePropagation();
      const which = view.listening;
      view = { ...view, listening: undefined };
      if (e.key !== 'Escape' && !bindKey(which, e.key)) view = { ...view, note: { text: `${e.key === ' ' ? 'Space' : e.key} already does something fixed. Choose a letter or a number from 4 to 9.`, bad: true } };
      return render();
    }
    if (e.key === 'Escape' && !dlg.hidden) {
      e.stopImmediatePropagation();
      close();
    } else if (e.key === '?' && !typing && dlg.hidden) {
      e.preventDefault();
      open(true);
    }
  }, true);
  document.addEventListener('fullscreenchange', () => {
    fullNow = !!document.fullscreenElement || fullNow;
    if (!isDesktop) fullNow = !!document.fullscreenElement;
    if (!dlg.hidden) render();
  });

  dlg.addEventListener('input', (e) => {
    const r = (e.target as HTMLElement).closest<HTMLInputElement>('[data-set-volume]');
    if (!r) return;
    const st = loadSettings();
    const which = r.dataset.setVolume as 'volume' | 'music' | 'effects';
    st[which] = Number(r.value);
    saveSettings(st);
    sound.setVolume(st.volume ?? 80);
    sound.setMix(st.music ?? 100, st.effects ?? 100);
    const out = r.parentElement?.querySelector('output');
    if (out) out.textContent = r.value;
  });
  dlg.addEventListener('change', async (e) => {
    const input = (e.target as HTMLElement).closest<HTMLInputElement>('[data-set-file]');
    const file = input?.files?.[0];
    if (!input || !file) return;
    input.value = '';
    const read = readSaveFile(await file.text());
    if (!read.ok) return note(read.why, true);
    const current = (appRef?.companySave() ?? null);
    const playing = current && (current.campaign.phase === 'gate' || current.campaign.phase === 'battle');
    if (playing) {
      pendingSave = read.data;
      view = { pending: { who: who(read.data)!, replaces: who(current)! } };
      return render();
    }
    close();
    appRef?.openSave(read.data);
  });
  dlg.addEventListener('click', async (e) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>('button');
    if (!t || (t as HTMLButtonElement).disabled) return;
    sound.unlock();
    const d = t.dataset;
    const st = loadSettings();
    if (d.setClose !== undefined) return close();
    if (d.set) {
      if (d.set === 'sound') st.sound = d.val === 'on';
      else if (d.set === 'speed') st.speed = d.val as typeof st.speed;
      else if (d.set === 'textSpeed') st.textSpeed = d.val as typeof st.textSpeed;
      else if (d.set === 'chatter') st.chatter = d.val as typeof st.chatter;
      else if (d.set === 'textSize') st.textSize = d.val as typeof st.textSize;
      else if (d.set === 'motion') st.motion = d.val as typeof st.motion;
      else if (d.set === 'art') {
        st.art = d.val as typeof st.art;
        scene.setArt(st.art);
      }
      saveSettings(st);
      applySettings();
      sound.play('ui');
      return render();
    }
    if (d.setFullscreen !== undefined) {
      fullNow = await toggleFullscreen();
      return render();
    }
    if (d.setWindow) {
      const [w, h] = d.setWindow.split('x').map(Number);
      await setWindowSize(w, h);
      fullNow = false;
      return render();
    }
    if (d.setSavesFolder !== undefined) return openSavesFolder();
    if (d.setKey) {
      view = { ...view, listening: d.setKey as KeyAction, note: undefined };
      return render();
    }
    if (d.setKeysReset !== undefined) {
      resetKeys();
      return render();
    }
    if (d.setTips !== undefined) {
      st.tips = [];
      st.guideDone = false;
      saveSettings(st);
      return note('The tips will show again as things come up, and the guide in the next first battle.');
    }
    if (d.setImport !== undefined) return dlg.querySelector<HTMLInputElement>('[data-set-file]')?.click();
    if (d.setImportNo !== undefined) {
      pendingSave = null;
      view = {};
      return render();
    }
    if (d.setImportYes !== undefined && pendingSave) {
      const data = pendingSave;
      pendingSave = null;
      close();
      appRef?.openSave(data);
      return;
    }
    if (d.setExport !== undefined) {
      const data = (appRef?.companySave() ?? null);
      if (!data) return;
      const filename = saveFileName(data);
      const text = saveFileText(data);
      if (downloads) {
        try {
          await downloads.save({ filename, data: text });
          note(`Saved as “${filename}”.`);
        } catch (err) {
          const code = (err as { code?: string }).code;
          if (code === 'declined') note('Not saved.');
          else if (code === 'rate_limited') note('A save is already waiting for an answer. Try again in a moment.', true);
          else note('Files can\'t be saved here. Open the game in a browser or on a computer to save it.', true);
        }
        return;
      }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
      a.download = filename;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
      note(`Saving “${filename}” to your downloads.`);
    }
  });
}
