# Marrow & Tithe

A grim turn-based grid RPG, built as a browser game (TypeScript + Phaser 3) and later wrapped for desktop/Steam.

## Source of truth

Design lives in three Claude Docs owned by the project lead. Build from them; when they disagree with the code, the docs win.

- Combat Rules Sheet: every combat number and rule. `src/core/data.ts` mirrors it.
- World Bible: setting, factions, tone rules, decisions.
- Story Outline: the three acts, choices, faction trust, endings, and what needs building.

When a rule changes, change `src/core/data.ts` (or the core logic), add or update a test, and note it for the rules sheet's change log.

## Layout

- `src/core/` — the rules. Pure TypeScript: no Phaser, no DOM. Functions take a `BattleState`, mutate it and return `GameEvent[]` describing what happened, in order.
  - `data.ts` numbers and unit/ability definitions · `battle.ts` set-up, player actions, enemy phase · `abilities.ts` targeting and effects · `effects.ts` damage, death, push, drag · `enemyAI.ts` enemy choices · `board.ts` grid helpers and the seeded RNG · `scenarios.ts` maps.
  - `barks.ts` the company's own lines: what a squad member says on the board (a first kill, a friend falling, Quieting at 3, nearly dead, Ichor burnt, the field won), by trait and class, and the talk around the Tally's house after a battle.
  - `act1.ts` Act 1's script: the order of beats, story battles, events and their choices, and all their words. Writers can edit it without touching rules. Each story battle's `opening` and `closing` are scenes on the board (`Beat`s: lines spoken by a squad member, a protected person, an enemy or someone off the board, and a few effects). `JOBS` and `JOB_GOALS` are the side work the Church and the Barons post (cull, seal, hold, salvage) and how each is briefed. `GATE_EVENTS` are the small things that happen at the gate between contracts (one choice, a small cost or help). `CLASS_UNLOCKS` says which story choices open the classes beyond the first three (Scaffold-Gunner, Chalk-Binder, Lamplighter).
  - `traits.ts` traits (six from the World Bible, eight added in 0.15) and lasting wounds, as unit modifiers.
  - `growth.ts` ranks (Blooded after 2 battles survived, Hardened after 5) and the two class upgrades offered at each; `abilities.ts` reads a unit's `upgrades`.
  - `opening.ts` the opening's lasting choices (the mother's ten trades, five offered to each company, are the `origin` event in `act1.ts`): the founder's backgrounds, the mother's keepsakes, how hard the Limb is (Gentle, Hard, Cruel), and the suggested founder names. The mother's trades and the opening's words are in `act1.ts`.
  - `pieces.ts` side-job boards put together from hand-made pieces (enemy ground, a hazard, the squad's footing), one set per place, each board checked before use.
  - `achievements.ts` deeds (Steam achievements), worked out from the Hall.
  - `hall.ts` the Hall of the Fallen: one line per company founded on this browser, and the unlocks earlier companies earn for later ones (`UNLOCKS`: two founder's trades, a keepsake, a dead debtor's keepsake to carry).
  - `atlas.ts` the map of the Limb: where each Act 1 place lies (the World Bible's "The map of the Limb"), which battle map is which place, and the road the company has taken.
  - `campaign.ts` the company between battles: roster, Ichor stock, debt, the Tithe, contracts, relics, recruits, Ledger. Its numbers are in `CAMPAIGN` at the top.
- `src/audio.ts` — all sound, generated with the Web Audio API (no sound files): each place's score (`SCORES`: drone, pad and a tune made up as it plays), the Tally's song (`theme`: one lullaby for the company's own moments), tension layers, effects and the classes' own sounds, plus per-player settings (sound, volume, speed, art, text size, motion, tips, guide done) in `localStorage`.
- `src/desktop.ts` — the desktop build: fills `localStorage` from the saves folder at start and copies the game's keys back to disk; reports deeds to Steam. `src-tauri/` is the Tauri app (Rust: the save commands, and Steam behind the `steam` feature). `src/gamepad.ts` — controller support. `src/phaserLite.cjs` — the smaller Phaser the build uses (vite.config.ts); add any new Phaser game object there. `src/fonts.css` — the typefaces, carried in the build.
- `src/gameFeel.ts` — what makes it behave like a game, not a page (no browser menus or selection, fullscreen keys, hover ticks, screen fades, the desktop splash). `src/slots.ts` — the three save slots (slot 1 is the old single save's key). `src/view/pause.ts` — the Esc menu. `src/view/slots.ts` — the Your companies page. `src/keys.ts` — the battle keys the player can change.
- `src/hallStore.ts` — the Hall kept in `localStorage` (key `marrow-and-tithe/hall`), apart from the save so it outlives every company.
- `src/saveFile.ts` — a company saved to a `.json` file and read back, with checks; the save version here matches the storage key's.
- `src/app.ts` — switches between the title screen, Lantern Gate and battles, and saves the game in the browser (`localStorage`, one key per slot, `marrow-and-tithe/save-v5` and `-slot2`, `-slot3`; bump the version when the save shape changes).
- `src/view/` — presentation. `title.ts` the title screen and its drawn scene; `hall.ts` the Hall of the Fallen page; `guide.ts` the first-battle guide; `gate.ts` renders Lantern Gate (a drawn scene, `sceneGateHub` in `pixelScenes.ts`, whose places each open a room: notice board, house, road, Tithe-house, Ledger; `GATE_VISITS` are the story scenes whose person waits on the picture to be gone to); `typeout.ts` tells a story page's words out before its choices (the player's Story text setting); `signing.ts` the scene of the Ledger being signed; `march.ts` the company walking the map of the Limb to a battle and home (each story battle's `march` and `home` words are in `act1.ts`); `chapterCard.ts` the card a new chapter opens on (`CHAPTERS` in `act1.ts`); `ledgerPage.ts` Penn writing a battle's accounts into the Ledger (after the story that follows the battle, before the full report); `termTip.ts` the note a defined word opens; `speech.ts` speech bubbles on the battle board and the story battles' scenes (`playBeats`); `chatter.ts` picks and paces the company's own lines (the Company chatter setting); `aftermath.ts` the end of a battle (a held moment on the board, then a card with one line about the fight and a roll call); `ranks.ts` the rank marks and the upgrade picker. `settings.ts` the Settings dialog (main.ts acts on it), including the save file and the battle's keys. `BattleScene.ts` (Phaser) draws the board and animates events; `controller.ts` holds state, undo and selection; `panel.ts` renders the DOM side panel. Art: `pixelArt.ts` paints every unit (24×24) and tile (16×16) as pixel art from shapes, with shared shading, outline and palette, and gives each squad member their own cloth, skin and leather from their name (`lookOf`, `spriteUrl(kind, name)`); `pixelTextures.ts` turns them into Phaser textures; `textures.ts` is the older drawn art, kept behind the header's Art switch. `pixelScenes.ts` paints the scenes: one for every story event (`SCENES`) and gate event (`GATE_SCENES`), the gate hub as the story stands (`sceneGateHub(GateLook)`), the open Ledger, and Ness's chalk drawings (`chalkDrawing`).
- `src/view/screens.ts` the pages between battles: after-action report, pre-battle briefing and the debt chart. `limbMap.ts` paints the map of the Limb in pixel art and lays the places and the company's road over it. A story event gets its own page (`gate.ts`); the gate itself is the hub.
- `src/view/places.ts` paints each place's board tiles (floors, walls, pits) for the map's `theme` in `scenarios.ts`; `portraits.ts` and `icons.ts` paint the scene portraits and Lantern Gate icons.
- `tests/` — Vitest tests for the rules.
- `scripts/boards.ts` — renders every battle map's painted board (at the start and after some Spasms), and three boards from each set of pieces, to image files, for reviewing art changes: `npx vite-node scripts/boards.ts <out-dir>`.
- `scripts/rulesTables.ts` — writes the Combat Rules Sheet's number tables from the code to `docs/rules-tables.md`; `tests/rulesTables.test.ts` fails when they drift. After changing a number: run it, then copy the changed tables into the sheet and log the change.
- `scripts/bot.ts` — a greedy bot that plays every Act 1 battle and whole Act 1 runs across many seeds, for balance and to catch stalls: `npx vite-node scripts/bot.ts 200`.
- `scripts/sweep.ts` — the bot plays many whole Act 1 runs and reports where companies were lost, how the Tithe was paid, which classes die and how, and any moment a battle couldn't be won on foot: `npx vite-node scripts/sweep.ts 150` (`BOT_DIFF=gentle|hard|cruel`, `BOT_FILL=squad`, `SWEEP_FROM=<seed>`).
- `scripts/jobs.ts` — plays many of the side jobs posted at Lantern Gate (cull, seal, hold, salvage) with a fresh squad and compares wins, length, losses and pay, by kind and by board: `npx vite-node scripts/jobs.ts 150` (`JOBS_SETS=all` puts every job on a pieced board from any set).

## Roadmap

`ROADMAP.md` is the agreed improvement plan, in order. Tick items off as they ship and keep it current.

## Commands

- `npm install` once, then `npm run dev` to play locally.
- `npm test` runs the rules tests. Run it before every commit. `.github/workflows/test.yml` runs the tests and the build on every push.
- The version shown in the game is `src-tauri/tauri.conf.json`'s (vite.config.ts defines `__VERSION__`); bump it there and in `src-tauri/Cargo.toml` for a release.
- `npm run build` type-checks and writes a single self-contained `dist/index.html`, which is what gets published as a playable link.
- `npm run desktop` / `npm run desktop:build` run or package the desktop app (needs Rust; see README).

## Conventions

- Rules never import from `src/view`. Randomness only through `random(state)` so battles are reproducible from a seed.
- Every rule change gets a test. Keep the "passive squad loses" test passing.
- New units get a pixel sprite in `pixelArt.ts` (`UNIT_SPRITES[kind]`), using palette keys only; shapes first, then `shade()`, then details marked `fixed`, then `outline()`.
- Commit messages say what changed for the player, not just the code.
