# MicroCity — Roadmap

What is left to do. Each milestone ends with a runnable, playtested game. When a milestone
is implemented **and** verified (tests pass, playtest OK), move its items to
`CHANGELOG.md` and remove it from here. Estimates assume part-time work with Claude Code.

Human playtests with the debug race log (`?debug=1`, M14) should tune the rivals'
skills (`RIVAL_CONFIG.tierSkill`) and the medal factors before the release.

## Car makers (design accepted 2026-12-13, docs/CARS.md)
- [ ] Catalogue by maker in `src/gameplay/cars.js`: the 29 models (names, looks,
      prices, damage factors), the two pre-owned cars of the used lots, old model ids
      of existing saves mapped to the new models
- [ ] The 13 new handling types in `VEHICLE_TUNING` (docs/CARS.md "New handling
      types"), with `accelFade` for the electric cars, and the Brisa / Vela / Pulce
      price changes
- [ ] Paint: each model in its maker's six colours (free), livery (+$300) and wheel
      style (+$200) as cosmetic options, saved with the car; the car drawn in its paint
      in the game, the garage and the results
- [ ] Dealer screen by maker (maker → model → colour → option), until the makers'
      dealers exist in the world (discovery career)
- [ ] Electric whine for Elaia cars instead of the engine sound
- [ ] Rivals and traffic drive makers' models (their race balance kept)

## M15b — Release tuning (needs human playtests)  ← next
- [ ] Rival skill and medal times tuned against human laps (race log); traffic lights or
      stop signs if junction priority feels too polite
- [ ] Performance on real hardware: steady 60 FPS in central Limassol and Nicosia (every
      scenery option on, at night too: 1.8-2.9 ms of CPU in the in-app browser), a long
      drive across the island (heap stable, chunk unloads), Firefox and Safari checks
      (the in-app browser runs throttled: its numbers are not representative)
- [ ] Offline play: a service worker caching the release folder and the chunks already
      visited (decide first: the versioned folders and the 331 MB of map data make a
      full offline copy unreasonable; replay of visited areas only)
