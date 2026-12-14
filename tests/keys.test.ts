import { beforeEach, describe, expect, it } from 'vitest';

// A small localStorage for the keys, which live in the settings.
const store = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
  key: () => null,
  length: 0,
} as Storage;

const { actionFor, bindKey, keyFor, resetKeys } = await import('../src/keys');

describe('battle keys', () => {
  beforeEach(() => store.clear());

  it('start as they always were', () => {
    expect(keyFor('endTurn')).toBe('e');
    expect(actionFor('Q')).toBe('burn');
  });

  it('can be changed, and a key another action had swaps with it', () => {
    expect(bindKey('endTurn', 'z')).toBe(true);
    expect(keyFor('endTurn')).toBe('z');
    expect(keyFor('undo')).toBe('e');
    resetKeys();
    expect(keyFor('endTurn')).toBe('e');
  });

  it('keys that already do something fixed are refused', () => {
    for (const k of ['Enter', 'Escape', '1', ' ', 'Tab']) expect(bindKey('undo', k)).toBe(false);
    expect(keyFor('undo')).toBe('z');
  });
});
