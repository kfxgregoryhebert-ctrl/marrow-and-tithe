import { GATE_SCENES, SCENES } from '../src/view/pixelScenes';
import { PALETTE } from '../src/view/pixelArt';
import { describe, expect, it } from 'vitest';
import { EVENTS, GATE_EVENTS, STORY, type Beat, type Flags, type StoryId } from '../src/core/act1';

// Every flag a scene might read, on and off, so each line any company could see gets checked.
const FLAG_SETS: Flags[] = [{}, { tamHurt: true, tamJoined: true, brannocJoined: true, originPilgrim: true, originTapper: true, wrenTaken: true, wrenSeized: true }, { originMidwife: true, originChoir: true }];

describe('the story battles\' scenes on the board', () => {
  for (const id of Object.keys(STORY) as StoryId[]) {
    const b = STORY[id];
    it(`${id}: every speaker is on that board, and every line has words`, () => {
      const beats: Beat[] = FLAG_SETS.flatMap((f) => [...(b.opening?.(f) ?? []), ...(b.closing?.(f, true) ?? []), ...(b.closing?.(f, false) ?? [])]);
      const kinds = new Set([...b.enemies, ...b.spawnKinds, ...Object.values(b.vary?.({}) ?? {}).flat()]);
      for (const beat of beats) {
        if (!('say' in beat)) continue;
        expect(beat.say.trim().length).toBeGreaterThan(3);
        if ('enemy' in beat.who) expect(kinds.has(beat.who.enemy), `${beat.who.enemy} in ${id}`).toBe(true);
        if ('neutral' in beat.who) expect(b.neutrals?.[beat.who.neutral], `neutral ${beat.who.neutral} in ${id}`).toBeTruthy();
      }
    });
  }
});

describe('the company\'s own lines', () => {
  it('every moment has lines for anyone, and lines only use {me} and {fallen}', async () => {
    const { BARKS, HOUSE_TALK } = await import('../src/core/barks');
    for (const [when, set] of Object.entries(BARKS)) {
      expect(set.any.length, when).toBeGreaterThan(0);
      for (const line of [...set.any, ...Object.values(set.kind ?? {}).flat(), ...Object.values(set.trait ?? {}).flat()])
        expect(line.replace(/\{(me|fallen)\}/g, ''), line).not.toMatch(/[{}]/);
    }
    for (const line of Object.values(HOUSE_TALK).flat()) expect(line.replace(/\{(me|fallen)\}/g, '')).not.toMatch(/[{}]/);
  });
});

describe('drawn scenes', () => {
  it('every story event and every gate event has a picture, drawn in the palette', () => {
    for (const id of Object.keys(EVENTS)) expect(SCENES[id], id).toBeTypeOf('function');
    for (const id of Object.keys(GATE_EVENTS)) expect(GATE_SCENES[id], id).toBeTypeOf('function');
    for (const make of [...Object.values(SCENES), ...Object.values(GATE_SCENES)]) {
      const g = make();
      expect([g.w, g.h]).toEqual([112, 56]);
      for (const c of g.px) if (c) expect(PALETTE[c], c).toBeDefined();
    }
  });
});
