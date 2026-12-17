// Turns GameEvents into battle-log lines.
import { unitAt, unitById } from '../core/board';
import { ABILITIES, unitName } from '../core/data';
import type { BattleState, GameEvent } from '../core/types';

/** `names` gives squad members' names by member id, so the log says "Sabe" rather than "Bone-Warden". */
export function describe(e: GameEvent, s: BattleState, names: Record<number, string> = {}): string | null {
  const name = (id: number) => {
    const u = unitById(s, id);
    if (!u) return 'Something';
    if (u.memberId !== undefined && names[u.memberId]) return names[u.memberId].split(' ')[0];
    return unitName(u.kind);
  };
  switch (e.type) {
    case 'move':
      return e.climbed ? `The Spasm walled ${name(e.unit)} in. ${name(e.unit)} climbs out to open ground.` : null;
    case 'ability':
      return `${name(e.unit)}: ${ABILITIES[e.ability].name}.`;
    case 'damage':
      return `${name(e.unit)} takes ${e.amount}.`;
    case 'heal':
      return `${name(e.unit)} heals ${e.amount}.`;
    case 'death':
      return e.cause === 'fell'
        ? `${name(e.unit)} falls into the dark.`
        : e.cause === 'quiet'
          ? `${name(e.unit)} goes Quiet and hardens into chalk.`
          : e.cause === 'taken'
            ? unitById(s, e.unit)?.kind === 'wren' ? `${name(e.unit)} is carried off by the Pilgrims.` : `${name(e.unit)} is struck down and carried off the field, hurt.`
            : e.cause === 'fled'
            ? `${name(e.unit)} is cut off by the Wound and flees.`
            : `${name(e.unit)} is slain.`;
    case 'bump':
      return `${name(e.unit)} is knocked into ${unitAt(s, e.into) ? 'someone' : 'a wall'}.`;
    case 'graze':
      return `${name(e.by)} hits ${name(e.unit)} as they step away.`;
    case 'strikeCancelled':
      return `${name(e.by)} loses its strike.`;
    case 'strikeLands':
      if (unitById(s, e.by)?.kind === 'ringer') return null; // the toll has its own line
      return e.hit === null ? `${name(e.by)} strikes empty ground.` : `${name(e.by)} strikes ${name(e.hit)}.`;
    case 'crack':
      return 'The ground cracks (orange). Next round the Sleeper spasms and cracked ground becomes a pit.';
    case 'collapse':
      return 'The Sleeper spasms: cracked ground falls away.';
    case 'spawnMarked':
      return 'Reinforcements are coming: something claws at the flesh under a dashed circle. Stand on it to block it (you take 1).';
    case 'spawn':
      return `A ${name(e.unit)} claws free.`;
    case 'spawnBlocked':
      return `${name(e.by)} stands on the dashed circle and blocks it.`;
    case 'quieting':
      if (e.byEnemy) return `${name(e.unit)} grows quieter (${e.level}/4).`;
      return e.level === 2 ? `${name(e.unit)} grows strong on ichor (+1 damage).` : null;
    case 'unmoved':
      return `${name(e.unit)} does not budge.`;
    case 'round':
      return `Round ${e.round}.`;
    case 'hushed':
      return `${name(e.unit)} is hushed: it cannot move next enemy turn.`;
    case 'strikeTurned':
      return e.carried ? `${name(e.by)}'s strike moves with it.` : `${name(e.by)}'s strike is turned aside, one tile further on.`;
    case 'snuffed':
      return 'The Flare puts out a dashed circle: nothing claws up there.';
    case 'warded':
      return e.by === 'hymn' ? `${name(e.unit)} knows that hymn. The Chanter's song slides off.` : `The Quieting slides off ${name(e.unit)}.`;
    case 'grief':
      return `${name(e.unit)} has buried too many to stop now: +1 damage for the rest of the battle.`;
    case 'tolled':
      return e.pushed.length
        ? `${name(e.by)}'s bell tolls: ${e.pushed.map(name).join(', ')} ${e.pushed.length > 1 ? 'are' : 'is'} driven back a step.`
        : `${name(e.by)}'s bell tolls, but no one is moved.`;
    case 'stolen':
      return `${name(e.by)} cuts a purse: −1 battle Ichor. Kill it to bleed it back.`;
    case 'split':
      return `${name(e.unit)} bursts into ${e.into.length} ${e.into.length > 1 ? 'Scablings' : 'Scabling'}.`;
    case 'rallied':
      return `${name(e.unit)} calls her faithful${e.called.length ? `: ${e.called.length > 1 ? `${e.called.length} Chanters come` : 'a Chanter comes'}` : ''}.`;
    case 'ichorGain':
      return `${name(e.unit)} falls: +${e.amount} battle Ichor.`;
    case 'valve':
      return e.cutOff ? 'The Spasm has cut the squad off from a valve. Tappers below shut it by hand.' : 'A valve is shut. The chalk stops rising there.';
    case 'barrel':
      return `${name(e.by)} takes an Ichor barrel.`;
    case 'barrelLost':
      return e.cutOff ? 'The Wound has cut the squad off from a barrel. It slides into the deep.' : 'The ground gives way under a barrel. It is gone.';
    case 'phase':
      return e.phase === 'won' ? 'The field is quiet.' : e.phase === 'lost' ? 'The company is gone.' : null;
    default:
      return null;
  }
}
