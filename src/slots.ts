// Three save slots, each a company of its own, kept in localStorage (on the desktop, as files on disk).
// Slot 1 is the key older builds used, so a company from before the slots carries on in slot 1.
import type { SaveData } from './app';

export const SLOT_COUNT = 3;
const LAST_KEY = 'marrow-and-tithe/slot';

export const slotKey = (n: number) => (n === 1 ? 'marrow-and-tithe/save-v5' : `marrow-and-tithe/save-v5-slot${n}`);

export function readSlot(n: number): SaveData | null {
  try {
    const raw = localStorage.getItem(slotKey(n));
    return raw ? (JSON.parse(raw) as SaveData) : null;
  } catch {
    return null;
  }
}

export function writeSlot(n: number, data: SaveData): void {
  try {
    localStorage.setItem(slotKey(n), JSON.stringify({ ...data, savedAt: Date.now() }));
    localStorage.setItem(LAST_KEY, String(n));
  } catch {
    /* storage unavailable: the game still runs, it just won't resume after a reload */
  }
}

export function clearSlot(n: number): void {
  try {
    localStorage.removeItem(slotKey(n));
  } catch {
    /* nothing to clear */
  }
}

/** Every slot, 1 to SLOT_COUNT, with what's in it. */
export function allSlots(): { n: number; data: SaveData | null }[] {
  return Array.from({ length: SLOT_COUNT }, (_, i) => ({ n: i + 1, data: readSlot(i + 1) }));
}

/** The slot played last, or the most recently saved one, or 1. */
export function lastSlot(): number {
  try {
    const n = Number(localStorage.getItem(LAST_KEY));
    if (n >= 1 && n <= SLOT_COUNT && readSlot(n)) return n;
  } catch {
    /* fall through */
  }
  const full = allSlots().filter((s) => s.data).sort((a, b) => (b.data!.savedAt ?? 0) - (a.data!.savedAt ?? 0));
  return full[0]?.n ?? 1;
}

export const firstEmpty = (): number | null => allSlots().find((s) => !s.data)?.n ?? null;
