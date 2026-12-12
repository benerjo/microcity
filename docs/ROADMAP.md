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

## M17 — A livelier world, part 2
- [ ] What M16 left: market stalls, washing lines, flags, boats in the marinas and along
      the coast, kerb ramps, parked cars along the kerbs where OSM maps `parking:lane`
      or `parking:both` (they narrow the street: check the race routes and the AI);
      day / night with street lamps lit and lit windows
- [ ] High-voltage lines (checked in the Geofabrik extract, 2026-12-12: 210 `power=line`
      and 254 `power=minor_line` ways, 3,293 `power=tower` and 2,495 `power=pole` nodes;
      none in the chunks yet: add `power` to `wanted_way` / `wanted_node` in
      `tools/region_extract.py`): pylons and poles drawn tall (above the cars, with a long
      shadow like the lamps), sagging cables between them drawn above the buildings,
      substations as fenced areas. Pylons solid like the fixed street furniture, poles
      maybe breakaway like the lamps. Also seen: 1,634 `power=generator` ways and 523
      `power=plant` (check `generator:source`: solar farms could be drawn as rows of
      panels)
- [ ] Buildings described by their tags (counted in the extract, 2026-12-12, 264,520
      buildings; already used: `height` 0.8 % and `building:levels` 7.7 % for the 3D
      height): `building=*` type on 21 % (house 24,567, apartments 9,206, residential,
      detached, commercial, ruins 1,327, retail, industrial, roof 772, greenhouse 658,
      school 656, office, hotel 464, church 294, carport, garage...) for roof colours and
      shapes per type (red tiles on houses, flat grey on apartments and offices, white
      greenhouses, domes and crosses on churches, roofless ruins, open carports and roofs)
      and a default height per type when no levels are given (a house 6 m, a block 12 m,
      a warehouse 8 m); `roof:shape` (1,903) for gabled / hipped / dome; the rare
      `building:colour` / `roof:colour` (~400) when present; `name`, `amenity`, `shop` on
      the building (~10,000) for signs on shops, hotels and churches. Needs the building
      type and roof tags kept by classify.js (the chunks already carry them)
- [ ] Trains and trams: **not available in the data**. The extract has no tram and only
      2 `railway=rail` ways (plus 53 `razed`, 6 `abandoned`, 1 `disused`: the old
      Cyprus Government Railway, closed in 1951). Nothing to run on; revisit only if
      Geofabrik data gains such lines (a moving train needs a line long enough to see)
- [ ] Frame time with the full scenery on real hardware in central Limassol (60 FPS),
      with M15b's performance check

## M18 — Busted: taken to the police station
Game designer's spec (2026-12-12). Today the car stays where it was caught.
- [ ] Data: keep `amenity=police` areas in `wanted_way` (`tools/region_extract.py`, the
      chunk format does not change; rebuild the region); `tools/region_overview.py`
      writes `stations.json` (`{format:1, stations:[[lat, lon, name], ...]}`, ~4 KB):
      nodes and building centroids, merged within 150 m, "UN ..." posts dropped. About
      70 stations (12 in the north); farthest land 20.6 km from one (Tylliria), race
      starts at most 7.8 km. `source.loadStations()` (missing file: `[]`), a
      `FIXTURE_STATIONS` entry for paris-small
- [ ] Arrest sequence (`gameplay/arrest.js`, pure, timings in its CONFIG): 0–1.2 s big
      "BUSTED", throttle locked, fine paid (unchanged: $400 a star, capped at half the
      prize in a race, never a debt), wanted cleared, race lost; fade to black (0.5 s);
      card "Arrested — taken to <station> · fine $X" while the car is moved (1–8 s);
      fade in at the station, controls back. Same car, no damage change, no impound
- [ ] Where: the nearest station in a straight line (a tow), within 30 km; pin its
      chunk, wait for it (timeout), then `findRoadSpawn` with a new `groundOnly` option
      (no bridge), within 150 m of the station, along the road, facing back towards
      the bust point. Fallbacks: next station (3 tries), the nearest owned garage, the
      bust point. Car level reset to 0; police cleared (`police.clear()`), then 10 s
      of grace (no heat, no bust); traffic cleared around, camera snapped
- [ ] Career: street race lost, results card "Released at <station>", Enter races again
      (tour: continues from its save); `lastPlace` set to the station with the fine so
      Continue starts there. Optional: on the release card, G = tow to your garage
      ($150 + $10/km, at most $500, hidden when unaffordable)
- [ ] Feedback: HUD "Released from <station> · fine $X paid"; police station markers on
      the minimap (within 3 km) and the map screen (legend "Police station"). Later:
      parked police cars at the station, a blue-grey roof on police buildings
- [ ] Tests: police-stations (nearest, cutoff, merge, UN filter), spawn `groundOnly`,
      arrest phases and timeout, tow fee, `lastPlace` after a bust. Playtest in the
      fixture only
