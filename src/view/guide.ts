// The battle guide: short prompts through the first contract, once per player.
// Each step moves on when the player does what it describes, or when they press Next.
import { markTip, tipSeen, type Tip } from './tips';
import { loadSettings, saveSettings } from '../audio';

export type GuideSignal = 'move' | 'ability' | 'endTurn';

interface Step {
  title: string;
  text: string;
  /** What the player does to finish this step. */
  until: GuideSignal;
}

const STEPS: Step[] = [
  {
    title: 'Move',
    text: 'Your three debtors stand at the bottom of the board. Gold squares show where the selected one can walk: tap one. Each member has 2 actions a round: two moves, or a move and one ability.',
    until: 'move',
  },
  {
    title: 'Read the red lines',
    text: 'Each red line is an enemy\'s next strike. It lands on the red tile at the start of the enemy turn, on whoever stands there. Coyle\'s tappers, the hooded men with buckets, cannot move: stand between them and danger, or deal with the attacker.',
    until: 'move',
  },
  {
    title: 'Move their strikes',
    text: 'A shoved or hooked enemy keeps its strike, but the strike moves with it: push it so the blow lands on empty ground, or on another enemy. Shove one into a pit and it dies. Each member may use one ability a round, plus a move. Pick Shove (Bone-Warden) or Hook (Tithe-Collector) in the panel, then a white square. Before it happens you see what it will do: point at the square, or on a phone tap it once, then tap again (or Do it) to commit.',
    until: 'ability',
  },
  {
    title: 'End the turn',
    text: 'When everyone has acted, press End turn. Enemies strike, then move and show their next strikes. You can Undo any action before you end the turn.',
    until: 'endTurn',
  },
  {
    title: 'Purple lines and gold abilities',
    text: 'Purple lines add Quieting instead of damage. At 4 a member turns to chalk for good, so kill the Pilgrim Chanters early. Gold abilities are your strongest. They spend the battle\'s own Ichor (2 to start, +1 for each kill) and add Quieting. Burn Ichor makes any free ability stronger for 1. What you don\'t spend is bottled and brought home. Win the battle to finish the guide.',
    until: 'endTurn',
  },
];

const $ = (id: string) => document.getElementById(id)!;

export class Guide {
  private step = 0;
  active = false;
  /** A one-time tip on show in the guide's place, when the guide itself isn't running. */
  private shown: Tip | null = null;
  /** On a phone the note over the board can be folded down to its title line. */
  private folded = false;

  /** Show a one-time tip, unless the guide is running or the tip was seen before. */
  tip(t: Tip | null): void {
    if (!t || this.active || this.shown || tipSeen(t.id)) return;
    this.shown = t;
    this.render();
  }

  constructor() {
    $('guide').addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
      if (!b) return;
      if (b.dataset.guide === 'next') this.next();
      else if (b.dataset.guide === 'skip') this.finish();
      else if (b.dataset.guide === 'fold') {
        this.folded = !this.folded;
        this.render();
      }
      else if (b.dataset.guide === 'tip' && this.shown) {
        markTip(this.shown.id);
        this.shown = null;
        this.render();
      }
    });
  }

  /** Start the guide if this player hasn't finished or skipped it. */
  begin(): void {
    this.active = !loadSettings().guideDone;
    this.step = 0;
    this.render();
  }

  stop(): void {
    this.active = false;
    this.shown = null;
    this.render();
  }

  signal(s: GuideSignal): void {
    if (this.active && STEPS[this.step]?.until === s) this.next();
  }

  private next(): void {
    this.step++;
    if (this.step >= STEPS.length) this.finish();
    else this.render();
  }

  finish(): void {
    const settings = loadSettings();
    settings.guideDone = true;
    saveSettings(settings);
    this.stop();
  }

  private render(): void {
    const el = $('guide');
    el.classList.toggle('folded', this.folded);
    const fold = `<button class="link fold" type="button" data-guide="fold" aria-expanded="${!this.folded}">${this.folded ? 'Show' : 'Hide'}</button>`;
    // On a phone it floats just under the header, over the top of the board.
    const head = document.querySelector('.site-head')?.getBoundingClientRect();
    if (head) document.body.style.setProperty('--board-top', `${Math.round(head.bottom)}px`);
    if (!this.active && this.shown) {
      el.hidden = false;
      el.innerHTML = `<div class="guide-head"><b>${this.shown.title}</b><span>${fold}<button class="link" type="button" data-guide="tip">Got it</button></span></div><p>${this.shown.text}</p>`;
      return;
    }
    if (!this.active) {
      el.hidden = true;
      return;
    }
    const st = STEPS[this.step];
    el.hidden = false;
    el.innerHTML = `<div class="guide-head"><b>${this.step + 1} of ${STEPS.length} · ${st.title}</b><span>${fold}<button class="link" type="button" data-guide="next">${this.step === STEPS.length - 1 ? 'Done' : 'Next'}</button><button class="link" type="button" data-guide="skip">Skip the guide</button></span></div><p>${st.text}</p>`;
  }
}
