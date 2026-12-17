// Draws the board and plays GameEvents as animations. It owns no rules:
// it reads state from the controller and reports clicked tiles back to it.
import Phaser from 'phaser';
import { ENEMIES, RULES } from '../core/data';
import { unitById } from '../core/board';
import { barrelsLeft } from '../core/battle';
import type { BattleState, EnemyKind, GameEvent, Pos, Unit } from '../core/types';
import { makeUnitTextures, TEX } from './textures';
import { PIXEL_SCALE, lookTextures, makePixelTextures, pixelTileKey } from './pixelTextures';
import { paintBoard } from './boardPainter';
import { lookOf, toColors } from './pixelArt';

export const TILE = 80;
const GAP = 2;
/** Multiplied into the ground's colours so units stand out from it. */
const GROUND_DIM = 0xb4aca4;

const ELITE_COLOR: Record<string, number> = { armoured: 0xc9c0b0, enraged: 0xff6a3d, chanting: 0xb493de };

const C = {
  bg: 0x0b0807,
  floor: 0x3b2723,
  floorAlt: 0x35221e,
  wall: 0xcdbfa6,
  wallShade: 0x9c8b72,
  pit: 0x050303,
  crack: 0xf08a3c,
  crackFill: 0x5a2b18,
  threat: 0xe04a35,
  quiet: 0xa47fd1,
  ichor: 0xf0b72f,
  white: 0xffffff,
  bone: 0xd9cbb4,
  hpBack: 0x4a3732,
};

export interface Highlights {
  tiles: Pos[];
  kind: 'move' | 'target' | null;
  selected: number | null;
  /** The tile being aimed at, and what acting on it would do. */
  aim?: Pos | null;
  forecast?: { events: GameEvent[]; after: BattleState } | null;
  /** Tiles any enemy could strike next round, when the player asks to see them. */
  zone?: Pos[] | null;
  /** The keyboard's aim, drawn on any tile while the keys are in use. */
  cursor?: Pos | null;
  /** Moving a marked person: tiles where a melee strike would still follow and hit them. */
  follow?: Pos[];
}

interface Token {
  root: Phaser.GameObjects.Container;
  sprite: Phaser.GameObjects.Image;
  /** The chalk creeping up a squad member's body with Quieting: a white copy of the sprite, cropped. */
  chalk: Phaser.GameObjects.Image;
  quieting: number;
  hp: Phaser.GameObjects.Graphics;
  badge: Phaser.GameObjects.Text;
}

export class BattleScene extends Phaser.Scene {
  onTileClick: (p: Pos, touch: boolean) => void = () => {};
  /** The mouse moved onto another tile (null: off the board). Touch never hovers. */
  onTileHover: (p: Pos | null) => void = () => {};
  /** A long press (touch) or right-click (mouse) on a tile, with where on screen it happened. */
  onTileHold: (p: Pos, at: { x: number; y: number }) => void = () => {};
  private foreG!: Phaser.GameObjects.Graphics;
  private foreObjs: Phaser.GameObjects.GameObject[] = [];
  private tilesG!: Phaser.GameObjects.Graphics;
  private overlayG!: Phaser.GameObjects.Graphics;
  private dmgTexts: Phaser.GameObjects.Text[] = [];
  private tokens = new Map<number, Token>();
  /** 'pixel' uses the pixel-art sprites and tiles where they exist; 'classic' the original drawn art. */
  art: 'pixel' | 'classic' = 'pixel';
  private tileImgs: Phaser.GameObjects.Image[] = [];
  private idleFrame = 0;
  private pulse?: Phaser.GameObjects.Rectangle;
  private ready!: Promise<void>;
  private markReady!: () => void;

  constructor() {
    super('battle');
    this.ready = new Promise((r) => (this.markReady = r));
  }

  whenReady(): Promise<void> {
    return this.ready;
  }

  create(): void {
    makeUnitTextures(this);
    makePixelTextures(this);
    // The Sleeper's heartbeat: a slow, faint darkening across the whole board, twice in quick succession.
    this.pulse = this.add.rectangle(0, 0, 4000, 4000, 0x5a0f08, 0).setOrigin(0).setDepth(-0.5);
    this.tweens.chain({
      targets: this.pulse,
      loop: -1,
      tweens: [
        { alpha: 0.1, duration: 160, ease: 'Sine.easeOut' },
        { alpha: 0, duration: 260 },
        { alpha: 0.07, duration: 140 },
        { alpha: 0, duration: 900, hold: 900 },
      ],
    });
    // Idle animation: pixel units alternate between two frames, neighbours out of step.
    this.time.addEvent({
      delay: 560,
      loop: true,
      callback: () => {
        this.idleFrame ^= 1;
        for (const [id, t] of this.tokens) {
          const key = t.sprite.texture.key;
          if (!key.startsWith('px-') || key.endsWith('-atk')) continue;
          const base = key.replace(/-b$/, '');
          t.sprite.setTexture((this.idleFrame + id) % 2 ? `${base}-b` : base);
        }
      },
    });
    this.cameras.main.setBackgroundColor(C.bg);
    this.tilesG = this.add.graphics().setDepth(0);
    this.overlayG = this.add.graphics().setDepth(5);
    this.foreG = this.add.graphics().setDepth(14);
    // Read taps straight from the canvas, measuring where it sits at the moment of the tap.
    // Phaser's own pointer mapping caches the canvas position and misses taps once anything
    // above the board changes height (the status bar wrapping on a phone, fonts loading).
    const canvas = this.game.canvas;
    const tileOf = (e: PointerEvent): Pos | null => {
      const r = canvas.getBoundingClientRect();
      if (!r.width || !r.height) return null;
      const x = Math.floor(((e.clientX - r.left) / r.width) * this.scale.width / TILE);
      const y = Math.floor(((e.clientY - r.top) / r.height) * this.scale.height / TILE);
      return { x, y };
    };
    // A mouse acts on press (right button: the status card). A finger acts when lifted, unless it was
    // held down long enough to ask for the status card instead.
    let down: { p: Pos; timer: number; held: boolean } | null = null;
    const cancelHold = () => {
      if (down) window.clearTimeout(down.timer);
      down = null;
    };
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('pointerdown', (e: PointerEvent) => {
      const p = tileOf(e);
      if (!p) return;
      if (e.pointerType === 'mouse') {
        if (e.button === 2) this.onTileHold(p, { x: e.clientX, y: e.clientY });
        else if (e.button === 0) this.onTileClick(p, false);
        return;
      }
      cancelHold();
      const at = { x: e.clientX, y: e.clientY };
      down = { p, held: false, timer: window.setTimeout(() => {
        if (!down) return;
        down.held = true;
        this.onTileHold(p, at);
      }, 450) };
    });
    canvas.addEventListener('pointerup', (e: PointerEvent) => {
      if (e.pointerType === 'mouse' || !down) return;
      const d = down;
      cancelHold();
      const p = tileOf(e);
      if (!d.held && p && p.x === d.p.x && p.y === d.p.y) this.onTileClick(p, true);
    });
    canvas.addEventListener('pointercancel', cancelHold);
    let hovered = '';
    canvas.addEventListener('pointermove', (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') {
        // A finger that slides off its tile is neither a tap nor a hold.
        const p = tileOf(e);
        if (down && !down.held && (!p || p.x !== down.p.x || p.y !== down.p.y)) cancelHold();
        return;
      }
      const p = tileOf(e);
      const k = p ? `${p.x},${p.y}` : '';
      if (k === hovered) return;
      hovered = k;
      this.onTileHover(p);
    });
    canvas.addEventListener('pointerleave', () => {
      hovered = '';
      this.onTileHover(null);
    });
    // Keep the renderer's idea of the canvas size current as the page around it changes.
    new ResizeObserver(() => this.scale.refresh()).observe(canvas.parentElement ?? canvas);
    this.markReady();
  }

  private cx(x: number) {
    return x * TILE + TILE / 2;
  }
  private cy(y: number) {
    return y * TILE + TILE / 2;
  }

  /** Most maps are 8×8, a few are wider: size the canvas and its frame to the map. */
  private fitBoard(s: BattleState): void {
    const w = s.width * TILE;
    const h = s.height * TILE;
    if (this.scale.width === w && this.scale.height === h) return;
    this.scale.setGameSize(w, h);
    this.cameras.main.setSize(w, h);
    const wrap = this.game.canvas.closest<HTMLElement>('.boardwrap');
    if (wrap) {
      // The battle page sizes the board to fit the window from these (see style.css).
      wrap.style.setProperty('--bw', String(s.width));
      wrap.style.setProperty('--bh', String(s.height));
    }
  }

  // ---- Static drawing ------------------------------------------------------

  /** Redraw everything from state. Called after every animation finishes. */
  sync(s: BattleState, h: Highlights): void {
    this.fitBoard(s);
    this.drawTiles(s, h);
    this.drawOverlay(s);
    const alive = new Set<number>();
    for (const u of s.units) {
      if (u.dead) continue;
      alive.add(u.id);
      const t = this.tokens.get(u.id) ?? this.makeToken(u);
      t.root.setPosition(this.cx(u.x), this.cy(u.y)).setAlpha(u.side === 'squad' && u.ap < 1 && s.phase === 'player' ? 0.55 : 1).setScale(1);
      t.sprite.clearTint();
      this.drawHp(t, u);
      t.quieting = u.side === 'squad' ? u.quieting : 0;
      // Squad members' Quieting and Dread show as chalk on the body and pips under the health bar.
      const badge = '';
      if (u.side === 'enemy') {
        // Intent: what this enemy will do next enemy phase, on its own token.
        const st = s.strikes.find((x) => x.by === u.id);
        const label = st ? (st.damage ? `⚔${st.damage}${st.area ? '+' : ''}` : `Q+${st.quieting}`) : '';
        t.badge.setText(label).setVisible(!!label).setColor(st?.damage ? '#ffd9d2' : '#e6d8fb').setBackgroundColor(st?.damage ? '#7a1a10' : '#3e2a5c');
      } else t.badge.setText(badge).setVisible(!!badge);
      t.sprite.setScale(this.tokenScale(u) * (u.id === h.selected ? 1.06 : 1));
      if (u.id === h.selected) t.sprite.setTint(0xfff1c8);
    }
    for (const [id, t] of this.tokens) {
      if (!alive.has(id)) {
        t.root.destroy();
        this.tokens.delete(id);
      }
    }
    this.drawForecast(s, h);
  }

  /**
   * What the aimed action would do, drawn before the player commits (as in Into the Breach):
   * damage and healing on each unit, a skull on anyone it kills, a ghost where pushed units end up,
   * and a cross over any enemy strike it would cancel.
   */
  private drawForecast(s: BattleState, h: Highlights): void {
    const g = this.foreG.clear();
    for (const o of this.foreObjs) o.destroy();
    this.foreObjs = [];
    if (h.aim && h.tiles.some((p) => p.x === h.aim!.x && p.y === h.aim!.y)) {
      const px = h.aim.x * TILE + 4, py = h.aim.y * TILE + 4, w = TILE - 8;
      g.lineStyle(4, h.kind === 'move' ? C.ichor : C.white, 1).strokeRoundedRect(px, py, w, w, 6);
    }
    if (h.cursor) {
      // The keyboard's aim: four white corners, so it reads on any tile and under any highlight.
      const x0 = h.cursor.x * TILE + 2, y0 = h.cursor.y * TILE + 2, w = TILE - 4, k = 18;
      g.lineStyle(5, 0x0b0807, 0.9);
      for (const pass of [0, 1]) {
        if (pass) g.lineStyle(3, C.white, 1);
        g.beginPath().moveTo(x0, y0 + k).lineTo(x0, y0).lineTo(x0 + k, y0).strokePath();
        g.beginPath().moveTo(x0 + w - k, y0).lineTo(x0 + w, y0).lineTo(x0 + w, y0 + k).strokePath();
        g.beginPath().moveTo(x0, y0 + w - k).lineTo(x0, y0 + w).lineTo(x0 + k, y0 + w).strokePath();
        g.beginPath().moveTo(x0 + w - k, y0 + w).lineTo(x0 + w, y0 + w).lineTo(x0 + w, y0 + w - k).strokePath();
      }
    }
    const f = h.forecast;
    if (!f) return;
    const label = (x: number, y: number, text: string, color: string, bg: string) => {
      const t = this.add.text(x, y, text, { fontFamily: 'Alegreya Sans, sans-serif', fontSize: '17px', fontStyle: 'bold', color, backgroundColor: bg, padding: { x: 5, y: 1 } }).setOrigin(0.5).setDepth(16);
      this.foreObjs.push(t);
    };
    for (const u of s.units) {
      if (u.dead) continue;
      const a = f.after.units.find((x) => x.id === u.id);
      if (!a) continue;
      const moved = a.x !== u.x || a.y !== u.y;
      const x0 = this.cx(u.x), y0 = this.cy(u.y);
      if (moved) {
        const x1 = this.cx(a.x), y1 = this.cy(a.y);
        const ang = Math.atan2(y1 - y0, x1 - x0);
        const ex = x1 - Math.cos(ang) * 20, ey = y1 - Math.sin(ang) * 20;
        g.lineStyle(3, C.white, 0.85).lineBetween(x0, y0, ex, ey);
        g.fillStyle(C.white, 0.9).fillTriangle(ex + Math.cos(ang) * 9, ey + Math.sin(ang) * 9, ex + Math.cos(ang + 2.4) * 9, ey + Math.sin(ang + 2.4) * 9, ex + Math.cos(ang - 2.4) * 9, ey + Math.sin(ang - 2.4) * 9);
        const ghost = this.add.image(x1, y1 - 4, this.textureFor(u)).setScale(this.tokenScale(u)).setAlpha(a.dead ? 0.25 : 0.5).setDepth(15);
        this.foreObjs.push(ghost);
      }
      const at = { x: this.cx(a.x), y: this.cy(a.y) };
      const diff = a.hp - u.hp;
      if (a.dead) {
        const cause = a.deathCause === 'fell' ? 'falls' : a.deathCause === 'quiet' ? 'chalk' : '✝';
        label(at.x, at.y - 2, cause === '✝' ? (diff < 0 ? `✝ ${diff}` : '✝') : `✝ ${cause}`, '#fff', '#8a1c10');
      } else if (diff) label(at.x, at.y - TILE / 2 + 14, diff > 0 ? `+${diff}` : `${diff}`, diff > 0 ? '#0d1a0c' : '#fff', diff > 0 ? '#9ad37f' : '#b8321f');
      if (a.quieting > u.quieting && !a.dead) label(at.x + 22, at.y + 18, `Q+${a.quieting - u.quieting}`, '#fff', '#5b3f86');
    }
    // Strikes it would cancel: the attacker dies or is knocked out of its stance.
    for (const st of s.strikes) {
      if (f.after.strikes.some((x) => x.by === st.by)) continue;
      const mx = (this.cx(st.from.x) + this.cx(st.target.x)) / 2, my = (this.cy(st.from.y) + this.cy(st.target.y)) / 2;
      g.lineStyle(5, 0x000000, 0.8).lineBetween(mx - 10, my - 10, mx + 10, my + 10).lineBetween(mx - 10, my + 10, mx + 10, my - 10);
      g.lineStyle(3, C.white, 1).lineBetween(mx - 9, my - 9, mx + 9, my + 9).lineBetween(mx - 9, my + 9, mx + 9, my - 9);
    }
    // Strikes it would turn aside: an arrow from where it would land to where it will.
    for (const e of f.events) {
      if (e.type !== 'strikeTurned') continue;
      const x1 = this.cx(e.from.x), y1 = this.cy(e.from.y), x2 = this.cx(e.to.x), y2 = this.cy(e.to.y);
      g.lineStyle(6, 0x000000, 0.8).lineBetween(x1, y1, x2, y2);
      g.lineStyle(3, C.ichor, 1).lineBetween(x1, y1, x2, y2);
      g.fillStyle(C.ichor, 0.25).fillRect(x2 - TILE / 2 + 4, y2 - TILE / 2 + 4, TILE - 8, TILE - 8);
    }
    const gain = f.after.ichor - s.ichor;
    if (gain > 0) {
      const killer = f.events.find((e) => e.type === 'ichorGain') as Extract<GameEvent, { type: 'ichorGain' }> | undefined;
      const v = killer && f.after.units.find((x) => x.id === killer.unit);
      if (v) label(this.cx(v.x), this.cy(v.y) + 24, `+${gain} Ichor`, '#1a1205', '#f0b72f');
    }
  }

  private last?: BattleState;

  /** Forget every token, ready for a new battle (unit ids restart at 1). */
  private endDim?: Phaser.GameObjects.Rectangle;

  /**
   * The end of a battle on the board: it slowly darkens and goes still. Won, a few gold motes rise from the
   * Wound; lost, the dark comes in further.
   */
  endMoment(won: boolean, ms: number): void {
    this.clearHighlights();
    this.endDim?.destroy();
    this.endDim = this.add.rectangle(0, 0, 4000, 4000, 0x050302, 0).setOrigin(0).setDepth(25);
    this.tweens.add({ targets: this.endDim, alpha: won ? 0.35 : 0.7, duration: ms * 0.9, ease: 'Sine.easeInOut' });
    if (!won) return;
    const W = this.scale.width, H = this.scale.height;
    for (let i = 0; i < 26; i++) {
      const x = Math.random() * W, y = H * (0.35 + Math.random() * 0.65);
      const m = this.add.circle(x, y, 2 + Math.random() * 2.5, C.ichor, 0).setDepth(26);
      this.tweens.add({ targets: m, y: y - 60 - Math.random() * 90, alpha: { from: 0, to: 0.9 }, duration: ms * 0.45, delay: Math.random() * ms * 0.55, yoyo: false, ease: 'Sine.easeOut', onComplete: () => this.tweens.add({ targets: m, alpha: 0, y: m.y - 30, duration: 600, onComplete: () => m.destroy() }) });
    }
  }

  /** A story scene's beats on the board: the ground heaves. */
  quake(ms: number, amount = 0.008): void {
    this.shake(ms, amount);
  }

  /** A story scene's beats on the board: a wash of colour over everything (alpha 0 lifts it). */
  tint(color: number, alpha: number, ms: number): void {
    if (!this.sceneTint) this.sceneTint = this.add.rectangle(0, 0, 4000, 4000, color, 0).setOrigin(0).setDepth(24);
    this.sceneTint.setFillStyle(color, 1);
    this.tweens.add({ targets: this.sceneTint, alpha, duration: this.calm() ? 0 : ms, ease: 'Sine.easeInOut' });
  }
  private sceneTint?: Phaser.GameObjects.Rectangle;

  /** How dark the finished board sits under the end card (lighter while the player looks at the field). */
  endDimTo(alpha: number): void {
    if (this.endDim) this.tweens.add({ targets: this.endDim, alpha, duration: 300 });
  }

  reset(): void {
    this.endDim?.destroy();
    this.endDim = undefined;
    this.sceneTint?.destroy();
    this.sceneTint = undefined;
    for (const t of this.tokens.values()) t.root.destroy();
    this.tokens.clear();
    for (const st of this.statues.values()) st.destroy();
    this.statues.clear();
    // The board may have been hidden behind Lantern Gate; re-measure it now that it shows.
    requestAnimationFrame(() => this.scale.refresh());
  }

  /** Remove move and target highlights while an animation plays, keeping the board as it was. */
  clearHighlights(): void {
    if (this.last) this.drawTiles(this.last, { tiles: [], kind: null, selected: null });
    this.drawForecast(this.last as BattleState, { tiles: [], kind: null, selected: null });
  }

  /**
   * Broken ground: a jagged split across the tile with the Sleeper's heat glowing up through it, a branch
   * off it, and chipped edges. Drawn on the tile's 16×16 pixel grid, the same for a tile every time.
   */
  private drawCrack(g: Phaser.GameObjects.Graphics, px: number, py: number, w: number, x: number, y: number): void {
    const n = 16, cs = w / n;
    let seed = ((x * 73856093) ^ (y * 19349663) ^ 0x5bd1e995) >>> 0 || 1;
    const r = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296);
    const cell = (cx: number, cy: number, col: number, a = 1, size = 1) => {
      if (cx < 0 || cy < 0 || cx >= n || cy >= n) return;
      g.fillStyle(col, a).fillRect(px + cx * cs, py + cy * cs, cs * size, cs * size);
    };
    // The whole tile sinks and warms: the heat underneath shows through.
    g.fillStyle(0x000000, 0.3).fillRect(px, py, w, w);
    g.fillStyle(C.crack, 0.12).fillRect(px, py, w, w);
    // Its edges crumble: a broken rim, not a drawn box, so the tile reads as one piece about to go.
    for (let i = 0; i < n; i++) {
      for (const [cx, cy] of [[i, 0], [i, n - 1], [0, i], [n - 1, i]] as const) {
        const k = r();
        if (k < 0.55) cell(cx, cy, 0x0f0705, 0.75);
        else if (k < 0.7) cell(cx, cy, C.crack, 0.35);
      }
    }
    // The main split runs edge to edge, across or down, wandering a cell at a time.
    const across = r() < 0.5;
    let off = 4 + Math.floor(r() * 8);
    const main: [number, number][] = [];
    for (let i = 0; i < n; i++) {
      if (i % 2 === 0) off = Math.max(2, Math.min(n - 3, off + Math.floor(r() * 3) - 1));
      main.push(across ? [i, off] : [off, i]);
    }
    // A branch from somewhere in the middle, off at an angle.
    // Two branches off the split, one to each side, running out toward the rim.
    const branch: [number, number][] = [];
    for (const side of [-1, 1]) {
      const from = main[3 + Math.floor(r() * 10)];
      const along = r() < 0.5 ? 1 : -1;
      for (let i = 1, bx = from[0], by = from[1]; i <= 6; i++) {
        if (across) {
          by += side;
          if (r() < 0.5) bx += along;
        } else {
          bx += side;
          if (r() < 0.5) by += along;
        }
        branch.push([bx, by]);
      }
    }
    // Raised, chipped edges first, then the dark of the split, then the glow down in it.
    for (const [cx, cy] of main) {
      if (r() < 0.45) cell(across ? cx : cx - 2, across ? cy - 2 : cy, 0x9b7a5f, 0.55);
      if (r() < 0.35) cell(across ? cx : cx + 2, across ? cy + 2 : cy, 0x9b7a5f, 0.4);
    }
    for (const [cx, cy] of main) {
      cell(cx, cy, 0x0f0705);
      cell(across ? cx : cx + 1, across ? cy + 1 : cy, 0x0f0705, 0.9);
    }
    for (const [cx, cy] of branch) cell(cx, cy, 0x0f0705, 0.85);
    main.forEach(([cx, cy], i) => cell(cx, cy, i % 3 === 1 ? 0xffc46b : C.crack, 0.95));
    branch.forEach(([cx, cy], i) => i % 6 < 3 && cell(cx, cy, C.crack, 0.6 - (i % 6) * 0.15));
  }

  /** Switch art style and redraw everything. */
  setArt(art: 'pixel' | 'classic'): void {
    this.art = art;
    if (!this.last) return;
    const s = this.last;
    this.reset();
    this.sync(s, { tiles: [], kind: null, selected: null });
  }

  /** Pixel-art tiles: one image per tile, under everything else. */
  private boardImg?: Phaser.GameObjects.Image;
  /** Where the last blow came from, and what it was, so the hit can be knocked the right way. */
  private lastFrom: Pos | null = null;
  private lastBlow: string | null = null;
  /** A slow dark pulse over the board while a Spasm is due: the ground is about to give. */
  private breath?: Phaser.GameObjects.Rectangle;
  private breathTween?: Phaser.Tweens.Tween;

  /** Reduced motion, from the settings or the device: no shaking, flashing or pulsing. */
  private calm(): boolean {
    return document.body.classList.contains('reduce-motion') || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  }

  private shake(ms: number, amount: number): void {
    if (!this.calm()) this.cameras.main.shake(ms, amount);
  }

  /** A full-board wash of colour that comes and goes: a flash for a heavy blow, a pulse for the heart. */
  private wash(color: number, alpha: number, ms: number, delay = 0): void {
    if (this.calm()) return;
    const r = this.add.rectangle(0, 0, this.scale.width, this.scale.height, color, 0).setOrigin(0).setDepth(25).setBlendMode(Phaser.BlendModes.ADD);
    this.fx(r, { fillAlpha: alpha, duration: ms * 0.3, delay, yoyo: true, hold: ms * 0.2, onComplete: () => r.destroy() });
  }

  /** While a Spasm is due, the board darkens and lightens slowly, like something breathing. */
  private breathe(on: boolean): void {
    if (on && !this.calm()) {
      if (this.breathTween) return;
      this.breath ??= this.add.rectangle(0, 0, this.scale.width, this.scale.height, 0x3a0805, 0).setOrigin(0).setDepth(8);
      this.breath.setSize(this.scale.width, this.scale.height).setVisible(true);
      this.breathTween = this.tweens.add({ targets: this.breath, fillAlpha: 0.16, duration: 1500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    } else if (this.breathTween) {
      this.breathTween.stop();
      this.breathTween = undefined;
      this.breath?.setFillStyle(0x3a0805, 0).setVisible(false);
    }
  }

  /** The striker draws back before the blow, so every enemy strike is seen coming. */
  private async windUp(id: number, target: Pos): Promise<void> {
    const t = this.tokens.get(id);
    if (!t) return;
    const dx = this.cx(target.x) - t.root.x, dy = this.cy(target.y) - t.root.y;
    const d = Math.hypot(dx, dy) || 1;
    t.sprite.setTint(0xff9a86);
    await this.tween({ targets: t.root, x: t.root.x - (dx / d) * 7, y: t.root.y - (dy / d) * 7, duration: 120, yoyo: true, hold: 60, ease: 'Quad.easeOut' });
    if (t.sprite.active) t.sprite.clearTint();
  }

  /** Chalk statues of squad members who went Quiet, by unit id. */
  private statues = new Map<number, Phaser.GameObjects.Container>();

  /** The ground as it is painted: a member turned to chalk stands on floor; the statue is drawn over it. */
  private ground(s: BattleState): BattleState['tiles'] {
    if (!s.chalked?.length) return s.tiles;
    const t = s.tiles.map((r) => [...r]);
    for (const c of s.chalked) if (t[c.y]?.[c.x] === 'wall') t[c.y][c.x] = 'floor';
    return t;
  }

  /**
   * The unit's sprite redrawn in chalk: every colour becomes the chalk grey of the same lightness, so the
   * statue keeps the person's shape, gear and face. Made once per sprite.
   */
  private chalkTexture(key: string): string {
    const out = `${key}-chalk`;
    if (this.textures.exists(out)) return out;
    const src = this.textures.get(key).getSourceImage() as HTMLImageElement | HTMLCanvasElement;
    const tex = this.textures.createCanvas(out, src.width, src.height);
    if (!tex) return key;
    const ctx = tex.getContext();
    ctx.drawImage(src, 0, 0);
    const img = ctx.getImageData(0, 0, src.width, src.height);
    const d = img.data;
    // Darkest to lightest: the outline, then the chalk ramp.
    const ramp = [[38, 34, 30], [95, 87, 76], [148, 138, 122], [201, 192, 176], [241, 235, 223]];
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue;
      const l = (0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]) / 255;
      const c = ramp[l < 0.1 ? 0 : l < 0.22 ? 1 : l < 0.38 ? 2 : l < 0.56 ? 3 : 4];
      [d[i], d[i + 1], d[i + 2]] = c;
    }
    ctx.putImageData(img, 0, 0);
    tex.refresh();
    tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
    return out;
  }

  /** Keep a chalk statue on each tile where a squad member went Quiet (undo can take one back). */
  private syncStatues(s: BattleState): void {
    const want = new Map((s.chalked ?? []).map((c) => [c.unit, c]));
    for (const [id, img] of this.statues)
      if (!want.has(id)) {
        img.destroy();
        this.statues.delete(id);
      }
    for (const [id, c] of want) {
      if (this.statues.has(id)) continue;
      const u = { kind: c.kind } as Unit;
      const base = this.add.graphics();
      // The chalk spread from the feet into a low slab: the tile is stone now, and blocks like a wall.
      const pw = TILE * 0.7;
      base.fillStyle(0x000000, 0.45).fillEllipse(0, 31, TILE * 0.8, 14);
      base.fillStyle(0x5f574c).fillRoundedRect(-pw / 2, 16, pw, 16, 4);
      base.fillStyle(0xc9c0b0).fillRoundedRect(-pw / 2, 14, pw, 11, 4);
      base.fillStyle(0xf1ebdf, 0.7).fillRect(-pw / 2 + 4, 15, pw - 8, 2);
      const fig = this.add.image(0, -8, this.chalkTexture(this.textureFor(u))).setScale(this.tokenScale(u));
      this.statues.set(id, this.add.container(this.cx(c.x), this.cy(c.y), [base, fig]).setDepth(9));
    }
  }
  private boardKey = '';
  private boardN = 0;

  /** Places painted as one image: (re)paint when the tiles change (a Spasm opens new pits). */
  private drawPaintedBoard(s: BattleState): boolean {
    if (this.art !== 'pixel') {
      this.boardImg?.setVisible(false);
      return false;
    }
    const theme = s.theme ?? 'flesh';
    const tiles = this.ground(s);
    const key = `${theme}|${tiles.map((r) => r.join(',')).join(';')}`;
    if (key === this.boardKey && this.boardImg) {
      this.boardImg.setVisible(true);
      return true;
    }
    // The pattern is seeded by where the walls stand, which never changes in a battle.
    let seed = 7;
    tiles.forEach((row, y) => row.forEach((t, x) => t === 'wall' && (seed = (seed * 31 + x * 17 + y * 131) % 2147483647)));
    const g = paintBoard(theme, tiles, seed);
    if (!g) {
      this.boardImg?.setVisible(false);
      return false;
    }
    const texKey = `board-${++this.boardN}`;
    const tex = this.textures.createCanvas(texKey, g.w, g.h);
    if (!tex) return false;
    const ctx = tex.getContext();
    toColors(g).forEach((c, i) => {
      if (!c) return;
      ctx.fillStyle = c;
      ctx.fillRect(i % g.w, Math.floor(i / g.w), 1, 1);
    });
    tex.refresh();
    tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
    const old = this.boardImg?.texture.key;
    // The ground is dimmed a little so the people standing on it read first.
    if (!this.boardImg) this.boardImg = this.add.image(0, 0, texKey).setOrigin(0).setScale(PIXEL_SCALE.tile).setDepth(-1).setTint(GROUND_DIM);
    else this.boardImg.setTexture(texKey).setVisible(true);
    if (old && old !== texKey) this.textures.remove(old);
    this.boardKey = key;
    return true;
  }

  private drawPixelTiles(s: BattleState): void {
    const painted = this.drawPaintedBoard(s);
    const on = this.art === 'pixel' && !painted;
    const ground = this.ground(s);
    for (let y = 0; y < s.height; y++)
      for (let x = 0; x < s.width; x++) {
        const i = y * s.width + x;
        let img = this.tileImgs[i];
        if (!img) {
          img = this.add.image(x * TILE, y * TILE, pixelTileKey('floor', x, y)).setOrigin(0).setScale(PIXEL_SCALE.tile).setDepth(-1).setTint(GROUND_DIM);
          this.tileImgs[i] = img;
        }
        img.setVisible(on);
        if (on) img.setTexture(pixelTileKey(ground[y][x], x, y, s.theme ?? 'flesh'));
      }
  }

  private drawTiles(s: BattleState, h: Highlights): void {
    this.last = structuredClone(s);
    const g = this.tilesG.clear();
    this.drawPixelTiles(s);
    this.syncStatues(s);
    this.breathe(s.phase === 'player' && s.spasmIn === 1);
    const ground = this.ground(s);
    const pixel = this.art === 'pixel';
    // A painted board has no seams, so mark the squares with faint corner ticks instead.
    if (pixel && this.boardImg?.visible) {
      g.fillStyle(0x000000, 0.28);
      for (let y = 0; y <= s.height; y++)
        for (let x = 0; x <= s.width; x++) {
          g.fillRect(x * TILE - 5, y * TILE - 1, 10, 2);
          g.fillRect(x * TILE - 1, y * TILE - 5, 2, 10);
        }
    }
    // What will land on each tile next enemy phase: damage and Quieting, added up across strikes.
    // A Bell-Ringer's toll hurts no one: its tiles show which way they push instead.
    const danger = new Map<string, { dmg: number; q: number; push?: string }>();
    for (const st of s.strikes) {
      const toll = st.damage === 0 && st.quieting === 0 && (st.area?.length ?? 0) > 0;
      for (const p of [st.target, ...(st.area ?? [])]) {
        if (p.x < 0 || p.y < 0 || p.x >= s.width || p.y >= s.height) continue;
        const k = `${p.x},${p.y}`;
        const d = danger.get(k) ?? { dmg: 0, q: 0 };
        if (toll && (p.x !== st.target.x || p.y !== st.target.y)) {
          const dx = p.x - st.target.x, dy = p.y - st.target.y;
          d.push ??= Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? '→' : '←') : dy > 0 ? '↓' : '↑';
        }
        d.dmg += st.damage;
        d.q += st.quieting;
        danger.set(k, d);
      }
    }
    for (const t of this.dmgTexts) t.destroy();
    this.dmgTexts = [];

    for (let y = 0; y < s.height; y++) {
      for (let x = 0; x < s.width; x++) {
        const px = x * TILE + GAP / 2;
        const py = y * TILE + GAP / 2;
        const w = TILE - GAP;
        const tile = ground[y][x];
        if (pixel) {
          // Broken ground is drawn over the board, undimmed, so it can't be missed.
          if (tile === 'crack') this.drawCrack(g, px, py, w, x, y);
        } else if (tile === 'wall') {
          g.fillStyle(C.wallShade).fillRoundedRect(px, py, w, w, 4);
          g.fillStyle(C.wall).fillRoundedRect(px, py, w, w - 7, 4);
        } else if (tile === 'pit') {
          g.fillStyle(0x1d100c).fillRoundedRect(px, py, w, w, 4);
          g.fillStyle(C.pit).fillCircle(px + w / 2, py + w / 2, w * 0.42);
        } else {
          g.fillStyle((x + y) % 2 ? C.floorAlt : C.floor).fillRoundedRect(px, py, w, w, 4);
          if (tile === 'crack') this.drawCrack(g, px, py, w, x, y);
        }
        // Objective tiles: valves to shut, the far edge to reach.
        const o = s.objective;
        if (o.type === 'valves' && o.tiles.some((p) => p.x === x && p.y === y)) {
          const shut = (s.shut ?? []).some((p) => p.x === x && p.y === y);
          const cx = px + w / 2, cy = py + w / 2, r = w * 0.3;
          g.lineStyle(5, shut ? 0x5f5d57 : C.ichor, shut ? 0.7 : 0.95).strokeCircle(cx, cy, r);
          for (let a = 0; a < 4; a++) {
            const t = (a * Math.PI) / 4 + (shut ? Math.PI / 8 : 0);
            g.lineBetween(cx - Math.cos(t) * r, cy - Math.sin(t) * r, cx + Math.cos(t) * r, cy + Math.sin(t) * r);
          }
          if (!shut) g.fillStyle(C.ichor, 0.12).fillCircle(cx, cy, r + 6);
        }
        if (o.type === 'salvage' && barrelsLeft(s).some((p) => p.x === x && p.y === y)) {
          // An Ichor barrel: staves, two iron hoops, a gold glow at the bung.
          const bw = w * 0.46, bh = w * 0.58, bx = px + (w - bw) / 2, by = py + (w - bh) / 2 + 2;
          g.fillStyle(C.ichor, 0.2).fillCircle(px + w / 2, py + w / 2, w * 0.44);
          g.fillStyle(0x1a0f0b, 0.6).fillEllipse(px + w / 2, by + bh + 1, bw * 1.2, 8);
          g.fillStyle(0x6b4527).fillRoundedRect(bx, by, bw, bh, 6);
          g.fillStyle(0x8a5a33).fillRect(bx + 3, by + 2, 4, bh - 4);
          g.fillStyle(0x2b211d).fillRect(bx, by + bh * 0.22, bw, 5).fillRect(bx, by + bh * 0.7, bw, 5);
          g.fillStyle(C.ichor).fillCircle(px + w / 2, by + bh * 0.46, 5);
        }
        if (o.type === 'escort' && x === o.toX) {
          const cart = s.units.find((u) => u.kind === 'cart' && !u.dead);
          if (cart && y === cart.y) g.fillStyle(C.ichor, 0.2).fillRect(px, py, w, w).lineStyle(3, C.ichor, 0.8).strokeRect(px + 3, py + 3, w - 6, w - 6);
        }
        if (o.type === 'reach' && y === o.row && tile !== 'wall' && tile !== 'pit') g.fillStyle(C.ichor, 0.14).fillRect(px, py, w, w).lineStyle(2, C.ichor, 0.5).strokeRect(px + 3, py + 3, w - 6, w - 6);
        const d = danger.get(`${x},${y}`);
        if (d && (d.dmg || d.q)) {
          g.fillStyle(d.dmg ? C.threat : C.quiet, d.dmg ? 0.38 : 0.32).fillRoundedRect(px, py, w, w, 4);
          // A pattern as well as a colour, so the two never rest on telling red from violet:
          // damage is cross-hatched, Quieting alone is dotted.
          if (d.dmg) {
            g.lineStyle(2, 0xffb3a6, 0.45);
            for (let i = 14; i < w * 2; i += 14) {
              g.lineBetween(px + Math.max(0, i - w), py + Math.min(w, i), px + Math.min(w, i), py + Math.max(0, i - w));
              g.lineBetween(px + Math.max(0, i - w), py + w - Math.min(w, i), px + Math.min(w, i), py + w - Math.max(0, i - w));
            }
          } else {
            g.fillStyle(0xe6d8fb, 0.55);
            for (let yy = 8; yy < w - 4; yy += 12) for (let xx = 8 + ((yy / 12) % 2) * 6; xx < w - 4; xx += 12) g.fillCircle(px + xx, py + yy, 2);
          }
          const label = [d.dmg ? `−${d.dmg}` : '', d.q ? `Q+${d.q}` : '', d.push ?? ''].filter(Boolean).join(' ');
          this.dmgTexts.push(this.add.text(px + w - 4, py + 2, label, { fontFamily: 'Alegreya Sans, sans-serif', fontSize: '15px', fontStyle: 'bold', color: d.dmg ? '#ffd9d2' : '#e6d8fb' }).setOrigin(1, 0).setDepth(6));
        } else if (d?.push) {
          g.fillStyle(C.bone, 0.16).fillRoundedRect(px, py, w, w, 4);
          this.dmgTexts.push(this.add.text(px + w - 4, py + 2, d.push, { fontFamily: 'Alegreya Sans, sans-serif', fontSize: '17px', fontStyle: 'bold', color: '#f4ead8' }).setOrigin(1, 0).setDepth(6));
        }
      }
    }
    for (const sp of s.spawns) {
      g.lineStyle(2, C.threat);
      const cx = this.cx(sp.at.x);
      const cy = this.cy(sp.at.y);
      for (let a = 0; a < 12; a++) g.beginPath().arc(cx, cy, TILE * 0.32, (a / 12) * Math.PI * 2, ((a + 0.5) / 12) * Math.PI * 2).strokePath();
    }
    // The danger zone: every tile an enemy could reach and strike next round.
    for (const p of h.zone ?? []) {
      const px = p.x * TILE + GAP / 2, py = p.y * TILE + GAP / 2, w = TILE - GAP;
      g.fillStyle(C.threat, 0.13).fillRect(px, py, w, w);
      g.lineStyle(2, C.threat, 0.35);
      for (let i = 12; i < w * 2; i += 16) g.lineBetween(px + Math.max(0, i - w), py + Math.min(w, i), px + Math.min(w, i), py + Math.max(0, i - w));
    }
    for (const p of h.tiles) {
      const px = p.x * TILE + GAP / 2 + 3;
      const py = p.y * TILE + GAP / 2 + 3;
      const w = TILE - GAP - 6;
      if (h.kind === 'move') {
        // A place the strike aimed at this person would still reach: red corner marks over the gold.
        const still = h.follow?.some((q) => q.x === p.x && q.y === p.y);
        g.fillStyle(still ? C.threat : C.ichor, still ? 0.18 : 0.1).fillRoundedRect(px, py, w, w, 3).lineStyle(2, C.ichor, 0.85).strokeRoundedRect(px, py, w, w, 3);
        if (still) {
          const k = 12;
          g.lineStyle(3, C.threat, 1);
          for (const [cx, cy, sx, sy] of [[px, py, 1, 1], [px + w, py, -1, 1], [px, py + w, 1, -1], [px + w, py + w, -1, -1]]) {
            g.lineBetween(cx, cy, cx + sx * k, cy);
            g.lineBetween(cx, cy, cx, cy + sy * k);
          }
        }
      } else g.fillStyle(C.white, 0.15).fillRoundedRect(px, py, w, w, 3).lineStyle(2, C.white).strokeRoundedRect(px, py, w, w, 3);
    }
  }

  /** Telegraph lines: from each enemy to its target, with an arrowhead. */
  private drawOverlay(s: BattleState): void {
    const g = this.overlayG.clear();
    for (const st of s.strikes) {
      const x1 = this.cx(st.from.x), y1 = this.cy(st.from.y);
      const x2 = this.cx(st.target.x), y2 = this.cy(st.target.y);
      const ang = Math.atan2(y2 - y1, x2 - x1);
      const ex = x2 - Math.cos(ang) * 14, ey = y2 - Math.sin(ang) * 14;
      // A toll is shown by its ring of push arrows, not by a line to itself.
      if (st.target.x === st.from.x && st.target.y === st.from.y && !st.damage && !st.quieting) continue;
      const color = st.damage ? C.threat : C.quiet;
      if (st.damage) g.lineStyle(4, color, 0.95).lineBetween(x1, y1, ex, ey);
      else {
        // A Quieting strike's line is dashed, so it reads apart from a damaging one without its colour.
        g.lineStyle(4, color, 0.95);
        const len = Math.hypot(ex - x1, ey - y1);
        for (let t = 0; t < len; t += 14) {
          const t2 = Math.min(len, t + 8);
          g.lineBetween(x1 + ((ex - x1) * t) / len, y1 + ((ey - y1) * t) / len, x1 + ((ex - x1) * t2) / len, y1 + ((ey - y1) * t2) / len);
        }
      }
      g.fillStyle(color).fillTriangle(
        ex + Math.cos(ang) * 10, ey + Math.sin(ang) * 10,
        ex + Math.cos(ang + 2.4) * 10, ey + Math.sin(ang + 2.4) * 10,
        ex + Math.cos(ang - 2.4) * 10, ey + Math.sin(ang - 2.4) * 10,
      );
    }
  }

  /** Squad members' names by member id, for each one's own look (set by the app before a battle). */
  memberNames: Record<number, string> = {};

  private textureFor(u: Unit): string {
    if (this.art !== 'pixel' || !this.textures.exists(`px-${u.kind}`)) return `unit-${u.kind}`;
    const name = u.memberId !== undefined ? this.memberNames[u.memberId] : undefined;
    return (name && lookTextures(this, u.kind, lookOf(name))) || `px-${u.kind}`;
  }

  /** Bosses stand a little larger than everyone else. Pixel sprites scale by whole pixels. */
  private tokenScale(u: Unit): number {
    if (this.textureFor(u).startsWith('px-')) return PIXEL_SCALE.unit;
    return ((TILE * (u.kind === 'chalkMother' ? 0.94 : 0.78)) / TEX);
  }

  private makeToken(u: Unit): Token {
    const sprite = this.add.image(0, -4, this.textureFor(u)).setScale(this.tokenScale(u));
    // A shadow to stand on, and a thin ring in the side's colour, so units lift off any floor.
    const base = this.add.graphics();
    base.fillStyle(0x000000, 0.45).fillEllipse(0, 27, TILE * 0.62, 15);
    const ring = u.side === 'squad' ? C.bone : u.side === 'enemy' ? C.threat : u.kind === 'statue' ? null : C.ichor;
    if (ring !== null) base.lineStyle(2, ring, 0.75).strokeEllipse(0, 27, TILE * 0.7, 18);
    // An elite stands on a second, brighter ring in the colour of its gift, with three studs.
    if (u.elite) {
      const col = ELITE_COLOR[u.elite];
      base.lineStyle(3, col, 0.95).strokeEllipse(0, 27, TILE * 0.82, 23);
      base.fillStyle(col).fillRect(-3, 37, 6, 4).fillRect(-TILE * 0.41 - 2, 25, 5, 4).fillRect(TILE * 0.41 - 3, 25, 5, 4);
    }
    const hp = this.add.graphics();
    const badge = this.add.text(-TILE / 2 + 4, -TILE / 2 + 3, '', { fontFamily: 'Alegreya Sans, sans-serif', fontSize: '12px', fontStyle: 'bold', color: '#f0b72f', backgroundColor: '#000000', padding: { x: 3, y: 1 } });
    const chalk = this.add.image(0, -4, this.textureFor(u)).setScale(this.tokenScale(u)).setTintFill(0xe9e2d4).setAlpha(0.85).setVisible(false);
    const root = this.add.container(this.cx(u.x), this.cy(u.y), [base, sprite, chalk, hp, badge]).setDepth(10);
    const t = { root, sprite, chalk, quieting: 0, hp, badge };
    this.tokens.set(u.id, t);
    return t;
  }

  private drawHp(t: Token, u: Unit): void {
    const g = t.hp.clear();
    const w = TILE * 0.8;
    const seg = w / u.maxHp;
    const y = TILE / 2 - 9;
    g.fillStyle(0x000000, 0.75).fillRect(-w / 2 - 2, y - 2, w + 3, 9);
    for (let i = 0; i < u.maxHp; i++) {
      const color = i < u.hp ? (u.side === 'enemy' ? C.threat : u.side === 'neutral' ? C.ichor : C.bone) : C.hpBack;
      g.fillStyle(color).fillRect(-w / 2 + i * seg, y, Math.max(1, seg - 1), 5);
    }
    if (u.side !== 'squad' || (!u.quieting && !u.dread)) return;
    // Pips just above the health bar: Quieting on the left (4 slots, chalk white), Dread on the right
    // (5 slots, violet, brighter once shaken). They show only once there is something to show.
    const py = y - 11, pw = 9, ph = 7, gap = 3;
    const pip = (x: number, on: boolean, col: number) => {
      g.fillStyle(0x000000, 0.85).fillRect(x - 1, py - 1, pw + 2, ph + 2);
      g.fillStyle(on ? col : 0x2a211d).fillRect(x, py, pw, ph);
    };
    if (u.quieting) for (let i = 0; i < RULES.maxQuieting; i++) pip(-w / 2 + i * (pw + gap), i < u.quieting, i === RULES.maxQuieting - 1 ? 0xffffff : 0xe9e2d4);
    if (u.dread) {
      const shaken = u.dread >= RULES.shakenAt;
      for (let i = 0; i < RULES.maxDread; i++) pip(w / 2 - (RULES.maxDread - i) * (pw - 3 + gap) + gap, i < u.dread, shaken ? 0xd77be0 : 0x9a6fa0);
    }
  }

  /** Keep each chalk overlay on its sprite's frame and pose, cropped to how far the Quieting has climbed. */
  update(): void {
    for (const t of this.tokens.values()) {
      const q = t.quieting;
      t.chalk.setVisible(q > 0);
      if (!q) continue;
      const sp = t.sprite;
      if (t.chalk.texture.key !== sp.texture.key) t.chalk.setTexture(sp.texture.key);
      t.chalk.setFlipX(sp.flipX).setScale(sp.scaleX, sp.scaleY).setPosition(sp.x, sp.y).setAngle(sp.angle);
      const fw = sp.frame.width, fh = sp.frame.height;
      // From the feet up: a quarter of the body for each level, short of the head until the last.
      const f = Math.min(1, q / RULES.maxQuieting) * 0.85;
      t.chalk.setCrop(0, fh * (1 - f), fw, fh * f);
    }
  }

  // ---- Animation -----------------------------------------------------------

  /** Animation speed: 1 is normal; the header's Speed switch sets it lower. */
  speed = 1;

  /** Play what's left of the current animations four times as fast (the player pressed Hurry). */
  hurry(on: boolean): void {
    this.tweens.timeScale = on ? 4 : 1;
    this.time.timeScale = on ? 4 : 1;
  }

  private tween(cfg: Phaser.Types.Tweens.TweenBuilderConfig): Promise<void> {
    const k = this.speed;
    return new Promise((resolve) =>
      this.tweens.add({ ...cfg, duration: ((cfg.duration as number) ?? 200) * k, hold: ((cfg.hold as number) ?? 0) * k, onComplete: () => resolve() }),
    );
  }

  private wait(ms: number): Promise<void> {
    return new Promise((r) => this.time.delayedCall(ms * this.speed, r));
  }

  // ---- Effects: small drawn flourishes, each cleans itself up -------------------

  /** Fire-and-forget tween on a throwaway object, destroyed at the end. */
  private fx(obj: Phaser.GameObjects.GameObject & { setDepth(d: number): unknown }, cfg: Omit<Phaser.Types.Tweens.TweenBuilderConfig, 'targets'>): void {
    obj.setDepth(15);
    this.tweens.add({ ...cfg, targets: obj, duration: ((cfg.duration as number) ?? 300) * this.speed, onComplete: () => obj.destroy() });
  }

  /** Switch a unit to its attack pose, facing the target, for a moment. */
  private async pose(id: number, target: Pos, lunge = 0.3): Promise<void> {
    const t = this.tokens.get(id);
    if (!t) return;
    const key = t.sprite.texture.key.replace(/-b$/, '');
    const dx = this.cx(target.x) - t.root.x;
    const dy = this.cy(target.y) - t.root.y;
    if (key.startsWith('px-') && this.textures.exists(`${key}-atk`)) t.sprite.setTexture(`${key}-atk`);
    if (dx < 0) t.sprite.setFlipX(true);
    const ox = t.root.x, oy = t.root.y;
    await this.tween({ targets: t.root, x: ox + dx * lunge, y: oy + dy * lunge, duration: 90, yoyo: true, ease: 'Quad.easeOut' });
    t.root.setPosition(ox, oy);
    this.time.delayedCall(140 * this.speed, () => {
      if (!t.sprite.active) return;
      t.sprite.setFlipX(false);
      if (t.sprite.texture.key.endsWith('-atk')) t.sprite.setTexture(key);
    });
  }

  private slash(x: number, y: number, color: number): void {
    for (let i = -1; i <= 1; i++) {
      const g = this.add.graphics().lineStyle(4, color, 0.95);
      g.lineBetween(-16, -18 + i * 10, 16, 14 + i * 10).setPosition(x, y);
      g.setScale(0.4);
      this.fx(g, { scale: 1.1, alpha: 0, duration: 260, delay: (i + 1) * 30 * this.speed, ease: 'Cubic.easeOut' });
    }
  }

  private ring(x: number, y: number, color: number, from = 8, to = 42, width = 4): void {
    const g = this.add.graphics().lineStyle(width, color, 0.9).strokeCircle(0, 0, from).setPosition(x, y);
    this.fx(g, { scale: to / from, alpha: 0, duration: 420, ease: 'Cubic.easeOut' });
  }

  private burst(x: number, y: number, color: number, n = 8, size = 5): void {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
      const r = this.add.rectangle(x, y, size, size, color);
      this.fx(r, { x: x + Math.cos(a) * 34, y: y + Math.sin(a) * 34, alpha: 0, angle: 90, duration: 380, ease: 'Cubic.easeOut' });
    }
  }

  /** Chalk dust falling off a unit. */
  private dust(x: number, y: number): void {
    for (let i = 0; i < 7; i++) {
      const r = this.add.rectangle(x + (Math.random() - 0.5) * 36, y - 10 + (Math.random() - 0.5) * 20, 4, 4, 0xe6dfd2);
      this.fx(r, { y: r.y + 22 + Math.random() * 10, alpha: 0, duration: 600, delay: i * 25 * this.speed });
    }
  }

  private async beam(from: Pos, to: Pos, color: number, width = 5, hold = 120): Promise<void> {
    const g = this.add.graphics().setDepth(15);
    const x1 = this.cx(from.x), y1 = this.cy(from.y) - 6, x2 = this.cx(to.x), y2 = this.cy(to.y) - 6;
    const k = { t: 0 };
    await this.tween({
      targets: k,
      t: 1,
      duration: 140,
      onUpdate: () => g.clear().lineStyle(width, color, 0.95).lineBetween(x1, y1, x1 + (x2 - x1) * k.t, y1 + (y2 - y1) * k.t),
    });
    this.fx(g, { alpha: 0, duration: 200, delay: hold * this.speed });
  }

  /** A glob flying in an arc. */
  private async glob(from: Pos, to: Pos, color: number): Promise<void> {
    const x1 = this.cx(from.x), y1 = this.cy(from.y) - 10, x2 = this.cx(to.x), y2 = this.cy(to.y) - 6;
    const b = this.add.circle(x1, y1, 7, color).setDepth(15);
    const k = { t: 0 };
    await this.tween({ targets: k, t: 1, duration: 260, onUpdate: () => b.setPosition(x1 + (x2 - x1) * k.t, y1 + (y2 - y1) * k.t - Math.sin(k.t * Math.PI) * 40) });
    b.destroy();
    this.burst(x2, y2, color, 6, 4);
  }

  /** Motes drifting from one tile to another (drain, mend). */
  private motes(from: Pos, to: Pos, color: number): void {
    for (let i = 0; i < 6; i++) {
      const x1 = this.cx(from.x) + (Math.random() - 0.5) * 30, y1 = this.cy(from.y) + (Math.random() - 0.5) * 30;
      const m = this.add.circle(x1, y1, 3, color);
      this.fx(m, { x: this.cx(to.x), y: this.cy(to.y) - 8, alpha: 0.2, duration: 420, delay: i * 40 * this.speed, ease: 'Sine.easeIn' });
    }
  }

  private flare(id: number): void {
    const t = this.tokens.get(id);
    if (!t) return;
    this.ring(t.root.x, t.root.y - 6, C.ichor, 10, 46, 5);
    t.sprite.setTint(0xffe2a0);
    this.time.delayedCall(220 * this.speed, () => t.sprite.active && t.sprite.clearTint());
  }

  /** The squad's abilities. */
  private async playAbility(e: Extract<GameEvent, { type: 'ability' }>): Promise<void> {
    const t = this.tokens.get(e.unit);
    if (!t) return;
    const at = { x: Math.round((t.root.x - TILE / 2) / TILE), y: Math.round((t.root.y - TILE / 2) / TILE) };
    const tx = this.cx(e.target.x), ty = this.cy(e.target.y) - 6;
    this.lastFrom = at;
    this.lastBlow = e.ability;
    const ichor = e.power || ['slam', 'mend', 'toll', 'burst', 'takeChalk', 'flare'].includes(e.ability);
    if (ichor) this.flare(e.unit);
    if (e.power) this.floatText(t.root.x, t.root.y - 34, 'Ichor burnt', '#f0b72f', 16);
    switch (e.ability) {
      case 'strike':
      case 'lash':
        await this.pose(e.unit, e.target, 0.35);
        this.slash(tx, ty, e.ability === 'lash' ? 0xd9b38c : 0xffffff);
        break;
      case 'shove':
        await this.pose(e.unit, e.target, 0.45);
        this.ring(tx, ty, C.bone, 6, 30, 5);
        this.burst(tx, ty, C.bone, 6, 4);
        break;
      case 'slam':
        await this.pose(e.unit, at, 0);
        this.shake(160, 0.006);
        this.ring(t.root.x, t.root.y, C.bone, 12, 90, 6);
        break;
      case 'drain':
        await this.pose(e.unit, e.target, 0.3);
        this.slash(tx, ty, 0xb23a2a);
        this.motes(e.target, at, 0xd04a3a);
        break;
      case 'mend':
        await this.pose(e.unit, e.target, 0);
        this.motes(at, e.target, C.ichor);
        this.time.delayedCall(260 * this.speed, () => this.ring(tx, ty, C.ichor, 8, 36, 4));
        break;
      case 'hook':
        await this.pose(e.unit, e.target, 0.15);
        await this.beam(at, e.target, 0x8a7a63, 3, 60);
        break;
      case 'toll':
        await this.pose(e.unit, e.target, 0.15);
        await this.beam(at, e.target, C.ichor, 6, 120);
        this.burst(tx, ty, C.ichor, 10, 5);
        break;
      case 'bolt':
        await this.pose(e.unit, e.target, 0.1);
        await this.glob(at, e.target, 0xb7b0a2);
        break;
      case 'burst':
        await this.pose(e.unit, e.target, 0.1);
        await this.glob(at, e.target, C.ichor);
        this.shake(120, 0.005);
        this.ring(tx, ty, C.ichor, 8, 70, 6);
        this.burst(tx, ty, C.ichor, 14, 7);
        break;
      case 'hush':
        await this.pose(e.unit, e.target, 0);
        this.motes(at, e.target, C.quiet);
        for (let i = 0; i < 2; i++) this.time.delayedCall((200 + i * 140) * this.speed, () => this.ring(tx, ty, C.quiet, 34, 8, 3));
        await this.wait(260);
        break;
      case 'takeChalk':
        await this.pose(e.unit, e.target, 0);
        this.motes(e.target, at, C.quiet);
        await this.wait(260);
        break;
      case 'pole':
        await this.pose(e.unit, e.target, 0.4);
        await this.beam(at, e.target, 0x8a7a63, 3, 40);
        this.burst(tx, ty, C.ichor, 4, 3);
        break;
      case 'turn':
        await this.pose(e.unit, e.target, 0);
        this.ring(tx, ty, C.ichor, 6, 30, 3);
        break;
      case 'flare':
        await this.pose(e.unit, e.target, 0);
        await this.glob(at, e.target, 0xffe08a);
        this.ring(tx, ty, 0xffe08a, 10, 80, 6);
        this.burst(tx, ty, 0xffe08a, 14, 6);
        break;
    }
    await this.wait(60);
  }

  /** An enemy's telegraphed strike landing, drawn by how it reaches. */
  private async playStrike(e: Extract<GameEvent, { type: 'strikeLands' }>, after: BattleState): Promise<void> {
    const by = this.tokens.get(e.by);
    const u = unitById(after, e.by);
    const reach = u && u.side === 'enemy' ? ENEMIES[u.kind as EnemyKind].reach : 'melee';
    const tx = this.cx(e.target.x), ty = this.cy(e.target.y) - 6;
    const from = by ? { x: Math.round((by.root.x - TILE / 2) / TILE), y: Math.round((by.root.y - TILE / 2) / TILE) } : e.target;
    this.lastFrom = from;
    this.lastBlow = 'strike';
    await this.windUp(e.by, e.target);
    switch (reach) {
      case 'line':
        await this.pose(e.by, e.target, 0.1);
        await this.glob(from, e.target, 0x8fa33a);
        break;
      case 'pike':
        await this.pose(e.by, e.target, 0.45);
        await this.beam(from, e.target, 0xb7b0a2, 4, 40);
        break;
      case 'chant':
        await this.pose(e.by, e.target, 0);
        for (let i = 0; i < 3; i++) this.time.delayedCall(i * 110 * this.speed, () => this.ring(tx, ty, C.quiet, 30, 6, 3));
        await this.wait(260);
        this.dust(tx, ty);
        break;
      case 'toll': {
        // The bell: three dull rings rolling out to the edge of its reach.
        await this.pose(e.by, e.target, 0);
        const bx = by?.root.x ?? tx, byy = (by?.root.y ?? ty) - 6;
        const r = TILE * (RULES.tollReach + 0.5);
        this.shake(160, 0.003);
        for (let i = 0; i < 3; i++) this.time.delayedCall(i * 150 * this.speed, () => this.ring(bx, byy, 0xd9cbb4, 12, r, 4 - i));
        await this.wait(360);
        return;
      }
      case 'benediction':
        await this.pose(e.by, e.target, 0.1);
        for (const p of [e.target, ...(e.area ?? [])]) this.ring(this.cx(p.x), this.cy(p.y) - 6, C.quiet, 6, 34, 4);
        this.dust(tx, ty);
        await this.wait(200);
        break;
      default:
        await this.pose(e.by, e.target, 0.4);
        this.slash(tx, ty, C.threat);
    }
    if (e.hit === null) this.floatText(tx, ty, 'miss', '#c9b9ab');
    await this.wait(90);
  }

  private floatText(x: number, y: number, text: string, color: string, size = 22): void {
    const t = this.add.text(x, y - 10, text, { fontFamily: 'Alegreya Sans, sans-serif', fontSize: `${size}px`, fontStyle: 'bold', color, stroke: '#000', strokeThickness: 4 }).setOrigin(0.5).setDepth(20);
    this.tweens.add({ targets: t, y: y - 44, alpha: 0, duration: 800, ease: 'Cubic.easeOut', onComplete: () => t.destroy() });
  }

  /**
   * Play events in order. `paths` gives the walked route for voluntary moves.
   * `before` is the state as it was before the events, used to create tokens for spawns.
   */
  /** Called for every event as it starts to play, for sound. */
  onEvent: (e: GameEvent) => void = () => {};

  async play(events: GameEvent[], after: BattleState, paths: Map<number, Pos[]> = new Map()): Promise<void> {
    for (const e of events) {
      this.onEvent(e);
      switch (e.type) {
        case 'move':
        case 'enemyMove': {
          const t = this.tokens.get(e.unit);
          if (!t) break;
          const route = e.type === 'move' && !e.forced ? paths.get(e.unit) ?? [e.to] : [e.to];
          for (const p of route) await this.tween({ targets: t.root, x: this.cx(p.x), y: this.cy(p.y), duration: e.type === 'move' && e.forced ? 140 : 110, ease: 'Sine.easeInOut' });
          // Shoved or dragged: they land hard, and the dust shows where.
          if (e.type === 'move' && e.forced) {
            this.dust(t.root.x, t.root.y + 18);
            this.shake(70, 0.002);
          }
          break;
        }
        case 'bump': {
          const t = this.tokens.get(e.unit);
          if (!t) break;
          const ox = t.root.x, oy = t.root.y;
          await this.tween({ targets: t.root, x: ox + (this.cx(e.into.x) - ox) * 0.25, y: oy + (this.cy(e.into.y) - oy) * 0.25, duration: 70, yoyo: true });
          break;
        }
        case 'ability':
          await this.playAbility(e);
          break;
        case 'hushed': {
          const t = this.tokens.get(e.unit);
          if (t) this.floatText(t.root.x, t.root.y - 30, 'Hushed', '#e6d8fb');
          break;
        }
        case 'strikeTurned': {
          // The blow is knocked aside: a spark slides from the old target to the new.
          const fx = this.cx(e.from.x), fy = this.cy(e.from.y) - 6;
          // Carried along by a push or a drag, the aim just slides with its striker.
          if (!e.carried) this.floatText(fx, fy - 20, 'Turned', '#f0b72f');
          await this.glob(e.from, e.to, e.carried ? C.threat : C.ichor);
          break;
        }
        case 'snuffed': {
          const x = this.cx(e.at.x), y = this.cy(e.at.y) - 6;
          this.floatText(x, y - 20, 'Put out', '#ffe08a');
          this.dust(x, y);
          break;
        }
        case 'warded': {
          const t = this.tokens.get(e.unit);
          if (t) this.floatText(t.root.x, t.root.y - 30, e.by === 'hymn' ? 'Knows that hymn' : 'Slides off', '#e6d8fb');
          break;
        }
        case 'grief': {
          const t = this.tokens.get(e.unit);
          if (t) this.floatText(t.root.x, t.root.y - 30, 'Grief: +1 damage', '#e08a7a');
          break;
        }
        case 'ichorGain': {
          // The dead bleed: a gold drop rises toward the squad's purse.
          const t = this.tokens.get(e.unit);
          if (t) {
            this.floatText(t.root.x, t.root.y - 30, `+${e.amount} Ichor`, '#f0b72f');
            this.motes({ x: Math.round((t.root.x - TILE / 2) / TILE), y: Math.round((t.root.y - TILE / 2) / TILE) }, { x: Math.round((t.root.x - TILE / 2) / TILE), y: -1 }, C.ichor);
          }
          break;
        }
        case 'strikeLands':
          await this.playStrike(e, after);
          break;
        case 'damage': {
          const t = this.tokens.get(e.unit);
          if (!t) break;
          // The harder the blow, the bigger the number, the longer the freeze and the more the board jolts.
          const n = e.amount;
          this.floatText(t.root.x, t.root.y, `−${n}`, '#ff7a66', Math.min(34, 20 + n * 3));
          t.sprite.setTintFill(0xff4a35);
          const u = unitById(after, e.unit);
          if (u) this.drawHp(t, { ...u, hp: e.hpAfter });
          this.shake(60 + n * 25, Math.min(0.011, 0.0016 * n));
          await this.wait(60 + n * 18);
          // Knocked back a step from where the blow came, then they find their feet.
          const src = this.lastFrom;
          if (src && !this.calm()) {
            const dx = t.root.x - this.cx(src.x), dy = t.root.y - this.cy(src.y);
            const d = Math.hypot(dx, dy);
            if (d > 1) await this.tween({ targets: t.root, x: t.root.x + (dx / d) * (4 + n), y: t.root.y + (dy / d) * (4 + n), duration: 60, yoyo: true, ease: 'Quad.easeOut' });
          }
          if (t.sprite.active) t.sprite.clearTint();
          await this.wait(70);
          break;
        }
        case 'unmoved': {
          const t = this.tokens.get(e.unit);
          if (!t) break;
          this.floatText(t.root.x, t.root.y - 16, 'unmoved', '#cfc6b8');
          await this.tween({ targets: t.root, x: t.root.x + 4, duration: 50, yoyo: true, repeat: 2 });
          break;
        }
        case 'quieting': {
          const t = this.tokens.get(e.unit);
          if (t) this.dust(t.root.x, t.root.y);
          if (t && e.byEnemy) {
            this.floatText(t.root.x, t.root.y - 18, `Q${e.level}`, '#c9b2ec');
            await this.wait(160);
          }
          break;
        }
        case 'heal': {
          const t = this.tokens.get(e.unit);
          if (t) this.floatText(t.root.x, t.root.y, `+${e.amount}`, '#f0b72f');
          await this.wait(150);
          break;
        }
        case 'death': {
          const t = this.tokens.get(e.unit);
          if (!t) break;
          if (e.cause === 'fell') {
            // Over the lip: grit from the edge, a long drop into the dark, and a thud far below.
            this.dust(t.root.x, t.root.y + 10);
            this.ring(t.root.x, t.root.y, 0x000000, 30, 6, 6);
            await this.tween({ targets: t.root, scale: 0.1, alpha: 0, angle: 90, y: t.root.y + 14, duration: 520, ease: 'Cubic.easeIn' });
            this.time.delayedCall(260 * this.speed, () => this.shake(140, 0.004));
          } else if (e.cause === 'quiet') {
            // Turned to chalk: the colour drains, cracks show, dust falls.
            t.sprite.setTexture(this.chalkTexture(t.sprite.texture.key));
            t.chalk.setVisible(false);
            t.hp.setVisible(false);
            const cracks = this.add.graphics().lineStyle(2, 0x6b625a, 0.9).setDepth(11);
            cracks.lineBetween(t.root.x - 8, t.root.y - 24, t.root.x + 2, t.root.y - 4).lineBetween(t.root.x + 2, t.root.y - 4, t.root.x - 4, t.root.y + 14).lineBetween(t.root.x + 10, t.root.y - 14, t.root.x + 4, t.root.y + 2);
            this.dust(t.root.x, t.root.y);
            await this.wait(520);
            cracks.destroy();
          } else if (e.cause === 'fled' || e.cause === 'taken') await this.tween({ targets: t.root, alpha: 0, y: t.root.y - 18, duration: 520 });
          else {
            const u = unitById(after, e.unit);
            this.burst(t.root.x, t.root.y, u?.side === 'enemy' ? 0x5a1a12 : 0x8a2a1e, 10, 5);
            // A heavy Ichor blow that kills, or the fall of a boss, lands with a flash and a beat of stillness.
            const heavy = u?.side === 'enemy' && (['toll', 'burst', 'slam'].includes(this.lastBlow ?? '') || ENEMIES[u.kind as EnemyKind]?.heavy);
            if (heavy) {
              this.wash(0xffd27a, 0.22, 360);
              this.burst(t.root.x, t.root.y, C.ichor, 14, 6);
              await this.wait(140);
            }
            t.sprite.setTintFill(0x2a0d08);
            await this.tween({ targets: t.root, alpha: 0, y: t.root.y + 6, duration: 320 });
          }
          t.root.destroy();
          this.tokens.delete(e.unit);
          break;
        }
        case 'graze': {
          // A quick blow at someone walking away.
          const v = unitById(after, e.unit);
          if (v) await this.pose(e.by, { x: v.x, y: v.y }, 0.2);
          break;
        }
        case 'stolen': {
          // A gold mote snatched from the victim to the Knife.
          const from = unitById(after, e.from), to = unitById(after, e.by);
          const ft = this.tokens.get(e.from);
          if (ft) this.floatText(ft.root.x, ft.root.y - 30, '−1 Ichor', '#f0b72f');
          if (from && to && ft) {
            const tt = this.tokens.get(e.by);
            const p = (t: Token) => ({ x: Math.round((t.root.x - TILE / 2) / TILE), y: Math.round((t.root.y - TILE / 2) / TILE) });
            this.motes(p(ft), tt ? p(tt) : to, C.ichor);
          }
          await this.wait(240);
          break;
        }
        case 'tolled':
          for (const id of e.pushed) {
            const t = this.tokens.get(id);
            if (t) this.floatText(t.root.x, t.root.y - 30, 'Driven back', '#d9cbb4', 16);
          }
          break;
        case 'split':
        case 'rallied': {
          // New bodies: Scablings burst out of a Scab; a Chanter comes to the Mother's call.
          const src = unitById(after, e.unit);
          const ids = e.type === 'split' ? e.into : e.called;
          const ox = src ? this.cx(src.x) : 0, oy = src ? this.cy(src.y) : 0;
          if (e.type === 'split') {
            this.burst(ox, oy, 0x6b2620, 14, 6);
            this.burst(ox, oy, C.ichor, 6, 4);
          } else {
            this.wash(C.quiet, 0.2, 420);
            if (src) {
              this.floatText(ox, oy - 34, 'She calls her faithful', '#e6d8fb', 18);
              for (let i = 0; i < 3; i++) this.time.delayedCall(i * 140 * this.speed, () => this.ring(ox, oy - 6, C.quiet, 10, 70, 4));
            }
          }
          for (const id of ids) {
            const u = unitById(after, id);
            if (!u || this.tokens.has(id)) continue;
            const t = this.makeToken(u);
            this.drawHp(t, u);
            if (src) t.root.setPosition(ox, oy);
            t.root.setScale(0.3).setAlpha(0);
            this.tween({ targets: t.root, x: this.cx(u.x), y: this.cy(u.y), scale: 1, alpha: 1, duration: 320, ease: 'Back.easeOut' });
          }
          await this.wait(380);
          break;
        }
        case 'collapse':
          this.shake(380, 0.012);
          this.drawTiles(after, { tiles: [], kind: null, selected: null });
          await this.wait(420);
          break;
        case 'crack':
          this.shake(200, 0.004);
          // Dust and grit shaken loose from above.
          for (let i = 0; i < 24; i++) {
            const d = this.add.rectangle(Math.random() * this.scale.width, -10, 4, 4, 0xa8977d, 0.9);
            this.fx(d, { y: this.scale.height * (0.5 + Math.random() * 0.5), alpha: 0, duration: 900 + Math.random() * 500, delay: Math.random() * 300 });
          }
          break;
        case 'spawn': {
          const u = unitById(after, e.unit);
          if (!u) break;
          const t = this.makeToken(u);
          this.drawHp(t, u);
          t.root.setScale(0.2).setAlpha(0);
          await this.tween({ targets: t.root, scale: 1, alpha: 1, duration: 260, ease: 'Back.easeOut' });
          break;
        }
        case 'round': {
          // The Sleeper's heart, once a round: two dull beats through the whole board.
          this.wash(0x7a1208, 0.18, 260);
          this.wash(0x7a1208, 0.12, 260, 330);
          const banner = this.add.text(this.scale.width / 2, this.scale.height / 2, `Round ${e.round}`, { fontFamily: 'Grenze Gotisch, serif', fontSize: '56px', color: '#ece2d4', stroke: '#000', strokeThickness: 6 }).setOrigin(0.5).setDepth(30).setAlpha(0);
          await this.tween({ targets: banner, alpha: 1, duration: 160, yoyo: true, hold: 280 });
          banner.destroy();
          break;
        }
        default:
          break;
      }
    }
  }
}
