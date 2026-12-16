// The desktop build (Tauri): the game's storage kept as files on disk, and achievements sent to Steam.
// In a browser none of this exists and the game uses localStorage alone.

interface TauriGlobal {
  core: { invoke: <T>(cmd: string, args?: Record<string, unknown>) => Promise<T> };
}
const tauri = (window as unknown as { __TAURI__?: TauriGlobal }).__TAURI__;

export const isDesktop = !!tauri;

const GAME_KEY = /^marrow-and-tithe\//;

/**
 * Before the game reads anything: fill localStorage from the files on disk, then copy every later
 * write of the game's keys back to disk. The game itself keeps using localStorage as it always has.
 */
export async function hydrateFromDisk(): Promise<void> {
  if (!tauri) return;
  const invoke = tauri.core.invoke;
  const setItem = Storage.prototype.setItem;
  const removeItem = Storage.prototype.removeItem;
  try {
    const all = await invoke<Record<string, string>>('load_all');
    for (const [k, v] of Object.entries(all)) setItem.call(localStorage, k, v);
  } catch (e) {
    console.error('Could not read the saves folder', e);
  }
  Storage.prototype.setItem = function (k: string, v: string) {
    setItem.call(this, k, v);
    if (this === localStorage && GAME_KEY.test(k)) invoke('save_key', { key: k, value: v }).catch((e) => console.error('Could not write', k, e));
  };
  Storage.prototype.removeItem = function (k: string) {
    removeItem.call(this, k);
    if (this === localStorage && GAME_KEY.test(k)) invoke('remove_key', { key: k }).catch(() => {});
  };
}

/** Where the saves folder is, for the Settings page; empty outside the desktop build. */
export async function savesPath(): Promise<string> {
  return tauri ? tauri.core.invoke<string>('saves_path').catch(() => '') : '';
}

const reported = new Set<string>();

/** Tell Steam about deeds earned (once each per run of the game). Does nothing in a browser. */
export function reportDeeds(ids: string[]): void {
  if (!tauri) return;
  for (const id of ids) {
    if (reported.has(id)) continue;
    reported.add(id);
    tauri.core.invoke('unlock_achievement', { id }).catch(() => reported.delete(id));
  }
}

/** Open the saves folder in the system's file browser (desktop only). */
export function openSavesFolder(): void {
  void tauri?.core.invoke('open_saves_folder').catch(() => {});
}

/** Quit to the desktop (desktop only; a browser tab can't close itself). */
export function quitGame(): void {
  void tauri?.core.invoke('quit');
}

/** Whether the game fills the screen: the window on the desktop, the page in a browser. */
export async function isFullscreen(): Promise<boolean> {
  if (tauri) return tauri.core.invoke<boolean>('is_fullscreen').catch(() => false);
  return !!document.fullscreenElement;
}

/** Fill the screen, or stop: the whole window on the desktop, the page in a browser. */
export async function toggleFullscreen(): Promise<boolean> {
  if (tauri) return tauri.core.invoke<boolean>('toggle_fullscreen').catch(() => false);
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    /* not allowed here (an embedded viewer): nothing to do */
  }
  return !!document.fullscreenElement;
}

/** The desktop window at a set size (it leaves fullscreen). */
export async function setWindowSize(width: number, height: number): Promise<void> {
  await tauri?.core.invoke('set_window_size', { width, height }).catch(() => {});
}

/** Whether filling the screen is possible here. */
export const canFullscreen = (): boolean => !!tauri || !!document.fullscreenEnabled;
