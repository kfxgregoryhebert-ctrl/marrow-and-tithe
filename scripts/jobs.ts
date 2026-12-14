// Side work at Lantern Gate: posts many pairs of jobs with a fresh squad and plays each, to compare the kinds
// (cull, seal, hold, salvage) on wins, length, losses and pay. `npx vite-node scripts/jobs.ts 150`.
process.env.BOT_RUN = '0';
const { fresh, playBattle } = await import('./bot');
const { makeOffers, battleFor, pickStarters } = await import('../src/core/campaign');
const { createBattle } = await import('../src/core/battle');
const { PIECE_SETS, buildLayout } = await import('../src/core/pieces');
const { spreadTiles } = await import('../src/core/campaign');
// JOBS_SETS=all puts every job on a pieced board from any set, so sets the company hasn't reached get played too.
const allSets = process.env.JOBS_SETS === 'all';
const boards: Record<string, { n: number; won: number; rounds: number; lost: number }> = {};
const tally: Record<string, { n: number; won: number; rounds: number; lost: number; pay: number }> = {};
for (let seed = 1; seed <= Number(process.argv[2] ?? 100); seed++) {
  const c = fresh(5000 + seed);
  if (c.starters) pickStarters(c, []);
  makeOffers(c);
  for (const o of c.offers) {
    if (allSets) {
      const sets = Object.keys(PIECE_SETS) as (keyof typeof PIECE_SETS)[];
      o.layout = buildLayout(sets[seed % sets.length], Math.random);
      o.mapId = o.layout.id;
      if (o.objective && 'tiles' in o.objective) o.objective.tiles = spreadTiles(c, o.layout, o.objective.tiles.length);
    }
    const { scenario, options } = battleFor(c, o);
    const b = createBattle(scenario, seed, options).state;
    const before = b.units.filter((u) => u.side === 'squad').length;
    const r = playBattle(b);
    const k = `${o.objective?.type ?? 'rout'}@${o.mapId}`;
    const t = (tally[o.objective?.type ?? 'rout'] ??= { n: 0, won: 0, rounds: 0, lost: 0, pay: 0 });
    t.n++; if (b.phase === 'won') t.won++; t.rounds += Math.max(r, 0); t.lost += before - b.units.filter((u) => u.side === 'squad' && !u.dead).length;
    t.pay += o.objective?.type === 'salvage' ? (b.salvaged?.length ?? 0) : b.phase === 'won' ? o.reward : 0;
    const bk = o.layout ? `pieced ${o.layout.theme}` : 'hand-made';
    const bt = (boards[bk] ??= { n: 0, won: 0, rounds: 0, lost: 0 });
    bt.n++; if (b.phase === 'won') bt.won++; bt.rounds += Math.max(r, 0); bt.lost += before - b.units.filter((u) => u.side === 'squad' && !u.dead).length;
    if (r < 0) console.log('STALL', k, o.layout?.map.join('/') ?? '');
  }
}
for (const [k, t] of Object.entries(tally)) console.log(k, `won ${t.won}/${t.n}`, `rounds ${(t.rounds / t.n).toFixed(1)}`, `lost/battle ${(t.lost / t.n).toFixed(2)}`, `pay ${(t.pay / t.n).toFixed(2)}`);
for (const [k, t] of Object.entries(boards)) console.log(k, `won ${t.won}/${t.n}`, `rounds ${(t.rounds / t.n).toFixed(1)}`, `lost/battle ${(t.lost / t.n).toFixed(2)}`);
