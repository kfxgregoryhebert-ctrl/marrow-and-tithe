// Battle keys the player can change in Settings. Arrows, Enter, Esc, Tab and 1–3 stay as they are.
import { loadSettings, saveSettings } from './audio';

export type KeyAction = 'move' | 'ability1' | 'ability2' | 'ability3' | 'burn' | 'undo' | 'threats' | 'info' | 'endTurn';

export const KEY_ACTIONS: { id: KeyAction; what: string }[] = [
  { id: 'move', what: 'Move' },
  { id: 'ability1', what: 'First ability' },
  { id: 'ability2', what: 'Second ability' },
  { id: 'ability3', what: 'Third ability' },
  { id: 'burn', what: 'Burn Ichor into the next free ability' },
  { id: 'undo', what: 'Undo' },
  { id: 'threats', what: 'Show every tile an enemy can strike' },
  { id: 'info', what: 'Everything about the aimed unit' },
  { id: 'endTurn', what: 'End the turn (Space always works too)' },
];

export const DEFAULT_KEYS: Record<KeyAction, string> = { move: 'a', ability1: 's', ability2: 'd', ability3: 'f', burn: 'q', undo: 'z', threats: 't', info: 'i', endTurn: 'e' };

/** Keys that can't be given to an action: they already do something fixed. */
export const FIXED_KEYS = ['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'enter', 'escape', 'tab', ' ', '1', '2', '3', '?', 'f11'];

export function keyFor(a: KeyAction): string {
  return (loadSettings().keys as Partial<Record<KeyAction, string>> | undefined)?.[a] ?? DEFAULT_KEYS[a];
}

/** Which action a pressed key means, if any. */
export function actionFor(key: string): KeyAction | null {
  const k = key.toLowerCase();
  return (Object.keys(DEFAULT_KEYS) as KeyAction[]).find((a) => keyFor(a) === k) ?? null;
}

/** Give an action a new key; an action that had it takes the old key instead (a swap). False if not allowed. */
export function bindKey(a: KeyAction, key: string): boolean {
  const k = key.toLowerCase();
  if (k.length !== 1 || FIXED_KEYS.includes(k)) return false;
  const st = loadSettings();
  const keys: Record<string, string> = { ...DEFAULT_KEYS, ...(st.keys ?? {}) };
  const other = (Object.keys(keys) as KeyAction[]).find((x) => x !== a && keys[x] === k);
  if (other) keys[other] = keys[a];
  keys[a] = k;
  st.keys = keys;
  saveSettings(st);
  return true;
}

export function resetKeys(): void {
  const st = loadSettings();
  delete st.keys;
  saveSettings(st);
}

/** A key as it is printed on a keycap. */
export const keyLabel = (k: string) => (k === ' ' ? 'Space' : k.toUpperCase());
