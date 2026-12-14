// The title screen: a drawn scene of Lantern Gate under the Sleeper's ribs, and the way in.
import type { CampaignState } from '../core/campaign';
import { ACT_1 } from '../core/act1';
import { gridUrl } from './pixelArt';
import { sceneTitle } from './pixelScenes';
import { isDesktop } from '../desktop';

const esc = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function renderTitle(el: HTMLElement, saved: CampaignState | null, hallCount = 0, slotsUsed = 0): void {
  const resume = saved && saved.phase !== 'over' && saved.phase !== 'complete';
  const where = saved
    ? saved.phase === 'complete'
      ? 'Act 1 complete'
      : saved.phase === 'over'
        ? 'The Tally is gone'
        : `Act 1, beat ${Math.min(saved.step + 1, ACT_1.length)} of ${ACT_1.length} · day ${saved.day} · ${saved.members.length} in the company`
    : '';
  el.innerHTML = `
    <div class="title-band">
      <img class="title-art" src="${gridUrl('title', sceneTitle)}" alt="">
      <div class="title-copy">
        <h1 class="title-name">Marrow &amp; Tithe</h1>
        <p class="tagline">A company of debtors, working off a blood tax on the corpse of a dying god.</p>
      </div>
    </div>
    <div class="title-menu">
      ${resume ? `<button class="btn primary" type="button" data-continue>Continue the Tally<small>${esc(where)}</small></button>` : ''}
      ${saved && !resume ? `<button class="btn" type="button" data-continue>${saved.phase === 'complete' ? 'Read how Act 1 ended' : 'Read how the Tally fell'}<small>${esc(saved.founder ?? 'The Tally')} · ${esc(where)}</small></button>` : ''}
      <button class="btn ${resume ? '' : 'primary'}" type="button" data-newrun>Found a new company${slotsUsed >= 3 ? '<small>All three places are taken: choose one to give up</small>' : slotsUsed ? `<small>In a free place: ${3 - slotsUsed} left</small>` : ''}</button>
      ${slotsUsed > 1 || (slotsUsed === 1 && !saved) ? `<button class="btn" type="button" data-slots>Your companies<small>${slotsUsed} kept</small></button>` : ''}
      ${hallCount ? `<button class="btn" type="button" data-hall>The Hall of the Fallen<small>${hallCount} compan${hallCount === 1 ? 'y' : 'ies'} remembered</small></button>` : ''}
      <button class="btn" type="button" data-help>How to play</button>
      <button class="btn" type="button" data-open-settings>Settings</button>
      ${isDesktop ? '<button class="btn" type="button" data-quit>Quit</button>' : ''}
    </div>
    <section class="title-about">
      <p><b>How it plays.</b> Lead a squad of three debtors through turn-based battles on small grids. Every enemy shows its next strike a turn ahead: get clear, turn the blow, shove it into a pit, or take the hit. Between battles, rest at Lantern Gate, sign new recruits, and pay the Church's Tithe: in Ichor, or in blood.</p>
      <p><b>This build</b> is Act 1, The Debt, in full. Name your founder, choose who your mother was, who you were and who signs on first, and how hard the Limb should be. Your daughter is the Church's surety, the road splits three times, and someone in the company is talking. Build 0.9. The pixel art and generated sound are works in progress.</p>
    </section>`;
}
