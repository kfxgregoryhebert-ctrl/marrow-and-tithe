// The app: one company (campaign) moving between Lantern Gate and battles.
// Saves to the browser after every change so a reload picks up where you left off.
import { dismissReport, choose, chooseRoad, fillSquad, toggleSquad, treatWound, deferTithe, finishBattle, newCampaign, payTitheBlood, payTitheIchor, recruit, skipOptional, takeContract, tonic, type CampaignState } from './core/campaign';
import type { BattleState } from './core/types';
import { TRAITS, WOUNDS, type WoundId } from './core/traits';
import type { Controller } from './view/controller';
import { gateStatus, mapThumb, renderGate } from './view/gate';
import { renderBriefing, renderReport } from './view/screens';
import { MAPS } from './core/scenarios';
import { renderTitle } from './view/title';
import { Guide } from './view/guide';
import { battleTip, markTip } from './view/tips';
import { glossaryList } from './view/glossary';
import { loadSettings, saveSettings, sound } from './audio';

const SAVE_KEY = 'marrow-and-tithe/save-v5';

export interface SaveData {
  campaign: CampaignState;
  battle?: BattleState;
  battleLog?: string[];
  battleName?: string;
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
    $('sound-btn').addEventListener('click', () => this.toggleSound());
    $('menu-btn').addEventListener('click', () => this.showTitle());
    this.updateSoundLabel();
    $('glossary').innerHTML = glossaryList();
    ctl.onAction = (kind) => this.guide.signal(kind);
    ctl.onChange(() => {
      if (document.body.dataset.screen === 'battle') this.save();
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
    } else this.campaign = newCampaign(Date.now() % 2147483646);
    this.showGate();
  }

  private isSave(d: unknown): d is SaveData {
    return !!d && typeof d === 'object' && 'campaign' in d;
  }

  private load(): SaveData | null {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      return raw ? (JSON.parse(raw) as SaveData) : null;
    } catch {
      return null;
    }
  }

  private save() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(this.snapshot()));
    } catch {
      /* storage unavailable: the game still runs, it just won't resume after a reload */
    }
  }

  private toggleSound() {
    const s = loadSettings();
    s.sound = !s.sound;
    saveSettings(s);
    sound.setEnabled(s.sound);
    if (s.sound) sound.play('ui');
    this.updateSoundLabel();
    if (document.body.dataset.screen === 'title') this.showTitle();
  }

  private updateSoundLabel() {
    $('sound-btn').textContent = `Sound: ${loadSettings().sound ? 'on' : 'off'}`;
  }

  showTitle() {
    document.body.dataset.screen = 'title';
    const saved = this.load();
    renderTitle($('title'), saved?.campaign ?? null, loadSettings().sound);
    window.scrollTo({ top: 0 });
  }

  private onTitleClick(e: Event) {
    const t = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!t) return;
    sound.play('ui');
    const d = t.dataset;
    const confirmBox = $('title').querySelector<HTMLElement>('.confirm');
    if (d.continue !== undefined) this.resume();
    else if (d.sound !== undefined) this.toggleSound();
    else if (d.newrun !== undefined) {
      const saved = this.load();
      if (saved && saved.campaign.phase !== 'over' && saved.campaign.phase !== 'complete' && confirmBox) confirmBox.hidden = false;
      else this.startNew();
    } else if (d.newrunYes !== undefined) this.startNew();
    else if (d.newrunNo !== undefined && confirmBox) confirmBox.hidden = true;
  }

  private startNew() {
    this.campaign = newCampaign(Date.now() % 2147483646);
    sound.play('page');
    this.showGate();
  }

  private showGate() {
    document.body.dataset.screen = 'gate';
    $('where').textContent = 'Lantern Gate · build 0.8';
    $('status').innerHTML = gateStatus(this.campaign);
    const c = this.campaign;
    const brief = this.briefing !== null ? c.offers.find((o) => o.id === this.briefing) : undefined;
    if (!brief) this.briefing = null;
    if (c.report) renderReport($('gate'), c);
    else if (brief) renderBriefing($('gate'), c, brief, mapThumb(MAPS.find((m) => m.id === brief.mapId) ?? MAPS[0], brief));
    else renderGate($('gate'), c, this.gateNotice);
    this.gateNotice = '';
    this.save();
    window.scrollTo({ top: 0 });
  }

  private showBattle(params: Parameters<Controller['start']>[0]) {
    document.body.dataset.screen = 'battle';
    $('where').textContent = `${this.battleName} · build 0.8`;
    this.ctl.names = Object.fromEntries(this.campaign.members.map((m) => [m.id, m.name]));
    this.ctl.about = Object.fromEntries(
      this.campaign.members.map((m) => [m.id, [`${TRAITS[m.trait].name}: ${TRAITS[m.trait].effect}`, ...m.wounds.map((w) => `${WOUNDS[w].name}: ${WOUNDS[w].effect}`)].join(' ')]),
    );
    this.ctl.start(params);
    // The guide runs in the first contract only.
    if (this.campaign.active?.story === 'ledges') this.guide.begin();
    else this.guide.stop();
    this.guide.tip(battleTip(this.ctl.state));
    this.save();
    window.scrollTo({ top: 0 });
  }

  /** Called from the battle's end screen. */
  returnFromBattle() {
    if (this.campaign.phase !== 'battle' || this.ctl.state.phase === 'player') return;
    if (this.ctl.state.phase === 'won' && this.campaign.active?.story === 'ledges' && this.guide.active) this.guide.finish();
    this.guide.stop();
    finishBattle(this.campaign, this.ctl.state);
    this.showGate();
  }

  private onGateClick(e: Event) {
    const t = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!t || t.disabled) return;
    const c = this.campaign;
    const d = t.dataset;
    sound.play(d.tonic || d.treat || d.tithe === 'ichor' ? 'ichor' : d.choice !== undefined || d.contract ? 'page' : 'ui');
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
    if (d.tipOk) {
      markTip(d.tipOk);
      this.showGate();
      return;
    }
    if (d.onward !== undefined) {
      dismissReport(c);
      this.showGate();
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
      this.briefing = null;
      const offer = c.offers.find((o) => o.id === Number(d.contract));
      const battle = takeContract(c, Number(d.contract));
      if (!battle || !offer) return;
      this.battleName = `${offer.title} · ${battle.scenario.name}`;
      this.showBattle({ scenario: battle.scenario, seed: battle.seed, options: battle.options });
      return;
    }
    if (d.tonic) tonic(c, Number(d.tonic));
    else if (d.recruit) recruit(c, Number(d.recruit));
    else if (d.tithe === 'ichor') payTitheIchor(c);
    else if (d.tithe === 'defer') deferTithe(c);
    else if (d.blood) payTitheBlood(c, Number(d.blood));
    else if (d.treat) treatWound(c, Number(d.treat), d.wound as WoundId);
    else if (d.choice !== undefined) choose(c, Number(d.choice));
    else if (d.skip !== undefined) skipOptional(c);
    else if (d.road !== undefined) chooseRoad(c, Number(d.road));
    else if (d.squad) {
      e.preventDefault(); // the toggle sits in a row that would otherwise open or close
      if (toggleSquad(c, Number(d.squad)) === 'full') this.gateNotice = 'The squad is full: take someone out first.';
    } else if (d.fill !== undefined) fillSquad(c);
    else if (d.new !== undefined) this.campaign = newCampaign(Date.now() % 2147483646);
    this.showGate();
  }
}
