import { describe, expect, it } from 'vitest';
import { STORY, type StoryId } from '../src/core/act1';
import { MAP_H, MAP_PLACE, MAP_W, PLACES, placeOfStory, placeStates, trailOf } from '../src/core/atlas';
import { createBattle } from '../src/core/battle';
import { choose, currentStep, finishBattle, newCampaign,
  skipSetup, payTitheIchor, skipOptional, takeContract, type CampaignState, promote, promotionChoices } from '../src/core/campaign';
import { MAPS } from '../src/core/scenarios';

/** A new company past the signing (suggested name, Hard), standing at its mother's trade, as before the opening existed. */
function fresh(seed: number): CampaignState {
  const c = newCampaign(seed);
  skipSetup(c);
  return c;
}

/** Walk the opening's lasting choices without keeping their effects, so the numbers stay the plain ones. */
function plainOpening(c: CampaignState): boolean {
  const st = currentStep(c);
  if (st?.kind === 'setup') return skipSetup(c);
  if (st?.kind === 'event' && (st.id === 'background' || st.id === 'keepsake')) {
    choose(c, 0);
    delete c.background;
    delete c.keepsake;
    return true;
  }
  return false;
}

function winNext(c: CampaignState, offer = 0) {
  const t = takeContract(ready(c), c.offers[offer].id)!;
  const b = createBattle(t.scenario, t.seed, t.options).state;
  for (const u of b.units) if (u.side === 'enemy') u.dead = true;
  b.spawns = [];
  b.phase = 'won';
  finishBattle(c, b);
}

function walkTo(c: CampaignState, kind: string) {
  for (let i = 0; i < 40; i++) {
    const st = currentStep(c)!;
    if (st.kind === kind) return;
    if (plainOpening(c)) continue;
    if (st.kind === 'event') choose(c, st.id === 'origin' ? 1 : 0);
    else if (st.kind === 'optional') skipOptional(c);
    else if (st.kind === 'tithe') {
      c.ichor += 20;
      payTitheIchor(c);
    } else winNext(c);
  }
}

describe('the map of the Limb', () => {
  it('every battle map has a place, and every place lies on the map', () => {
    for (const m of MAPS) expect(MAP_PLACE[m.id], m.id).toBeDefined();
    for (const id of Object.keys(STORY) as StoryId[]) expect(PLACES[placeOfStory(id)]).toBeDefined();
    for (const p of Object.values(PLACES)) {
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThan(MAP_W);
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeLessThan(MAP_H);
    }
  });

  it('records each battle on the trail, and marks where the company may go next', () => {
    const c = fresh(7);
    walkTo(c, 'story');
    expect(placeStates(c).ledges).toBe('next');
    winNext(c);
    expect(trailOf(c).map((t) => t.place)).toEqual(['ledges']);
    walkTo(c, 'branch');
    const s = placeStates(c);
    expect(s.ledges).toBe('visited');
    expect(s.hollow).toBe('next');
    expect(s.holdfast).toBe('next');
    expect(s.shrine).toBe('ahead');
  });

  it('a road not taken is marked as passed by', () => {
    const c = fresh(7);
    walkTo(c, 'branch');
    winNext(c);
    walkTo(c, 'branch'); // the way to the shrine
    winNext(c, c.offers.findIndex((o) => o.story === 'lines'));
    const s = placeStates(c);
    expect(s.lowerLines).toBe('visited');
    expect(s.gallery).toBe('passed');
  });

  it('a save from before the trail was kept works it out from the script', () => {
    const c = fresh(7);
    walkTo(c, 'branch');
    winNext(c, c.offers.findIndex((o) => o.story === 'holdfast'));
    delete c.trail;
    expect(trailOf(c).map((t) => t.place)).toEqual(['ledges', 'holdfast']);
  });
});

/** Pick the first upgrade for anyone with a promotion waiting, so the next battle can be taken. */
function ready(c: CampaignState): CampaignState {
  for (const m of c.members) while (promotionChoices(m).length) promote(c, m.id, promotionChoices(m)[0]);
  return c;
}
