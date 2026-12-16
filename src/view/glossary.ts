// Words of the Limb: one line of meaning for each word a new player meets, shown when they tap the
// word the first time it appears on a page, and listed in full under "How a round works".
// Kept in step with the World Bible's "Words on screen".

interface Term {
  word: string;
  /** Matches the word in text. Case-sensitive: "the Wound" is the place, "a wound" is not. */
  match: RegExp;
  meaning: string;
}

const T = (word: string, match: string, meaning: string): Term => ({ word, match: new RegExp(`(?<![\\w-])(?:${match})(?![\\w-])`), meaning });

export const GLOSSARY: Term[] = [
  T('Ichor', 'Ichor', 'The Sleeper\'s blood: medicine, fuel and money. The company\'s stock pays the Tithe, tonics and recruits; each battle also has its own Ichor for gold abilities.'),
  T('marks', 'marks', 'What the debt is counted in. Each job takes 10 marks off; interest puts most of them back.'),
  T('the Tithe', 'Tithe', 'The Church\'s blood tax. Paid once in Act 1: in Ichor, by giving a member to the Church, or deferred once at a price.'),
  T('the Tally', 'Tally', 'Your company: debtors working off one shared debt. You are its founder.'),
  T('the squad', 'squad', 'The three members of the company you send into a battle.'),
  T('the Ledger', 'Ledger', 'The company\'s book: its debt, its dead and its choices, in ink.'),
  T('surety', 'surety', 'Someone held as a guarantee. Ness is the surety for your debt: if the company fails, the Church takes her.'),
  T('Quieting', 'Quieting|the Quiet', 'A slow plague from using Ichor: the skin turns to chalk. Each gold ability adds 1; at 4 a member turns to chalk for good.'),
  T('the Quieted', 'Quieted', 'People gone fully to chalk. They say the Quieted are still aware.'),
  T('Dread', 'Dread', 'Fear. At 3 a member is shaken and gets 1 action a round instead of 2. Rest at the gate takes 1 away.'),
  T('the Sleeper', 'Sleeper', 'The dying beast, the size of a mountain range, that the whole world lives on.'),
  T('the Wound', 'Long Wound|Wound', 'The great cut down the Sleeper\'s body, from the foreleg to the heart. The whole game happens in it.'),
  T('the Limb', 'Limb', 'The Sleeper\'s foreleg, where Act 1 takes place.'),
  T('Lantern Gate', 'Lantern Gate', 'The Church\'s Tithe-house at the top of the Wound, and the company\'s base between battles.'),
  T('the Church', 'Church', 'The Church of the Marrow: it runs the harvest of Ichor and collects the Tithe.'),
  T('the Barons', 'Barons|Baron', 'Lords who hold the Sleeper\'s limbs and tap them for Ichor. Baron Coyle holds this one, under a Church licence.'),
  T('the Pilgrims', 'Pilgrims|Pilgrim', 'The Quiet Pilgrims: a cult who welcome the Quieting as rest, and spread it.'),
  T('Vell\'s Lanterns', 'Lanterns|Lantern(?! Gate)', 'A rival debt company led by Ser Odile Vell. They stay ahead of their own debt by doing the Church\'s dirty work.'),
  T('inquisitor', 'inquisitors|inquisitor', 'The Church\'s enforcers. They hunt debtors who run.'),
  T('the Spasm', 'Spasm', 'The Sleeper convulsing. In battle, ground marked with cracks falls away into pits.'),
  T('untithed', 'untithed', 'Ichor hidden from the Church\'s tax.'),
  T('the foundling house', 'foundling house|foundling-house', 'Where the Church keeps children. Ness lives there while the contract runs.'),
  T('a charter', 'Free Company charter|charter', 'A Free Company charter puts a company and its people beyond the Church\'s call. It needs three seals.'),
  T('an injury', 'injuries|injury|injured', 'Lasting harm from a battle. It stays until a Church physician at the gate treats it.'),
  T('Leechwright', 'Leechwright', 'The squad\'s healer: drains enemies and mends allies.'),
  T('Bone-Warden', 'Bone-Warden', 'The squad\'s anchor: shoves enemies into pits and off their strikes.'),
  T('Tithe-Collector', 'Tithe-Collector', 'Hooks enemies from a distance and drags them out of place.'),
  T('Blooded', 'Blooded', 'A member who has survived 2 battles with the Tally. They pick one of two upgrades for their class, and gain 1 max HP.'),
  T('Hardened', 'Hardened', 'A member who has survived 5 battles. A second upgrade, and 1 more max HP.'),
  T('Scaffold-Gunner', 'Scaffold-Gunners|Scaffold-Gunner', 'A Baron\'s tapper with a bolt-gun: shoots over people\'s heads from 2 to 5 tiles, but can\'t hit anything next to her.'),
  T('Chalk-Binder', 'Chalk-Binders|Chalk-Binder', 'A Pilgrim who turned back from the chalk. Hushes enemies so they can\'t move, and takes the Quiet off her friends onto herself.'),
  T('Marrow Hound', 'Marrow Hounds|Marrow Hound|Hounds|Hound', 'A fast, starved beast. It runs down whoever stands alone, so keep the squad close.'),
  T('Bell-Ringer', 'Bell-Ringers|Bell-Ringer', 'A Pilgrim with a cracked bell. Its toll pushes your squad within 2 tiles a step away, into pits if they stand at the edge. It does no harm itself.'),
  T('Gutter Knife', 'Gutter Knives|Gutter Knife', 'A cutpurse for hire. Each hit steals 1 battle Ichor; kill it and the Ichor comes back.'),
  T('Scab', 'Scabs|Scab', 'A walking crust of the Wound. Killed, it splits into two Scablings. Drop it in a pit and it is simply gone.'),
  T('elite', 'elites|elite|Elite', 'A tougher enemy, ringed in colour: 2 more HP and one gift. Armoured takes 1 less from each hit, Enraged hits 1 harder, Chanting adds Quieting to its blows.'),
  T('Lamplighter', 'Lamplighters|Lamplighter', 'One of Vell\'s Lanterns, gone over. Turns enemy blows aside so they land a tile further on, and puts out what claws up.'),
];

let seen = new Set<string>();

/** Start a new page: each word is explained again the first time it appears on it. */
export function glossPage(): void {
  seen = new Set();
}

const esc = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * Plain text in, HTML out: escaped, with the first appearance on this page of each glossary word
 * marked so a tap shows its meaning.
 */
export function gloss(text: string): string {
  let out = '';
  let rest = text;
  for (;;) {
    let best: { i: number; len: number; term: Term } | null = null;
    for (const term of GLOSSARY) {
      if (seen.has(term.word)) continue;
      const m = term.match.exec(rest);
      if (m && (!best || m.index < best.i || (m.index === best.i && m[0].length > best.len))) best = { i: m.index, len: m[0].length, term };
    }
    if (!best) break;
    seen.add(best.term.word);
    out += esc(rest.slice(0, best.i)) + `<span class="term" tabindex="0" role="button" aria-expanded="false" data-tip="${esc(best.term.meaning)}">${esc(rest.slice(best.i, best.i + best.len))}</span>`;
    rest = rest.slice(best.i + best.len);
  }
  return out + esc(rest);
}

/** The whole list, for the help section. */
export function glossaryList(): string {
  return [...GLOSSARY]
    .sort((a, b) => a.word.replace(/^(the|a|an) /, '').localeCompare(b.word.replace(/^(the|a|an) /, '')))
    .map((t) => `<dt>${esc(t.word)}</dt><dd>${esc(t.meaning)}</dd>`)
    .join('');
}
