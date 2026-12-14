# Marrow & Tithe

A turn-based tactics RPG set on the corpse of a dying god-beast. Telegraphed grid battles, shoves into pits, a battlefield that collapses under you, and a blood tax you can never quite pay.

**Status:** Act 1 in full, playable in a browser and as a desktop app. See ROADMAP.md for the plan.

## Play locally

```
npm install
npm run dev
```

## Build

```
npm test
npm run build   # writes dist/index.html, a single self-contained file
```

See `CLAUDE.md` for how the code is organised.

## Desktop (and Steam)

The same game runs as a desktop app through [Tauri](https://tauri.app): one window showing `dist/index.html`, with
the company, settings and Hall kept as files on disk instead of in browser storage.

```
npm run desktop          # a window with the dev server
npm run desktop:build    # installers for this computer, in src-tauri/target/release/bundle/
```

Building needs Rust, and on Linux the WebKitGTK libraries (`libwebkit2gtk-4.1-dev`). Windows and macOS builds have to
be made on those systems; the **Desktop builds** workflow (`.github/workflows/desktop.yml`, run by hand from the
Actions tab) makes all three and attaches them to a draft release.

**Saves** live in a `saves` folder in the app's data folder, one file per key (`save-v5.json`, `settings.json`,
`hall.json`), each written to a temporary file and then renamed, so a crash never leaves half a save. Settings shows
the folder. Point Steam Cloud's Auto-Cloud at it:

| System | Folder |
|---|---|
| Windows | `%APPDATA%\com.marrowandtithe.game\saves` |
| macOS | `~/Library/Application Support/com.marrowandtithe.game/saves` |
| Linux | `~/.local/share/com.marrowandtithe.game/saves` |

**Steam achievements** come with `--features steam` (`npm run desktop:build -- --features steam`). The game reports
these ids, which have to be created with the same names on the Steamworks page (`src/core/achievements.ts`):

| Id | Name | How |
|---|---|---|
| `FIRST_LOSS` | What the Fallen Leave | Lose a debtor |
| `TITHE_IN_ICHOR` | Paid in Blood of Another Kind | Pay a Tithe in Ichor |
| `CHAPTER_THREE` | Down the Limb | Reach the third chapter of Act 1 |
| `ACT_ONE` | Through the Limb | See a company through Act 1 |
| `ACT_ONE_CRUEL` | The Cruel Limb | See a company through Act 1 on Cruel |
| `ACT_ONE_NO_LOSS` | No Name Struck | See a company through Act 1 without losing anyone |
| `FIVE_COMPANIES` | The Long Book | Found five companies |

To test outside Steam, put a `steam_appid.txt` holding the game's App ID (or `480`, Valve's test app) beside the
executable and have the Steam client running. Without Steam the game plays normally and the deeds still show in the Hall.

**Controllers** work in the browser and on the desktop (standard layout); the buttons are listed in Settings.
