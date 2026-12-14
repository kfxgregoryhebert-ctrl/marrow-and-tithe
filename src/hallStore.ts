// The Hall of the Fallen, kept in this browser apart from the save, so it outlives every company.
import { recordInHall, type HallEntry } from './core/hall';
import { deedsFrom } from './core/achievements';
import { reportDeeds } from './desktop';

const HALL_KEY = 'marrow-and-tithe/hall';

export function loadHall(): HallEntry[] {
  try {
    const raw = localStorage.getItem(HALL_KEY);
    const v = raw ? JSON.parse(raw) : [];
    return Array.isArray(v) ? (v as HallEntry[]) : [];
  } catch {
    return [];
  }
}

export function noteInHall(e: HallEntry): void {
  try {
    const hall = recordInHall(loadHall(), e);
    localStorage.setItem(HALL_KEY, JSON.stringify(hall));
    reportDeeds(deedsFrom(hall));
  } catch {
    /* storage unavailable: the Hall just won't remember this visit */
  }
}
