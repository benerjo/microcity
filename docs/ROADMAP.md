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

## M29 — Discovery and workshop clarity (human playtests)
- [ ] Show the effect of each available upgrade and its next level in the tuning shop
      before purchase
- [ ] Make clearing a map marker discoverable: Delete and Backspace already clear it,
      but the map help does not say so; verify the action and its feedback
- [ ] Allow fast travel to any previously visited point of interest, not only owned
      homes. Keep unexplored places unavailable, and land safely on a drivable road
      near the chosen place. Fast travel should not be allowed during police chases.

## M30 — Water, pedestrians and horn (human playtests)
- [ ] Add a keyboard horn that makes pedestrians run away, with audible feedback;
      respect pedestrian pathing and keep reactions bounded and testable
- [ ] Keep only sea water solid; if a car nevertheless ends up in water, recover
      it to a safe drivable position next to that water without trapping it
- [ ] Improve the appearance of inland water and prevent pedestrians from walking on
      water, while allowing them to use valid bridges and crossings

## M31 — Roads and traffic (human playtests)
- [ ] Investigate and fix the apparent road-level switching at 34.67181° N,
      33.03893° E: the car appears to go below, above, then below a road; verify the
      OSM geometry and consistent car and road layering
- [ ] Investigate and fix the malformed intersection at 34.68067° N, 33.04316° E;
      reproduce it from the real map data and cover the corrected junction rendering
- [ ] Improve civilian traffic navigation around tight corners, checking that vehicles
      follow the road and do not become stuck
- [ ] Do not park police cars at police stations where they would obstruct narrow roads;
      verify traffic can pass and retain appropriate police spawning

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
