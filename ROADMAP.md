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

## 3. Enemy variety
- [ ] Marrow Hound (fast, fragile, hunts whoever is alone), Bell-Ringer (its toll pushes the whole squad 1 tile), Gutter Knife (steals Ichor on reaching a member), Scab (splits in two when killed).
- [ ] Elite variants: gold-rimmed, one extra trait (armoured, enraged, chanting), for later side jobs and Cruel.
- [ ] The Chalk Mother changes at half health: she calls her Penitents and the altar starts to crack.
- Each checked with the bot and logged in the Combat Rules Sheet.

## 4. Side-job maps and gate events
- [ ] Side jobs on layouts put together from hand-made pieces (a ledge, a gallery, a pump room).
- [ ] Occasional gate events between battles (a debtor asking for help, a fight in the Rib Quarter, a Church audit): one choice, a small cost or reward, written in `act1.ts`.

## 5. Between runs
- [ ] A Hall of the Fallen on the title screen: every company founded, how far it got, who it lost and how.
- [ ] Small unlocks for new companies (a founder background, a keepsake, a starting relic) earned by milestones.

## 6. Accessibility
- [ ] Pattern fills so threat and forecast tiles never rely on red and green alone.
- [ ] Screen-reader labels for the board's controls.
- [ ] A contrast check of the dark theme.

## 7. Steam groundwork
- [ ] A desktop wrapper (Tauri) with saves on disk.
- [ ] Steam achievements matching the unlocks in 5.
- [ ] Controller support, built on the keyboard aiming.
- [ ] A size and cold-start pass on a slow laptop.
