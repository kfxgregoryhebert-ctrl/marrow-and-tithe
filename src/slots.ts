// Three save slots, each a company of its own, kept in localStorage (on the desktop, as files on disk).
// Slot 1 is the key older builds used, so a company from before the slots carries on in slot 1.
import type { SaveData } from './app';
import { ACT_1 } from './core/act1';

export const SLOT_COUNT = 3;
const LAST_KEY = 'marrow-and-tithe/slot';

export const slotKey = (n: number) => (n === 1 ? 'marrow-and-tithe/save-v5' : `marrow-and-tithe/save-v5-slot${n}`);

const ARRIVAL = ACT_1.findIndex((st) => st.kind === 'event' && st.id === 'arrival');

/**
 * A company exists once its founder has signed the Ledger (the end of the opening, at Lantern Gate);
 * before that it takes no place. Anything past the opening, or in a battle, counts.
 */
export const isSigned = (data: SaveData | null): boolean => {
  const c = data?.campaign;
  if (!c) return false;
  return c.phase !== 'gate' || c.step > ARRIVAL;
};

export function readSlot(n: number): SaveData | null {
  try {
    const raw = localStorage.getItem(slotKey(n));
    const data = raw ? (JSON.parse(raw) as SaveData) : null;
    if (data && !isSigned(data)) {
      // Older builds kept a company that was never signed: it was never a company, so the place is free.
      localStorage.removeItem(slotKey(n));
      return null;
    }
    return data;
  } catch {
    return null;
  }
}

export function writeSlot(n: number, data: SaveData): void {
  if (!isSigned(data)) return;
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
