// One-time tips: a short explanation the first time the player meets something new, at the gate or
// in a battle. Each is shown once, until dismissed, and remembered with the player's settings.
import { pendingRank } from '../core/growth';
import type { CampaignState } from '../core/campaign';
import { CAMPAIGN, currentStep, recruitCost, tithe, treatCost } from '../core/campaign';
import type { BattleState } from '../core/types';
import { loadSettings, saveSettings } from '../audio';

export interface Tip {
  id: string;
  title: string;
  text: string;
  /** The place at Lantern Gate it belongs to: shown there, and marked on that place's button. */
  room?: 'board' | 'house' | 'road' | 'chapel' | 'ledger';
}

/** What the player does that answers a tip, so it goes without needing "Got it". */
export const TIP_ANSWERED_BY: Record<string, string[]> = {
  recruit: ['recruit'], classes: ['recruit'], squad: ['squad'], promotion: ['promote'], injury: ['treat'], road: ['road'], optional: ['contract', 'skip'], tithe: ['tithe', 'blood'],
};

export function tipSeen(id: string): boolean {
  return (loadSettings().tips ?? []).includes(id);
}

export function markTip(id: string): void {
  const s = loadSettings();
  s.tips = [...new Set([...(s.tips ?? []), id])];
  saveSettings(s);
}

/** The first tip at the gate that the company's situation calls for and the player hasn't seen. */
export function gateTip(c: CampaignState): Tip | null {
  const st = currentStep(c);
  const list: (Tip | false)[] = [
    c.titheDue && { id: 'tithe', room: 'board', title: 'The Tithe', text: `The Church wants ${tithe(c)} Ichor from the company's stock. You can pay it, give one member to the Church instead, or put it off once: then it doubles and an inquisitor joins the next ${CAMPAIGN.shadowBattles} battles against you. Nothing else can happen until it is settled.` },
    c.members.some((m) => m.wounds.length > 0) && { id: 'injury', room: 'house', title: 'Injuries', text: `A member who ends a battle badly hurt comes back injured. An injury lasts until a Church physician treats it for ${treatCost(c)} Ichor: open the member's card under The company.` },
    st?.kind === 'branch' && { id: 'road', room: 'board', title: 'A choice of roads', text: 'Each road is a different battle with different people in it. The road you take can\'t be undone, and the others happen without you. Look down a road to see its battle before you choose.' },
    st?.kind === 'optional' && { id: 'optional', room: 'board', title: 'Optional work', text: `These jobs pay Ichor and earn the giver's trust, but the extra days add ${CAMPAIGN.optionalInterest} marks of interest. Ichor buys tonics, recruits and the Tithe, so a job is worth it when the stock is low. You can press on without one.` },
    c.members.length > CAMPAIGN.squadSize && { id: 'squad', room: 'house', title: 'More members than places', text: `Only ${CAMPAIGN.squadSize} go into a battle. Choose who with the "In the squad" switch on each member. Those who stay at the gate rest in full, and the marrow quiets: 1 Quieting less for each battle they sit out.` },
    c.members.some((m) => pendingRank(m) > 0) && { id: 'promotion', room: 'house', title: 'A promotion', text: 'Members who survive battles grow: Blooded after 2, Hardened after 5. Each time, pick one of two upgrades for their class. Open their card under The company to choose; they can\'t go into the next battle until you do.' },
    !!c.unlocked?.length && { id: 'classes', room: 'house', title: 'A new kind of fighter', text: `Someone new is waiting at the gate: a class the company couldn't sign before. ${c.members.length < CAMPAIGN.rosterSize ? 'Open "An empty place" under The company to see them.' : 'The company is full; when a place opens, they will be among those waiting.'} The company holds ${CAMPAIGN.rosterSize}, and ${CAMPAIGN.squadSize} go into each battle, so a new class can take a turn while someone rests.` },
    c.members.length < CAMPAIGN.rosterSize && c.candidates.length > 0 && c.ichor >= recruitCost(c) && { id: 'recruit', room: 'house', title: 'Room for a recruit', text: `The company has a place free. Open "An empty place" under The company to sign someone new for ${recruitCost(c)} Ichor. Each comes with a trait that helps and hurts.` },
  ];
  return (list.filter(Boolean) as Tip[]).find((t) => !tipSeen(t.id)) ?? null;
}

/** A tip for a battle that is won some other way than killing every enemy. */
export function battleTip(s: BattleState): Tip | null {
  const o = s.objective;
  const t: Tip | null =
    o.type === 'valves'
      ? { id: 'b-valves', title: 'Valves, not kills', text: 'This battle is won by shutting every valve (the gold wheels): move a squad member onto each one. Killing every enemy doesn\'t win it.' }
      : o.type === 'reach'
        ? { id: 'b-reach', title: 'Get across', text: 'This battle is won when every living squad member stands on the far edge (the gold row). You don\'t have to kill anyone.' }
        : o.type === 'escort'
          ? { id: 'b-escort', title: 'Keep the cart moving', text: 'The cart rolls east on its own each enemy turn if the way is clear. Keep the way clear and keep it alive until it reaches the far side.' }
          : o.type === 'salvage'
            ? { id: 'b-salvage', title: 'Bring out the barrels', text: 'Step onto an Ichor barrel to take it; each one pays 1 Ichor after the battle. Watch the cracks: a barrel on ground that gives way is gone, and so is one the Wound cuts off. Once no barrels are left, the job is done.' }
          : o.type === 'survive'
            ? { id: 'b-survive', title: 'Hold out', text: `This battle is won by still standing when round ${o.rounds} ends. Killing enemies helps, but staying alive is the job.` }
            : o.type === 'boss'
              ? { id: 'b-boss', title: 'Bring down the leader', text: 'This battle is won when the boss falls; the rest scatter. Watch where her strike lands: it hits the tiles around its target too.' }
              : null;
  return t && !tipSeen(t.id) ? t : null;
}

export const SPASM_TIP: Tip = { id: 'b-spasm', title: 'The ground is cracking', text: 'Broken ground glowing through its cracks shows where it will give way. Next round the Sleeper spasms and every cracked tile becomes a pit, taking whoever stands on it. Shove enemies onto cracks; keep your own people off them.' };

export const ICHOR_TIP: Tip = { id: 'b-ichor', title: 'The price of Ichor', text: 'Every Ichor ability gives whoever uses it 1 Quieting (the diamonds), and Quieting stays after the battle (sitting a battle out at the gate rests 1 off). From 2, their Ichor abilities hit 1 harder; at 4 they turn to chalk where they stand. A white diamond on an ability means using it would be their last.' };
