# Roadmap

The improvement plan agreed with the project lead on 2026-12-14, in order. Tick items off as they ship
(with the build they shipped in); add new ones at the end of their section. Act 2 is not on it on purpose.

## 1. Combat feel (shipped 2026-12-14)
- [x] Hits with weight: a hit-stop frame, a short knockback, a screen shake scaled to damage, dust on landing.
- [x] Clear moments: a drop into a pit with its own fall sound; a flash on a killing Blood Toll; enemies visibly winding up their strike before the enemy phase.
- [x] Ability icons: a small pixel icon on each ability chip, so the phone's action bar reads at a glance.
- [x] A living board: the Sleeper's heartbeat pulses through the ground once a round; the board breathes before a Spasm.

## 2. Sound and music (shipped 2026-12-14)
- [x] Generated music for each place and for the gate (no sound files).
- [x] Battle layers that thicken when someone is near death or a Spasm is due.
- [x] Sounds of their own for each class.

## 3. Enemy variety (shipped 2026-12-14)
- [x] Marrow Hound (fast, fragile, hunts whoever is alone), Bell-Ringer (its toll pushes everyone within 2 a step away), Gutter Knife (each hit steals 1 battle Ichor; it bleeds back when the Knife dies), Scab (splits into two Scablings when killed, unless it falls).
- [x] Elite variants: a coloured ring, +2 HP and one gift (armoured, enraged, chanting), on later side jobs and on Cruel; never the Chalk Mother.
- [x] The Chalk Mother changes at half health: she calls a Chanter to her side. (Penitents walled her off and doubled the fight's length in bot runs, so a Chanter it is. The altar cracking was left out.)
- Each checked with the bot and logged in the Combat Rules Sheet.

## 4. Side-job maps and gate events (shipped 2026-12-14)
- [x] Side jobs on layouts put together from hand-made pieces: four sets (a hollow, a ledge, a gallery, a pump room), each tied to its place and only once the company has fought there; half of side jobs use one.
- [x] Occasional gate events between battles: eight (a debtor, a fight in the Rib Quarter, a Church audit, a widow's hook, Pilgrims at the cistern, a physician's apprentice, the collector's runner, a loud night), each once a run, in `act1.ts`.

## 5. Between runs (shipped 2026-12-14)
- [x] A Hall of the Fallen on the title screen: every company founded, how far it got, who it lost and how (kept in the browser, apart from the save).
- [x] Small unlocks for new companies earned by milestones: the Tithe-runner trade (pay a Tithe in Ichor), Her prayer-bones (reach chapter 3), the Watchman trade (finish Act 1), and a keepsake of the last debtor an earlier company lost (lose a debtor).

## 6. Accessibility (shipped 2026-12-14)
- [x] Pattern fills so threat and forecast tiles never rely on colour alone: damage cross-hatched, Quieting dotted, a toll's push shown by arrows, a Quieting strike's line dashed. Checked under a deuteranopia filter.
- [x] Screen-reader support in battle: the board is a labelled, focusable control; the keyboard's aim reads out the tile (ground, who stands there, what is coming for it, whether the chosen action can reach it); new log lines and forecasts are announced; squad tabs and actions say which is chosen; pips have words. The help overlay takes and returns keyboard focus.
- [x] A contrast check of the dark theme on every screen (WCAG AA, measured in the browser): muted text raised to #b5a497, Ledger dates lightened, resting members' names no longer dimmed.

## 7. Steam groundwork (shipped 2026-12-14)
- [x] A desktop wrapper (Tauri 2, `src-tauri/`) with saves on disk, written safely; a Linux build was made and run here (installer 1.9 MB). Windows and macOS builds come from the Desktop builds workflow.
- [x] Steam achievements (`--features steam`): seven deeds worked out from the Hall, listed in the README for Steamworks, shown in the Hall in every build.
- [x] Controller support, built on the keyboard aiming; the d-pad moves between buttons outside battle.
- [x] A size and cold-start pass: a Phaser build without physics, tilemaps, particles or sound, and the typefaces carried in the build (no web fonts). 1.89 MB to 1.35 MB; title in 0.42 s instead of 0.88 s, and 1.8 s instead of 2.2 s on a CPU slowed six times.

## Still open for Steam
- [ ] A Steam App ID, store page and the achievements created on Steamworks (the ids are in the README).
- [ ] Code signing for Windows and macOS installers.
- [ ] A real slow-laptop check and a play-through with a physical controller.
- [ ] Test the Steam overlay (Shift+Tab) over the game's window with app 480; if it doesn't show, wrap the webview in a native window that Steam can hook.

## 8. Harder, and Ichor that matters (agreed 2026-12-14, after the first desktop play-through)

Two Bone-Wardens carried a company through Act 1 untroubled, and Ichor went almost unused: every forced move cancelled a strike, so the free kit answered every threat.

- [x] **A. Measure honestly.** (`BOT_PLAN=1` planning bot, `BOT_SQUAD`, `BOT_NOICHOR`; before: the planning bot cleared Act 1 every time, Ichor or not, and only about one strike in 17 landed on the squad.) A bot that plans its whole turn and looks at the enemy's answer; squad styles (balanced, Warden-stack, no Ichor); targets set before tuning: on Hard a skilled squad loses someone every few battles, clears Act 1 about two times in three, and needs Ichor in most story battles; a squad that never spends Ichor struggles.
- [x] **B. A harder fight.** One ability per unit per round; a moved enemy's strike moves with it; melee strikes follow their mark a step (a lunge); walking away from an adjacent enemy costs 1 HP; Warden Strike 2 (+1 on a moved enemy); enemies +1 HP; Hard +1 reinforcement, Cruel +1 enemy +2 reinforcements. The AI already favoured the weakest and killing blows. Greedy bot on Hard: Act 1 40% (was ~80%); planning bot ~90%; Warden-stacking no better than balanced, so no cap.
- [x] **C. Ichor as a decision.** Burn Ichor (Q / LT) into any free ability for 1 Ichor and 1 Quieting; unspent battle Ichor is bottled and brought home (1 for every 2). The planning bot now spends 5–6 a battle and loses about half as many members as a squad that never does.
- [x] **D1. Feel like a game, quick wins.** No browser right-click menu, text selection or image dragging; no zoom or reload keys on the desktop; an Esc menu (Resume, Settings, How to play, Quit to title, Quit to desktop) instead of header links; F11 / Alt+Enter fullscreen and a remembered window (window-state plugin); screens fade in, a splash on the desktop, a pixel pointer, a soft tick over buttons; three save slots (Your companies) that save as you play; Open the saves folder, and Quit on the title, on the desktop.
- [x] **D2. Feel like a game, the bigger change.** Lantern Gate as a drawn place: the notice board, the Tally's house, the road down, the Tithe-house and the Ledger, each opening its own room, with a note of what waits there; story scenes told rather than dumped (the words write themselves out, the choices wait, a tap finishes); iron-and-bone pixel frames on the panels; Settings with music and effects volumes and changeable battle keys. Not done here: testing the Steam overlay (needs a Steam client; listed under Still open for Steam).

## 9. Fixes and polish from the 0.10 play-through (agreed 2026-12-15)

- [x] **Stuck at the Ledger on the desktop.** The desktop shell added its own codes to the page's security policy, which made the webview drop every inline style: the gate's places piled up in a corner (and health bars, the map's marks and pane layouts lost their sizes). Inline styles are allowed again (`dangerousDisableAssetCspModification: ["style-src"]`), checked in the desktop build itself.
- [x] **Save slots.** A company takes a place only once the Ledger is signed (an unsigned one from 0.10 frees its place); Your companies shows with a single company, so it can be cleared.
- [x] **The build number** comes from `src-tauri/tauri.conf.json` (`__VERSION__`), not typed in.
- [x] **Story text.** Every story page writes itself out, the Lantern Gate page and the signing page too, slower than before; its own Story text setting (Slow, Normal, All at once) instead of following the battle speed or the device's motion setting. A click, tap or key finishes it and does nothing else.
- [x] **Signing the Ledger** is a scene of its own (`view/signing.ts`): Penn's quill writes the founder's name, writes a figure, scrapes it out and writes the debt over it, writes Ness in as surety; a thumb in red wax; "The Tally". Skippable.
- [x] **The Ledger keeps the time:** each line has the bell it was written at (6th to 8th bell in the morning, moving on through the day; `bellFor`).
- [x] **Defined words** stand out (gold, dotted underline) and open a note beside the word on a click, not at the foot of the window (`view/termTip.ts`).
- [x] **The title fills the window,** the way in down the left; "How it plays" and "This build" moved to How to play.

## 10. From the independent review (agreed 2026-12-16)

An outside Claude session reviewed build 0.11 from every angle ("Marrow & Tithe: independent review", a Claude Doc).

- [x] **Bugs and layout jumps:** battle tips and the guide sit in the side panel (a foldable note on a phone), so the board never moves mid-turn; Burn disarms with its ability; one log line for several reinforcements; a walled-in squad member climbs out (the Mother was unreachable on Gentle); the last-blow line; founder's name kept out of the debtor pool; the Hall counts ended companies; the guide's step 1; the battle log reachable by keyboard; new gate pages open at the top.
- [x] **Quieting can come down:** sitting a battle out rests 1 off; enemies add at most 1 a member a round and hound the nearly-chalked less; the briefing and report show it.
- [x] **The first contract is a lesson** on Gentle and Hard: fewer and later enemies, tappers clear of the Pilgrims, Tam carried off hurt instead of killed; the guide teaches one idea a round.
- [x] **A lost battle needn't end the run:** Gentle can fight it again; Hard limps home (once a chapter); Cruel unchanged.
- [x] **Phone battles:** abilities on two rows, moves confirm like abilities, the enemy card clear of the tabs; Hurry plays the enemy turn four times as fast.
- [x] **The Rules Sheet** is brought up to date; its tables come from `scripts/rulesTables.ts` and a test catches drift; GitHub runs the tests on every push.
- [x] **Steam basics:** window sizes (1280×800, 1600×900, 1920×1080) in Settings on the desktop; Credits (title screen and How to play) and THIRD_PARTY_NOTICES.md shipped with the desktop game; "Choose for me" on the opening's choices.
- [ ] Only the project lead can: a few recorded playtests with new players (log them in the Rules Sheet), the Steam App ID and Steamworks setup, signed installers, and a full Rust-crate licence list (`cargo about`) before a store release.

## 11. Making Act 1 feel like one journey (agreed 2026-12-16)

The play-through felt like separate screens. Three stages, each a playable build.

Stage 1, the joins:
- [x] **The march.** "Begin the battle" walks the Tally's banner over the map of the Limb from Lantern Gate to the place, the days ticking on, with a line for each story battle; after the battle it walks home with how it went (`view/march.ts`; `march` and `home` in `STORY`).
- [x] **Chapter cards** for the act's five chapters, over a drawn scene with the Tithe-house bell (`view/chapterCard.ts`, `CHAPTERS`).
- [x] **The story before the accounts:** back at the gate, the scenes that follow a battle come first; then Penn writes the battle into the Ledger with his quill (`view/ledgerPage.ts`), and the full accounts are a click away.
- [x] **Tam carried off hurt** keeps his arm in a sling in the scenes that follow (`tamHurt`).

Stage 2, the voices:
- [x] **Speech on the battle board** (`view/speech.ts`): bubbles over whoever speaks, kept in the log; a click moves on, Esc skips.
- [x] **Openers and closers for all 12 story battles**, written as `Beat`s in `act1.ts`, following earlier choices; the big ones carry their own board effects (the shrine going pale for the Chalk Mother, the Limb heaving at the Spasm).
- [x] **People wait at the gate** (`GATE_VISITS`): Ness, Tam, Brannoc, Odile's people, Penn stand on the gate's picture; going to them opens their scene.
- [x] **The company's own lines** (`core/barks.ts`, `view/chatter.ts`): at most one at a time, by trait and class; Settings has Company chatter (on, less, off); the house talks about the last fight that day.

## 12. Phone fixes and more variety (agreed 2026-12-16)

- [x] **Phone fixes (0.14.1):** a story page's box grows with its words on a phone; Penn's book is laid out at one size and scaled as a picture (`scaleBook` in `view/signing.ts`), so a phone's text settings can't push its writing off the page.
- [x] **Eight new traits,** fourteen in all (`core/traits.ts`), each with its own lines on the board.
- [x] **Every member looks their own:** cloth, skin and leather drawn from a few ramps by name (`lookOf` in `view/pixelArt.ts`), the same on every page and on the board.
- [x] **Ten mother's trades,** five offered to each company (`offer:` flags, drawn in `newCampaign`), each remembered by someone later in Act 1.

- [x] **Hard as hard as before** the new traits: later story battles bring an elite on Hard; the Lapsed Pilgrim, Coward and Sleep-talker trimmed (bot: 74% of Hard runs finish Act 1, as before).

## 13. The look (stage 3 of section 11)

- [x] **A picture for every story scene** (`SCENES` in `view/pixelScenes.ts`: the opening, every Act 1 event, the Tithe) and for every gate event between contracts (`GATE_SCENES`); a test checks none is missing.
- [x] **The gate changes with the story** (`GateLook`): a lamp on the Tally's house for each member, Vell's banner once the Lanterns have been, chalk in the streets in the Chalk Mother's chapter, the bell and the collector's cart at the Tithe, a black cloth if someone was given in blood, the road glowing red at the end.
- [x] **Ness's wall** in the Tally's house (after the foundling house): everyone she has drawn in chalk, the founder first, the dead crossed out (`chalkWall` in `view/gate.ts`).
- [x] **The Tally's song** (`sound.theme` in `audio.ts`): one lullaby, heard whole at the signing, the title and the end of the act; its first phrase on chapter cards and with Ness; resolved for a won battle, slow and unfinished for a lost one. The place's music steps back while it plays.
