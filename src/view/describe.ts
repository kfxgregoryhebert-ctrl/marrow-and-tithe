// Turns GameEvents into battle-log lines.
import { unitById } from '../core/board';
import { ABILITIES, unitName } from '../core/data';
import type { BattleState, GameEvent } from '../core/types';

export function describe(e: GameEvent, s: BattleState): string | null {
  const name = (id: number) => {
    const u = unitById(s, id);
    return u ? unitName(u.kind) : 'Something';
  };
  switch (e.type) {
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
            ? `${name(e.unit)} is carried off by the Pilgrims.`
            : e.cause === 'fled'
            ? `${name(e.unit)} is cut off by the Wound and flees.`
            : `${name(e.unit)} is slain.`;
    case 'bump':
      return `${name(e.unit)} slams into something solid.`;
    case 'strikeCancelled':
      return `${name(e.by)} loses its strike.`;
    case 'strikeLands':
      return e.hit === null ? `${name(e.by)} strikes empty ground.` : `${name(e.by)} strikes ${name(e.hit)}.`;
    case 'crack':
      return 'The ground cracks. The Sleeper will spasm next round.';
    case 'collapse':
      return 'The Sleeper spasms!';
    case 'spawnMarked':
      return 'Something claws at the flesh (dashed circle).';
    case 'spawn':
      return `A ${name(e.unit)} claws free.`;
    case 'spawnBlocked':
      return `${name(e.by)} blocks the wound.`;
    case 'quieting':
      if (e.byEnemy) return `${name(e.unit)} grows quieter (${e.level}/4).`;
      return e.level === 2 ? `${name(e.unit)} grows strong on ichor (+1 damage).` : null;
    case 'unmoved':
      return `${name(e.unit)} does not budge.`;
    case 'round':
      return `Round ${e.round}.`;
    case 'ichorGain':
      return `${name(e.unit)} bleeds out: +${e.amount} Ichor for the squad.`;
    case 'valve':
      return 'A valve is shut. The chalk stops rising there.';
    case 'phase':
      return e.phase === 'won' ? 'The field is quiet.' : e.phase === 'lost' ? 'The company is gone.' : null;
    default:
      return null;
  }
}
