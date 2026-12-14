# MicroCity — Roadmap

What is left to do. Each milestone ends with a runnable, playtested game. When a milestone
is implemented **and** verified (tests pass, playtest OK), move its items to
`CHANGELOG.md` and remove it from here. Estimates assume part-time work with Claude Code.

Human playtests with the debug race log (`?debug=1`, M14) should tune the rivals'
skills (`RIVAL_CONFIG.tierSkill`) and the medal factors before the release.

## Studio review and director's decisions

The discovery-career decisions already delivered are recorded in `CHANGELOG.md`;
remaining review findings are assigned to the milestones below.

## M25 — Sound (from the audit: the furthest from the target quality)
- [ ] An engine voice per handling type, start beeps, checkpoint and finish sounds,
      audible traffic, ambience (town, coast, night)

## M32 — World readability (human playtests)
- [ ] Draw fallen lamps below cars rather than over them, preserving appropriate
      layering for standing furniture and other road levels
- [ ] Make police stations and other buildings with interactive places more visually
      identifiable without obscuring roads or their entrances
- [ ] Correct the hourglass-shaped car headlights so beams read as cones extending
      forward, including during turns and at night

## M15b — Release tuning (needs human playtests)
- [ ] Rival skill and medal times tuned against human laps (race log); traffic lights or
      stop signs if junction priority feels too polite
- [ ] Performance on real hardware: steady 60 FPS in central Limassol and Nicosia (every
      scenery option on, at night too: 1.8-2.9 ms of CPU in the in-app browser), a long
      drive across the island (heap stable, chunk unloads), Firefox and Safari checks
      (the in-app browser runs throttled: its numbers are not representative)
- [ ] Include a stable automated performance regression check where the test environment
      can measure it reliably; the spatial-query candidate bound is covered, but
      timing and GPU-dependent rendering benchmarks need suitable hardware
- [ ] Verify the provisional 15- and 30-minute early-career earning targets in
      `GAME_DESIGN.md` through human playtests, recording race, medal and exploration
      income and repair costs before changing payouts
- [ ] Offline play: a service worker caching the release folder and the chunks already
      visited (decide first: the versioned folders and the 331 MB of map data make a
      full offline copy unreasonable; replay of visited areas only)
