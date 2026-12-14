# MicroCity — Roadmap

What is left to do. Each milestone ends with a runnable, playtested game. When a milestone
is implemented **and** verified (tests pass, playtest OK), move its items to
`CHANGELOG.md` and remove it from here. Estimates assume part-time work with Claude Code.

Human playtests with the debug race log (`?debug=1`, M14) should tune the rivals'
skills (`RIVAL_CONFIG.tierSkill`) and the medal factors before the release.

## Studio review and director's decisions

The discovery-career decisions already delivered in M20–M22 are recorded in
`CHANGELOG.md`; completed decisions are not repeated here. Remaining review findings
are assigned to the milestones below. One director decision is still outstanding:
M27 must reveal one dealer per city at the start of a new career, not just the Aphra
dealer nearest the Limassol starter home.

## M24 — Race feel (from the audit)
- [ ] Race guidance: the route in its own colour with chevrons (yellow reads as the
      Cypriot road marking), a warning when leaving the course, a marker on the
      player's car on the grid
- [ ] Rewards for escaping the police; properties as bases that pay a rent
- [ ] Remove race entry fees completely: no charge, fee-based eligibility, discounts or
      fee prompts; keep race prizes, tier unlocks and police fines
- [ ] Give the first free drive a brief keyboard-controls hint, including how to enter a
      race at its flag
- [ ] Add Police and Places left to discover to the map's keyboard place list and filters
- [ ] Add integration tests for a complete arrest/lost-race/save/recovery cycle and for
      civil traffic being absent from closed-road races

## M25 — Sound (from the audit: the furthest from the target quality)
- [ ] An engine voice per handling type, start beeps, checkpoint and finish sounds,
      audible traffic, ambience (town, coast, night)

## M26 — Look of the island (from the audit)
- [ ] A brighter palette: ground, roofs and pedestrian areas all share one grey-beige
      today; Cyprus should read white and sunny
- [ ] Improve night-time contrast on roads and road markings without washing out the scene
- [ ] Add a vector car preview to garage and dealer screens; update it for selected paint
      and options so buying and repainting feel tangible

## M27 — Career and quality follow-up (from the studio review)
- [ ] At the start of a new career, reveal one dealer in each of the six cities; keep
      other dealers undiscovered until found by driving
- [ ] Apply the owned-town prize bonus to the first-win bonus as well as the race prize
- [ ] Validate the complete structure of loaded career and tour saves before using fields
- [ ] Remove pause-repair claims from the pause-menu documentation; repairs remain
      workshop-only
- [ ] Use coherent accessible semantics for the start-menu button list
- [ ] Test worker failure with queued chunks; avoid an unbounded synchronous parse on
      the main thread and make the degraded loading behavior explicit
- [ ] Add stable performance regression checks, and split `map-screen.js` and `career.js`
      by responsibility where useful
- [ ] Set early-career earning targets and verify race, medal and exploration rewards in
      human playtests before changing payout values

## M15b — Release tuning (needs human playtests)
- [ ] Rival skill and medal times tuned against human laps (race log); traffic lights or
      stop signs if junction priority feels too polite
- [ ] Performance on real hardware: steady 60 FPS in central Limassol and Nicosia (every
      scenery option on, at night too: 1.8-2.9 ms of CPU in the in-app browser), a long
      drive across the island (heap stable, chunk unloads), Firefox and Safari checks
      (the in-app browser runs throttled: its numbers are not representative)
- [ ] Include a stable automated performance regression check where the test environment
      can measure it reliably; keep GPU-dependent rendering benchmarks on suitable hardware
- [ ] Offline play: a service worker caching the release folder and the chunks already
      visited (decide first: the versioned folders and the 331 MB of map data make a
      full offline copy unreasonable; replay of visited areas only)
