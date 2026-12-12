# MicroCity — Roadmap

What is left to do. Each milestone ends with a runnable, playtested game. When a milestone
is implemented **and** verified (tests pass, playtest OK), move its items to
`CHANGELOG.md` and remove it from here. Estimates assume part-time work with Claude Code.

Human playtests with the debug race log (`?debug=1`, M14) should tune the rivals'
skills (`RIVAL_CONFIG.tierSkill`) and the medal factors before the release.

## M15b — Release tuning (needs human playtests)  ← next
- [ ] Rival skill and medal times tuned against human laps (race log); traffic lights or
      stop signs if junction priority feels too polite
- [ ] Performance on real hardware: steady 60 FPS in central Limassol and Nicosia, a long
      drive across the island (heap stable, chunk unloads), Firefox and Safari checks
      (the in-app browser runs throttled: its numbers are not representative)
- [ ] Offline play: a service worker caching the release folder and the chunks already
      visited (decide first: the versioned folders and the 331 MB of map data make a
      full offline copy unreasonable; replay of visited areas only)

## M19b — A livelier world, part 4
Each new part gets its own option in pause menu > Scenery (`SCENERY_OPTIONS`), on by
default, so modest computers can turn it off.
- [ ] Day / night with street lamps lit and lit windows
- [ ] Parked cars along the kerbs where OSM maps `parking:lane` / `parking:both` (only
      292 ways in Cyprus; they narrow the street: check the race routes and the AI)
- [ ] Market stalls (`amenity=marketplace`: 22 areas, 32 points), kerb ramps; boats
      along the open coast (beaches, fishing shelters) and on more piers; power poles
      that break away like the lamps
- [ ] Not in the data: washing lines; flags (no `man_made=flagpole` kept: check the
      count before adding it); trains and trams (2 `railway=rail` ways; the old Cyprus
      Government Railway closed in 1951)
- [ ] Frame time with the full scenery on real hardware in central Limassol (60 FPS),
      with M15b's performance check
