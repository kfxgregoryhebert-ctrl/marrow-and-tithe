import { beforeEach, describe, expect, it } from 'vitest';
import { choose, currentEvent, newCampaign, pickStarters, sign } from '../src/core/campaign';
import type { SaveData } from '../src/app';

// A plain in-memory localStorage for the slot helpers.
const store = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
};
const { allSlots, firstEmpty, slotKey, writeSlot } = await import('../src/slots');

const save = (signed: boolean): SaveData => {
  const c = newCampaign(7);
  sign(c, 'Yarrow Graft', 'hard');
  // Through the opening's choices to the Ledger at Lantern Gate; signing it founds the company.
  for (let i = 0; i < 12 && currentEvent(c) !== 'arrival'; i++) {
    if (!currentEvent(c)) pickStarters(c, []);
    else choose(c, 0);
  }
  expect(currentEvent(c)).toBe('arrival');
  if (signed) choose(c, 0);
  return { campaign: c } as SaveData;
};

describe('save slots', () => {
  beforeEach(() => store.clear());

  it('a company takes no place until its founder signs the Ledger', () => {
    writeSlot(2, save(false));
    expect(store.has(slotKey(2))).toBe(false);
    expect(firstEmpty()).toBe(1);
    writeSlot(2, save(true));
    expect(allSlots().map((s) => !!s.data)).toEqual([false, true, false]);
  });

  it('an unsigned company kept by an older build frees its place', () => {
    store.set(slotKey(3), JSON.stringify(save(false)));
    expect(allSlots()[2].data).toBeNull();
    expect(store.has(slotKey(3))).toBe(false);
  });
});
