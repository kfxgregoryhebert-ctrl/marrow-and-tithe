// Holds the battle state, the undo history and what the player has selected.
// It calls the rules in src/core and asks the scene to animate the results.
import { abilityTargets, cloneState, followTiles, createBattle, endTurn, forecastAbility, moveTargets, performAbility, performMove, type BattleOptions, type Scenario } from '../core/battle';
import { living, pathTo, samePos, unitAt, unitById } from '../core/board';
import type { AbilityId, BattleState, GameEvent, Pos } from '../core/types';
import type { BattleScene, Highlights } from './BattleScene';
import { describe } from './describe';
import { dangerZone } from '../core/enemyAI';

export type Mode = 'move' | AbilityId | null;

export class Controller {
  state!: BattleState;
  selected: number | null = null;
  mode: Mode = 'move';
  inspected: number | null = null;
  /** The tile the player is aiming at: under the mouse, or tapped once on a phone. */
  aim: Pos | null = null;
  /** On a phone the first tap on a target only shows the forecast; this is set until the second tap. */
  armed = false;
  /** Show every tile an enemy could strike next round. */
  showZone = false;
  log: string[] = [];
  busy = false;
  /** Company member names by member id, for the panel. */
  names: Record<number, string> = {};
  /** One line per member on trait and wounds, for the panel. */
  about: Record<number, string> = {};
  private history: BattleState[] = [];
  private listeners: (() => void)[] = [];
  /** Told about each action the player takes, for the battle guide. */
  onAction: (kind: 'move' | 'ability' | 'endTurn') => void = () => {};

  constructor(readonly scene: BattleScene) {}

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
    this.selected = null;
    this.selectReady();
    this.inspected = null;
    this.changed();
  }

  /** Squad units that still have actions this round. */
  ready() {
    return this.state.phase === 'player' ? living(this.state, 'squad').filter((u) => u.ap > 0) : [];
  }

  /**
   * Keep the selected unit if it can still act; otherwise move to the next one that can, so taps on the
   * board always do something. With nobody left to act, the panel points to End turn.
   */
  private selectReady() {
    const cur = this.selected !== null ? unitById(this.state, this.selected) : undefined;
    if (!cur || cur.dead || cur.ap < 1) {
      const squad = living(this.state, 'squad');
      const idx = cur ? squad.findIndex((u) => u.id === cur.id) : -1;
      const next = [...squad.slice(idx + 1), ...squad.slice(0, idx + 1)].find((u) => u.ap > 0);
      this.selected = next?.id ?? (cur && !cur.dead ? cur.id : squad[0]?.id ?? null);
    }
    const u = this.selected !== null ? unitById(this.state, this.selected) : undefined;
    this.mode = u && !u.dead && u.ap > 0 ? 'move' : null;
  }

  canUndo() {
    return this.history.length > 0 && this.state.phase === 'player' && !this.busy;
  }

  /** Burn Ichor into the next ability (its empowered form). Cleared once used, or when someone else is picked. */
  power = false;

  togglePower() {
    if (this.busy) return;
    this.power = !this.power;
    this.disarm();
    this.changed();
  }

  highlights(): Highlights {
    const tiles = this.selected === null || this.busy ? [] : this.mode === 'move' ? moveTargets(this.state, this.selected) : this.mode ? abilityTargets(this.state, this.selected, this.mode, this.power) : [];
    const aimed = this.aim && tiles.some((t) => samePos(t, this.aim!)) ? this.aim : null;
    const forecast = aimed && this.mode && this.mode !== 'move' && this.selected !== null ? forecastAbility(this.state, this.selected, this.mode, aimed, this.power) : null;
    const zone = this.showZone && !this.busy && this.state.phase === 'player' ? dangerZone(cloneState(this.state)) : null;
    const follow = this.mode === 'move' && this.selected !== null ? this.state.strikes.filter((st) => st.mark === this.selected).flatMap((st) => followTiles(this.state, st)) : [];
    return { tiles, kind: this.mode === 'move' ? 'move' : this.mode ? 'target' : null, selected: this.selected, aim: aimed, forecast, zone, cursor: this.busy ? null : this.cursor, follow };
  }

  /** The forecast for the current aim, for the panel. */
  forecast() {
    return this.highlights().forecast ?? null;
  }

  /** The keyboard's aim, while the keys are in use; the mouse or a tap puts it away. */
  cursor: Pos | null = null;

  /** Move the keyboard's aim a step, starting from the chosen member. */
  moveCursor(dx: number, dy: number) {
    if (this.busy || this.state.phase !== 'player') return;
    const u = this.selected !== null ? unitById(this.state, this.selected) : undefined;
    const from = this.cursor ?? (u ? { x: u.x, y: u.y } : { x: 0, y: 0 });
    const p = { x: Math.max(0, Math.min(this.state.width - 1, from.x + dx)), y: Math.max(0, Math.min(this.state.height - 1, from.y + dy)) };
    this.cursor = p;
    this.armed = false;
    this.aim = p;
    this.changed();
  }

  /** Enter: confirm a forecast that asks first, else act on the aimed tile as a click would. */
  async enter() {
    if (this.armed) return this.confirm();
    if (this.cursor) await this.clickTile(this.cursor, false);
  }

  hover(p: Pos | null) {
    if (this.busy) return;
    if (this.cursor && p) {
      // The mouse is back: the keyboard's aim goes away.
      this.cursor = null;
    }
    if (this.armed) return; // a tap's forecast stays until the next tap
    const same = (!p && !this.aim) || (p && this.aim && samePos(p, this.aim));
    if (same) return;
    this.aim = p;
    this.changed();
  }

  toggleZone() {
    this.showZone = !this.showZone;
    this.changed();
  }

  select(id: number) {
    const u = unitById(this.state, id);
    if (!u || u.dead || u.side !== 'squad' || this.busy) return;
    this.selected = id;
    this.mode = u.ap > 0 ? 'move' : null;
    this.power = false;
    this.disarm();
    this.changed();
  }

  setMode(mode: Mode) {
    if (this.busy) return;
    this.mode = mode;
    // Back to walking: nothing is being burnt.
    if (mode === 'move' || mode === null) this.power = false;
    this.disarm();
    this.changed();
  }

  private disarm() {
    if (this.armed) this.aim = null;
    this.armed = false;
  }

  /** Act on the aimed tile (a phone's confirm button). */
  async confirm() {
    if (this.aim && this.armed) await this.clickTile(this.aim, false);
  }

  /** Back out of aiming: first the tap's forecast, then the ability, back to Move. */
  /** Called once a batch of events has played out on the board (the company's own lines listen). */
  onPlayed?: (events: GameEvent[]) => void;

  /** A line from outside the rules (speech on the board) into the battle log. */
  note(line: string): void {
    this.addLog(line);
    this.changed();
  }

  /** While the enemy turn (or any action) is playing out: hurry the rest of it along. */
  hurry(): boolean {
    if (!this.busy) return false;
    this.scene.hurry(true);
    return true;
  }

  /** Back out of an aim or an ability. False when there was nothing to back out of. */
  cancel(): boolean {
    if (this.busy) return true;
    let did = true;
    if (this.armed) this.disarm();
    else if (this.mode && this.mode !== 'move') this.mode = 'move';
    else if (this.power) this.power = false;
    else did = false;
    this.changed();
    return did;
  }

  async clickTile(p: Pos, touch = false) {
    if (this.busy || this.state.phase !== 'player') return;
    if (p.x < 0 || p.y < 0 || p.x >= this.state.width || p.y >= this.state.height) return;
    const { tiles } = this.highlights();
    if (this.selected !== null && this.mode && tiles.some((t) => samePos(t, p))) {
      // On a phone a move or an ability takes two taps: the first shows what it will do, the second does it.
      // An ability that would turn its user to chalk always asks first, mouse or not.
      // A move on a phone asks the same way, so a slip of the thumb doesn't spend an action.
      if ((touch || this.chalksSelf(p)) && !(this.armed && this.aim && samePos(this.aim, p))) {
        this.aim = p;
        this.armed = true;
        this.changed();
        return;
      }
      this.armed = false;
      this.aim = touch ? null : this.aim;
      await this.act(p);
      return;
    }
    if (this.armed) {
      this.disarm();
      this.changed();
      if (!unitAt(this.state, p)) return;
    }
    const u = unitAt(this.state, p);
    // A click on empty ground the ability can't reach puts the ability away, and the Burn with it, so
    // nothing burns by surprise later.
    if (!u && this.mode && this.mode !== 'move') {
      this.mode = 'move';
      this.power = false;
      this.changed();
      return;
    }
    // Tapping anything but an enemy or a protected person puts away what was being read about.
    if (u?.side !== 'enemy' && u?.side !== 'neutral' && this.inspected !== null) {
      this.inspected = null;
      if (u?.side !== 'squad') this.changed();
    }
    if (u?.side === 'squad') this.select(u.id);
    else if (u?.side === 'enemy' || u?.side === 'neutral') {
      this.inspected = u.id;
      this.changed();
    }
  }

  /** Whether using the chosen ability on `p` would bring its user to full Quieting. */
  chalksSelf(p: Pos | null = this.aim): boolean {
    if (!p || this.selected === null || !this.mode || this.mode === 'move') return false;
    const f = forecastAbility(this.state, this.selected, this.mode as AbilityId, p);
    const after = f?.after.units.find((u) => u.id === this.selected);
    return !!after?.dead && after.deathCause === 'quiet';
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
      events = performAbility(this.state, id, this.mode as AbilityId, p, this.power);
      if (events.length) this.power = false;
    }
    if (!events.length) return;
    this.onAction(this.mode === 'move' ? 'move' : 'ability');
    this.history.push(before);
    await this.animate(events, paths);
    this.selectReady();
    this.changed();
  }

  async endTurn() {
    if (this.busy || this.state.phase !== 'player') return;
    this.history = [];
    this.mode = null;
    this.disarm();
    const events = endTurn(this.state);
    this.onAction('endTurn');
    await this.animate(events);
    this.selectReady();
    this.changed();
  }

  undo() {
    if (!this.canUndo()) return;
    this.state = this.history.pop()!;
    this.disarm();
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
    this.scene.hurry(false);
    this.busy = false;
    this.onPlayed?.(events);
  }

  private record(events: GameEvent[]) {
    // Several reinforcements marked at once are one line, not the same line again and again.
    const marked = events.filter((e) => e.type === 'spawnMarked').length;
    let markedSaid = false;
    for (const e of events) {
      if (e.type === 'spawnMarked') {
        if (markedSaid) continue;
        markedSaid = true;
        if (marked > 1) {
          this.addLog(`${marked} reinforcements are coming: something claws at the flesh under each dashed circle. Stand on one to block it (you take 1).`);
          continue;
        }
      }
      const line = describe(e, this.state, this.names);
      if (line) this.addLog(line);
    }
  }

  /** Told each new line of the log as it is written (the screen reader's live region). */
  onLine: ((line: string) => void) | null = null;

  private addLog(line: string) {
    this.onLine?.(line);
    this.log.unshift(line);
    this.log.length = Math.min(this.log.length, 14);
  }
}
