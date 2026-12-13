// A company saved to a file and read back: the same save the browser keeps, wrapped with what it is and
// which save version wrote it, so a file from another game or an older build is refused with a reason.
import type { SaveData } from './app';

export const SAVE_FORMAT = 'marrow-and-tithe/company';
/** The save shape's version. Matches the `save-v5` in the browser's storage key; bump both together. */
export const SAVE_VERSION = 5;

interface SaveFile {
  format: typeof SAVE_FORMAT;
  version: number;
  savedAt: string;
  save: SaveData;
}

/** A file name a person can recognise: the founder, the day, and where they are. */
export function saveFileName(data: SaveData): string {
  const c = data.campaign;
  const who = (c.founder ?? 'The Tally').replace(/[^\p{L}\p{N} _.-]/gu, '').replace(/\s+/g, ' ').trim() || 'The Tally';
  const where = c.phase === 'complete' ? 'Act 1 complete' : c.phase === 'over' ? 'fallen' : `day ${c.day}`;
  return `Marrow and Tithe - ${who} - ${where}.json`;
}

export function saveFileText(data: SaveData, now = new Date()): string {
  const file: SaveFile = { format: SAVE_FORMAT, version: SAVE_VERSION, savedAt: now.toISOString(), save: data };
  return JSON.stringify(file);
}

export type ReadResult = { ok: true; data: SaveData } | { ok: false; why: string };

/** Read a company back from a file's text, refusing anything that isn't a whole save this build can play. */
export function readSaveFile(text: string): ReadResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, why: 'That file isn\'t a Marrow & Tithe save: it couldn\'t be read.' };
  }
  const file = raw as Partial<SaveFile> | null;
  if (!file || typeof file !== 'object' || file.format !== SAVE_FORMAT) return { ok: false, why: 'That file isn\'t a Marrow & Tithe save.' };
  if (file.version !== SAVE_VERSION)
    return { ok: false, why: `That save was written by a ${Number(file.version) < SAVE_VERSION ? 'older' : 'newer'} build of the game and can't be opened in this one.` };
  const c = file.save?.campaign as Record<string, unknown> | undefined;
  const fine =
    !!c &&
    typeof c === 'object' &&
    ['gate', 'battle', 'over', 'complete'].includes(c.phase as string) &&
    Array.isArray(c.members) &&
    Array.isArray(c.ledger) &&
    Array.isArray(c.offers) &&
    typeof c.step === 'number' &&
    typeof c.day === 'number' &&
    typeof c.debt === 'number' &&
    typeof c.ichor === 'number' &&
    typeof c.flags === 'object' &&
    typeof c.trust === 'object';
  if (!fine) return { ok: false, why: 'That save is damaged: parts of the company are missing.' };
  // A battle in progress needs its board; without one the company waits at the gate instead.
  const b = file.save!.battle as unknown as Record<string, unknown> | undefined;
  if (c!.phase === 'battle' && !(b && Array.isArray(b.units) && Array.isArray(b.tiles))) return { ok: false, why: 'That save is damaged: the battle in it is missing.' };
  return { ok: true, data: file.save! };
}
