// The app: one company (campaign) moving between Lantern Gate and battles.
// Saves to the browser after every change so a reload picks up where you left off.
import { promote, dismissReport, pickStarters, sign, choose, chooseRoad, fillSquad, toggleSquad, treatWound, deferTithe, finishBattle, newCampaign, payTitheBlood, payTitheIchor, strikeFromLedger, recruit, skipOptional, takeContract, tonic, mapOf, chooseGate, currentSetup, currentEvent, retryBattle, chapterOf, type CampaignState } from './core/campaign';
import type { BattleState, SquadKind, UpgradeId } from './core/types';
import { TRAITS, WOUNDS, type WoundId } from './core/traits';
import type { Controller } from './view/controller';
import { currentRoom, gateStatus, mapThumb, renderGate, setRoom } from './view/gate';
import { renderBriefing, renderReport } from './view/screens';
import { ACT_1, CHAPTERS, STORY, type StoryId } from './core/act1';
import { playChapterCard } from './view/chapterCard';
import { playLedgerPage } from './view/ledgerPage';
import { hush, playBeats, type SpeechCtx } from './view/speech';
import { chatterAfter, chatterBegin, chatterWon } from './view/chatter';

/** The opening ends with the Ledger signed (the arrival); chapter cards start after it. */
const ARRIVAL_STEP = ACT_1.findIndex((st) => st.kind === 'event' && st.id === 'arrival');
import { PLACES, placeOfMap, trailOf, type PlaceId } from './core/atlas';
import { playMarch } from './view/march';
import { renderTitle } from './view/title';
import { fallenToCarry, hallEntry, unlocksFrom, type HallOutcome } from './core/hall';
import { loadHall, noteInHall } from './hallStore';
import { hallPage } from './view/hall';
import { slotsPage } from './view/slots';
import { forgetTold, typeOutScene } from './view/typeout';
import { playSigning } from './view/signing';
import { quitGame } from './desktop';
import { allSlots, clearSlot, firstEmpty, lastSlot, readSlot, writeSlot } from './slots';
import { Guide } from './view/guide';
import { suggestName, type Difficulty } from './core/opening';
import { battleTip, markTip, TIP_ANSWERED_BY } from './view/tips';
import { glossaryList } from './view/glossary';
import { ending as endingOf, playAftermath } from './view/aftermath';
import { loadSettings, saveSettings, sound } from './audio';


export interface SaveData {
  campaign: CampaignState;
  battle?: BattleState;
  battleLog?: string[];
  battleName?: string;
  /** When it was written (ms since 1970), for the slot list. */
  savedAt?: number;
}

const $ = (id: string) => document.getElementById(id)!;

export class App {
  /** A one-off message for the squad bar ("the squad is full"), cleared on the next render. */
  private gateNotice = '';
  campaign!: CampaignState;
  private battleName = '';
  /** The contract being looked at before a battle, if any. */
  private briefing: number | null = null;
  readonly guide = new Guide();

  constructor(private ctl: Controller) {
    $('gate').hidden = false;
    $('title').hidden = false;
    $('gate').addEventListener('click', (e) => this.onGateClick(e));
    $('title').addEventListener('click', (e) => this.onTitleClick(e));
    $('menu-btn').addEventListener('click', () => this.showTitle());
    $('glossary').innerHTML = glossaryList();
    ctl.onAction = (kind) => this.guide.signal(kind);
    ctl.onChange(() => {
      if (document.body.dataset.screen !== 'battle') return;
      // The battle is over once its last animation has played: the aftermath takes over.
      if (ctl.state.phase !== 'player' && !ctl.busy && this.campaign.phase === 'battle') this.endBattle();
      else this.save();
    });
  }

  snapshot(): SaveData {
    const onBattle = this.campaign.phase === 'battle';
    return { campaign: this.campaign, battle: onBattle ? this.ctl.state : undefined, battleLog: onBattle ? this.ctl.log : undefined, battleName: onBattle ? this.battleName : undefined };
  }

  /** Open on the title screen, unless the page is being reloaded mid-game (then resume where it was). */
  boot(data?: unknown) {
    if (this.isSave(data)) {
      this.resume(data);
      return;
    }
    this.showTitle();
  }

  private resume(given?: SaveData | null) {
    const saved = given ?? this.load();
    if (saved) {
      this.campaign = saved.campaign;
      if (saved.campaign.phase === 'battle' && saved.battle) {
        this.battleName = saved.battleName ?? '';
        this.showBattle({ saved: saved.battle, log: saved.battleLog });
        return;
      }
      if (saved.campaign.phase === 'battle') saved.campaign.phase = 'gate';
    } else this.campaign = this.freshCompany();
    this.showGate();
  }

  private isSave(d: unknown): d is SaveData {
    return !!d && typeof d === 'object' && 'campaign' in d;
  }

  /** Which save slot the company in play lives in. */
  private slot = lastSlot();

  private load(n = this.slot): SaveData | null {
    return readSlot(n);
  }

  /** Write this company's line in the Hall of the Fallen, once it has been signed. */
  private noteHall(outcome?: HallOutcome) {
    const c = this.campaign;
    if (!c || currentSetup(c) === 'signing') return;
    c.runId ??= Date.now();
    noteInHall(hallEntry(c, Date.now(), outcome));
  }

  /** A new company, starting with whatever earlier ones have opened. */
  private freshCompany(): CampaignState {
    const hall = loadHall();
    return newCampaign(Date.now() % 2147483646, knownClasses(), unlocksFrom(hall), fallenToCarry(hall));
  }

  /** The company in play, or the one kept in this browser: what the settings save to a file. */
  companySave(): SaveData | null {
    if (document.body.dataset.screen !== 'title') this.save();
    return this.load();
  }

  /** Play a company read from a file: it replaces the one kept in this browser. */
  openSave(data: SaveData) {
    this.campaign = data.campaign;
    writeSlot(this.slot, data);
    this.resume(data);
  }

  private save() {
    rememberClasses(this.campaign);
    this.noteHall();
    writeSlot(this.slot, this.snapshot());
  }

  showTitle() {
    document.body.dataset.screen = 'title';
    document.body.classList.remove('hall-open');
    sound.setScore('gate');
    // Back at the title, the Tally's song (once sound is on: the first visit is silent until a click).
    sound.theme('whole', 1.2);
    document.body.removeAttribute('data-fit');
    this.slot = lastSlot();
    const saved = this.load();
    renderTitle($('title'), saved?.campaign ?? null, loadHall().filter((h) => h.outcome !== 'playing').length, allSlots().filter((x) => x.data).length);
    window.scrollTo({ top: 0 });
  }

  private onTitleClick(e: Event) {
    const t = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!t) return;
    sound.play('ui');
    const d = t.dataset;
    const confirmBox = $('title').querySelector<HTMLElement>('.confirm');
    if (d.continue !== undefined) this.resume();
    else if (d.slots !== undefined) this.showSlots(false);
    else if (d.quit !== undefined) quitGame();
    else if (d.slotPlay !== undefined) {
      this.slot = Number(d.slotPlay);
      this.campaign = undefined as unknown as CampaignState;
      this.resume();
    } else if (d.slotNew !== undefined) this.startNew(Number(d.slotNew));
    else if (d.slotAsk !== undefined) this.showSlots(this.slotsReplacing, Number(d.slotAsk));
    else if (d.slotNo !== undefined) this.showSlots(this.slotsReplacing);
    else if (d.slotClear !== undefined) {
      this.abandonSlot(Number(d.slotClear));
      clearSlot(Number(d.slotClear));
      this.showSlots(false);
    } else if (d.slotReplace !== undefined) {
      this.abandonSlot(Number(d.slotReplace));
      this.startNew(Number(d.slotReplace));
    }
    else if (d.help !== undefined) document.getElementById('help-btn')?.click();
    else if (d.credits !== undefined) {
      document.getElementById('help-btn')?.click();
      requestAnimationFrame(() => document.getElementById('credits')?.scrollIntoView({ block: 'start' }));
    }
    else if (d.hall !== undefined) {
      document.body.classList.add('hall-open');
      $('title').innerHTML = hallPage(loadHall());
      window.scrollTo({ top: 0 });
    } else if (d.hallBack !== undefined) this.showTitle();
    else if (d.newrun !== undefined) {
      // A new company goes into an empty slot; with all three full, the player picks one to give up.
      const empty = firstEmpty();
      if (empty) this.startNew(empty);
      else this.showSlots(true);
    }
    void confirmBox;
  }

  private slotsReplacing = false;
  /** Where the battle under way is (from the march out), for the march home. */
  private battlePlace: { place: PlaceId; story?: StoryId } | null = null;
  /** The gate scene the player went to (someone waiting at the gate). */
  private visitOpen?: string;
  /** Penn's Ledger page is showing. */
  private penning = false;
  /** A chapter card is showing. */
  private carding = false;
  /** A march over the map is playing. */
  private marching = false;
  /** The signing scene is playing. */
  private signing = false;

  /** The three slots, from the title: play one, clear one, or (all full) choose one to replace. */
  private showSlots(replacing: boolean, asking?: number) {
    this.slotsReplacing = replacing;
    document.body.classList.add('hall-open');
    $('title').innerHTML = slotsPage(allSlots(), replacing, asking);
  }

  /** A company given up unfinished goes into the Hall as abandoned. */
  private abandonSlot(n: number) {
    const c = readSlot(n)?.campaign;
    if (c && c.phase !== 'over' && c.phase !== 'complete' && c.founder) noteInHall(hallEntry(c, Date.now(), 'abandoned'));
  }

  private startNew(slot = firstEmpty() ?? this.slot) {
    this.slot = slot;
    forgetTold();
    this.campaign = this.freshCompany();
    sound.play('page');
    this.showGate();
  }

  /** Which page the gate is showing: the same page re-rendered keeps its scroll; a new page starts at the top. */
  private pageKey(): string {
    const c = this.campaign;
    if (c.report) return 'report';
    if (this.briefing !== null) return `brief-${this.briefing}`;
    return `${c.phase}-${c.step}-${c.titheDue ? 'tithe' : ''}-${currentRoom()}`;
  }

  private lastPage = '';

  /**
   * Re-render the gate. When the page is the same one (a toggle, a tonic, a recruit), the thing the
   * player clicked stays where it was on screen; when it's a new page (a scene, a report, a
   * briefing), it opens at the top.
   */
  private showGate(clicked?: HTMLElement) {
    // A new chapter opens on its card first (not in the opening, and not over a report still to read).
    const c = this.campaign;
    const ch = chapterOf(c);
    if (c.phase === 'gate' && !c.report && c.step > ARRIVAL_STEP && ch.index > (c.chapterSeen ?? 0) && !this.carding) {
      c.chapterSeen = ch.index;
      this.carding = true;
      this.save();
      const words = CHAPTERS[ch.title];
      void playChapterCard({ act: 'Act 1, The Debt', index: ch.index, total: ch.total, title: ch.title, line: words?.line(c.flags) ?? '', scene: words?.scene ?? 'arrival' }).then(() => {
        this.carding = false;
        this.showGate();
      });
      return;
    }
    sound.setScore('gate');
    sound.setTension(0);
    const before = this.lastPage;
    const anchor = clicked && document.body.dataset.screen === 'gate' ? this.anchorOf(clicked) : null;
    const y = window.scrollY;
    this.renderGatePage();
    this.lastPage = this.pageKey();
    // Ness at the window, and the end of the act, have the Tally's song.
    if (before !== this.lastPage) {
      const ev = currentEvent(c);
      if (ev === 'foundling') sound.theme('opening', 0.8);
      else if (ev === 'actEnd') sound.theme('whole', 1);
    }
    if (before && before === this.lastPage) {
      window.scrollTo({ top: y, behavior: 'instant' as ScrollBehavior });
      if (anchor) this.restoreAnchor(anchor);
    } else {
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
      // Again once the page has settled: a focus or a late layout change can otherwise leave it scrolled down.
      requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior }));
    }
  }

  /**
   * Ways to find the clicked thing (or what holds it) again after the page is rebuilt, each with where
   * it sat on screen, most specific first.
   */
  private anchorOf(el: HTMLElement): { sel: string; top: number }[] {
    const sels: string[] = [];
    const tag = el.tagName.toLowerCase();
    const data = Object.entries(el.dataset).map(([k, v]) => `[data-${k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase())}="${CSS.escape(v ?? '')}"]`).join('');
    // The element's first class names what it is (a pill, a portrait slot); later classes are states that change.
    if (data) sels.push(`${tag}${data}${el.classList[0] ? '.' + CSS.escape(el.classList[0]) : ''}`);
    const holder = el.closest<HTMLElement>('[data-key]');
    if (holder?.dataset.key) sels.push(`[data-key="${CSS.escape(holder.dataset.key)}"]`);
    const section = el.closest<HTMLElement>('section, article, aside');
    if (section && section.classList.length) sels.push(`${section.tagName.toLowerCase()}${[...section.classList].map((c) => '.' + CSS.escape(c)).join('')}`);
    return sels.flatMap((sel) => {
      const old = sel === sels[0] ? el : $('gate').querySelector<HTMLElement>(sel);
      return old ? [{ sel, top: old.getBoundingClientRect().top }] : [];
    });
  }

  private restoreAnchor(anchor: { sel: string; top: number }[]): boolean {
    for (const a of anchor) {
      const el = $('gate').querySelector<HTMLElement>(a.sel);
      if (!el) continue;
      window.scrollBy({ top: el.getBoundingClientRect().top - a.top, behavior: 'instant' as ScrollBehavior });
      return true;
    }
    return false;
  }

  private renderGatePage() {
    document.body.dataset.screen = 'gate';
    document.body.classList.remove('info-open');
    $('where').textContent = `Lantern Gate · build ${__VERSION__}`;
    $('status').innerHTML = gateStatus(this.campaign);
    const c = this.campaign;
    const brief = this.briefing !== null ? c.offers.find((o) => o.id === this.briefing) : undefined;
    if (!brief) this.briefing = null;
    // After a battle the story at the gate comes first; then Penn writes the accounts into the Ledger.
    const storyFirst = !!c.report && c.phase === 'gate' && !!currentEvent(c);
    if (c.report && !storyFirst) {
      renderReport($('gate'), c);
      const r = c.report;
      if (!r.penned && !this.penning) {
        r.penned = true;
        this.penning = true;
        void playLedgerPage(c, r).then((pick) => {
          this.penning = false;
          if (pick === 'gate' && c.report === r) {
            dismissReport(c);
            this.showGate();
          }
        });
      }
    } else if (storyFirst) {
      renderGate($('gate'), c, this.gateNotice, this.visitOpen);
      typeOutScene($('gate'));
    } else if (brief) renderBriefing($('gate'), c, brief, mapThumb(mapOf(brief), brief));
    else {
      renderGate($('gate'), c, this.gateNotice, this.visitOpen);
      typeOutScene($('gate'));
    }
    // Pages built to fit the window (report, briefing, a scene, the end) turn off page scrolling.
    document.body.toggleAttribute('data-fit', !!$('gate').querySelector('.screen.fit'));
    this.gateNotice = '';
    this.save();
  }

  private showBattle(params: Parameters<Controller['start']>[0]) {
    // Back from a battle, the gate opens on the notice board.
    setRoom('board');
    document.body.classList.remove('battle-over');
    $('end').hidden = true;
    document.body.dataset.screen = 'battle';
    document.body.classList.remove('info-open');
    document.body.removeAttribute('data-fit');
    $('where').textContent = this.battleName;
    this.ctl.names = Object.fromEntries(this.campaign.members.map((m) => [m.id, m.name]));
    this.ctl.scene.memberNames = this.ctl.names;
    this.ctl.about = Object.fromEntries(
      this.campaign.members.map((m) => [m.id, [`${TRAITS[m.trait].name}: ${TRAITS[m.trait].effect}`, ...m.wounds.map((w) => `${WOUNDS[w].name}: ${WOUNDS[w].effect}`)].join(' ')]),
    );
    hush();
    chatterBegin();
    const traits = Object.fromEntries(this.campaign.members.map((m) => [m.id, m.trait]));
    this.ctl.onPlayed = (events) => chatterAfter(events, this.speechCtx(), traits);
    this.ctl.start(params);
    // Each place has its music; the Chalk Mother's shrine has hers.
    sound.setScore(this.ctl.state.theme ?? 'flesh');
    // A story battle opens with its people speaking on the board, before round 1 (not on a resumed battle).
    const story = this.campaign.active?.story;
    const opening = story && !('saved' in params) ? STORY[story].opening?.(this.campaign.flags) : undefined;
    // (The scene holds every click and key itself while it plays.)
    if (opening?.length) requestAnimationFrame(() => void playBeats(this.speechCtx(), opening));
    // The guide runs in the first contract only.
    if (this.campaign.active?.story === 'ledges') this.guide.begin();
    else this.guide.stop();
    this.guide.tip(battleTip(this.ctl.state));
    this.save();
    window.scrollTo({ top: 0 });
  }

  /** What speech on the board needs to know about this battle. */
  private speechCtx(): SpeechCtx {
    const c = this.campaign;
    return {
      scene: this.ctl.scene,
      state: this.ctl.state,
      names: this.ctl.names,
      neutralNames: (c.active?.neutrals ?? []).map((n) => n.name),
      founder: c.founder ?? 'the founder',
      log: (line) => this.ctl.note(line),
    };
  }

  /** The board's part in the end of a battle, set up by main.ts. */
  board?: { moment(won: boolean, ms: number): void; dim(alpha: number): void; speed(): number };

  /**
   * The battle has ended: the company's books are settled at once (so closing the app now loses nothing),
   * then the aftermath plays over the board before the report.
   */
  private endBattle() {
    const s = this.ctl.state;
    const ending = endingOf(s, this.ctl.names);
    const storyId = this.campaign.active?.story;
    // The act's last battle, won, ends on its own words.
    const finale = this.campaign.active?.story ? STORY[this.campaign.active.story].finale : undefined;
    if (finale && ending.won) {
      ending.held = finale.held;
      ending.title = finale.title;
      ending.line = `${ending.line} ${finale.line}`;
    }
    if (s.phase === 'won' && this.campaign.active?.story === 'ledges' && this.guide.active) this.guide.finish();
    this.guide.stop();
    // Where the battle was fought, for the march home. A battle carried on from a save (the game closed
    // mid-fight and opened again) has no march out behind it, so it is worked out here from the contract.
    const fought = this.campaign.active;
    if (!this.battlePlace && fought) this.battlePlace = { place: placeOfMap(fought.mapId), story: fought.story };
    finishBattle(this.campaign, s);
    if (this.campaign.report) this.campaign.report.line = ending.line;
    this.save();
    sound.play(ending.won ? 'win' : 'lose');
    // Then the Tally's song: its first phrase resolved for a win, slow and unfinished for a loss.
    sound.theme(ending.won ? 'won' : 'lost', 1.4);
    const k = this.board?.speed() ?? 1;
    const closing = storyId ? STORY[storyId].closing?.(this.campaign.flags, ending.won) : undefined;
    if (!closing?.length && ending.won) chatterWon(this.speechCtx(), Object.fromEntries(this.campaign.members.map((m) => [m.id, m.trait])));
    void (closing?.length ? playBeats(this.speechCtx(), closing) : Promise.resolve()).then(() => this.aftermath(ending, k));
  }

  private aftermath(ending: ReturnType<typeof endingOf>, k: number) {
    playAftermath($('end'), ending, this.campaign.report ?? null, k, {
      moment: (won, ms) => this.board?.moment(won, ms),
      dim: (a) => this.board?.dim(a),
      onReturn: () => this.returnFromBattle(),
    });
  }

  /** From the aftermath's last button: the march home, then the gate (its story first, then the report). */
  returnFromBattle() {
    const c = this.campaign;
    if (c.phase === 'battle' || this.marching) return;
    const r = c.report;
    const last = this.battlePlace;
    this.battlePlace = null;
    if (!r || c.phase === 'over' || c.phase === 'complete' || !last || last.place === 'gate') {
      $('end').hidden = true;
      this.showGate();
      return;
    }
    const names = (list: string[]) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : list[0]);
    const fallen = r.fallen.map((f) => f.name.split(' ')[0]);
    const own = last.story && r.won ? STORY[last.story].home?.(c.flags) : undefined;
    const line =
      own ??
      (!r.won
        ? `The Tally limps back up the Wound, beaten.${fallen.length ? ` ${names(fallen)} stayed behind for good.` : ''}`
        : fallen.length
          ? `Back up the Wound to Lantern Gate. ${names(fallen)} did not come back.`
          : r.lost.length
            ? `Back up the Wound to Lantern Gate, all of the Tally, and fewer of the people you were paid to keep.`
            : 'Back up the Wound to Lantern Gate. Everyone came back.');
    this.marching = true;
    void playMarch({
      from: last.place,
      to: 'gate',
      behind: trailOf(c).map((t) => t.place),
      dayFrom: c.day - 1,
      dayTo: c.day,
      heading: 'Home to Lantern Gate',
      line,
    }).then(() => {
      this.marching = false;
      $('end').hidden = true;
      this.showGate();
    });
    // The board stays under the march until it has covered the window.
  }

  private onGateClick(e: Event) {
    const t = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!t || t.disabled) return;
    const c = this.campaign;
    const d = t.dataset;
    // The opening's pages: picks that only change the page until the player commits.
    if (d.diff) {
      for (const b of $('gate').querySelectorAll<HTMLElement>('[data-diff]')) {
        b.classList.toggle('on', b === t);
        b.setAttribute('aria-checked', String(b === t));
      }
      return;
    }
    if (d.starter) {
      // One debtor per class, three in all. Tapping a chosen one lets them go.
      const gate = $('gate');
      const set = (b: HTMLElement, on: boolean) => {
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', String(on));
      };
      if (t.classList.contains('on')) set(t, false);
      else {
        const row = [...gate.querySelectorAll<HTMLElement>(`[data-kind="${d.kind}"]`)];
        const swapping = row.some((b) => b.classList.contains('on'));
        const count = gate.querySelectorAll('[data-starter].on').length;
        if (!swapping && count >= 3) {
          const note = gate.querySelector<HTMLElement>('[data-starter-note]');
          if (note) note.textContent = 'Three are chosen already. Tap one of them to let them go first.';
          return;
        }
        for (const b of row) set(b, b === t);
      }
      const n = gate.querySelectorAll('[data-starter].on').length;
      const go = gate.querySelector<HTMLButtonElement>('[data-starters]');
      if (go) {
        go.disabled = n !== 3;
        go.textContent = n === 3 ? 'Sign these three' : `Choose ${3 - n} more`;
      }
      const note = gate.querySelector<HTMLElement>('[data-starter-note]');
      if (note) note.textContent = '';
      return;
    }
    if (d.suggest !== undefined) {
      const input = document.getElementById('founder-name') as HTMLInputElement;
      input.value = suggestName(Math.random, input.value);
      return;
    }
    if (d.sign !== undefined) {
      const name = (document.getElementById('founder-name') as HTMLInputElement).value;
      const diff = ($('gate').querySelector<HTMLElement>('[data-diff].on')?.dataset.diff ?? 'hard') as Difficulty;
      sign(c, name, diff);
      sound.play('page');
      this.showGate(t);
      return;
    }
    if (d.starters !== undefined) {
      pickStarters(c, [...$('gate').querySelectorAll<HTMLElement>('[data-starter].on')].map((b) => Number(b.dataset.starter)));
      sound.play('page');
      this.showGate(t);
      return;
    }
    // A phone shows one part of a fitted page at a time: switch parts without rebuilding the page.
    if (d.paneTab !== undefined) {
      const screen = t.closest('.screen')!;
      for (const b of screen.querySelectorAll<HTMLElement>('[data-pane-tab]')) {
        b.classList.toggle('on', b === t);
        b.setAttribute('aria-selected', String(b === t));
      }
      for (const p of screen.querySelectorAll<HTMLElement>('.pane')) p.classList.toggle('on', p.dataset.pane === d.paneTab);
      return;
    }
    // Striking someone from the Ledger shows its cost first, in their card.
    if (d.strikeAsk !== undefined || d.strikeNo !== undefined) {
      const id = d.strikeAsk ?? d.strikeNo;
      const box = $('gate').querySelector<HTMLElement>(`[data-strike-box="${id}"]`);
      if (box) box.hidden = d.strikeNo !== undefined;
      const ask = $('gate').querySelector<HTMLElement>(`[data-strike-ask="${id}"]`);
      if (ask) ask.hidden = d.strikeAsk !== undefined;
      sound.play('ui');
      return;
    }
    // Giving someone to the Church asks again first, in the page.
    if (d.give !== undefined || d.giveNo !== undefined) {
      const box = $('gate').querySelector<HTMLElement>('.give-confirm');
      if (!box) return;
      for (const b of $('gate').querySelectorAll<HTMLElement>('[data-give]')) b.classList.toggle('on', b === t);
      box.hidden = d.giveNo !== undefined;
      if (d.give !== undefined) {
        const first = (c.members.find((m) => m.id === Number(d.give))?.name ?? '').split(' ')[0];
        box.querySelector<HTMLElement>('[data-ask-text]')!.textContent = d.ask ?? '';
        const yes = box.querySelector<HTMLButtonElement>('[data-blood]')!;
        yes.dataset.blood = d.give;
        yes.textContent = `Give ${first}`;
        box.querySelector<HTMLButtonElement>('[data-give-no]')!.textContent = `Keep ${first}`;
      }
      sound.play('ui');
      return;
    }
    sound.play(d.tonic || d.treat || d.tithe === 'ichor' ? 'ichor' : d.choice !== undefined || d.gateChoice !== undefined || d.contract ? 'page' : 'ui');
    // Abandoning asks first, in the page itself (browser confirm dialogs are blocked here).
    const confirmBox = $('gate').querySelector<HTMLElement>('.abandon .confirm');
    if (d.abandon !== undefined && confirmBox) {
      confirmBox.hidden = false;
      t.hidden = true;
      return;
    }
    if (d.cancel !== undefined && confirmBox) {
      confirmBox.hidden = true;
      $('gate').querySelector<HTMLElement>('[data-abandon]')!.hidden = false;
      return;
    }
    if (d.roomGo) {
      setRoom(d.roomGo, true);
      this.showGate();
      return;
    }
    // Doing what a tip explains answers it: it doesn't come back.
    for (const [tip, keys] of Object.entries(TIP_ANSWERED_BY)) if (keys.some((k) => d[k] !== undefined)) markTip(tip);
    if (d.tipOk) {
      markTip(d.tipOk);
      this.showGate(t);
      return;
    }
    if (d.promote && d.upgrade) {
      if (promote(c, Number(d.promote), d.upgrade as UpgradeId)) sound.play('page');
      this.showGate(t);
      return;
    }
    if (d.onward !== undefined) {
      dismissReport(c);
      this.showGate();
      return;
    }
    if (d.visit) {
      // Going to whoever is waiting at the gate opens their scene.
      this.visitOpen = d.visit;
      this.showGate();
      return;
    }
    if (d.chooseAny !== undefined) {
      // The opening's "Choose for me": any one of the choices on offer.
      const open = [...$('gate').querySelectorAll<HTMLButtonElement>('[data-choice]:not([disabled])')];
      open[Math.floor(Math.random() * open.length)]?.click();
      return;
    }
    if (d.retry !== undefined) {
      // Gentle: back to before the battle, and straight into it again.
      const id = retryBattle(c);
      const offer = id !== null ? c.offers.find((o) => o.id === id) : undefined;
      const battle = offer ? takeContract(c, offer.id) : null;
      if (!battle || !offer) return this.showGate();
      this.battlePlace = { place: placeOfMap(offer.mapId), story: offer.story };
      this.battleName = `${offer.title} · ${battle.scenario.name}`;
      this.showBattle({ scenario: battle.scenario, seed: battle.seed, options: battle.options });
      return;
    }
    if (d.brief) {
      this.briefing = Number(d.brief);
      this.showGate();
      return;
    }
    if (d.back !== undefined) {
      this.briefing = null;
      this.showGate();
      return;
    }
    if (d.contract) {
      if (this.marching) return;
      this.briefing = null;
      const offer = c.offers.find((o) => o.id === Number(d.contract));
      const behind = trailOf(c).map((t) => t.place);
      const day = c.day;
      const battle = takeContract(c, Number(d.contract));
      if (!battle || !offer) return;
      this.battleName = `${offer.title} · ${battle.scenario.name}`;
      // The company walks there over the map of the Limb, then the board opens as that place.
      const to = placeOfMap(offer.mapId);
      this.battlePlace = { place: to, story: offer.story };
      this.marching = true;
      this.save();
      void playMarch({
        from: 'gate',
        to,
        behind,
        dayFrom: day,
        dayTo: day + 1,
        heading: `To ${PLACES[to].name.replace(/^The /, 'the ')}`,
        line: (offer.story && STORY[offer.story].march) || `Out of Lantern Gate on ${offer.giver === 'church' ? 'the Church\'s' : offer.giver === 'barons' ? 'the Barons\'' : 'hired'} work: ${offer.title.toLowerCase()}. ${PLACES[to].blurb}`,
      }).then(() => {
        this.marching = false;
        this.showBattle({ scenario: battle.scenario, seed: battle.seed, options: battle.options });
      });
      return;
    }
    if (d.tonic) tonic(c, Number(d.tonic));
    else if (d.recruit) recruit(c, Number(d.recruit));
    else if (d.tithe === 'ichor') payTitheIchor(c);
    else if (d.tithe === 'defer') deferTithe(c);
    else if (d.blood) payTitheBlood(c, Number(d.blood));
    else if (d.strike) {
      const name = c.members.find((m) => m.id === Number(d.strike))?.name;
      if (strikeFromLedger(c, Number(d.strike))) this.gateNotice = `${name} is struck from the Ledger.`;
    }
    else if (d.treat) treatWound(c, Number(d.treat), d.wound as WoundId);
    else if (d.choice !== undefined) {
      // Signing the Ledger is the moment the Tally is founded: it gets a scene of its own first.
      if (currentEvent(c) === 'arrival') {
        if (this.signing) return;
        this.signing = true;
        // The figure he writes first and scrapes out: a little under what he settles on.
        const first = c.debt - 14 - (c.debt % 11);
        void playSigning({ founder: c.founder ?? 'The founder', first, debt: c.debt }).then(() => {
          this.signing = false;
          choose(c, Number(d.choice));
          this.showGate();
        });
        return;
      }
      choose(c, Number(d.choice));
    }
    else if (d.gateChoice !== undefined) chooseGate(c, Number(d.gateChoice));
    else if (d.skip !== undefined) skipOptional(c);
    else if (d.road !== undefined) chooseRoad(c, Number(d.road));
    else if (d.squad) {
      e.preventDefault(); // the toggle sits in a row that would otherwise open or close
      if (toggleSquad(c, Number(d.squad)) === 'full') this.gateNotice = 'The squad is full: take someone out first.';
    } else if (d.fill !== undefined) fillSquad(c);
    else if (d.new !== undefined) this.campaign = this.freshCompany();
    this.showGate(t);
  }
}

/** Classes opened by the story in any company on this browser. */
function knownClasses(): SquadKind[] {
  return (loadSettings().classes ?? []) as SquadKind[];
}

/** Note the classes this company has opened, so later companies can start with them. */
function rememberClasses(c: CampaignState): void {
  const s = loadSettings();
  const add = (c.unlocked ?? []).filter((k) => !(s.classes ?? []).includes(k));
  if (!add.length) return;
  s.classes = [...(s.classes ?? []), ...add];
  saveSettings(s);
}
