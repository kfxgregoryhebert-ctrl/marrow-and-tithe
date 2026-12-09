// Holds the battle state, the undo history and what the player has selected.
// It calls the rules in src/core and asks the scene to animate the results.
import { abilityTargets, cloneState, createBattle, endTurn, moveTargets, performAbility, performMove, type BattleOptions, type Scenario } from '../core/battle';
import { living, pathTo, samePos, unitAt, unitById } from '../core/board';
import type { AbilityId, BattleState, GameEvent, Pos } from '../core/types';
import type { BattleScene, Highlights } from './BattleScene';
import { describe } from './describe';

export type Mode = 'move' | AbilityId | null;

export class Controller {
  state!: BattleState;
  selected: number | null = null;
  mode: Mode = 'move';
  inspected: number | null = null;
  log: string[] = [];
  busy = false;
  /** Company member names by member id, for the panel. */
  names: Record<number, string> = {};
  private history: BattleState[] = [];
  private listeners: (() => void)[] = [];

  constructor(private scene: BattleScene) {}

  onChange(fn: () => void) {
    this.listeners.push(fn);
  }

  private changed() {
    this.scene.sync(this.state, this.highlights());
    for (const fn of this.listeners) fn();
  }

  /** Begin a new battle, or resume a saved one (with its log). */
  start(params: { scenario: Scenario; seed: number; options?: BattleOptions } | { saved: BattleState; log?: string[] }) {
    this.scene.reset();
    if ('saved' in params) {
      this.state = params.saved;
      this.log = params.log ?? [];
    } else {
      const { state, events } = createBattle(params.scenario, params.seed, params.options);
      this.state = state;
      this.log = [];
      this.record(events);
      this.addLog(`${params.scenario.name}. Round 1. Red lines show each enemy's next strike.`);
    }
    this.history = [];
    this.selected = living(this.state, 'squad')[0]?.id ?? null;
    this.mode = 'move';
    this.inspected = null;
    this.changed();
  }

  canUndo() {
    return this.history.length > 0 && this.state.phase === 'player' && !this.busy;
  }

  highlights(): Highlights {
    const tiles = this.selected === null || this.busy ? [] : this.mode === 'move' ? moveTargets(this.state, this.selected) : this.mode ? abilityTargets(this.state, this.selected, this.mode) : [];
    return { tiles, kind: this.mode === 'move' ? 'move' : this.mode ? 'target' : null, selected: this.selected };
  }

  select(id: number) {
    const u = unitById(this.state, id);
    if (!u || u.dead || u.side !== 'squad' || this.busy) return;
    this.selected = id;
    this.mode = u.ap > 0 ? 'move' : null;
    this.changed();
  }

  setMode(mode: Mode) {
    if (this.busy) return;
    this.mode = mode;
    this.changed();
  }

  async clickTile(p: Pos) {
    if (this.busy || this.state.phase !== 'player') return;
    if (p.x < 0 || p.y < 0 || p.x >= this.state.width || p.y >= this.state.height) return;
    const { tiles } = this.highlights();
    if (this.selected !== null && this.mode && tiles.some((t) => samePos(t, p))) {
      await this.act(p);
      return;
    }
    const u = unitAt(this.state, p);
    if (u?.side === 'squad') this.select(u.id);
    else if (u?.side === 'enemy') {
      this.inspected = u.id;
      this.changed();
    }
  }

  private async act(p: Pos) {
    const id = this.selected!;
    const before = cloneState(this.state);
    const paths = new Map<number, Pos[]>();
    let events: GameEvent[];
    if (this.mode === 'move') {
      paths.set(id, pathTo(this.state, unitById(this.state, id)!, p));
      events = performMove(this.state, id, p);
    } else {
      events = performAbility(this.state, id, this.mode as AbilityId, p);
    }
    if (!events.length) return;
    this.history.push(before);
    await this.animate(events, paths);
    const u = unitById(this.state, id);
    this.mode = u && !u.dead && u.ap > 0 ? 'move' : null;
    if (!u || u.dead) this.selected = living(this.state, 'squad')[0]?.id ?? null;
    this.changed();
  }

  async endTurn() {
    if (this.busy || this.state.phase !== 'player') return;
    this.history = [];
    this.mode = null;
    const events = endTurn(this.state);
    await this.animate(events);
    const sel = this.selected !== null ? unitById(this.state, this.selected) : undefined;
    if (!sel || sel.dead) this.selected = living(this.state, 'squad')[0]?.id ?? null;
    const s = this.selected !== null ? unitById(this.state, this.selected) : undefined;
    this.mode = s && s.ap > 0 ? 'move' : null;
    this.changed();
  }

  undo() {
    if (!this.canUndo()) return;
    this.state = this.history.pop()!;
    const u = this.selected !== null ? unitById(this.state, this.selected) : undefined;
    this.mode = u && u.ap > 0 ? 'move' : null;
    this.addLog('Undone.');
    this.changed();
  }

  private async animate(events: GameEvent[], paths?: Map<number, Pos[]>) {
    this.busy = true;
    this.record(events);
    for (const fn of this.listeners) fn();
    // Tokens still show the state before these events; the scene animates them forward, then changed() syncs.
    this.scene.clearHighlights();
    await this.scene.play(events, this.state, paths);
    this.busy = false;
  }

  private record(events: GameEvent[]) {
    for (const e of events) {
      const line = describe(e, this.state);
      if (line) this.addLog(line);
    }
  }

  private addLog(line: string) {
    this.log.unshift(line);
    this.log.length = Math.min(this.log.length, 14);
  }
}
