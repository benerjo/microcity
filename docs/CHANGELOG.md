# MicroCity — Changelog

Finished milestones, newest first. Each milestone is one git commit. What is left to do
lives in `ROADMAP.md`; when a milestone is done and verified, its items move here.

## M39 — Consistent destination markers (2026-12-14)

- Dealers, workshops, homes and police stations use the same pulsing circles as race
  starts, with category colours and vector logos.
- Browser suite: 364 passed; the home marker was checked in the offline fixture.

## M38 — Police intervention (2026-12-14)

- Pursuing police aim at the player's rear quarter and maintain a limited speed
  advantage for side pushes; they stop close to a stationary player for normal arrests.
- A police impact that raises damage to 100% triggers arrest, respecting race and
  release immunity. Other impacts and already-maxed damage do not trigger this arrest.
- Browser suite: 364 passed; a fixture playtest verified a police impact and arrest.

## M37 — Fast-travel usability (2026-12-14)

- The places list identifies fast-travel destinations and lets players select one with
  T; unavailable destinations explain that they must be visited. Confirmation remains
  required and an unrelated marker no longer blocks travel to the crosshair.
- Browser suite: 361 passed; fixture playtest checked the list and refusal feedback.

## M36 — Street furniture and water crossings (2026-12-14)

- Traffic lights and bollards break away like lamps; fallen lights lie below vehicles.
- Removed bridge shadows while retaining raised-road layering and deck shading.
- At-grade roads cross waterways near their shared OSM nodes without opening unrelated
  waterways or water areas. Verified the reported crossing against the local Cyprus data.
- Browser suite: 360 passed; offline fixture driving and steering checked. The embedded
  browser reported about 14 FPS, not a representative performance measurement.

## M35 — Debug testing menu (2026-12-14)

- Added keyboard-accessible pause-menu cheats in debug mode: add $10,000, repair the
  current car, clear police, and set noon or midnight. Money and repairs are saved.
- Browser suite: 349 passed; fixture playtest verified the actions and keyboard
  navigation, and confirmed the menu is absent without debug.

## M34 — Dealer signs (2026-12-14)

- Replaced dealer flags with circular signs in the same pink as the map; matching roof
  badges use that colour too. Verified the sign visually in the offline fixture.

## M33 — Parking and bridge fixes (2026-12-14)

- Vehicle-capable private ways now support bridge-level detection without becoming
  accessible to AI routing; the reported private bridge no longer triggers recovery
  over its waterway in local OSM checks.
- Parking bays must fit completely within the lot, without crossing its boundary or
  enclosing a hole. At the reported lot, four out-of-bounds bays were removed.
  Human confirmation of the original visual report remains in M15b.

## M32 — World readability (2026-12-14)

- Fallen lamps draw below cars at their road level; standing furniture remains above.
- Added badges on nearby building roofs for police stations, workshops, dealers and
  homes, clipped to their roofs. Places without a nearby mapped building remain on the
  map; 18 of 20 sampled local station chunks had a matching roof.
- Fixed the crossed headlight paths, so the beams extend forward during turns at night.
- Browser suite: 345 passed. An offline night playtest checked driving, steering,
  lamps, a workshop badge and the beams without console errors; the embedded browser
  showed 13–15 FPS, not a representative performance measurement.

## M31 — Roads and traffic (2026-12-14)

- The reported short bridge is genuinely elevated in the OSM data; flat bridge ends
  stop its surface and parapets spilling onto the ground-level approaches.
- Clipped lane markings near junctions against connected roads, including overlapping
  approaches at the reported Gladstonos junction.
- Traffic brakes earlier and maintains corner speed through the exit, joining inner
  lane offsets when geometry permits. Very sharp bends may still need tuning.
- Police parking avoids narrow roads and intersecting roads without changing spawning.
- Browser suite: 342 passed. Fixture driving and traffic were checked; the reported
  bridge and junction were inspected using local OSM data without driving in Cyprus.

## M30 — Water, pedestrians and horn (2026-12-14)

- Added a rebindable horn with a synthesized sound and bounded pedestrian reactions.
- Inland water is no longer solid; submerged cars return to a clear road or their recent
  dry position. When neither is available, recovery warns and retries.
- Added inland water ripples and edges; pedestrians avoid water, use bridges at their
  level and replan blocked walks.
- Browser suite: 338 passed. Offline fixture playtest verified the horn reaction and
  recovery to both a road and a recent dry position; actual audio audibility was not checked.

## M29 — Discovery and workshop clarity (2026-12-14)

- Tuning shops show the next upgrade level and its effects before purchase. The map
  now documents Delete and Backspace and confirms marker removal.
- Fast travel supports actually visited places, including police stations, and owned
  homes. Remotely revealed places must first be visited; old saves have no recorded
  visits. Travel remains blocked in races and police chases and lands on a free
  ground-level road.
- Browser suite: 333 passed. Offline fixture playtest verified the tuning screen and
  fast travel between a dealer and a visited tuning shop.

## M28 — Race and driving feedback (2026-12-14)

- Shortened Limassol Seafront to 1,041 m on its existing roads; its straight-line
  distance is 1,033 m, and both endpoints snap within one meter of the road graph.
- Restarting restores and saves pre-race damage; rejoining, finishing or leaving keeps
  damage. Added saved Easy, Normal (default) and Hard difficulty; Hard retains the
  previous rival speed and damage balance.
- Browser suite: 330 passed. Offline fixture playtest verified difficulty selection,
  restart damage, driving and steering; the integrated browser showed around 24 FPS.

## M27 — Career and quality follow-up (2026-12-14)

- New Cyprus careers reveal one dealer per city; other dealers require discovery.
  Dealer generation reserves city coverage before applying the northern cap.
- Included the home-town prize factor in the first-win bonus. Added validation of
  career and tour saves, including legacy career migration and malformed nested data.
- Corrected pause and home-garage repair descriptions and start-menu accessibility.
- Worker failure now warns the player and queues main-thread parsing one chunk per
  task; the loader waits for initial parsing before reporting a missing road. Added
  failure, disposal and spatial-query selectivity regression tests.
- Established provisional early-career targets; human reward tuning and stable
  hardware-dependent timing benchmarks remain in M15b.
- Browser suite: 327 passed; the dealer-generation test passed, and an offline
  fixture race and start-menu keyboard navigation were checked.

## M26 — Look of the island (2026-12-14)

- Brightened the ground, pedestrian areas and roofs for a sunnier Cyprus palette.
- Improved the contrast of road markings at maximum night darkness without changing
  the night veil.
- Added vector previews to the home garage, new-car dealer and used-car listings.
  Paint, livery and wheel options are reflected in the previews.
- Added palette and preview tests. Automated suite: 317 passed; fixture playtest
  visually verified the garage and dealer previews and their cosmetic selections.

## M24 — Race feel (2026-12-14)

- Added yellow route chevrons, an off-course warning and a player marker on the
  countdown grid.
- Removed race entry fees entirely. Added a capped reward for escaping police and
  active-play rent for owned properties ($50 each per 10 minutes, capped at seven).
- Added the first-drive keyboard hint, including Enter at race flags, and map-list
  filters for police stations and places still to discover.
- Added arrest/recovery and closed-road civilian-traffic integration coverage.
  Automated suite: 313 passed; fixture race playtest showed the grid marker, route
  guidance and controls hint.

## M23 — Races across the island (2026-12-14)

- Added deterministic build-time planning and generation for a fixed 80-race Cyprus
  catalogue, with the category quotas shared between generated and hand-picked races.
  The latest full generation produced 69 new races plus the 11 fixed races; every
  category met its target, including 12 endurance events.
- Categories now constrain player entries and rival rosters; the race card and start
  prompt show eligible cars and makers. Race discovery is triggered within 60 m.
- Route generation and OSM classification consistently reject roads closed to motor
  vehicles; 4x4 routes may use legal tracks. Endurance generation enforces a 30 km
  minimum per race while preserving the 466.7 km Tour of Cyprus.
- Updated architecture and design documentation. Full automated suite: 313 passed.

## M22b — Map filter, headlight beams, flyovers (2026-12-13)

- Map screen filter (`gameplay/map-filter.js`): `F` cycles one kind of place at a time,
  a click on a legend entry shows or hides its kind, the list of places follows.
- Night: the lit windows on the buildings are gone; headlights light a cone ahead of
  the car (26 m, ±24°) instead of a round pool.
- Bridges: a car follows the way it drives on and the ways joined to it
  (`world/levels.js`), so it climbs onto a flyover right above a parallel road instead
  of passing under its deck.
- The car's GPS position (`geo/projection.js` `formatGeo`) is shown on the map screen
  and in the pause menu, outside debug mode too.

## M22 — Car makers and dealers (2026-12-13)

- The makers' catalogue in the game (`src/gameplay/makers.js`): 8 makers, 29 models,
  their six-colour palettes; `CAR_MODELS` is it. Old saves map to the makers' models
  (`LEGACY_MODELS`: Hatchback -> Aphra Strada ..., used saloon / coupé -> a pre-owned
  Corsa / Vela with their wear and price paid). Price changes: Pulce $1,600, Brisa
  $28,000, Vela $40,000.
- 15 new handling types in `VEHICLE_TUNING` (docs/CARS.md), `accelFade` for the
  electric cars, `offroad` for the Petra and the Skiron Evo (less grip lost on loose
  surfaces).
- Dealers by maker (`tools/region_makers.py`): Aphra 5, Elaia 6, Meridian 6, Talos 6,
  Halcyon 5, Karavi 5, Aetos 2 (the two marinas), 4 used lots, and Ostro's hidden
  dealer at the end of the Akamas track (never revealed by a home). The dealer flags fly
  the maker's first colour; the places are named "Aphra dealer", "Used cars".
- Dealer screen (`ui/dealer-controls.js`): models, a model page with stat bars against
  the current car (green gain, red loss), six colours, livery (+$300) and wheel style
  (+$200), "Need $x more" or "No room"; the bought car goes to the nearest home with a
  free place. Used lots: three cars a session (seeded), worn 0.90–0.97, 45–65 % of the
  price. Selling (60 %) only at dealers; the home garage keeps driving a parked car and
  a free repaint (palette and the special paints earned by exploring).
- The player's car drawn in its paint, with the livery bands and bright rims.
- Elaia cars whine (sine + triangle, pitch from the speed) instead of the engine.
- Rivals drive the makers' models in their maker's colours (tiers keep their types:
  race balance unchanged); traffic cars take the makers' looks of their type in the
  maker's palette (the same random draws as before).
- A new career also knows the Aphra dealer nearest its starter home (Limassol: Mesa
  Geitonia).

## M21 — Discovery and workshops (2026-12-13)

- `tools/region_garages.py` (run by `fetch_region.py`): `garages.json` (dealers one per
  brand per town, workshops, each thinned to one per 2 km, the north capped at 10 a
  kind, fuel stations as village workshops 5 km from any workshop, one tuning shop per
  city, an entry point on the nearest drivable road with its heading) and `towns.json`
  (the chunks now keep `place=city|town|village` nodes). Cyprus: 39 dealers, 121
  workshops (6 tuning), 510 towns, in 4.5 s.
- Places found by driving within 80 m (150 m fast on open roads), with a toast; the
  chunk fog stays. Real shop names and brands are never shown ("Car dealer",
  "Workshop", "Tuning shop").
- Landmarks drawn on the ground: dealer forecourt flags, workshop wrench pads (orange
  at tuning shops), "for sale" boards at homes, the green house at owned ones.
- Map screen as the discovery log: only found places, a faint "?" over a town with
  something left to find, a list (`L`) filtered by kind with counts, Enter sets the
  marker; dealers and workshops in the legend.
- Workshops (`ui/workshop-controls.js` on the new shop shell `ui/shop-screen.js`):
  repair at the top (10 % of the price × damage, at least $150, partial when short;
  broke with one car, half the damage free once a session), upgrades only at tuning
  shops. The home garage keeps switching and selling cars (and buying until M22).
- Roadside and home repairs removed (the pause menu's repair is gone); the tow (`G`,
  `ui/tow-controls.js`) goes to the nearest found workshop or home for $100 + $8/km,
  at most $400; after an arrest a toast offers it.
- Stored cars already stay in the home they were parked in; switching happens there.
- Rewards: first visit of a town $250 (a city $500); island explored at 10 / 25 / 50 /
  75 %: $1,000 / $2,500 / $5,000 / $10,000 and a special paint (saved in the career);
  buying a home reveals the map and places within 1.5 km (the starter home at the
  first drive: in Limassol 3 races, a workshop and the villa); a home is bought only
  once its board was found.

## M20 — Homes and last stop (2026-12-13)

- Start screen: one vertical keyboard list over the dimmed island map (Continue with
  the place and the car, "Start" on a first run; Homes, a sub-list; Options; New career
  with Yes / No in place, No focused). The tabs, race list, race card, legend, town
  buttons, address search and key hints are gone (`ui/menu.js`, `ui/menu-map.js`,
  `app/start-menu.js`); `ui/race-card.js`, `render/map-pins.js` and the menu-only
  helpers of race-board.js and world-map.js removed.
- Last stop (place, heading, car) saved every 10 s, on quit, on "Next race" and when
  the page closes; a session that ended racing or wanted continues at the nearest
  home, after an arrest at the police station. The start no longer writes `lat`/`lon`
  into the URL: a reload comes back to the start screen.
- Nominatim address search removed (`ui/nominatim.js` and its test); the name signs
  removed (`render/signs-render.js`, the `signs` scenery option).
- New career: the arrival card ("just arrived on Cyprus with $1,000 in your pocket and
  your first car"), the Limassol starter home now holds two cars, the starter car is
  worn (per-car `wear` 0.95: top speed and acceleration), $1,000 to start.
- Fast travel (map `T`) only to the player's homes (within 400 m of the marker or the
  crosshair), free, not racing or wanted.
- Beginner economy: tier-1 prizes $2,000 / $1,300 / $900 / $600 / $400, no tier-1
  entry fee, a full wreck slows the car 30 %. Test: five tier-1 races at mixed
  positions, the car half wrecked and repaired after each, leave more money than at
  the start (also with 5th, 5th, 4th, 5th, 4th).
- Police: in contact (12 m) a chasing car aims 2 m/s below the player's speed instead
  of 3 km/h above it, so it no longer pushes the player along forever. Fixture: the
  player stopped with two stars is arrested after 28 s, never pushed past 3.8 m/s.
- Gold medal times about the best rival's: factors 1.3 / 1.42 / 1.58 of the ideal
  time (was 1.1 / 1.2 / 1.35), divided by the tier's rival skill.
- `M` opens the map from the pause menu; the controls screen also lists the fixed keys
  (Enter, restart, leave, map, tow, zoom, pause); fixture runs keep their race records
  in memory (they wrote the real ones).

## M19g — Tech debt: garbage, long files, chunk packs (2026-12-13)

- Studio review written into the roadmap (M20–M26, director decisions).
- Garbage per frame: measured with the new `tools/heap_sample.py` (Chrome's sampling
  heap profiler, collected objects included: young garbage attributed to its line).
  Map keys of the spatial hash, the prop grid and the ground tiles are now small
  integers (no boxed doubles, no strings), the tile eviction is a loop (no spread or
  sort), building walls are insertion-sorted in place, lamp heads come from a pool, no
  `for...of` over fresh arrays in the frame. 12.1 → 11.6 MB/s sampled in the fixture;
  the rest is V8 boxing the doubles passed to canvas calls (tree lobes, ~4 MB/s) and
  `Math.hypot`: cheap nursery garbage that Firefox does not make at all.
- Long files split without rewrite (each source re-exports what moved, importers
  unchanged): `render/roads-render.js` and `render/ground-paths.js` out of ground.js,
  `render/map-pins.js` out of map-render.js, `ai/traffic-lanes.js`, `ai/police-config.js`,
  `world/prop-make.js`, `gameplay/race-session-config.js`, `world/street-geometry.js`,
  `osm/building-tags.js`; `main.js` 470 → 384 lines with `app/start-menu.js` (the start
  menu's content) and `app/debug-hooks.js` (`window.__game`); `tools/region_extract.py`
  634 → 412 with `region_features.py` (`wanted_*()`) and `region_geometry.py` (chunk grid,
  coastline clipping). No source file is over 412 lines.
- Chunk packs: `tools/region_pack.py`, run last by `fetch_region.py`, packs the chunks
  4 x 4 (`p/<py>/<px>.json`, `region.json` `pack: 4`); the static source fetches a pack
  once for its 16 chunks (6 kept parsed). The deploy publishes 2,509 files instead of
  37,604 (`--drop-chunks`); one fetch per 16 chunks. Packing Cyprus takes 9 s, the whole
  region build 1 min 57 s; the largest pack is 1.7 MB.

## M19f — More cars, buses and trucks (2026-12-12)

- Ten new dealer models, each with its physics type and drawing, sorted by price in
  the garage: city car ($1,800, below the hatchback), pickup ($6,500, takes 60 % of the
  damage), estate, hot hatch, SUV (70 % damage), rally car (looser handbrake, roof
  number and lamp pod), open roadster, muscle car (fast, loose), grand tourer and
  supercar ($125,000, 68 m/s, the fastest). Rivals keep their cars (race balance
  unchanged).
- Traffic and car parks also get city cars, pickups, SUVs and estates.
- Buses and trucks in the traffic, on main roads only (tertiary and up), at most 3 at
  once: town buses in green, coast buses in orange, white intercity coaches with a blue
  band, the painted village bus with luggage on the roof; box trucks, tankers, tippers
  full of gravel, flatbeds with pallets. Heavy (mass = footprint), slow, wide turns.
  Scenery option "Buses and trucks in the traffic", on by default.
- Car following keeps a 2.2 m clear gap whatever the vehicle lengths (the old 6.5 m
  center gap would have let a bus drive into the car in front).
- Roof details stay on the roof: solar water heaters are laid out with the roof
  (`roof-look.js` `heaterSpots`) and dropped where they would stick out of a concave
  footprint (L, U, courtyard blocks: they floated over streets in Famagusta old town);
  no ridge or dome on a roof that does not fill its box (`minBoxFill` 0.8).
- Firefox frame rate (slowdowns to 20 FPS reported in Famagusta): the brake lights glow
  with two drawn halos instead of a `shadowBlur` per braking car (a blur pass each, slow
  in Firefox), and the night veil is drawn at half resolution then scaled up (4 times
  fewer pixels filled, cut and blended every frame; it is soft anyway). Name signs are
  drawn once into a small canvas per name and zoom step, then copied: Firefox
  re-rasterised their text every frame (the user's bench: turning signs off alone
  lifted it to 50 FPS, p95 22 ms). Measured in
  Chromium: 3 ms of JS per frame in the old town, chunk loads cost under 10 ms of cache
  rebuilds, every layer is culled to the view. `tools/render-bench.html` measures it
  in the browser it runs in; a Firefox window in the background caps itself (an empty
  page fell from 49 to 31 FPS), so run it in front. It runs every lap in one go and
  ends with the whole table as text to copy.
- Building shadows on the ground removed: each was the footprint stamped twice along
  the light, which read as two shadows of two greys and, with gaps at the corners, made
  the buildings look afloat. The walls drawn in perspective already give the height.
- Street lamps are lit at night only: by day their glass is grey and the warm halo under
  the head is gone (it was drawn at every hour; the night layer already lit them only
  after dusk).
- `docs/CARS.md`: every car the player can drive, with its in-game picture
  (`docs/cars/*.png`) and its numbers (price, speeds, handling, damage, upgrades).
- Fixture check: heavy vehicles move as fast as the rest of the traffic, never stuck,
  no console error; simulation 0.34 ms per step, render 2.3 ms.

## M19e — Junctions and roundabouts (2026-12-12)

- 500 junctions checked on a contact sheet drawn by the ground renderer
  (`tools/junction-sheet.html`, dev only): 380 random junctions and 120 roundabouts.
  Plain junctions were clean; the roundabouts were not: polygonal rings with zigzag
  lane markings and kerb lines, a bare ground island, and wide entries poking into it.
- Roundabout rings resampled along their fitted circle at parse time
  (`osm/roundabouts.js`): mapped nodes kept, new vertices with synthetic node ids;
  driving, AI and markings follow the curve. Ovals and partial rings stay as mapped.
- A kerbed grass island in every round or oval ring, a white painted dome in mini
  roundabouts, drawn over the ring's inner edge.
- A way ending on a narrower road at a junction narrows down to it (taper) instead of
  sticking its square end out across that road; an entry no longer widens the ring.
- Line endings: the M19d files written with CRLF are back to LF.

## M19d — A livelier world, part 6: washing lines (2026-12-12)

- Washing lines on the flat roofs of homes: OSM maps none, so a placement rule puts 2-3
  lines between two posts on 40 % of the flat residential roofs, away from the solar
  heaters, with clothes and sheets and their shadow (never over a courtyard). Central
  Limassol: 523 of 2,014 buildings loaded. Option `washing`.
- Trains and trams dropped: 2 `railway=rail` ways and 6 abandoned ones in Cyprus (the
  Cyprus Government Railway closed in 1951).
- Frame time with every scenery option, at night (22:00), central Limassol, in the
  in-app browser: 1.8 ms of CPU per frame at the default zoom, 2.9 ms (95th percentile
  3.6 ms) zoomed out to 0.5. Real hardware (GPU, Firefox, Safari) stays in M15b.

## M19c — A livelier world, part 5: poles, beaches, ramps, flags (2026-12-12)

- Power poles break away like the lamps: the pole lies along its fall and the cables of
  both spans hang down to its top on the ground (pylons stay); a car keeps ~60 % of its
  speed. Seen in Limassol (493 poles around the north ring road).
- Fishing boats pulled up on the beaches along the coast, bow inland; cars push them.
- Kerb ramps with red tactile paving on both pavements at zebra crossings.
- Flags: 87 `man_made=flagpole` in Cyprus now extracted (region rebuilt); Cyprus,
  Greek, Turkish, northern, EU flags from their tags, waving in the breeze.
  Option `flags`; the boats option now reads "Boats".
- Counted in the extract and left out: 2 rail ways (6 abandoned), no washing lines;
  884 lowered kerbs (the ramps are drawn at the crossings instead).

## M19b — A livelier world, part 4: day and night, markets, kerb parking (2026-12-12)

- A game clock (10:00 at start, `?hour=` to choose): a day lasts 24 real minutes while
  driving; dusk from 18:30, night, dawn until 06:15. At night a blue-black veil covers
  the world, with pools of light under the street lamps, headlight beams ahead of every
  car, red tail lights, the police's flashing lights and lit windows on the walls that
  face the camera (seeded: the same ones every night; none on shared walls). Night
  costs ~1 ms of render in the fixture (2.8 ms in all), central Limassol 3.8 ms.
- Market stalls on the OSM marketplaces (areas now extracted: region rebuilt): rows
  of striped awnings over crates of produce; any car knocks them over. Paphos
  municipal market: 60 stalls.
- Cars parked along the kerbs mapped with `parking:*` / `parking:lane:*`: over the
  kerb, the lanes clear, none at junctions or on bridges (central Limassol: 31).
- Scenery options: day and night, market stalls (kerb parking follows parked cars).
- Left for M19c: kerb ramps, boats along the open coast, breakaway power poles, items
  not in the data, the frame-time check on real hardware.

## M19 — A livelier world, part 3: harbours, energy, signs, police (2026-12-12)

- Extract: substations, power generators and plants, piers and breakwaters, marina
  relations (with their coastline edges, so Limassol and Larnaca marinas close). Region
  rebuilt: 336.9 MB of chunks (unchanged format).
- Boats moored stern-to along the marina piers, on the water only, rocking on the swell
  (Limassol Marina: 28); piers and breakwaters drawn as decks.
- Substations as fenced gravel yards with transformers (the small ones mapped as
  buildings stay buildings); solar farms as rows of whole panels facing south (a panel
  cut by the farm's edge is left out, not clipped).
- Name signs on the roofs of named shops, hotels, churches and police stations.
- Café terraces: tables, chairs and umbrellas are props now, sent flying by any car
  (the umbrella goes with its table, folded once knocked over); in the fixture a car
  at 50 km/h threw 4 tables and 16 chairs up to 11 m.
- Two police cars parked in front of each police station (building, grounds or point);
  the tow never lands on a parked car.
- After a release in free driving: G = tow to your nearest garage ($150 + $10/km, at
  most $500, offered 10 s, only when affordable). The police roof colour was already in
  M17.
- Three new scenery options: substations and solar farms, boats, name signs (on by
  default). 279 tests.
- Checked: in Cyprus (save backed up and restored, identical) Limassol Marina boats and
  signs, Kolossi substation, a solar farm by Ypsonas, police cars at Limassol central
  police; in the fixture a forced bust then G (−$155, car at the Marais garage, offer
  toast gone). No console errors.
- Left for M19b: day / night, kerb parking, market stalls, more boats, breakaway poles.

## M18 — Busted: taken to the police station (2026-12-12)

- `tools/region_stations.py` → `stations.json`: 117 `amenity=police` features → 90
  stations (merged within 150 m, UN posts dropped), 5.1 KB, 3.3 s; run by
  `fetch_region.py`.
- Arrest sequence (`gameplay/arrest.js`, pure; `ui/arrest-controls.js`): BUSTED banner
  with the keys locked (the car brakes), fade to black, "Arrested — taken to
  <station>" while the car is towed, fade in, then 10 s with no heat and no bust.
  Fine, lost race and cleared stars as before; same car, no damage change.
- Tow: the 3 nearest stations within 30 km, then the nearest owned garage, else the
  car stays (also after 8 s). It reuses the map travel (`loader.travel`), now with
  `groundOnly` spawns (no bridge), a facing hint and cancellation.
- Race results card: "Race lost · released at <station>"; toast "Released from
  <station> · fine $X paid"; Continue starts there. Police stations on the map screen
  (legend "Police station") and the minimap.
- Checked in the fixture (a forced bust, free driving and in a race): car moved ~370 m
  to the fixture's station, results card and toast right, no console errors. 274 tests.
- Deferred to M19: the paid tow to a garage (G), police cars parked at stations, police
  roofs.

## UI pass (2026-12-12)

The player found the interface too busy in places and unhelpful in others; reviewed
screen by screen (UI designer agent), then:
- Money off the HUD: shown where it can be spent ("you have $X" on property and
  race-fee prompts, red when short; garage; repair; "you now have $X" on the results
  card; start menu), "+$X" / "−$X" toasts when it changes.
- Toasts under the minimap (`ui/toasts.js`) for small notices ("Traffic off",
  "Arrived", "Tour saved"); the centre banner kept for the race and busted.
- Racing: no street name, no waypoint arrow, no "Street race" label (closed roads keep
  a small tag). Damage bar only from 5 %. "Loading map" only after 2 s.
- Map: fog over the places never seen (explored map chunks saved in the career),
  T travels to an explored place (Enter confirms; not racing, not wanted) without
  reloading the game; legend lists only what is on the map; no "0 m" marker line.
- Pause menu regrouped: Resume, race actions, Repair, Map, Settings (sound, camera,
  Scenery, Controls, credits), Quit; New career only in the start menu. Arrow keys
  move between lines, ← → change a setting, Esc goes back one level, key hints.
- Start menu: Options (the same settings), your garages listed before the towns, no
  emoji.

## M17 — A livelier world, part 2: buildings and power lines (2026-12-12)

- Buildings described by their OSM tags (264,520 in Cyprus, `building=*` type on 21 %):
  roof colour by type (red tiles on pitched roofs and a third of the houses, glass
  greenhouses, metal warehouses and carports, blue-grey police stations, `roof:colour`
  when tagged), ridges and hips on pitched roofs, domes on churches and mosques, solar
  water heaters on flat residential roofs; `building:colour` for the walls; a height per
  type when no height or levels are mapped (a house 6 m, apartments 12 m, a shed 3 m).
- Power lines: 210 high-voltage lines and 254 minor lines now in the map data
  (`tools/region_extract.py` keeps `power=line|minor_line` ways and `tower|pole` nodes;
  same chunk format, region rebuilt: 404 → 408 MB). Pylons and poles lean with height,
  cables sag between them above the roofs, shadows baked in the ground; the supports
  are solid.
- `amenity=police` areas kept by the extract too (for M18).
- Pause menu > Scenery: each part of the world's life on or off, all on by default,
  saved (street detail, parked cars, café terraces, trees in the wind, pigeons, surf,
  roof detail, power lines), in place of M16's single "full / light" setting (a saved
  "light" turns off the same four parts). Parked cars and pylons turned off are not
  obstacles either.
- Power lines: one cross-arm per pylon shared by every way through it (OSM splits lines
  at some pylons, sometimes drawn backwards); tested on the drawn cables: every cable
  starts and ends on an arm.
- Trains and trams: not in the data (no tram, 2 `railway=rail` ways): dropped.
- Measured in the in-app browser (throttled): render 2.2 ms a frame in central Limassol
  after the map settled, with the full scenery. Left for M19: market stalls, washing
  lines, flags, boats, kerb parking, day / night, substations, solar farms, building
  signs.

## M16 — A livelier world (2026-12-12)

- Ground detail baked into the ground tiles (no cost per frame): manholes, repaired
  patches and cracks on the streets (seeded by the road), grass and sand textures
  (vector patterns), white lines of the car park bays.
- Car parks: surface car parks filled with rows of parked cars (55 % of the bays),
  props a car can shove (1,150 kg); ~800 in central Limassol.
- Café terraces: tables, chairs and umbrellas on the pavement in front of cafés,
  restaurants and bars (`outdoor_seating`, untagged ones 60 %); ~400 tables in central
  Limassol.
- Trees: palms (`leaf_type=palm`, Arecaceae: ~145 tagged in Cyprus) and conifers
  (`needleleaved`, pines, cypresses) get their own crowns; all crowns sway in the wind.
  Fixed on the way: a quarter of the trees were never filled green (a signed hash gave
  a negative colour index), and half the bins had no model (same cause).
- Pigeons peck near benches and squares and take off when a car comes by, then land
  again (`world/birds.js`).
- Surf along the coast: a swelling wash and drifting foam lines on the sea side.
- Pause menu: "Scenery full / light" (light drops the surf, birds, terraces and the
  wind in the trees).
- Measured in the in-app browser (throttled, not representative of real hardware):
  render 3.0–3.5 ms a frame in central Limassol with everything on (2.1–2.4 ms in the
  Paris fixture; no before/after at the same spot). Left for M17: market stalls, washing lines, flags, boats, kerb parking,
  day / night.
- Terrain elevation (studied as M16 first) dropped: no heights in the Geofabrik data
  (`docs/ELEVATION_STUDY.md`).

## M15 — Release (2026-12-12)

- Street lamps break away (game-design review): below 5 m/s the car bounces off, above
  the lamp falls and lies as debris without collision; the car keeps ~63 % of its speed
  (measured 24.2 → 15.2 m/s in Paris; before, it bounced back at −3.4 m/s), its impact
  capped at 10 m/s (~5 % damage, was ~20 %). Rivals and police knock lamps down by the
  same rules (they drove through before); the traffic still drives through. The player
  gets a little heat per lamp (0.15, doubled when seen). Lamps are outlined, drawn wider
  than their hitbox and at least 3 device px, with a warm halo and a longer shadow; a
  fallen lamp is a lying pole. Kinds moved to `world/prop-kinds.js`.
- Waste bins: knocked 24 m by a car at 90 km/h instead of 214 m (12 m at 54 km/h,
  37 m at 126 km/h): restitution 0.5 → 0.1, a lower hop, drag in the air, tumbling.
- Pause: the other cars no longer shake. The render kept interpolating between the last
  two simulation steps (~0.2 m apart) with the running loop's alpha; paused, it draws
  the last state.
- A map chunk that fails mid-drive is retried after 5 s, then backing off to 60 s (was
  30 s), race corridors included wherever the player is; the HUD says "Map area
  unavailable (n), retrying…".
- Deploy: the previous release folder is published again with the new one (an
  `actions/cache` entry per run), so a page left open across a deploy keeps finding its
  lazy files.
- README: screenshots (menu, race start in Limassol), how to play, the keys.
- Memory review of the long-lived caches (ground tiles bounded at 48+, palettes by
  colour, props forgotten with their chunk): nothing grows with the distance driven.
- Left for M15b (needs human playtests and real hardware): rival and medal tuning,
  frame rate on real machines and other browsers, offline play.

## Fixes after M14 (2026-12-11)

- Shortcuts between gates: the route follows one-way streets, the player may drive any
  street either way; at Europis, turning round at the start reached gate 1 in 134 m
  instead of 443 m. `race-shortcuts.js` checks every gap on the road graph without
  one-way and halves it with an extra gate while a road path saves 30 % and 80 m
  (Europis: a gate at 222 m; Limassol circuit and seafront unchanged). ~2 ms per race.
- The start menu shows only the races open to the player (list and map pins); one line
  under the list says how many races of the next tier wait and what opens them.
- Yellow kerb lines where a dual carriageway becomes one road (two one-way ways and a
  two-way one in line): no longer cut as at a crossing, the inner lines of the two
  carriageways no longer cross over the merged road (`world/kerb-clip.js`).

## M14b — Menu readability and reasons to return (2026-12-11)

From the UI designer review after M13.
- Island map: one pill per town (its name and a dot per race, in list order) instead
  of the town label; locked races are hollow grey rings; a legend of the pin colors and
  rings; pins and pills highlight under the mouse.
- The focused race zooms the map (0.25 s) onto its town and route, at least 2.5 km
  across; the town's races become pins (radius following the zoom) laid out in list
  order. Z switches to the island view and back.
- Race list grouped by town (the island tour first), open races first; the locked races
  of a town and tier fold into one line ("2 tier-2 races locked · Podium 3 tier-1 races
  to unlock (0/3)") that the keyboard reaches: its card shows the condition, Enter
  pulses it.
- Start button neutral grey with a padlock when locked, sticky at the bottom of the card;
  Continue is a secondary (outlined) button; the key hint follows the tab; panels and
  text sized with `clamp()`; below 1200 px the card sits bottom right and the rivals
  fold away; prizes in three columns; "Your town +25 % prizes" row; tab ARIA roles.
- Results card: the position as the headline (gold, silver, bronze colors), time,
  prize, medal, career progress ("A podium here counts toward tier 2 (1/3)",
  "Tier 2 unlocked!"); Enter = Next race (back to the menu, the next open race not won
  focused), R = race again, Backspace = free drive. Countdown digits in a dark disc;
  the race panel and the results show the short race title.
- Medals (`gameplay/medals.js`): gold, silver, bronze target times = the ideal time of
  the tier's car on the real route × 1.1 / 1.2 / 1.35, set the first time the race is
  run; a better medal pays once ($2,000 / $1,000 / $500 per level × tier factor);
  medal badges on pins and list rows, medal count in the menu's career line.
- Measured on the closed Marais fixture (1.8 km): targets 95.5 / 104.2 / 117.2 s; the
  rivals without rubber band 130.5 s (hatchback) and 166 s (vans): gold needs a near
  perfect run, bronze a clean one.

## M14 — Balance and difficulty (2026-12-11)

From the game designer review after M13.
- Car ladder: saloon physics faster (top speed 48 m/s, acceleration 9.8, grip 10.5);
  van $2,500 taking half the damage (`damageFactor`), used saloon $5,000 (wear 0.97),
  saloon $15,000, used coupé $22,000; each step faster and dearer than the one before
  (tested).
- Upgrades cheaper: 10 / 20 / 35 % of the car's price per level, floors $400 / $900 /
  $1,800 (a first level costs about a tier-1 podium).
- Progression: tier 2 opens after podiums on 3 tier-1 races, tier 3 after 4 tier-2
  races; 4 rivals from tier 2; a 5th prize; tier-1 4th place $350; first-win bonus
  ×1.5 instead of ×2.
- AI: corner speed follows the car's grip (√(grip / 10): vans 0.89, coupés 1.10),
  rubber band slowdown per tier (12 / 7 / 3 %), the grid ordered by skill × top speed.
  Debug race log (`gameplay/race-log.js`): every racer's time and gap at each gate in
  the console when the player finishes with `?debug=1`, `__game.raceLog()`.
- Gentler first races: the generated tier-1 circuits of Limassol and Nicosia on closed
  roads (3 of 8 tier-1 races), the featured first race is a closed-road one, a tier-1
  street race starts with half a star (no star), a restart out of sight of the police
  clears the heat; wall damage 0.8 % per m/s above 4 m/s (was 1.2 %).
- Properties: +25 % prize money in a town where the player owns one; garages repriced
  so the cheap ones are in towns with tier-1 races (Larnaca $8k, Paphos $10k, Famagusta
  $15k, Nicosia $18k, Kyrenia $20k).
- Found while measuring: with the player still on the grid, rivals take about twice
  their own pace (the rubber band slows them); it was the same before this milestone.

## M13 — Career ladder and content (2026-12-11)

- First win of a race pays double, once (the bonus shows on the race card, at the start
  marker and on the results); then the normal prize.
- A podium pays at least the repair of 40 % damage on the car of its tier: tier-3 3rd
  place $3,050 instead of $3,000 (tiers 1 and 2 already paid more).
- Used cars at the dealer: used saloon $2,800 (sedan, top speed and acceleration ×0.95:
  still faster than the starter hatchback) and used sports coupé $13,000 (×0.9). The
  starter car is named in `CARS_CONFIG` (it was "the cheapest model").
- Properties have a role: races in the town of an owned property cost half the entry
  fee (the starter lock-up halves Limassol's fees); the card says so; owned garages show
  on the start menu's map.
- Town races generated at build time (`tools/region_races.py`, `tools/town_races.json`):
  12 more races, 4 per big town and 3 in Famagusta and Kyrenia (23 on Cyprus with the
  tour). Checked by routing each one with the game's own code on the real chunks: all
  12 route, lengths within 10 m of the generator's (a first version with waypoints every
  220 m let the game take a 340 m shortcut, and a circuit started on a bend made a
  U-turn at the line: waypoints every 160 m, one 100 m before the line, starts on
  straight road). Names from the street driven longest (Latin names only).
- Deferred to M14: rival difficulty against human laps, traffic lights, the balance
  pass (they need playtests by a human).

## M12 — Start menu on the map (2026-12-11)

- The start menu is the island map (land, coast, main roads, towns, drawn like the map
  screen) with the menu panel on the left and the race card on the right; the region is
  fitted between them. Each race is a pin: tier color (blue, orange, red; tours purple),
  gold ring won, silver ring podium, white dot never driven, grey padlock locked; the
  races of one town are laid side by side; the focused race has a yellow ring and its
  route drawn.
- Keyboard: Up / Down between the open races (locked ones are dimmed and skipped;
  pointing at one shows what unlocks it, e.g. "Podium 2 tier-1 races to unlock (1/2)"),
  Enter starts the race directly (the game starts on its marker and enters it),
  Left / Right switch tabs, C continues. One yellow focus ring; styled buttons.
- Race card: tier and state, kind, approximate length (waypoints × 1.3, laps; none for
  tours), entry fee, prizes 1st–3rd, best time and position,
  rivals, what a podium counts toward, a vector route preview (the waypoints; a tour's
  pre-computed route), the Start button (or why
  it cannot start: locked, fee).
- "Continue" starts where the player last drove (saved in the career every 150 m), else
  at the garage bought last; a new career gets a "Start here" race: the tier-1 race
  nearest the starter garage (Limassol seafront), focused first.
- Free roam tab: towns, owned garages, address search.
- Named rivals (`ai/rival-roster.js`): 16 drivers in three tiers, each with a car model
  and a style (calm, steady, aggressive); a race always gets the same drivers of its
  tier, who drive their own cars (tier 1: hatchbacks and vans; tier 3: coupés and
  saloons). Names in the standings and on the card.
- Fix found with the named rivals: a rival pushed wide past a corner gate never drove
  back and stayed "racing" forever; a gate is now credited 25 m past it along the route.

## M11 — Race HUD and UI system (2026-12-11)

From the UI designer and game designer reviews.
- Design tokens in `styles.css` (`:root` colours, radii, shadows, one system-ui font;
  numbers in `tabular-nums` instead of monospace).
- HUD layout: one CSS grid with fixed corner roles, sized in em of a `clamp()` on vmin,
  minimap at 22% of the short side (110–230 px). Measured: no overlap between any two HUD
  blocks in the 682x1248 pane nor at 2560x1080 (HUD font 13 px and 16.7 px).
- Race panel: position as the hero ("2nd /4"), time, split gaps to the cars ahead and
  behind (at the latest checkpoint both passed), a progress bar with checkpoint ticks,
  rivals as dots and the player, lap and best time, the delta to the record.
- Next-turn cue: `gameplay/route-turns.js` finds the turns (heading change over ±12 m
  above 30°, close corners merged, angle summed: two corners 10 m apart are a hairpin);
  the cue shows a bent SVG arrow, the distance and "Sharp" / "Hairpin" from 250 m, ringed
  under 60 m. Fixture Marais sprint: 4 turns found on 1.37 km.
- Car cluster: big speed and a damage bar (green, orange, red); the money line is gone
  while racing; no speed-limit sign in closed-road races.
- Wanted: lit stars only (all five, larger, while seen), a heat bar to the next star,
  "Escape n s" while searching.
- Overlays: pause, garage and results dim the scene and hide the prompts; the results
  card has [Race again] [Free drive] buttons (they never take the focus, so Enter is not
  pressed twice); the pause menu offers Restart race / Leave race while racing (a tour:
  back to the last checkpoint / leave, saved); the R / B / Backspace keys show only
  during the countdown and the first 6 s.
- Map screen: opens with 3 km across the short side, darker roads, a title and a legend,
  the race route in yellow.

## Career rescue and balance (2026-12-11)

From the game-design review: a street race could end in a soft lock (heat 1 → 5.99
during the race, busted 2.5 s after the line, a $2,000 fine against a $1,800 win, 100%
damage, a repair of at least $900 that needs an $8,000 garage).
- Wanted: in a street race, racing heat only (0.05/s, no longer stacked with speeding at
  0.15/s); speeding and racing alone stop at 3 stars, crashes and hit pedestrians still
  go higher. The police cannot bust the player in the 5 s after a street race finish.
- Fines: at most half the race's first prize when busted in a race, never more than the
  money (no debt). Repairs: 20% of the model price per 100% damage, no $900 floor (a
  wrecked hatchback: $800); partial when the money is short; a roadside mechanic in the
  pause menu (free driving) at ×1.5.
- A free one-car "Starter lock-up" in Limassol, 160 m from the Seafront sprint start,
  given to new careers and added on load to saved ones.
- B (rebindable): back on the road. In a race onto the route between the last and the
  next checkpoint, 3 s penalty; driving freely onto the nearest road. A race ends as
  did-not-finish 45 s after every rival finished (no prize, "DNF" in the standings).
- The OSM attribution stays above the map screen (`z-index: 20`).
- The "4th/4" position at a race start is right: the player starts at the back of the grid.

## Large screens: frame rate (2026-12-11)

- Reported: 13–20 FPS on a wide screen. Measured on a 3440x1440 view at 1.5x (5160x2160
  device px): 1.3 ms of JS per frame but ~26 ms in total: the GPU fill of the pixels.
- Dynamic render resolution (`core/render-scale.js`): the pixel ratio drops by steps
  (down to 0.6x) when frames come late against the display's refresh, rises back with
  room. Opaque canvas context; no full-screen background fill under complete tiles.
- Ground tiles: no vector fallback (a missing tile borrows a cached tile of the next
  scale), stale tiles kept on screen after a chunk loads, a ring of tiles prefetched,
  LOD hysteresis, 6 renders per frame. Cold start at 5160x2160: 74 ms per frame before,
  11 ms after; driving: ~1.5 ms both.

## Street furniture and road markings (2026-12-11)

- New extracted nodes: `highway=street_lamp|stop|give_way|traffic_signals|crossing`
  (`wanted_node` in region_extract.py, same chunk format); roads keep `lit`.
- `world/street-layout.js` lays out from the road node index: stop signs, traffic
  light poles (one per approach at a junction), zebra beacons, lamps (mapped, and
  every 32 m on lit roads); markings: zebras, stop / give-way / signal lines, "STOP",
  give-way triangles, yellow kerb lines (double on primary and secondary), white
  motorway edges. Central Limassol (1,191 roads): 18 signal nodes give 39 poles, 97
  crossings give 73 zebras and 82 beacons, 17 stop signs, 373 lamps, 1,006 kerb lines;
  computed in 4 ms.
- The furniture is fixed props: a lamp hit at 25 m/s sends the car back at 3.4 m/s
  (impact 28.5 m/s, damage), the lamp does not move. Props are now looked up in 8 m
  cells: 0.14 ms per step with 456 props in the fixture.
- Traffic lights cycle for the look (AI cars do not stop at them).

## Street props and road surfaces (2026-12-11)

- Public benches (1,930 in Cyprus), waste baskets (1,078) and bollards (402) are props
  cars knock over (`world/props.js`). Measured from 20 m/s (18.9 m/s without obstacle
  after the test run): bin 18.5, bench 14.7; a bollard sends the car back at 10 and
  15 m/s (impact 11 and 17 m/s), breaks off at 25 m/s leaving 11.9 m/s. Thrown props
  fly, spin, slide, throw the next ones, push cars, knock down pedestrians (benches and
  bollards, counted for the driver who threw them). Kept while their chunk is loaded.
- Models: benches (wooden slats, metal mesh, stone block, backrest / armrests from the
  tags or varied), bins (round, square, on a post; lying once hit), bollards (metal post
  with a cap, striped, concrete block; lying once broken); OSM colour, else material.
- Bollards are extracted now (`barrier=bollard` nodes, `wanted_node` in
  region_extract.py; same chunk format).
- Grip from the surface (`world/surface.js`): OSM surface of roads and areas,
  sidewalks next to roads, grass, sand, bare ground; 1 s of full throttle reaches
  6.7 m/s on asphalt, 4.5 on grass. Look-up 0.011 ms every 0.1 s. Player only.

## M10: key rebinding, URL races, map loading errors (2026-12-10)

- Pause menu > Controls: accelerate, brake, steer, handbrake, mute and traffic can be
  rebound (press the button, then the key; Esc cancels). A key taken from another
  action moves; an action left without a key gets the old one (swap). Enter, R,
  Backspace, M, Esc and P stay fixed: the game's texts name them. Labels follow the
  keyboard layout when the browser exposes it (`navigator.keyboard.getLayoutMap`).
  Saved in the settings as the differences from the defaults; fixtures do not save.
- `?race=<id>` follows the marker's rules: a locked race or one the player cannot pay
  is refused with the reason, and no fee is charged. A locked marker's prompt shows the
  lock and no longer offers Enter.
- Map data missing or failing (not built, server down, offline): "Cannot load the map
  (reason). Press Enter to try again." instead of a stuck loading screen, from the menu
  and from a game start.
- Not done, moved to M11: rival and balance tuning (needs human laps), offline play,
  performance / compatibility pass, README screenshots, deploy with an open page.
- The map screen, the road line, the wanted plate and the trees over cars (below) are
  part of this commit.

## Map screen and waypoint (2026-12-10)

- `M` or a click on the minimap opens a light map of the island (game paused): the
  coastline (the coastal chunks' sea rings over region.json's land chunks), main roads
  by class, towns, races and tours (grey when locked), garages (blue for sale, green
  yours, dealer inside). Arrows / + − / Enter / Delete / C / M or Esc, or the mouse
  (click, wheel, drag).
- A marker set on the map (snapped to a point of interest near it) shows in the game as
  a magenta arrow on a ring around the car, pointing as the crow flies, with the
  distance; a diamond on the minimap rim; "Arrived" within 25 m.
- `tools/region_overview.py` (run by `fetch_region.py`) writes `overview.json`: 15,573
  main roads simplified from 123,410 to 37,730 points, 4,034 sea rings, 674 KB, ~6 s.
- The race arrow moved below the wanted plate (both were at the top center).

## HUD: road line and wanted stars; trees over cars (2026-12-10)

- Tree crowns are drawn above the cars (`render/trees.js`), their shadows stay in the
  ground tiles: cars pass under trees instead of over them. Frame render 1.0 → 1.2 ms in
  the tree-lined Marais fixture.

- A small line above the speedometer: a speed-limit sign (OSM `maxspeed`, parsed in
  `classify.js`; untagged roads show their class's usual Cyprus limit, dimmed; red when
  more than 10 km/h over), the street name, and a red "Wrong way" tag after 0.6 s against
  a one-way street (`gameplay/road-info.js`, `ui/road-hud.js`). No chunk format change:
  the chunks already carry every tag. 109 of 130 drivable ways of the Paris fixture are
  tagged.
- Wanted stars moved to the top center, 40 px on a dark plate with a "Wanted" /
  "Searching" caption; the plate's border flashes red and blue while the police see the
  player, the stars blink while they search, a new star pops.

## M9 — Polish (2026-12-10)

- Career follow-ups: owned and for-sale garages on the minimap (houses; owned ones also
  point from the rim); a look per dealer model (`CAR_MODELS.look`: hatchback with a roof
  stripe, panel van with a roof rack and side stripes, saloon with chrome strips and a
  boot spoiler, coupé with racing stripes and a wing), so the player's saloon and van no
  longer look like AI traffic; damage drawn on the player's car (scuffs from 12 %, a
  cracked windscreen from 40 %, a crumpled nose and a dead headlight from 70 %); "New
  career" in the start menu and the pause menu (asks twice). The start menu shows a
  career line (money, cars, car driven, garages).
- `main.js` split (498 → 277 lines): `app/loader.js` (map source, starting a game at a
  place, streaming, replacing the player's car, back to the menu) and `app/frame.js`
  (simulation step and render).
- Rival difficulty per race tier (`RIVAL_CONFIG.tierSkill` ×0.95 / ×1 / ×1.03,
  `tierBoost` 8 / 10 / 13 % rubber band): tier-3 rivals 0.999 / 0.948 / 0.896.
- Pause menu (`Esc` or `P`, `ui/pause-menu.js`): resume, volume − / + and mute, back to
  the start menu, new career, credits (OSM, Geofabrik, Nominatim). Settings saved in
  localStorage (`ui/settings.js`, `microcity.settings.v1`; fixtures use throw-away ones);
  `N` mute is saved too. The game and its sound are paused while the menu is open.
- Not done, moved to M10: rival numbers tuned against human laps, key rebinding,
  balance pass, offline play, performance/compatibility pass, README screenshots,
  deploy-while-open fix.
- Tests: 178 (settings, rival tiers, career looks and damage drawing).

## Vector art style (2026-12-10)

- The game is drawn in vector, not pixel art: the pixel-art atlas (`assets/sprites/`,
  `tools/make_sprites.py`, `render/atlas.js`) is removed. Cars are vector drawings with
  a silhouette per type (`render/sprites.js`), colored by name (rivals and traffic);
  trees are vector crowns (`render/ground.js`). Render cost unchanged (~0.7 ms a frame on
  the Paris fixture).

## M8 — Career & economy (2026-12-10)

- Money: start with $2,500. Prizes by position ($1,800 / 1,100 / 600 / 250 in tier 1,
  ×2.4 in tier 2, ×5 in tier 3, tours ×6 again: $54,000 for winning the Tour of Cyprus),
  entry fees ($0 / 400 / 1,500 by tier, paid at each start or restart), police fines
  ($400 per star, shown on the BUSTED results). Money on the HUD under the wanted stars.
- Tiers: 4 tier-1 races (the town sprints and the Larnaca coast), 4 tier-2, 3 tier-3
  (Famagusta, Kyrenia, the tour). A tier opens after podiums on 2 races of the tier
  below; locked races say so at their marker and in the start menu.
- Cars (`gameplay/cars.js`): hatchback (starter, $4,000), panel van ($5,000), saloon
  ($14,000), sports coupé ($38,000), on the existing vehicle types. Five upgrades with 3
  levels each change the physics (e.g. engine level 1 on the saloon: 166 → 172 km/h).
  Rivals drive the player's vehicle type.
- Damage from impacts above 4 m/s (wall at 36 / 72 / 101 km/h: 6 / 18 / 27 %) slows the
  car (up to −25 % top speed and acceleration); repaired at a garage.
- Properties (`gameplay/properties.js`): one garage per town ($8,000 Famagusta to
  $34,000 Limassol, 2 to 5 cars). Stop on the marker: Enter buys it, then opens the
  garage screen (`ui/garage.js`): repair and upgrade the driven car, drive or sell the
  cars parked there, buy new cars into it. Owned garages are start places in the menu.
- Career saved in localStorage (`microcity.career.v1`); fixtures play a throw-away one.
- Checked on the Paris fixture: race won ($1,800 paid), busted in a race ($800 fine for 2
  stars on the results), garage bought, repair, saloon bought and driven, engine
  upgraded; on Cyprus: tiers locked in the menu and at the markers. No console error.

## M7 — Pedestrians & police (2026-12-10)

- Race list in the start menu (follow-up): one button per race of the region (title from
  `race-catalog.js` `raceTitle`, mode and type from `raceKind`, best time). Picking one
  starts the game at the race's first waypoint, which puts the car on its start marker
  (0–0.5 m away on all 11 Cyprus races): Enter launches the race.
- Tour of Cyprus (follow-up): an 11th race, a 466.7 km loop of the island on main roads
  (clockwise from Limassol, through Paphos, Polis, Morphou, Kyrenia, Famagusta, Larnaca;
  Karpas skipped), pre-computed at deploy time by `tools/region_tours.py`
  (`tours/cyprus-tour.json`, 0 m driven both ways) and streamed during the race. Progress
  is saved at every checkpoint and when leaving (`gameplay/tour-save.js`), resumed from
  the start marker after a reload or from another town; R puts the car back at the last
  checkpoint. Checked by sweeping the whole route in game: map loads ahead of the car, no
  wall on the race line except a 3.5 m-wide pinch between two buildings in Morphou old
  town (a car fits). Out-and-back waypoints of nicosia-walls, nicosia-centre and
  paphos-tombs fixed (0 m retraced on all 10 town races). Police fix found by the sweep:
  a one-node chase path or two equal path points made a police car's position NaN, which
  spread to every car it touched.
- Overlapping ways (follow-up): cars and pedestrians get a `level` (`world/levels.js`),
  so a car on an overpass no longer hits, brakes for, yields to or knocks down what
  passes below, and is drawn above the deck while cars below are hidden by it. Checked
  at Linopetra Junction (Limassol, roundabout bridges over the A1): level changes
  exactly at the deck ends, motorway traffic passes under a car stopped on the bridge
  at full speed with no contact.

- Pedestrians (`ai/pedestrians.js`, drawn procedurally by `render/pedestrians-render.js`):
  up to 36 around the player, walking footways and the sidewalks of streets tagged with
  one (`roadgraph.js` `walkable`), sidewalks stop at block corners so junctions become
  street crossings (wait for a gap in the traffic), flee from fast cars heading at them,
  knocked down (slide, lie 4 s) by cars faster than 1.5 m/s. Crossing pedestrians are
  obstacles for the AI drivers.
- Wanted level (`gameplay/wanted.js`, stars in `ui/wanted-hud.js`): heat whose integer
  part is the stars. Offences: hitting a pedestrian, ramming the police, hard crashes
  into civilians (only when the player drives into the other car), speeding or racing
  in sight of the police, starting a street race (1 star). Offences are reported (the
  police learn the position). Escape: out of sight 6 s + 4 s per star, 4× slower within
  80 m of the last sighting. Stars blink while the police search.
- Police (`ai/police.js`): 2 patrols at 0 stars, 3–7 cars by star level, spawned 150–320 m
  away. Sight = 90 m + no wall in between (`collision.js` `segmentBlocked`), every 0.2 s.
  Chase on A* paths (one-way streets ignored) to the player or the last known position,
  replanned every second from the road segment under the car, never starting with a
  U-turn; within 45 m and in sight: straight at the player (ramming). Roadblocks of two
  parked cars 160 m ahead every 20 s from 4 stars. Busted: under 1.5 m/s within 7 m of a
  police car for 2.5 s (race lost, "BUSTED" results). Light bars, siren (Web Audio,
  louder with the nearest chasing car), red/blue squares on the minimap. Stuck cars are
  replaced out of sight.
- Race modes (`race-catalog.js` `mode`): street races (police, traffic, pedestrians, a
  star at the start) and closed roads (`gameplay/closed-roads.js`): barriers across every
  side street (solid, kept 2.5 m off the race road, start grid and finish run-off left
  open), spectators behind short barriers at checkpoints, no police, traffic or walking
  pedestrians, wanted level frozen; refused while wanted ("Lose the police first").
  Mode shown on the marker prompt and race panel. 5 closed and 5 street races on Cyprus.
- `gameplay/street-life.js` owns pedestrians, police and wanted level;
  `gameplay/drive-step.js` is the per-step driving update taken out of `main.js`.
- Measured (Paris fixture, autopilot): street race finished 1st in 100 s with the police
  on the player's bumper from 40 s (5 stars, no bust while moving); closed race 2nd in
  73 s with 24 spectators and 46 barrier pieces, no police or traffic; a stopped player
  at 2 stars is busted in ~60 s in Limassol. Simulation 0.1–0.3 ms per step with 36
  pedestrians, 5 police and 14 traffic cars. 154 tests pass.

## M6 — Rivals & traffic (2026-12-10)

- AI driving (`ai/driver.js`): pure-pursuit steering, speed targets, per-route speed
  profile (corner radius → grip limit, braking curves backwards) and racing line (inside
  of corners, spread ±30 m, kept off the road edges).
- Rivals (`ai/rivals.js`): 3 per race on a start grid behind the line (the player last),
  colored sprites, racing line + own lane, overtaking side step around slower cars, rubber
  banding on the gap to the player, stuck/lost recovery, own checkpoints and laps via
  `race.js`; leave the map 4 s after finishing (stopped on the line they blocked the
  others). Live position in the HUD (`2nd/4`), finishing place and standings table in the
  results, rival dots on the minimap.
- Vehicle vs vehicle collisions (`world/vehicle-contacts.js`): OBB vs OBB, separation by
  mass, restitution and friction impulses, spin; sparks, shake and sound for the player.
- Civilian traffic (`ai/traffic.js`, `ai/fleet.js`): 14 cars around the player on the
  road graph, left-hand traffic in Cyprus, one-way streets, turn slow-downs, car
  following, junction priority, spawn/despawn out of sight; `T` toggles it,
  `?traffic=0` starts without. Color variants of the compact and sedan sprites.
- Verified: 138 tests pass (new: driver, vehicle contacts, traffic, rivals in the race
  session). Autopilot runs in the game: fixture race rivals finish in 76–82 s (player
  autopilot 101 s, 4th); Limassol old town circuit (2 × 2.7 km) rivals finish in
  250–260 s; traffic in Limassol drives 1.5–2.2 m left of the center on two-way roads,
  centered on one-way ones. 0.05 ms per simulation step with 3 rivals + 14 traffic cars.
  No console errors.
- Found in playtests: a traffic car yielding at a junction to a player that does not move
  deadlocks; traffic now backs up after 5 s blocked in sight and despawns out of sight.
- Decisions: rivals drive the player's car type (fair race, colors differ); positions by
  checkpoints passed, then distance to the next gate (robust on loops); traffic runs in
  street races and free roam alike until race modes (M7) close the roads.

## M5 — Road graph & first races (2026-12-10)

- Road graph (`osm/roadgraph.js`) built from the world's de-duplicated roads, so ways of
  different chunks join on shared OSM nodes; A* with road-class costs and oneway.
- Race routes (`gameplay/race-route.js`): waypoints → route leg by leg, without turning
  back at a waypoint (falls back to a U-turn only at a dead end, then rejected), checks
  for snapping, detours, length and U-turns; checkpoints every ≤ 450 m, waypoint gates
  15 m after the junction; names from OSM roads (`name:en` preferred, now also in
  `classify.js`).
- 10 hand-picked races on Cyprus (sprints and circuits, 2.6–5.5 km; Limassol, Nicosia,
  Larnaca, Paphos, Famagusta, Kyrenia) + 1 on the Paris fixture, each checked in the
  game (route found, prepared in 40–320 ms).
- Race flow: start markers (pulsing ring + chequered flag, minimap dots and rim arrows),
  Enter to race, corridor chunks pinned in the streamer (`pin`/`unpin`), car placed on
  the start line, 3-2-1-GO with the car held, timer, laps, checkpoint counter, split
  deltas against the record, missed-checkpoint warning, results with lap times and new
  record, best times in localStorage; R restart, Backspace leave, `?race=<id>`.
- Visuals: dashed route from the last gate to the one after next, gates with posts
  (chequered finish), arrow + distance to the next gate, route and next gate on the
  minimap.
- Verified: 127 tests pass. Autopilot playtests through the real game loop
  (`loop.advance`): the fixture race and the Limassol seafront race (2.8 km, 8 gates)
  finish, records saved, split deltas shown; the same run gives the same time to the
  millisecond. A first gate placed on a junction was missed by a car cutting the corner:
  fixed by the gate offset and the near-center rule. No console errors.
- Decisions: races are computed in the game from waypoints (no pre-baked routes), so
  the same code will serve AI rivals and police; the graph is rebuilt per race instead of
  maintained incrementally (fast enough); routes respect oneway even in street races.
- Not done: `main.js` is ~450 lines (over the ~400 guideline; the race glue already moved
  to `ui/race-controls.js`); frame rate not measured in a visible window during races
  (the browser pane was hidden: rAF throttled).

## Direction change — racing game (2026-12-10)

- MicroCity becomes a racing game, not a GTA-like: races on routes generated on the real
  road graph, rivals, prize money; later, cars to buy and upgrade and properties that act
  as garages. Pedestrians, police and the wanted level stay, adapted to illegal street
  races; a closed-roads race mode (sanctioned events) has no police, wanted level or
  traffic. Missions, deliveries, taxi and on-foot play are dropped (design and roadmap
  only: none of them was implemented).
- Roadmap: M5 road graph & first races, M6 rivals & traffic, M7 pedestrians & police,
  M8 career & economy, M9 polish & release. GAME_DESIGN, CLAUDE.md, README and ARCHITECTURE updated.

## Cyprus map — static region replaces Overpass (2026-12-10)
- Decision: the game is played on Cyprus only, from the Geofabrik extract, instead of
  any place on Earth through public Overpass servers (10–50 s per new area, 502/504
  errors, an IP ban). The live source, `osm/overpass.js` and the IndexedDB cache
  (`osm/cache.js`) are removed.
- `tools/osm_pbf.py`: OSM PBF reader in pure Python (protobuf decoded by hand), random
  access to blocks
- `tools/region_extract.py`: PBF → static chunks in a compact format (relative
  coordinates, delta-coded ids, local node indices) with per-chunk sea polygons built
  from `natural=coastline` (clipped rings closed along the chunk border); runs on every
  core (blocks decoded in parallel, node coordinates in shared memory, chunks written by
  row bands). Far-away strays (ferry terminals abroad) dropped; `region.json` lists the
  chunks that exist and a default start
- `tools/fetch_region.py`: daily download with `.md5` check, then conversion; the deploy
  workflow runs it into `_site/data/regions/cyprus/` (outside the versioned folder)
- Game: `createStaticSource` (sea chunks never requested), `expandChunk` in the parser,
  `sea` areas and solid `coastline` lines; start menu with six towns and an address
  search bounded to the island; a point outside it returns to the menu; attribution
  credits Geofabrik
- Measured: whole island 38 MB PBF → 37 580 chunks, 331 MB raw / 144 MB gzip, built in
  31–78 s on 12 cores (43 s for Limassol alone single-threaded); first playable 56–148 ms
  in the six towns, chunk fetches ≤ 25 ms, steady frame rate while streaming, no console
  errors; the built site serves code from `v/<version>/` and data from `data/`; 103 tests

## M4 — Look & feel (2026-12-09)
- `render/buildings.js`: fake-3D buildings drawn above vehicles, true perspective from a
  virtual camera 180 m up (roof scaled about the screen center by H / (H − h)), walls
  shaded by orientation in 4 batched buckets, 8 roof colors by id; ground tiles keep
  only the cast shadows
- Ground (`render/ground.js`): roads drawn layer by layer; sidewalks (tag `sidewalk` or
  urban classes), dashed lane markings from `lanes` (offset polylines,
  `core/geometry.js`), bridges with parapets and a shadow over what they cross, tunnels
  faint with dashed walls
- Sprites: `tools/make_sprites.py` builds `assets/sprites/atlas.png` + `atlas.json` from
  pixel art written as text (stdlib PNG writer): compact, sedan, sports, van, taxi,
  police, 2 trees; `render/atlas.js` loads it, procedural car as fallback. Vehicle types
  with their own tuning; `?vehicle=<type>` picks the player's car
- `render/effects.js`: skid marks (ring buffer of 2000 fading segments, rear wheels when
  sliding, all four when braking hard), tire smoke, impact sparks along the wall, screen
  shake; `core/rng.js` (seeded); `collision.js` exposes the impact point (`IMPACT`)
- `render/minimap.js`: north-up round minimap, cached low-res map re-centered near its
  edge, redrawn at most once per second when chunks change
- `audio/engine-audio.js`: procedural engine (5-gear RPM model), tire screech, crash with
  cooldown; starts on the first key press, `N` mutes, paused while the page is hidden
- Verified: 109 tests; playtests in the Paris fixture (drift: marks and smoke; crash at
  12 m/s: 27 sparks, shake) and Lyon (bridges, minimap); Lyon perf with everything on:
  steady at the 50 Hz display rate at rest, zoomed out to 250 m and panning at 25 m/s,
  no long task; buildings cost 0.8 ms of main-thread time for 81 buildings in view.
  Sound checked for errors only (the test browser gets synthetic key presses), not by ear

## M3 — Streaming world (2026-12-09)
- Faster cold start: fastest Overpass endpoint first and remembered (`localStorage`),
  `out geom` query (no recursion, `QUERY_VERSION` 2), one request per 2×2 chunk block
  split back per chunk for the cache, 2 requests in flight, ~30 s of retries (public
  servers often fail all at once for a few seconds); the car spawns once the start chunk
  is in. Lyon, cold cache: playable after 16 s and 39 s (was ~45–60 s for the first
  chunk, minutes for the area)
- `world/streamer.js`: chunks load around the player and 6 s ahead (max 300 m), unload
  beyond 800 m, late loads of unloaded chunks dropped, failed chunks retried after 30 s;
  "Loading map (n)…" indicator
- Parser in a module worker (`osm/parser.worker.js`, `osm/parser-client.js`) with
  transferred buffers, main-thread fallback
- `world/obstacles.js`: water edges and barriers (walls, fences, hedges, city walls) are
  solid; openings cut where bridges cross water, drivable roads cross barriers, and
  building passages / roads at another layer cross buildings; underground ramps stay
  blocked. Lyon: 0 collisions on 832 points sampled along the 21 bridges
- Collision geometry built by a queue in ≤ 3 ms slices: `addChunk` 0.5 ms instead of
  7–17 ms (rebuilding the 1772-vertex Rhône outline after a bridge arrives costs ~9 ms,
  the worst slice)
- `render/ground-tiles.js`: ground pre-rendered in 512 px tiles at power-of-two LOD scales,
  LRU 48, invalidated per chunk; 0.1 ms per frame vs 0.3–0.5 ms for vectors
- Versioned deployment: `tools/build_site.py` puts game files under `v/<run>-<commit>/`,
  `index.html` is a loader reading `version.json` without cache, so browsers never mix two
  releases. `tools/serve.py`: dev server with `Cache-Control: no-store`
- Verified: 93 tests; Lyon free-camera run at 25 m/s for 40 s while streaming: 2000
  frames at the 50 Hz display rate, 1 frame > 30 ms, no long task; teleport 1.5 km away
  and back: everything unloaded (0 walls) and reloaded identically (3235 features)
- Known limit: new areas download at 10–50 s per 2×2 block, so driving fast into
  never-visited streets outruns Overpass (cached areas are instant)

## M2 — Drivable prototype (2026-12-09)
- `core/input.js`: action bindings on physical keys (`KeyboardEvent.code`), so WASD is ZQSD
  on AZERTY; `action()` held / `actionPressed()` edge; arrow keys and space don't scroll
- `entities/vehicle-physics.js`: arcade bicycle model with lateral grip, handbrake drift,
  speed-dependent steering, reverse, drag that really stops the car; render interpolation
- `world/spatial-hash.js`: segment grid (16 m cells) with per-feature removal;
  building outlines added/removed with their chunks in `world.obstacles`
- `world/collision.js`: box vs segment SAT without allocation, push-out, bounce,
  wall friction, impact spin, impact strength
- `world/spawn.js`: the car starts on the nearest free drivable road, aligned with it
- `render/camera.js`: follow with look-ahead and speed zoom, defined in meters of view
- `render/sprites.js`: placeholder car with brake lights; speedometer in km/h
- Debug: collision box + nearby walls, physics readout, free camera on `C`
- Fixed: Nominatim throttle could send two requests < 1 s apart under timer jitter;
  requests are now chained
- Verified: 71 tests (incl. full-throttle runs into a building from 4 angles); in the
  browser 0→56 km/h in 2.5 s, drift and wall impacts; 12 random full-throttle runs in the
  Paris fixture: no car corner entered a building, except one run where the test itself
  teleported the car onto a parking ramp (`layer=-1`) that starts under a building

## M1 — Map from OSM (2026-12-09)
- Nominatim address search in the start menu (submit only, 1 req/s, results list,
  duplicate results at the same place merged); chosen lat/lon written to the URL
- `geo/chunks.js`: chunk ids, chunk bbox, chunks around a point, nearest first
- `osm/overpass.js`: query builder, single request queue, endpoint fallback, exponential
  backoff, response body validation (some mirrors answer HTTP 200 with an HTML error page)
- `osm/cache.js`: IndexedDB cache of raw responses with query version + 30-day TTL
- `osm/source.js`: live source (cache first, stale-while-refresh) and fixture source;
  `tests/fixtures/paris-small.json` (Le Marais, 2 chunks); `?fixture=` mode
- `osm/classify.js`: tags → feature classes, road widths, oneway, building heights
- `osm/parser.js` (main thread): roads, buildings incl. multipolygon relations with holes,
  areas, lines, points
- `world/world.js`: feature de-duplication across chunks with per-chunk reference counting
- Flat map renderer (`render/ground.js`) with a free-moving debug camera (arrows/WASD,
  wheel zoom), debug overlay with chunk grid (`?debug=1`)
- `core/input.js`: keyboard state by physical key (action bindings still to do in M2)
- Always-visible OSM attribution
- Measured: Overpass 35–60 s and ~1 MB per Paris chunk; parse 11–18 ms per chunk;
  render 0.5–1.9 ms per frame for 2 chunks

## M0 — Project setup (2026-12-09)
- `CLAUDE.md`, design / architecture / roadmap docs
- Claude Code config: settings (npm blocked), launch config, skills (`next-milestone`,
  `playtest`, `add-osm-feature`), agents (`playtester`, `osm-expert`)
- `index.html`, fixed-timestep loop, lat/lon projection, in-browser test runner
- `tools/run_tests.py` (headless tests) and GitHub Actions workflow: tests, then deploy to
  GitHub Pages on every push to `main`
