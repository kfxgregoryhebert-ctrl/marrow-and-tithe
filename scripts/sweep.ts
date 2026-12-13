// Many whole Act 1 runs, looking for trouble rather than balance: runs that stall or throw, battles
// that become unwinnable, where companies die, how the Tithe gets paid, which classes and ranks turn up.
// `npx vite-node scripts/sweep.ts 150` (BOT_DIFF, BOT_KNOWN as for the bot).
process.env.BOT_RUN = '0';
process.env.BOT_CHECK = '1';
const { playCampaign, CHECKS, DEATHS } = await import('./bot');
const { rankOf } = await import('../src/core/growth');

const games = Number(process.argv[2] ?? 100);
const tally = (o: Record<string, number>, k: string) => (o[k] = (o[k] ?? 0) + 1);
const outcome: Record<string, number> = {}, diedAt: Record<string, number> = {}, tithePaid: Record<string, number> = {};
const classes: Record<string, number> = {}, ranks: Record<string, number> = {}, unlocked: Record<string, number> = {};
const problems: string[] = [];
let battles = 0, rounds = 0;
for (let g = 0; g < games; g++) {
  const seed = Number(process.env.SWEEP_FROM ?? 9000) + g;
  try {
    const r = playCampaign(seed);
    tally(outcome, r.phase);
    if (r.phase === 'over') tally(diedAt, r.battles.filter((b) => !b.won).map((b) => b.id).pop() ?? `step ${JSON.stringify(r.step)}`);
    if (r.phase !== 'over' && r.phase !== 'complete') problems.push(`seed ${seed}: stopped in ${r.phase} at ${JSON.stringify(r.step)}`);
    battles += r.battles.length;
    rounds += r.battles.reduce((n, b) => n + b.rounds, 0);
    const c = r.c;
    const texts = c.ledger.map((l) => l.text);
    tally(tithePaid, c.flags.paidInBlood ? 'blood' : texts.some((t) => t.startsWith('The Tithe is deferred')) ? 'deferred' : c.titheDue ? 'not reached' : 'Ichor');
    for (const m of c.members) {
      tally(classes, m.kind);
      tally(ranks, String(rankOf(m)));
    }
    for (const k of c.unlocked ?? []) tally(unlocked, k);
    // Sanity: nobody carries more upgrades than ranks they reached, and no member has an impossible HP.
    for (const m of c.members) {
      if (m.hp > m.maxHp || m.hp <= 0) problems.push(`seed ${seed}: ${m.name} hp ${m.hp}/${m.maxHp}`);
      if ((m.upgrades?.length ?? 0) > 2) problems.push(`seed ${seed}: ${m.name} has ${m.upgrades?.length} upgrades`);
    }
  } catch (e) {
    problems.push(`seed ${seed}: ${(e as Error).message}`);
  }
}
console.log(`${games} runs on ${process.env.BOT_DIFF ?? 'hard'}${process.env.BOT_KNOWN ? ' (story classes remembered)' : ''}`);
console.log('outcome', outcome);
console.log('companies lost at', diedAt);
console.log('the Tithe', tithePaid);
console.log('classes alive at the end', classes, 'ranks', ranks, 'classes opened', unlocked);
console.log('causes', (await import('./bot')).CAUSES);
console.log('deaths per battle fought', Object.fromEntries(Object.entries(DEATHS).map(([k, v]) => [k, `${v.died}/${v.fought} (${Math.round((100 * v.died) / v.fought)}%)`])));
console.log(`battles ${battles}, avg rounds ${(rounds / Math.max(1, battles)).toFixed(1)}`);
console.log(`unwinnable moments ${CHECKS.length}`, CHECKS.slice(0, 8));
console.log(`problems ${problems.length}`, problems.slice(0, 12));
