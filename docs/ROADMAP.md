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

## M19 — A livelier world, part 3
Each new part gets its own option in pause menu > Scenery (`SCENERY_OPTIONS`), on by
default, so modest computers can turn it off.
- [ ] Left from M18: on the release card, G = tow to your garage ($150 + $10/km, at
      most $500, hidden when unaffordable); parked police cars at the stations; a
      blue-grey roof on police buildings
- [ ] Left from M16-M17: market stalls, washing lines, flags, boats in the marinas and
      along the coast, kerb ramps, parked cars along the kerbs where OSM maps
      `parking:lane` or `parking:both` (they narrow the street: check the race routes
      and the AI); day / night with street lamps lit and lit windows
- [ ] Power: substations (`power=substation`, 158 ways) as fenced yards; solar farms
      (1,634 `power=generator` ways, 523 `power=plant`: check `generator:source`) as rows
      of panels; poles that break away like the lamps
- [ ] Buildings: signs with the name on shops, hotels and churches (`name` is already
      kept on buildings by classify.js)
- [ ] Trains and trams: **not available in the data** (no tram, only 2 `railway=rail`
      ways; the rest is the old Cyprus Government Railway, closed in 1951). Revisit only
      if Geofabrik data gains such lines
- [ ] Frame time with the full scenery on real hardware in central Limassol (60 FPS),
      with M15b's performance check
