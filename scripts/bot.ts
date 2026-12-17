// A simple greedy player for balance runs. It is not clever: each step it tries every
// single action (and every move followed by an action) for every unit, scores the
// resulting board, and takes the best, until nothing improves. Then it ends the turn.
// Run with: npx vite-node scripts/bot.ts [games]
import { UPGRADES } from '../src/core/growth';
import { EVENTS, GATE_EVENTS, STORY, type StoryId } from '../src/core/act1';
import { abilityCost, canEmpower, barrelsLeft, objectiveInReach, abilityTargets, cloneState, createBattle, endTurn, moveTargets, performAbility, performMove } from '../src/core/battle';
import { dist, living } from '../src/core/board';
import {
  choose,
  currentStep,
  finishBattle,
  newCampaign,
  sign,
  pickStarters,
  deferTithe,
  payTitheBlood,
  recruit,
  promote,
  promotionChoices,
  fielded,
  tonic,
  tonicCost,
  CAMPAIGN,
  rand,
  payTitheIchor,
  skipOptional,
  takeContract,
  tithe,
  type CampaignState,
  chooseGate,
  gateChoiceOpen,
} from '../src/core/campaign';
import { ABILITIES, ENEMIES, RULES, SQUAD } from '../src/core/data';
import type { AbilityId, BattleState, Pos, SquadKind } from '../src/core/types';

// Experiments only: X_DMG=1 adds 1 to every enemy's damage, X_HP=1 to every enemy's HP.
if (process.env.X_DMG || process.env.X_HP)
  for (const e of Object.values(ENEMIES)) {
    if (e.damage > 0) e.damage += Number(process.env.X_DMG ?? 0);
    e.hp += Number(process.env.X_HP ?? 0);
  }

function score(s: BattleState): number {
  if (s.phase === 'won') return 1e6;
  if (s.phase === 'lost') return -1e6;
  let v = 0;
  const enemies = living(s, 'enemy');
  for (const u of s.units) {
    if (u.side === 'enemy') v += u.dead ? 40 : -4 * u.hp;
    if (u.side === 'squad') {
      // Quieting stays between battles, so a careful player saves the last of it.
      v += u.dead ? -80 : 3 * u.hp - 5 * u.quieting - (u.quieting >= 3 ? 30 : 0) - 2 * u.dread;
      if (!u.dead) {
        // Standing in a telegraphed strike is bad.
        for (const k of s.strikes) {
          const tiles = [k.target, ...(k.area ?? [])];
          if (tiles.some((p) => p.x === u.x && p.y === u.y)) v -= 3 * k.damage;
        }
        // Close the distance.
        if (enemies.length) v -= 0.5 * Math.min(...enemies.map((e) => dist(e, u)));
      }
    }
    if (u.side === 'neutral') {
      v += u.dead ? -35 : 2 * u.hp;
      if (!u.dead) for (const k of s.strikes) if (k.target.x === u.x && k.target.y === u.y) v -= 3 * k.damage;
    }
  }
  // Objectives beyond killing: shut valves, reach the far row.
  const o = s.objective;
  const squad = living(s, 'squad');
  if (o.type === 'valves') {
    const open = o.tiles.filter((p) => !(s.shut ?? []).some((q) => q.x === p.x && q.y === p.y));
    v += 80 * (o.tiles.length - open.length);
    if (open.length && squad.length) v -= 3 * Math.min(...open.flatMap((p) => squad.map((u) => dist(u, p))));
  }
  if (o.type === 'salvage') {
    v += 80 * (s.salvaged?.length ?? 0);
    const left = barrelsLeft(s);
    if (left.length && squad.length) v -= 3 * Math.min(...left.flatMap((p) => squad.map((u) => dist(u, p))));
  }
  if (o.type === 'reach') for (const u of squad) v += u.y === o.row ? 40 : -4 * stepsToRow(s, u, o.row);
  if (o.type === 'escort') {
    const cart = s.units.find((u) => u.kind === 'cart' && !u.dead);
    if (cart) {
      v += 30 * cart.x;
      // Keep the road ahead of the cart clear, including of ourselves.
      for (const u of s.units) if (!u.dead && u.y === cart.y && u.x > cart.x && u.x <= cart.x + 2) v -= u.side === 'enemy' ? 12 : 20;
    } else v -= 200;
  }
  return v + 1.5 * s.ichor;
}

/** Steps on foot to the given row, around walls, pits and the Quieted (other units ignored). */
function stepsToRow(s: BattleState, from: { x: number; y: number }, row: number): number {
  const solid = new Set(s.units.filter((u) => !u.dead && u.kind === 'statue').map((u) => `${u.x},${u.y}`));
  const seen = new Set([`${from.x},${from.y}`]);
  let frontier = [from];
  for (let d = 0; d < 64 && frontier.length; d++) {
    const next: { x: number; y: number }[] = [];
    for (const p of frontier) {
      if (p.y === row) return d;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const q = { x: p.x + dx, y: p.y + dy };
        const k = `${q.x},${q.y}`;
        if (q.x < 0 || q.y < 0 || q.x >= s.width || q.y >= s.height || seen.has(k) || solid.has(k)) continue;
        const t = s.tiles[q.y][q.x];
        if (t === 'wall' || t === 'pit') continue;
        seen.add(k);
        next.push(q);
      }
    }
    frontier = next;
  }
  return 20;
}

type Plan = ((s: BattleState) => void) & { acts?: Act[] };
/** One player action, so a battle the bot plays can be replayed elsewhere (the browser walk-through). */
export type Act = { unit: number; kind: 'move'; to: Pos } | { unit: number; kind: 'ability'; ability: AbilityId; at: Pos; power?: boolean } | { kind: 'end' };

/** BOT_NOICHOR=1: a squad that never spends Ichor, to see how far the free kit alone goes. */
const NO_ICHOR = !!process.env.BOT_NOICHOR;

/** Every single step the squad could take now: an ability, a move, or a move and then an ability. */
function steps(s: BattleState): Plan[] {
  const out: Plan[] = [];
  bestAction(s, (p) => out.push(p));
  return out;
}

function bestAction(s: BattleState, collect?: (p: Plan) => void): { plan: Plan; value: number } | null {
  let best: { plan: Plan; value: number } | null = null;
  const consider = (plan: Plan) => {
    if (collect) return void collect(plan);
    const t = cloneState(s);
    plan(t);
    const value = score(t);
    if (!best || value > best.value) best = { plan, value };
  };
  for (const u of living(s, 'squad')) {
    if (u.ap <= 0) continue;
    // Like a careful player, never spend the Ichor that would turn someone to chalk.
    const abilities = (SQUAD[u.kind as SquadKind].abilities as AbilityId[]).filter((a) => !(ABILITIES[a].ichor && (NO_ICHOR || u.quieting >= RULES.maxQuieting - 1)));
    const tag = (plan: Plan, acts: Act[]) => Object.assign(plan, { acts });
    // Each ability as it is, and burnt with Ichor where it has that form (unless the bot keeps off Ichor).
    const forms = (a: AbilityId) => (canEmpower(a) && !NO_ICHOR && u.quieting < RULES.maxQuieting - 1 ? [false, true] : [false]);
    for (const a of abilities) for (const pw of forms(a)) for (const p of abilityTargets(s, u.id, a, pw)) consider(tag((t) => performAbility(t, u.id, a, p, pw), [{ unit: u.id, kind: 'ability', ability: a, at: p, power: pw }]));
    for (const to of moveTargets(s, u.id)) {
      consider(tag((t) => performMove(t, u.id, to), [{ unit: u.id, kind: 'move', to }]));
      if (u.ap < 2) continue;
      const after = cloneState(s);
      performMove(after, u.id, to);
      for (const a of abilities)
        for (const pw of forms(a))
          for (const p of abilityTargets(after, u.id, a, pw))
            consider(tag((t) => {
              performMove(t, u.id, to);
              performAbility(t, u.id, a, p, pw);
            }, [{ unit: u.id, kind: 'move', to }, { unit: u.id, kind: 'ability', ability: a, at: p, power: pw }]));
    }
  }
  return best;
}

/** Run a list of acts on a state. */
function apply(s: BattleState, acts: Act[]): void {
  for (const a of acts) {
    if (s.phase !== 'player') return;
    if (a.kind === 'move') performMove(s, a.unit, a.to);
    else if (a.kind === 'ability') performAbility(s, a.unit, a.ability, a.at, a.power);
  }
}

/** Where everyone stands and how hurt they are: two plans that end the same are the same plan. */
function shape(s: BattleState): string {
  return s.units.map((u) => (u.dead ? 'x' : `${u.x},${u.y},${u.hp},${u.ap}`)).join('|') + `|${s.ichor}|${s.strikes.length}`;
}

/**
 * BOT_PLAN=1: a stronger player. It searches whole turns (a beam of the best few sequences of steps), then
 * plays the enemy's turn out on a copy for the most promising ends, and picks the turn whose aftermath is best.
 * It sees the enemy's next strikes exactly, so it is somewhat better than a person; a fair stand-in for a
 * careful, skilled one.
 */
export function planTurn(s: BattleState, width = Number(process.env.BOT_WIDTH ?? 6), finalists = 10): Act[] {
  type Node = { st: BattleState; acts: Act[]; v: number };
  let beam: Node[] = [{ st: s, acts: [], v: score(s) }];
  const ends = new Map<string, Node>([[shape(s), beam[0]]]);
  for (let depth = 0; depth < 8 && beam.length; depth++) {
    const next = new Map<string, Node>();
    for (const n of beam) {
      if (n.st.phase !== 'player') continue;
      for (const p of steps(n.st)) {
        const t = cloneState(n.st);
        p(t);
        const k = shape(t);
        if (next.has(k) || ends.has(k)) continue;
        next.set(k, { st: t, acts: [...n.acts, ...(p.acts ?? [])], v: score(t) });
      }
    }
    beam = [...next.values()].sort((a, b) => b.v - a.v).slice(0, width);
    for (const n of beam) ends.set(shape(n.st), n);
  }
  let best: { acts: Act[]; v: number } | null = null;
  for (const n of [...ends.values()].sort((a, b) => b.v - a.v).slice(0, finalists)) {
    let v: number;
    if (n.st.phase !== 'player') v = score(n.st);
    else {
      const t = cloneState(n.st);
      endTurn(t);
      v = score(t);
    }
    if (!best || v > best.v) best = { acts: n.acts, v };
  }
  return best?.acts ?? [];
}

/** Battle Ichor the squad has spent, across every battle played (for the reports). */
export const ICHOR_SPENT = { n: 0 };

/** Problems BOT_CHECK found, for the sweep. */
export const CHECKS: string[] = [];

/** Play a battle to the end. Returns rounds taken (or -1 if it never ended). */
export function playBattle(s: BattleState, maxRounds = 30, log?: Act[]): number {
  while (s.phase === 'player' && s.round <= maxRounds) {
    if (process.env.BOT_PLAN) {
      const acts = planTurn(s);
      for (const a of acts) if (a.kind === 'ability') ICHOR_SPENT.n += abilityCost(a.ability, a.power);
      apply(s, acts);
      log?.push(...acts);
    } else for (let guard = 0; guard < 20; guard++) {
      const now = score(s);
      const b = bestAction(s);
      if (!b || b.value <= now) break;
      b.plan(s);
      for (const a of b.plan.acts ?? []) if (a.kind === 'ability') ICHOR_SPENT.n += abilityCost(a.ability, a.power);
      if (log) log.push(...(b.plan.acts ?? []));
      if (s.phase !== 'player') break;
    }
    if (s.phase === 'player') {
      log?.push({ kind: 'end' });
      endTurn(s);
      // BOT_CHECK: the battle must stay winnable on foot after every enemy turn.
      if (process.env.BOT_CHECK && s.phase === 'player' && !objectiveInReach(s)) {
        CHECKS.push(`round ${s.round}: ${s.objective.type} out of reach on ${s.theme ?? 'flesh'} ${s.width}x${s.height}`);
        if (process.env.BOT_DUMP_CHECK && CHECKS.length <= 2) dump(s);
      }
    }
  }
  return s.phase === 'player' ? -1 : s.round;
}

/** A whole Act 1 run: first choice at events, skip optional work, pay the Tithe however possible. */
const DIFF = (process.env.BOT_DIFF ?? 'hard') as 'gentle' | 'hard' | 'cruel';

/** A new company signed at the bot's difficulty, with the suggested name. */
export function fresh(seed: number) {
  // BOT_KNOWN=1: a returning player, with every story class remembered from earlier companies.
  const c = newCampaign(seed, process.env.BOT_KNOWN ? ['gunner', 'binder', 'lamplighter'] : []);
  sign(c, c.founder!, DIFF);
  return c;
}

export function playCampaign(seed: number) {
  const c = fresh(seed);
  const battles: { id: string; won: boolean; rounds: number; lost: number }[] = [];
  for (let guard = 0; guard < 80 && c.phase !== 'over' && c.phase !== 'complete'; guard++) {
    const st = currentStep(c);
    if (!st) break;
    // Something at the gate: any choice the company can afford.
    if (c.gateEvent) {
      const open = GATE_EVENTS[c.gateEvent.id].choices.map((_, i) => i).filter((i) => gateChoiceOpen(c, i));
      chooseGate(c, open[Math.floor(rand(c) * open.length)]);
    }
    shop(c);
    if (st.kind === 'setup') pickStarters(c, c.starters!.filter(() => rand(c) < 0.5).map((m) => m.id));
    else if (st.kind === 'event') {
      const open = EVENTS[st.id].choices.map((ch, i) => ((ch.when && !ch.when(c.flags)) || (ch.shown && !ch.shown(c.flags)) ? -1 : i)).filter((i) => i >= 0);
      choose(c, open[Math.floor(rand(c) * open.length)]);
    }
    else if (st.kind === 'branch') {
      const o = c.offers[Math.floor(rand(c) * c.offers.length)];
      run(c, o.story!, o.id, battles);
    } else if (st.kind === 'optional') {
      if (c.members.length < 3) skipOptional(c);
      else run(c, 'optional', c.offers[0].id, battles);
    } else if (st.kind === 'tithe') {
      if (c.ichor >= tithe(c)) payTitheIchor(c);
      else if (c.members.length > 2 && payTitheBlood(c, [...c.members].reverse().find((m) => m.trait !== 'faithless')?.id ?? -1)) {
        /* paid in blood */
      } else if (!deferTithe(c)) {
        if (c.members.length > 1) payTitheBlood(c, [...c.members].reverse().find((m) => m.trait !== 'faithless')?.id ?? -1);
        else break;
      }
    } else run(c, st.id, c.offers[0].id, battles);
  }
  if (process.env.BOT_DEBUG) console.log(c.titheDue, c.members.map((m) => [m.name, m.trait]));
  return { phase: c.phase, members: c.members.length, ichor: c.ichor, step: currentStep(c), tithe: tithe(c), battles, c };
}

/** Between battles: refill the roster, then patch up the worst hurt, keeping enough for the Tithe. */
/** Pick upgrades for anyone promoted: BOT_PICK=first or second, else alternating by member. */
export function promoteAll(c: CampaignState) {
  for (const m of c.members) {
    for (let guard = 0; guard < 3 && promotionChoices(m).length; guard++) {
      const ch = promotionChoices(m);
      const i = process.env.BOT_PICK === 'first' ? 0 : process.env.BOT_PICK === 'second' ? 1 : (m.id + (m.upgrades?.length ?? 0)) % 2;
      promote(c, m.id, ch[i]);
    }
  }
}

export function shop(c: CampaignState) {
  promoteAll(c);
  if (c.phase !== 'gate') return;
  const reserve = currentStep(c)?.kind === 'tithe' ? tithe(c) : 0;
  // BOT_FILL=squad only replaces the fallen; by default the bot fills the whole roster.
  const cap = process.env.BOT_FILL === 'squad' ? CAMPAIGN.squadSize : CAMPAIGN.rosterSize;
  while (c.members.length < cap && c.candidates.length && c.ichor - CAMPAIGN.recruitCost >= Math.min(reserve, 2)) {
    if (!recruit(c, c.candidates[0].id)) break;
  }
  for (const m of [...c.members].sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)) {
    if (m.hp / m.maxHp < 0.6 && c.ichor - tonicCost(m) >= reserve) tonic(c, m.id);
  }
  // With more members than places, the most hurt sits the next battle out and rests.
  if (c.members.length > CAMPAIGN.squadSize) {
    const fit = [...c.members].sort((a, b) => b.hp / b.maxHp - b.dread * 0.1 - (a.hp / a.maxHp - a.dread * 0.1));
    for (const m of c.members) m.inSquad = fit.indexOf(m) < CAMPAIGN.squadSize;
  }
}

/** How often each class fights and dies, across every battle the bot plays. */
export const CAUSES: Record<string, number> = {};
export const DEATHS: Record<string, { fought: number; died: number }> = {};

/** BOT_SQUAD=warden,warden,leech: every company fields these classes (members are re-made as them). */
export function forceSquad(c: CampaignState) {
  if (!process.env.BOT_SQUAD) return;
  const kinds = process.env.BOT_SQUAD.split(',') as SquadKind[];
  fielded(c).forEach((m, i) => {
    const k = kinds[i % kinds.length];
    if (!k || m.kind === k) return;
    const extra = m.maxHp - SQUAD[m.kind].hp;
    m.kind = k;
    m.maxHp = SQUAD[k].hp + extra;
    m.hp = Math.min(m.hp, m.maxHp);
    m.upgrades = [];
  });
}

export function run(c: CampaignState, id: string, offer: number, battles: { id: string; won: boolean; rounds: number; lost: number }[]) {
  forceSquad(c);
  promoteAll(c);
  const t = takeContract(c, offer);
  if (!t) throw new Error(`could not take ${id} at step ${c.step}`);
  const b = createBattle(t.scenario, t.seed, t.options).state;
  const before = living(b, 'squad').length;
  const rounds = playBattle(b);
  if (rounds < 0) {
    if (process.env.BOT_DUMP) dump(b);
    throw new Error(`battle ${id} never ended (seed ${t.seed})`);
  }
  battles.push({ id, won: b.phase === 'won', rounds, lost: before - living(b, 'squad').length });
  for (const u of b.units) if (u.side === 'squad' && u.kind in SQUAD) {
    const k = DEATHS[u.kind] ??= { fought: 0, died: 0 };
    k.fought++;
    if (u.dead) { k.died++; const ck = u.kind + ':' + (u.deathCause ?? '?'); CAUSES[ck] = (CAUSES[ck] ?? 0) + 1; }
  }
  finishBattle(c, b);
}

export function dump(b: BattleState) {
  console.log(b.phase, 'round', b.round, 'ichor', b.ichor);
  for (const u of b.units) if (!u.dead) console.log(' ', u.kind, u.x, u.y, 'hp', u.hp, 'dread', u.dread, 'q', u.quieting);
  console.log(b.tiles.map((r, y) => r.map((t, x) => { const u = b.units.find((v) => !v.dead && v.x === x && v.y === y); return u ? u.kind[0].toUpperCase() : t === 'wall' ? '#' : t === 'pit' ? 'O' : '.'; }).join('')).join('\n'));
}

/** Each story battle on its own, fresh squad, many seeds. */
function storyRates(games: number) {
  const ids = (process.env.BOT_ONLY ? process.env.BOT_ONLY.split(',') : Object.keys(STORY)) as StoryId[];
  for (const id of ids) {
    let won = 0;
    let rounds = 0;
    let lost = 0;
    let hpLost = 0;
    let neutralsLost = 0;
    const spentBefore = ICHOR_SPENT.n;
    const causes: Record<string, number> = {};
    for (let g = 0; g < games; g++) {
      const c = fresh(1000 + g);
      // Walk to the step with winning shortcuts, so the squad arrives fresh.
      for (let guard = 0; guard < 80; guard++) {
        const st = currentStep(c)!;
        c.gateEvent = null;
        if (st.kind === 'story' && st.id === id) break;
        if (st.kind === 'branch' && c.offers.some((o) => o.story === id)) break;
        if (st.kind === 'setup') pickStarters(c, []);
        else if (st.kind === 'event') {
          choose(c, 0);
          // The opening's lasting helps are left out, so the rates compare with earlier builds.
          delete c.background;
          delete c.keepsake;
        } else if (st.kind === 'optional') skipOptional(c);
        else if (st.kind === 'tithe') {
          c.ichor += 20;
          payTitheIchor(c);
        } else {
          promoteAll(c);
          const t = takeContract(c, c.offers[0].id)!;
          const b = createBattle(t.scenario, t.seed, t.options).state;
          for (const u of b.units) if (u.side === 'enemy') u.dead = true;
          b.spawns = [];
          b.phase = 'won';
          finishBattle(c, b);
        }
      }
      // BOT_SQUAD=gunner,leech,tithe swaps the squad's classes, to try the classes the story opens.
      forceSquad(c);
      // BOT_RANK=1 or 2 makes the squad Blooded or Hardened, to try the upgrades.
      // Without it, the squad has whatever ranks the walk there gave it.
      if (process.env.BOT_RANK)
        for (const m of fielded(c)) {
          const hp = m.maxHp - (m.upgrades?.length ?? 0) - (m.upgrades ?? []).reduce((n, u) => n + (UPGRADES[u].hp ?? 0), 0);
          m.hp = m.maxHp = hp;
          m.upgrades = [];
          m.battles = [0, 2, 5][Number(process.env.BOT_RANK)];
        }
      promoteAll(c);
      const t = takeContract(c, (c.offers.find((o) => o.story === id) ?? c.offers[0]).id)!;
      const b = createBattle(t.scenario, t.seed, t.options).state;
      const before = living(b, 'squad').length;
      const hpBefore = living(b, 'squad').reduce((n, u) => n + u.hp, 0);
      const nBefore = living(b, 'neutral').filter((u) => u.kind !== 'statue').length;
      const r = playBattle(b);
      hpLost += hpBefore - living(b, 'squad').reduce((n, u) => n + u.hp, 0);
      for (const u of b.units) if (u.side === 'squad' && u.dead) causes[u.deathCause ?? '?'] = (causes[u.deathCause ?? '?'] ?? 0) + 1;
      neutralsLost += nBefore - living(b, 'neutral').filter((u) => u.kind !== 'statue').length;
      if (r < 0) console.log(`  ${id}: seed ${t.seed} never ended`);
      if (b.phase === 'won') won++;
      rounds += r;
      lost += before - living(b, 'squad').length;
    }
    console.log(`${id.padEnd(8)} win ${((100 * won) / games).toFixed(0)}%  avg rounds ${(rounds / games).toFixed(1)}  avg squad lost ${(lost / games).toFixed(2)}  HP lost ${(hpLost / games).toFixed(1)}  protected lost ${(neutralsLost / games).toFixed(2)}  Ichor spent ${((ICHOR_SPENT.n - spentBefore) / games).toFixed(1)}  (par ${STORY[id].par ?? '-'}) ${JSON.stringify(causes)}`);
  }
}

if (process.env.BOT_RUN !== "0") main();
function main() {
const games = Number(process.argv[2] ?? 40);
console.log(`Story battles, fresh squad, ${games} seeds each:`);
storyRates(games);
if (process.env.BOT_STORY_ONLY) return;
console.log(`\nFull Act 1 runs, ${games} seeds:`);
ICHOR_SPENT.n = 0;
const outcomes: Record<string, number> = {};
let errors = 0;
let ends = 0;
for (let g = 0; g < games; g++) {
  try {
    const r = playCampaign(5000 + g);
    const key = r.phase === 'complete' ? 'completed' : r.phase === 'over' ? 'company lost' : `stopped at ${r.phase}`;
    if (process.env.BOT_WHY && r.phase !== 'complete') console.log(`  seed ${5000 + g}: ${key} at ${JSON.stringify(r.step)} members ${r.members} ichor ${r.ichor} tithe ${r.tithe}`);
    outcomes[key] = (outcomes[key] ?? 0) + 1;
    if (r.phase === 'complete') ends += r.members;
  } catch (e) {
    errors++;
    console.log(`  seed ${5000 + g}: ${(e as Error).message}`);
  }
}
const spentRun = ICHOR_SPENT.n;
console.log(outcomes, `errors ${errors}`, `Ichor spent per run ${(spentRun / games).toFixed(1)}`, outcomes.completed ? `avg members at the end ${(ends / outcomes.completed).toFixed(1)}` : '');
}
