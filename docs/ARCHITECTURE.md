# MicroCity — Architecture

Static site, native ES modules, no build. Everything below runs in the browser.

## Data flow

```
deploy: Geofabrik cyprus-latest.osm.pbf ──tools/fetch_region.py──▶ data/regions/cyprus/
                                          (region_extract.py, osm_pbf.py)   region.json + c/<iy>/<ix>.json
                                          (region_pack.py, last)           p/<py>/<px>.json (4 x 4 chunks)
                                          (region_tours.py, tours.json)    tours/<id>.json
                                          (region_races.py, town_races.json) races.json
                                          (region_overview.py)             overview.json
                                          (region_stations.py)             stations.json
                                          (region_garages.py)              garages.json, towns.json

town button / address ──Nominatim (bounded to the island)──▶ lat/lon (origin)
                          │
             chunk grid around player + ahead (src/world/streamer.js, src/geo/chunks.js)
                          │ chunk listed in region.json? no → open sea (seaChunk)
                static chunk fetch (src/osm/source.js, browser HTTP cache)
                          │
            parser worker (src/osm/parser.worker.js)
            raw OSM ──▶ classified features in world meters
                          │ transferable typed arrays
                    World (src/world/world.js)
     ┌──────────────┬──────────────┼───────────────┬───────────────┐
 obstacle grid  road graph   ground tiles          POIs      collision shapes
 (obstacles.js)     │        (render/ground-tiles)   │               │
 collision.js    races (A*)                     race names    entities/*
```

## App (`src/main.js`, `src/app/`)

- `main.js`: URL params, `CONFIG`, the shared `state` object, every module created and
  wired, the pause menu callbacks, boot. `app/start-menu.js`: the start screen's
  content (Continue's place and car, the homes, the career line, the arrival card due).
  `app/debug-hooks.js`: `window.__game`.
- `app/loader.js`: the map source (static region or fixture); `startAt(lat, lon)` drops
  the previous game and builds a new one (world, streamer, parser, race session, fleet,
  street life; the player's car once the start chunk is in); `updateStreaming`;
  `replaceCar` (career car changed: retune in place or a new vehicle); `stop()` back to
  the start menu (the career is kept, `lat`/`lon`/`race` leave the URL).
- Start screen: `ui/menu.js` (DOM: one vertical list, views `main` (Continue / Homes /
  Options / New career), `homes`, `confirm` (Yes / No in place, No focused) and
  `intro` (the arrival card of a new career, `career.introSeen`); Up / Down / W / S
  move, Enter picks, Esc goes back) over `ui/menu-map.js` (canvas dimmed by the CSS:
  land, coast, main roads, towns and the player's homes, fitted to the free space).
  `app/start-menu.js` gives it Continue's place and car ("near Limassol · Hatchback"),
  the homes and the career line. Continue starts at the career's `lastPlace`
  `{ region, lat, lon, heading, resume }`, saved by `ui/career-controls.js` every 10 s,
  on quit, on "Next race" and when the page closes (`saveStop`): `resume: 'home'` when
  the session was racing or wanted, then Continue starts at the home nearest to it;
  after an arrest the tow saves the station with `'here'`. `loader.startAt(lat, lon,
  heading)` turns the car to the saved heading on a two-way road. The race board's
  pure rules (`gameplay/race-board.js`: race state, what unlocks it, its card) serve
  the HUD and the results.
- `app/frame.js`: the loop's `update(dt)` (pause key, driving, career, traffic toggle,
  mute, free camera, streaming, obstacle budget; nothing while the garage or the pause
  menu is open) and `render(alpha, frameDt)`, plus `hideHud()` for the start menu.
- Road line: `gameplay/road-info.js` (pure) looks up the drivable road under the car
  4 times a second (closest segment within half the width + 1.5 m, the car's level
  first, the better aligned with the heading at junctions): name, speed limit (OSM
  `maxspeed`, parsed by `classify.js` into km/h, else the usual limit of the class,
  flagged as a guess), wrong way (moving > 3 m/s against a one-way road for 0.6 s).
  `ui/road-hud.js` draws it above the speed (no limit sign in closed-road races).
- HUD layout (`index.html` `#hud-layer`, `styles.css`): one CSS grid with fixed corner
  roles: race panel top left, next-turn cue top centre (the canvas arrow to the next
  gate under it), wanted plate and minimap top right, road line and car cluster bottom
  left, prompts bottom centre, race keys bottom right. Sizes are in em of
  `--hud-size` (`clamp()` on vmin) and the minimap is 22% of the screen's short side
  (110–230 px, set by main.js `resize`), so the HUD scales from the portrait pane to
  2560x1080 without overlaps. Colours, radii and the font are `:root` tokens; numbers use
  `tabular-nums`. `ui/car-hud.js`: speed and damage bar. `ui/wanted-hud.js`: compact
  lit stars, all five large while seen, a heat bar to the next star, "Escape n s" while
  searching. Pause, garage and results set `body.overlay`: `#dim` darkens the scene and
  the prompts hide (frame.js).
- Map screen: `gameplay/world-map.js` (pure: overview decoding, land rectangles from
  region.json `rows`, the view with pan / zoom / screen <-> world, picking the point of
  interest under the cursor, the waypoint in lat/lon with its straight-line bearing,
  cleared within 25 m), `render/map-render.js` (land: one even-odd path of the land chunk
  runs and the coastal sea rings, so no seams, main roads by class, towns, races / tours / garages, the player, the
  waypoint pin and a dashed straight line; the waypoint arrow on a ring around the car
  in the game view), `ui/map-screen.js` (DOM overlay, keyboard and mouse; the game is
  paused while it is open). Fixtures have no overview: the loaded streets are drawn.
  The minimap shows the waypoint as a diamond (pinned to the rim when out of view); the
  map opens with 3 km across the screen's short side; the route of the race being driven
  is drawn in yellow; a title and a legend (only the kinds present) sit in the corners.
  Explored places (`gameplay/explored.js`, pure): the map chunks the camera has shown,
  marked by `career-controls.markSeen` from the render's visible rect every 0.5 s and
  saved in the career (`explored[map]`, runs per chunk row "iy:ix0-ix1,ix2;..."). The
  map draws a fog over the rest (the view minus the explored rectangles, merged per
  row, even-odd). Delete / Backspace clears the marker with feedback. Fast travel: T
  goes to the visited POI or owned home selected in the places list, at the marker or
  under the crosshair, free, after an
  Enter confirm; not while racing or wanted (`travelRefusal`).
  `loader.travel(lat, lon)` keeps the session: it pins the target's chunks, lands the
  car on the nearest free ground-level road within 250 m (`findRoadSpawn`), clears the cars around,
  snaps the camera and unpins.
- `ui/settings.js` (pure, storage injected): volume, mute, difficulty (Normal by default;
  Easy/Normal/Hard scale rival speed by 0.7/0.85/1 and impact damage by 0.35/0.65/1),
  scenery options (`scenery`: one boolean per `SCENERY_OPTIONS` key), camera zoom factors
  (`zoomRest`, `zoomFast`: 0.5 to 2.5 in steps of 0.1, 1 = default) and rebound keys (`keys`:
  only the actions that differ from `BINDINGS`) in localStorage
  (`microcity.settings.v1`). main.js builds the bindings object the input reads from
  it; the pause menu's Controls view changes that object in place (`rebind` and
  `keyLabel` in `core/input.js`, `REBINDABLE` lists the actions offered). `ui/pause-menu.js`: the pause screen (DOM, its keys do not
  reach the game's input): Resume, the race actions, Repair (money shown there), Map,
  Settings (volume, zoom, Scenery, Controls, credits), Quit. Up / down between lines,
  left / right on a settings row press its ◀ ▶, Esc back one level; key hints in
  `<kbd>`. The start menu's Options opens the same Settings (`showSettings`).
  In debug mode the pause screen also offers testing cheats for money, repairs, police,
  time and GPS travel; money and repair changes are saved in the current career.
- HUD by context: money is not on the HUD; a change shows as a toast under the minimap
  (`ui/toasts.js`, shared with "Traffic off", "Arrived", "Tour saved"; at most 3),
  the balance only where it can be spent (property prompts, garage,
  repair, results card, start menu). The centre banner is kept for the countdown, GO,
  laps, missed checkpoints and busted. While racing: no street name, no waypoint arrow.
  The damage bar shows from 5 %; "Loading map" only after 2 s of pending chunks.

## Coordinate system (`src/geo/projection.js`)

- The **origin** is the searched location. All world coordinates are meters relative to it.
- Local equirectangular projection:
  `x = (lon - lon0) * K * cos(lat0)`, `y = -(lat - lat0) * K`, with
  `K = 6378137 * PI / 180` meters per degree. `x` = east, `y` = south (canvas orientation).
- Error stays well under 1% within ~20 km of the origin, which is fine for a driving game.
  If the player drives much further, a later milestone may re-center the origin.
- `formatGeo(lat, lon)`: the position as shown to the player (map screen, pause menu),
  5 decimals with N/S and E/W.

## Chunks (`src/geo/chunks.js`)

- Fixed geographic grid of `CHUNK_DEG = 0.005°` (≈ 555 m north-south, ≈ 350 m east-west at
  50°N). Chunk id: `"${floor(lat / CHUNK_DEG)}_${floor(lon / CHUNK_DEG)}"`.
  The grid is independent of the origin, so the static chunk files serve every session.
- Load radius: chunks overlapping a box of `LOAD_RADIUS_M` around the player are requested,
  nearest first; chunks beyond `UNLOAD_RADIUS_M` are dropped from memory.
- A way that crosses chunk borders is returned by both chunks: the world de-duplicates
  features by OSM id (`w123`, `r456`).

## Chunk sources (`src/osm/source.js`)

`loadChunks(keys, onChunk, onError)`: delivers each chunk as soon as it is available.
(Until 2026-12-10 a live source downloaded chunks from public Overpass servers into an
IndexedDB cache: 10–50 s per new area, frequent 502/504 and an IP ban. Removed.)
- fixture (`?fixture=<name>`): `tests/fixtures/<name>.json` =
  `{ name, description, center: {lat, lon}, chunks: { "<key>": <raw Overpass JSON> } }`.
  Chunks missing from the fixture are empty. `paris-small` = chunks `9771_472` and
  `9771_473` (Le Marais, Place des Vosges), in `out geom` format.
- static region (default `CONFIG.region` = `cyprus`, `?region=<name>` for another one):
  pre-built chunks served with the site from `data/regions/<name>/` (page-relative,
  outside the versioned folder so releases share them). `region.json` = `{ name, title,
  format, chunkDeg, bbox, start: {lat, lon}, chunks, source, built, rows: { "<iy>":
  [[ix first, ix last], ...] }, places: [{label, lat, lon}] }` (`places` = start menu
  buttons, from `REGIONS` in `tools/fetch_region.py`); `rows` lists the chunks
  that exist, any other chunk is open sea (`seaChunk`) and is never requested. Chunk
  files `c/<iy>/<ix>.json` use the compact format 2 (see `expandChunk` in the parser):
  coordinates in 1e-7 deg relative to the chunk's south-west corner, delta-coded node
  ids, ways as local node indices, plus `s` = sea rings (evenodd: chunk rectangle, then
  the land inside it). The browser's HTTP cache keeps fetched chunks (no IndexedDB
  copy); a point outside `bbox` sends the player back to the menu. Built at deploy time
  by `tools/fetch_region.py` (download at most daily, `.md5` check) and
  `tools/region_extract.py` from the Geofabrik `.osm.pbf` (`tools/osm_pbf.py`, stdlib protobuf reader), on every CPU core: blocks
  decoded in parallel, node coordinates shared with the workers through shared memory,
  chunks written by row bands. Coastline pieces become `natural=coastline` lines
  (class `coastline`, solid like water), the sea a `sea` area per chunk. Cyprus
  (2026-12-10): 38 MB PBF → 37 580 chunks, 331 MB raw / 144 MB gzip, built in 31–78 s
  on 12 cores; first playable in 56–148 ms, fetches ≤ 25 ms (local server).
  `region_extract.py` keeps the passes and the chunk writing; feature selection
  (`wanted_*()`) is in `tools/region_features.py`, the chunk grid and coastline
  geometry (rings clipped to chunks, land rows) in `tools/region_geometry.py`.
- **Chunk packs** (`tools/region_pack.py`, run last by `fetch_region.py`): the chunk
  files of each square of 4 x 4 chunks copied as they are into `p/<iy//4>/<ix//4>.json`
  = `{ v: 1, chunks: { "<iy>/<ix>": chunk } }`, and `region.json` gains `pack: 4`.
  `createStaticSource` then fetches packs (a few kept parsed, `STATIC_CONFIG.packsKept`),
  else the single chunk files. The other region tools read `c/`, so packing comes last;
  the deploy passes `--drop-chunks` and publishes only `p/`. Cyprus (2026-12-13):
  37 604 chunks → 2 509 packs (largest 1.7 MB), packed in 9 s.

## Streaming (`src/world/streamer.js`)

- `wantedChunks`: chunks overlapping a 400 m square half-size around the player, nearest
  first, then chunks within 250 m of a prefetch point (position + 6 s of velocity, at most
  300 m ahead). Checked every 0.5 s (`CONFIG.streamIntervalS` in `main.js`, used by `app/loader.js`); with the free
  camera, around the camera.
- Unload when the square distance to the chunk edge exceeds 800 m (hysteresis against
  load/unload flapping at a border). Each load carries a token: a chunk unloaded while
  downloading or parsing is dropped when it arrives. Failed chunks retry after 5 s, then
  twice as long after each new failure (at most 60 s); pinned ones too, wherever the
  player is. `failed` counts them.
- Pipeline: `source.loadChunks` → `parser.parse` (worker) → `world.addChunk` →
  `onLoaded` (spawn, ground tile invalidation). Indicator "Loading map (n)…" top-right,
  or "Map area unavailable (n), retrying…" while chunks failed (a missing chunk mid-drive
  is an empty area: no roads, buildings or walls, until it loads).
- A static chunk is ~5 KB (median, 221 KB max) and arrives in ≤ 25 ms from a local
  server: streaming keeps up with any speed (measured 2026-12-10).
- `pin(keys)` loads chunks whatever the player's position and keeps them until
  `unpin()` (a race corridor); it returns a promise settled when each of them is loaded or
  failed (`settled(keys)`).

## Parser (`src/osm/parser.js`, `parser.worker.js`, `parser-client.js`)

Pure function `parseOsm(raw, projection)`. Reads both `out geom` (coordinates inline;
relation members get synthetic negative node ids per distinct coordinate so rings can be
stitched) and the older `out body; >; out skel` format. Runs in a module worker
(`parser.worker.js`, 11–18 ms per dense chunk) through `createParser(origin)`
(`parser-client.js`), which falls back to the main thread if workers fail. The player
gets a warning; queued chunks are parsed one per browser task instead of all at once,
and disposing the parser rejects pending work. Output, per chunk:

- `roads`: `{ id, cls, width, drivable, oneway, roundabout, layer, bridge, tunnel, passage, lanes, sidewalk, name, points, nodes, bbox }`
  (`passage` = `tunnel=building_passage` or `covered=yes`; `lanes` from the tag or the
  width; `sidewalk` from `sidewalk=*` or the class; `roundabout` from
  `junction=roundabout|circular`)
  (`nodes` = OSM node ids, kept for the road graph).
- Roundabouts (`osm/roundabouts.js`, pure): OSM rings are polygons of 8-20 nodes, often
  split in several ways. The roundabout ways of a chunk are grouped by shared nodes, a
  circle is fitted (least squares); when every vertex lies within 12 % of the radius
  (at least 0.6 m) and the vertices go round (no gap over 2.2 rad), every segment is
  resampled along the circle every 0.12 rad. The mapped nodes stay where they are (the
  arms and the next chunk's ways still meet them); the new vertices get negative node
  ids unique per way (`-(way id x 4096 + k)`), plain bends for the road graph. Ovals,
  turbo roundabouts and partial arcs stay as mapped.
- `buildings`: `{ id, height, layer, rings, bbox }`. Multipolygon relations are assembled
  from member ways (ring stitching); several outers give several features `r123`, `r123#1`.
- `areas`: `{ id, cls, layer, rings, bbox }` — water, park, grass, forest, sand, parking,
  pitch, pedestrian, landuse.
- `lines`: `{ id, cls, width, points, bbox }` — waterway, rail, barrier (`solid`), tree_row.
- `points`: `{ id, cls, x, y }` — trees, POIs (`kind`, `name`) used to name races.
- `points`/`rings` are `Float32Array [x0, y0, x1, y1, …]` in world meters; rings are
  closed (first point repeated). Features with missing nodes or unclosable rings are dropped.
- The worker posts results with every `Float32Array` buffer transferred (no copy).

Tag → feature class mapping is centralized in `src/osm/classify.js` (pure, unit tested),
including default road widths per `highway` value.

## World (`src/world/`)

- `world.js` owns loaded chunks, de-duplicates features, and exposes queries. It also
  owns `world.obstacles`, the static segment grid (owner = feature id, removed when the
  feature's last chunk goes). Segments are built by a work queue: the game creates the
  world with `deferObstacles` and drains it with `flushObstacles(3 ms)` per step, so
  `addChunk` costs ~0.5 ms instead of 7–17 ms (Lyon). A solid is rebuilt when a road
  arriving later really crosses it.
- `obstacles.js` (pure): what is solid and what opens it. Buildings (layer ≥ 0) are
  opened by drivable building passages and by roads at another layer ≥ 0; coastlines by
  bridges; barriers (walls, fences, hedges…) by drivable non-tunnel roads (gates sit on
  the road). Underground ramps keep the building wall (entrance blocked). `carve` cuts
  openings of road width + 1 m per side (wider for oblique crossings, max 30 m), with road
  ends extended 3 m because bridge ways often stop exactly on the bank.
- `water.js` (pure): tests water areas, sea and waterways, excluding bridges at the
  entity's level. At-grade roads may cross a waterway near a shared OSM node, but do
  not exempt other waterways or water areas. Parsed lines retain their OSM node ids
  to distinguish these mapped crossings from disconnected overlaps. Inland water is
  not a wall. A submerged car is recovered to a clear
  ground-level road or its recent dry position; if neither is available, the game warns
  and retries. Pedestrians avoid water, use bridges and replan blocked walks.
- `spatial-hash.js`: `createSegmentGrid(cellSize = 16 m)`. Flat `coords` array
  (x1, y1, x2, y2 per segment), cells in a `Map` keyed by integer cell coords, free-slot
  reuse, `query(rect)` returns each segment once (stamp-based de-dup). Dynamic entities
  will get their own grid (M5).
- `collision.js`: vehicles are oriented boxes. Narrow phase `boxSegmentPenetration`: SAT on
  the box's two axes and the segment normal, giving push-out normal + depth, no
  allocation. `resolveVehicleCollisions`: up to 4 iterations on the deepest contact; pushes
  out, removes the normal velocity with `restitution`, Coulomb-like tangential friction
  (`wallFriction`), adds spin from the impacting corner (`impactSpin`), returns impact
  strength (m/s) for damage/sound/shake. At 42 m/s a step moves 0.7 m, less than the
  car's width, so walls cannot be tunnelled through. Dynamic vs dynamic (OBB vs OBB with
  impulse exchange) comes with traffic in M5.
- `levels.js` (pure): which deck a car or pedestrian is on where ways overlap (the map
  is flat). Way level = `layer`, else 1 for bridges, -1 for tunnels. Only cells (32 m)
  holding a way off level 0 are indexed. Off raised ways an entity is on the ground;
  where ways of different levels overlap it follows the way best aligned with its
  heading, with a 0.25 (cosine) bonus for the way it was on (`levelRoad`, kept on the
  entity) and for the ways joined to it at an end node within 25 m (its own level
  when no way is known); a way stops at its end node, so a car goes up exactly where a
  ramp joins its deck, even onto a flyover right above a parallel road (before, it
  stayed below). The cells around the decks are indexed one cell (32 m) wider, so the
  way is known before the deck. Vehicle-capable private roads still carry cars for
  level selection without being opened to AI routing. `fleet.levels.assign` sets
  `level` on every car and pedestrian each step; contacts (`resolveAllPairs`), car
  following, junction yielding, overtaking, pedestrian hits / fleeing / crossings and
  busted only involve the same level (`sameLevel`). Drawing: entities below decks,
  then the raised ways again (`ground.js` `drawRaisedRoads`), then entities on decks.
- `bridge-profile.js` (pure): estimates a visual height (3 m per OSM layer) along
  positive-layer ways: smooth ramps up to 12 m long and a flat middle, shortened on
  small bridges. Connected ways keep their shared deck height, including at a change
  between elevated layers.
  `levels.js` assigns this continuous `elevation` separately from the discrete collision
  level. Road shading and shadow follow the profile, and vehicles and pedestrians scale
  with height. These are visual estimates, not surveyed elevations or slope physics.
  Water recovery also accepts a short connected ground-road approach at bridge ends,
  where mapped water can extend beyond the end node, without exempting unrelated roads.
  Roads tagged as bridges without a nonzero layer are classified on layer 1 so their
  drawing order agrees with their collision level.
- `spawn.js`: `findRoadSpawn` puts a vehicle on the closest drivable road to a point
  (excluding tunnels and negative layers, which often run under buildings), aligned with
  the road (reversed for `oneway=-1`), at the first candidate where the box is free.

## Road graph (`src/osm/roadgraph.js`)

- `buildRoadGraph(roads)`: every OSM node of a routable way is a node (drivable, not a
  tunnel, layer ≥ 0: underground ways run under solid buildings), every way segment an
  edge, both ways unless `oneway`. Ways of different chunks join on shared OSM node ids,
  so building from the world's de-duplicated road list merges the chunks. Built on demand
  (a race start), ~0.1 s for a town.
- Edge cost = length × class factor (service ×3, track and pedestrian ×4, residential
  ×1.15): routes prefer real roads. `findRoute` is A* with a binary heap, straight-line
  heuristic (admissible: factors ≥ 1); `notFirst` forbids leaving by a given neighbour
  (no U-turn when a route continues from a waypoint). `nearestNode` snaps a point.
- Used by race routes, by civilian traffic (rebuilt by `ai/traffic.js` when the loaded
  roads change, at most every 2 s: ~1 ms for a town) and later by police pursuit. `ids`
  maps a graph node back to its OSM id, so AI paths survive a rebuild.

## Races (`src/gameplay/`)

- `race-catalog.js`: hand-picked races, waypoints only (`[lat, lon]`, region key
  `cyprus` or `fixture:<name>`) and `mode` (`street` or `closed`): 10 on Cyprus (2 per
  big town, 1 in Famagusta and Kyrenia, 5 of each mode) plus the Tour of Cyprus, 2 on
  the Paris fixture. A `tour: true` race lists only its start: its route is pre-computed.
  `addGeneratedRaces(races, doc, region)` adds the town races of `races.json` (loaded
  with the region by `app/loader.js`, before any race session or menu) to the map's
  shared race list, in place, each after the last race of its town; `?race=<id>` of a
  generated race waits for them.
- Town races (`tools/region_race_plan.py`, `tools/region_races.py`, run by
  `fetch_region.py` after garages and tours): the deterministic build-time plan fills the
  category targets in `tools/town_races.json` to 80 races total (the 11 hand-picked
  Cyprus races count toward those targets). Six car classes and endurance races define
  which models may enter; `gameplay/race-categories.js` supplies the class names, allowed
  models and makers, and `ai/rival-roster.js` draws rivals from the matching class.
  Roads use the same motor-vehicle access precedence as `classify.js` and
  `region_tours.py`; 4x4 races can use legal `highway=track` ways, while other categories
  use drivable streets. The generator samples 600 seeded routes per normal race and up to
  3,000 for 4x4 races. Sprints start on a straight near the town centre, avoid reusing
  road segments and end at least 45% of their length from the start; long sprints may use
  roads beyond the town radius. Circuits stay inside that radius and close by the shortest
  path without revisiting their route. Their waypoints are written every 160 m (and 100 m
  before a circuit's line). `races.json` format 2 is
  `{ v: 2, races: [{ id, region, town, name, type, tier, mode, laps, lengthM, category,
  enduranceClass?, waypoints }] }`. The 12 endurance races include routes of at least
  30 km and the precomputed 466.7 km Tour of Cyprus. Race starts are discovered within
  60 m; only discovered starts appear in the map's place list. Deterministic for the same
  map data (files read sorted, string seeds); a new extract can move a race a little
  (ids are kept).
- Overview (`tools/region_overview.py`, run by `fetch_region.py` after the tours): the
  map screen's `overview.json` (format 1, ~670 KB for Cyprus, loaded on the first opening
  of the map): motorway / trunk / primary / secondary ways (links with their class),
  Douglas-Peucker at 25 m, `roads: [[class, lat0, lon0, dlat, dlon, ...]]` in 1e-5 deg;
  `sea`: the coastal chunks' sea rings (`s`), simplified at 15 m, same encoding.
- Police stations (`tools/region_stations.py`, run by `fetch_region.py` after the
  overview): `stations.json` `{format: 1, stations: [[lat, lon, name], ...]}` (~5 KB,
  90 stations for Cyprus): `amenity=police` nodes and way centroids, merged within
  150 m (a named one wins), UN posts dropped. `source.loadStations()` (missing: `[]`);
  fixtures: `FIXTURE_STATIONS` in `gameplay/arrest.js`.
- Dealers, workshops and towns (`tools/region_garages.py`, M21): `garages.json`
  `{format: 1, garages: [{ id, kind: 'dealer' | 'workshop', name, town, lat, lon, entry:
  [lat, lon, heading], brand?, tuning?, maker?, used?, hidden? }]}` and `towns.json` `{format: 1, towns: [{ name,
  kind: 'city' | 'town' | 'village', lat, lon }]}` (the chunks keep `place` nodes for it,
  `region_features.py WANTED_PLACE_NODES`). Dealers (`shop=car`): one per brand per town;
  workshops (`shop=car_repair`, `shop=tyres`); each kind thinned to one per 2 km, at most
  10 north of a coarse Green Line, reserving a dealer near each city first; a fuel station is the village workshop where no
  workshop is within 5 km; one tuning shop per city (its nearest workshop). `entry` =
  the place projected on the nearest drivable road within 120 m, with its heading
  (x east, y south). Cyprus (2026-12-14): 40 dealers, 121 workshops (6 tuning), 510
  towns. `source.loadGarages()` (missing: none); fixtures: `FIXTURE_GARAGES` in
  `gameplay/garages.js`. Makers (`tools/region_makers.py`, M22): a premium `brand=`
  steers a dealer (Volvo -> Meridian, Mitsubishi -> Karavi, ...); the dealer nearest each
  city node is Aphra's, the nearest each of two marinas (Limassol, Ayia Napa) Aetos's,
  the nearest Nicosia, Limassol, Larnaca and Paphos a used lot (`used`); the others take
  the least-served maker of their zone (Nicosia: Elaia, Meridian, Talos; other cities:
  Meridian, Talos, Halcyon, Elaia; elsewhere: Karavi, Halcyon, Talos). Ostro's dealer
  (`hidden`) is added at the end of the Akamas track (the road or track nearest Cape
  Arnaoutis, within 6 km). Cyprus: Aphra 6, Elaia 6, Meridian 6, Talos 5, Halcyon 5,
  Karavi 5, Aetos 2, Ostro 1, used lots 4.
- Tours (`tools/region_tours.py`, run by `fetch_region.py` after the chunks): routes too
  long to compute in the browser, from the waypoints in `tools/tours.json`. It reads every
  chunk (main road classes only, mirroring `classify.js` / `roadgraph.js`, plus
  `tunnel=building_passage` for the roofs of border checkpoints), routes leg by leg with
  A* (no U-turn where legs meet), cuts any return to a junction passed less than 5 km
  before (out-and-backs to a waypoint), and writes `tours/<id>.json` (format 1): `p`
  lat/lon in 1e-6 degrees, delta-coded; `w` road widths as `[segments, decimeters]` runs;
  `n` road names as `[first segment, name]`; `wp` vertex index of each waypoint; `length`,
  `loop`. `--preview out.svg` draws it. Tour of Cyprus: 466.7 km, 12,252 vertices,
  clockwise from Limassol, crossing at Limnitis and Deryneia, Karpas skipped.
- `closed-roads.js` (pure): closed-road race furniture from the graph and route nodes:
  side-street barriers (segments, added to `world.obstacles` under `race:barriers`) and
  spectator spots behind barrier pieces at each checkpoint.
- `race-route.js` (pure): waypoints → route, leg by leg with A*, checked (snap ≤ 80 m,
  detour ≤ 3× the straight line, 0.5–25 km, no U-turn at a waypoint). Route =
  `points`, cumulative distances, road width per segment. Checkpoints: 15 m after each
  waypoint (on the road leaving the junction), the finish at the end (the start line of a
  circuit), fill-ins so no gap exceeds 450 m; gate half-width = road half-width + 3 m.
  Given a shortcut test, a gap is halved (down to 50 m, 5 times at most) while it has one.
- `race-shortcuts.js` (pure): the route follows one-way streets and prefers main roads,
  the player does not have to. `shortcutTest(anyWay, route, ids)` on the road graph built
  `undirected`: between two route distances, a road path (multi-source Dijkstra from the
  route vertices around the first point, to those around the second and every road node
  within 30 m of it) under 0.7× the route distance and saving ≥ 80 m is a shortcut.
  race-session.js passes it to `placeCheckpoints` (Europis: the start went 443 m round
  a one-way loop, 134 m back the other way; a gate now sits at 222 m).
  Names from OSM roads (`name:en` first): "first road → last road" for a sprint (roads
  under 150 m ignored), "<longest road> circuit" for a loop.
- `race.js` (pure): countdown 3 s → running → finished. Each fixed step gets the car's
  previous and current positions; the next gate counts when the motion crosses its line
  or passes within its half-width of the center (cutting a corner). Crossing a later gate
  (not the finish) reports a missed checkpoint. Laps restart at the first gate; splits are
  the race times at each gate.
- `records.js`: best time, splits and lap times per race in localStorage
  (`microcity.records.v1`); split deltas against the record are shown at each gate.
- `race-session.js`: the game side, no DOM. Modes free → preparing → racing. Free: start
  markers at each race's first waypoint; stopped within 12 m → Enter. Preparing: pin the
  chunks of the waypoints' bounding box + 400 m, wait for them, build the graph, route,
  flush obstacles, put the car on the start line (`placeCar`). Racing: the car is held
  during the countdown; R restarts, Backspace leaves (unpins, removes barriers).
  An entry snapshots the driven car's damage; a real restart restores and saves that
  snapshot, while a tour checkpoint rejoin, finish or leave keeps accumulated damage.
  `bust()` ends the race as lost (`result.busted`, ranked last); 45 s after every rival
  finished the race ends as did-not-finish (`result.dnf`, no prize). `recover(car)` (B):
  in a race, back onto the route between the last and the next checkpoint
  (`nearestOnRoute`) with a 3 s penalty; driving freely, onto the nearest road
  (`findRoadSpawn`). Measured: 40–320 ms to
  prepare a Cyprus race (local server, warm cache).
- Tour races: `enter` loads the route with `source.loadTour(id)` (`routeFromTour` in
  `race-route.js`), pins only the chunks around the start (or the saved car) and lets the
  streamer follow the car; no road graph is built (no closed roads). Progress is saved by
  `gameplay/tour-save.js` in localStorage (`microcity.tours.v1`: race state, player and
  rival poses as lat/lon since world meters depend on the session origin, rival route
  distances) at every checkpoint and lap and when leaving. At the start marker Enter
  continues the save (a new countdown, the clock going on) and R starts over; in the race R
  puts the car back at the last checkpoint passed; busted keeps the last save; finishing
  clears it. The HUD shows km done / total, times past an hour read `h:mm:ss.t`, the
  minimap draws only the route near the player, and `projectOnRoute` / the missed-gate
  check search a window of the route instead of all of it.
- Rivals: `restart` lines up `gridSlots` behind the start line (two columns when the road
  is wide enough, a slot hitting a wall moves to the middle or further back), the player
  last; `step(car, dt, others)` steps the player's race state, then the rivals
  (`ai/rivals.js`), then `standings` (checkpoints passed, then distance to the next gate;
  finished cars by time). `rivalCars` is the array of rivals still on the map.
  `gameplay/route-turns.js` (pure): turns where the heading over ±12 m changes by more
  than 30°, close ones merged, angle = all the heading change around them (two close
  corners make a hairpin); `nextTurn`, `turnKind`. `gameplay/race-gaps.js` (pure):
  `splitGap` at the latest checkpoint both cars passed, `playerGaps`, `raceShare`, and
  `trackProgress` (the player's `lapDist` / `dist` and distance from the active route
  segment each step, searched between the last and next checkpoints).
- `ui/race-controls.js` (keys, events → HUD, drawing calls, result buttons and the pause
  menu's restart / leave; "Next race" calls `onMenu`: the last stop saved, back to the
  start screen), `ui/race-hud.js` (banner
  with the countdown in a dark disc, prompt, race keys for the first 6 s, results card:
  the position as the headline, time, prize, medal, career progress, [Next race]
  [Race again] [Free drive] buttons that never take the focus),
  `ui/race-panel.js` (the short race title, position, time, split gaps, progress bar with checkpoint ticks and
  rivals, lap and best), `ui/turn-cue.js` (SVG arrow bent by the turn's angle, shown from
  250 m), `render/race-render.js` (markers, yellow route and directional chevrons from
  the last gate to the one after next, gates, player marker on the countdown grid, arrow
  to the next gate), minimap overlay (route,
  next gate, start markers with rim indicators within 3 km).

## Career (`src/gameplay/`, `src/ui/`)

- `makers.js` (pure data, M22): the eight makers (`MAKERS`: name, tag, six-colour
  palette and colour names, `electric`), their 29 models (`MAKER_MODELS`: id = look id,
  maker, name, body, vehicle type, price, `damageFactor`, line), `LEGACY_MODELS` (old
  save ids -> model, wear and price paid), `TRAFFIC_LOOKS` (traffic type -> looks),
  `SPECIAL_PAINTS` (exploration rewards), `paintHex(model, paint)` (a palette index or
  a special paint's name).
- `cars.js` (pure): `CAR_MODELS` (the makers' models), upgrades (`UPGRADES`: engine,
  gearbox, tyres, brakes, weight; levels 0–3, each a set of tuning multipliers `1 + k ×
  level`), `tuningOf(car)` = the model's `VEHICLE_TUNING` with upgrades, wear (used cars,
  the worn starter) and damage applied (full damage: −30 % top speed and acceleration),
  upgrade cost (10 / 20 / 35 % of the model price per level, floors $400 / $900 /
  $1,800), car value (`car.price` of a used car, else the model's, plus upgrades), sell
  price (60 % of it, minus repairs), repair cost, `impactDamage(m/s, model)` (above
  4 m/s, 0.8 % per m/s; × `damageFactor`), `usedStock(lotId, seed)` (a used lot's cars
  this session: seeded, models up to $60,000 but Aetos and Ostro, wear 0.90–0.97,
  45–65 % of the price), `migrateCar` (old saves, on load). Option prices: livery $300,
  wheels $200. The starter car is `CARS_CONFIG.starterModel` (the Aphra Strada, wear
  0.95). An owned car carries `paint`, `livery`, `wheels`, and for a used one `wear`
  and `price`; the player's vehicle gets `color` (hex), `livery`, `wheels`, `electric`
  (render/sprites.js draws the livery bands and rims; audio whines).
- `economy.js` (pure, `ECONOMY`): prizes for 5 positions for tier 1, multiplied per
  tier (×2.4, ×5), again for tours (×6) and ×1.25 in a town where the player owns a
  property (`prizeFor(def, position, homeTown)`); a podium pays at least `typicalRepair`
  (40 % damage on the tier's car: hatchback, saloon, coupé); the first win of a race
  pays ×1.5 once (`winBonus`, including the owned-town factor); no race entry fees; police fine per wanted star; escape
  reward per cleared star; property rent of $50 per owned property every 10 minutes of
  active play, capped at $350 per interval; `openTier(races, bestPositions)`:
  tier 2 opens after podiums on 3 tier-1 races, tier 3 after 4 tier-2 races
  (`unlockPodiums`, `unlockNeed`: at most the races of the tier).
- `medals.js` (pure): gold, silver, bronze target times of a race: the ideal time of
  its tier's car on the real route (the AI's corner profile, accelerating between
  corners) × 1.1 / 1.2 / 1.35; computed when the race starts, kept by the career; a
  better medal pays once ($2,000 / $1,000 / $500 per level × tier factor). No medals on
  tours.
- `race-log.js` (pure): debug times of every racer at each gate and the gap to the
  player, printed in the console when the player finishes (`?debug=1`,
  `__game.raceLog()`), to tune the rivals against human laps.
  Races carry `tier` in `race-catalog.js` (default 1).
- `properties.js`: properties for sale per map (`[lat, lon]` on a road, price, capacity);
  `starter: true` (price 0) is given to every career, and added on load to careers saved
  before it existed (`starterGiven`).
- `career.js` and `career-save.js`: the career in localStorage (`microcity.career.v1`),
  with validated save structure and migration of legacy fields: money, cars
  `{ id, model, upgrades, damage, garage }` (`garage: null` = the car being driven, else
  the property it is parked in), properties, best position per race, best medal and
  medal targets per race (`awardMedal`, `setTargets`). Operations (buy a
  property or a car, sell, switch, upgrade, repair (at a workshop: 10 % of the price ×
  the damage, at least $150, partial when the money is short; `charityRepair`: broke
  with one car, half the damage for free), discovery rewards (`reward`: money, a special
  paint, exploration steps paid per map), places found per map (`foundOf`, `setFound`),
  interval property rent (`accrueRent`) and prize
  (`finishRace` pays the first-win bonus, `winBonus` tells it beforehand), fine (at most half the race's
  first prize, never more than the money: no debt) return ''
  or the reason they are refused, and save. Impact damage is saved by `flush()` (every
  5 s while damaged, on `pagehide`). Fixtures use a throw-away career (no storage).
- `ui/career-controls.js`: the game side. Property markers (blue: for sale, green:
  owned; stopped within 10 m: Enter buys or opens the garage), the race prompt and menu
  texts (category, first prize, locked tier), the prize when a result appears
  (`result.prize`), the fine on busted (`result.fine`, through `stepDriving`'s
  `onBusted`), damage from the step's impact, the money toasts and the new balance on
  the results (`result.balance`), the explored places. The player's
  car is created from the career car (`createVehicle(type, …, tuning)`, its own tuning
  object, updated in place on damage and upgrades, a new vehicle on a switch); rivals
  drive the player's vehicle type. Owned properties are start places in the menu and
  houses on the minimap (`minimapHomes`); the car's damage is drawn on it.
- `ui/shop-screen.js`: the shell of the shop screens (DOM, game paused): title, money,
  message line, the screen's sections rebuilt after each action (`ui.act`), Close.
  Keyboard: Tab / Up / Down, Enter, Esc / Backspace; its keydown events do not reach the
  game's input. `ui/garage.js` on it: the driven car (repaint: palette or earned special
  paints), cars parked in this home (drive). `ui/dealer-controls.js` on it (M22): Enter
  on a found dealer's forecourt; a maker's dealer lists its models, a model page has
  stat bars against the current car (`STATS`, scaled on the catalogue's best), a vector
  preview from `ui/car-preview.js` that follows its paint, livery and wheel choices,
  colour swatches, livery and wheels toggles, Buy (to `career.freeHome` nearest the
  dealer, or "need $x" / "No room"); a used lot lists `usedStock` (bought ones gone for
  the session) with the same preview; both sell parked cars. The home garage uses it for
  the current car and updates it after a repaint.
- Discovery career (M21, `app/career-world.js` wires it): `gameplay/garages.js`
  (pure: `placesOf` turns garages, towns (cities and towns), homes and race starts into
  places in world meters, `garageLabel`: never the real shop's name),
  `gameplay/discovery.js` (pure: `createDiscovery` finds places within 80 m, 150 m on
  open roads, towns within 1 / 2 km; `reveal` around a point; saved as "id|id|..." per
  map. Visits are saved separately from remote reveals, including police stations;
  old saves have no recorded visits and keep access to their owned homes.
  `townReward`, `exploredRewards`, `nearestService`), `ui/discovery-controls.js`
  (the session's places once `loadGarages` and `loadStations` answer, toasts, rewards, the reveal of an
  owned or bought home: non-dealer places and explored chunks within 1.5 km; a new
  Cyprus career reveals one dealer within 6 km of each city center once; the map's POIs and
  counts; the forecourt test), `ui/workshop-controls.js` (Enter on a found workshop's
  forecourt: repair, free repair once a session, upgrades at tuning shops with the
  next level's effects relative to stock),
  `ui/tow-controls.js` (`G`: `loader.travel` to the nearest found workshop or owned
  home, `towFee` $100 + $8/km ≤ $400, refunded when no road is found; offered by a toast
  after an arrest), `render/landmarks-render.js` (race-style pulsing circles and category
  logos for dealers, workshops, homes and police, using `race-render.js`'s circle, and
  cached place-to-building roof badges clipped to each roof;
  unmatched places remain on the map), `ui/map-list.js` (the map's list of places, `L`),
  `gameplay/map-filter.js` (pure: the kinds of places the map screen draws; `F` cycles
  one kind at a time, a legend click toggles one; the list's tab follows a single kind
  and sets it back).

## AI cars (`src/ai/`)

- `driver.js` (pure): pure-pursuit steering towards a point `4 m + 0.35 s × speed` ahead
  (wheel angle of the arc through it), throttle/brake towards a target speed. Route tools:
  `speedProfile` (per-vertex max speed: corner radius = cut distance / tan(turn/2), v =
  √(a·r), then braking curves backwards), `racingLine` (lateral offset to the inside of
  each corner, spread over ±30 m, kept 1.4 m inside the road edge), `projectOnRoute`
  (closest point within a window around a hint; unwrapped distances on loops).
- `rivals.js`: each rival = a car + its own `race.js` state (checkpoints, laps, finish
  are the player's rules). Per step: project on the route, target point on the racing
  line + its lane + a passing side step when a slower car is ahead within 16 m, speed =
  profile × √(skill × band); rubber band ±10–12 % on the gap to the player (accel, top
  speed, cornering); reverse when stuck, back on the route when lost and out of sight;
  after the finish, cruise 4 s then leave the map. A gate missed off the line (pushed
  wide in a corner) counts once the rival is 25–200 m past it along the route
  (`race.js passGate`): the AI never drives back. 3 rivals in tier 1, 4 from tier 2
  (`rivalCount`); without named drivers skills 0.97 / 0.92 / 0.87; × `tierSkill` of the
  race tier (0.95 / 1 / 1.03); corner speed × √(grip / 10) of the rival's car (a van
  corners slower than a coupé); rubber band boost `tierBoost` per tier (8 / 10 / 13 %),
  slowdown when far ahead `tierBandSlow` (12 / 7 / 3 %).
- `rival-roster.js` (pure): named drivers per tier (name, car model, style: calm 0.87,
  steady 0.92, aggressive 0.97 skill). `rosterFor(def, count)` picks the same distinct
  drivers of the race's tier every time (FNV hash of the race id), fastest first (front
  of the grid: skill × top speed of the car); each drives its own maker's model (vehicle type, look and a colour of
  its maker's palette, from the driver's name hash; tiers keep their types: Strada and Furgo, Corsa, Vela). Their names show in
  the standings and on the race card.
- `traffic.js`: up to 14 cars spawned 90–240 m from the player (despawn beyond 320 m),
  following lane points (road edges shifted by ¼ width to the driving side: left in
  Cyprus, `leftHand` regions; middle of one-way roads), random choice at junctions (no
  U-turn except at dead ends, mostly straight on, one-way respected by the graph), speed
  from road class and turn angles. Sharp turns brake in advance, keep their reduced
  speed through the exit, and join inner lane offsets where the available edges permit.
  Car following (2.2 m clear gap bumper to bumper,
  whatever the lengths, 1.1 s time gap),
  junction priority (the car closest to the center goes, others stop 9 m before),
  stuck: despawn when out of sight, back up when in sight. Types: compact, sedan, taxi,
  van and the small dealer types (micro, pickup, SUV, estate). Heavy vehicles (bus,
  truck): `heavyShare` of the spawns on main roads (`heavyRoads`, tertiary and up), at
  most `maxHeavy`, side roads weighted ×`heavySideRoad` at junctions; dressed at spawn
  (`livery`, or `kind` + `cab` + `box` colours); `traffic.heavy` follows the
  "Buses and trucks" scenery option (set by `gameplay/drive-step.js`).
- `pedestrians.js`: walk graph = `buildRoadGraph(roads, …, { accept: walkable,
  undirected: true })`; lane points on the sidewalk (street center + half width + 1 m to
  the pedestrian's side), set back from junction nodes by the widest street there, so
  the gap between two ways is a crossing (wait while a car would reach it within 2.5 s).
  States walk / flee / down / watch (spectators). The rebindable horn (`H`) makes nearby
  pedestrians on the same level flee briefly and plays a synthesized sound. `step` returns the hits of the step;
  `onRoad(out)` lists pedestrians on the carriageway (obstacles for AI drivers).
- `police.js`: two graphs on the same nodes (patrols: directed, chase: undirected).
  Patrols wander in their lane to random nodes; chase paths from the road segment under
  the car (no U-turn first), `driver.js` path helpers (`limitTurns`, `advancePath`,
  `pathLookPoint`, `pathSpeed`); direct pursuit within 45 m in sight aims at a rear
  quarter and pushes with a bounded speed advantage, stopping for an already stationary
  player; roadblocks;
  busted timer. Returns `{ seen, busted, nearestChase }`.
- `fleet.js`: owns the traffic, collides every pair of cars (player, rivals, police,
  traffic; `onImpact(a, b, strength)`), draws traffic and rivals. `others` = every car +
  pedestrians on the road, what AI drivers watch out for.
  `world/vehicle-contacts.js` (pure): OBB vs OBB on the 4 box axes, separation by
  inverse mass (mass = footprint), restitution 0.3, friction, spin from the contact point.
- Street life (`gameplay/street-life.js`): pedestrians + police + wanted level
  (`gameplay/wanted.js`, pure) and the race rules touching them (street race: a star at
  the start (half a star, no star yet, in tier 1: `startHeat`), a restart out of sight
  of the police clears the heat, heat while racing in sight, speeding and racing alone stop at 3 stars, no
  bust in the 5 s after the finish (`canBust` of the police step); closed roads: police off, wanted frozen,
  spectators). Crashes count when the player drives into the other car. `release(s)`
  (after an arrest): police cleared, no heat (wanted frozen) and no bust for s seconds.
- Busted (M18): a police impact that raises damage to 100% also arrests the player,
  unless arrest is disabled (closed race, finish grace or release immunity); existing
  maximum damage or another impact does not. Frame checks the strongest impact after
  career damage is applied. Drive-step's `onBusted` (frame.js) pays the fine and starts
  `ui/arrest-controls.js`, which runs `gameplay/arrest.js` (pure phases: busted 1.2 s
  with the keys locked — `stepPlayer(..., locked)` brakes —, fade out 0.5 s, tow with
  the world not stepped, at least 1 s and at most 8 s, fade in 0.5 s) and the `#arrest`
  overlay. The tow is `loader.travel` with `groundOnly` (`findRoadSpawn` skips bridges
  and raised roads), 150 m around the station, facing back towards the bust point on a
  two-way road, `cancelled` once the tow is stale, never on a parked car; it tries the 3 nearest stations within
  30 km, then the nearest owned garage, else the car stays. The race result gets
  `releasedAt`; the next `lastPlace` save (150 m moved) makes Continue start there.
  Stations show on the map screen (kind `police`) and the minimap in free driving
  (`drawPoliceBadge`). Released in free driving, a toast offers the tow (`G`,
  ui/tow-controls.js) when it is affordable.
- Frame step (`gameplay/drive-step.js`): player physics (`entities/player.js`: keys →
  controls, held during a countdown) → race (rivals) → pedestrians, police, wanted →
  traffic (suspended in closed-road races) → all car pairs → crash heat, busted /
  escaped (escape reward scaled by stars) → effects and sound with the strongest hit
  (wall or car), siren. The first free drive shows a brief keyboard hint; active race steps
  warn after a sustained departure from the route. Measured: 0.1–0.3 ms per step with
  3 rivals, 14 traffic cars, 36 pedestrians, 5 police.

## Rendering (`src/render/`)

- Canvas 2D, single visible canvas, device-pixel-ratio aware.
- Pedestrians are drawn procedurally (`pedestrians-render.js`, 1.4× life size), police
  cars with a flashing light glow, closed-road barriers as red/white dashed segments
  (`race-render.js`).
- **Ground layer** (`ground-tiles.js`): `ground.js` (vector drawing with a cached `Path2D`
  per feature) is rendered into 512 px world tiles at a power-of-two scale (LOD) never
  more than ×1.19 below the screen scale (an upscaled tile looks blurred: the finer
  level is taken at once; a finer one is kept until 0.2 octave past the point where the
  coarser would be chosen), up to 6 tiles
  per frame within 5 ms: missing visible tiles, then stale ones, then a one-tile ring
  around the view. LRU of max(48, 2x visible + ring) tiles (~1 MB each); a 1 px border
  overlaps neighbors so no seams show. A visible tile still missing shows the matching
  part of a cached coarser tile (or finer ones), else the background: no vector pass
  (it cost 36 ms a frame on a 3440x1440 screen at 1.5x). Tiles over a chunk that loads
  or unloads (+30 m) become stale: shown until rendered again. The frame skips its
  background fill while the tiles cover the view. A rendered tile is frozen into an
  ImageBitmap (`transferToImageBitmap`; its canvas goes back to the spares, replaced or
  evicted bitmaps are closed): Firefox re-sends a canvas source's pixels to the GPU on
  every drawImage and then drops its accelerated canvas to software for good (Mozilla
  bug 2097484; 27 ms of ground, 15 FPS at 1080p on an AMD laptop where Edge ran 50 FPS).
- **Render resolution** (`core/render-scale.js`, pure; main.js): the canvas pixel ratio
  (capped at 1.5) times a factor from 1 down to 0.6, lowered by 15 % when frames average
  1.25x the display's refresh interval (the shortest frame time seen, so a 30 Hz screen
  is not taken for a slow GPU) and fall below 55 FPS, raised by 10 % after 5 s of room,
  never above the scale that was too slow for 30 s. Each step down is a trial: unless
  the next second's frames are 10 % faster, it is undone and none is tried for 2 min.
  (Without that check, Firefox on Windows and the 30 FPS preview pane, whose frame
  timing is irregular, fell to 0.6 for nothing: everything blurred, the debug text too.)
  The canvas context is opaque (`alpha: false`). Measured:
  a full frame at 5160x2160 device px costs ~26 ms of GPU fill for 1.3 ms of JS.
  Tiles are not rendered in a worker: canvas drawing is main-thread here, and the
  gain did not justify it.
- **Ground content** (`ground.js`): areas, waterways, then roads layer by layer
  (sidewalks, footways, casing or bridge parapets, surface, dashed lane markings
  from `lanes`, tunnel walls; lane markings near junctions are clipped against connected
  roads at the same level with a clearance, and bridge strokes stop at their endpoints rather than extending
  round caps onto the approaches), rails and tree rows, then barriers (solid: a light core
  in a dark edge, at least 0.4 m and 2 device px wide; a thin dark line vanished on dark
  ground), tree shadows. Buildings cast no shadow on the ground.
  Draw order per
  frame: ground tiles → skid marks → vehicles → smoke/sparks → tree crowns → buildings →
  debug.
- **Street props** (`world/props.js`, pure; `render/props-render.js`): bodies made from
  the `bench`, `bin` (amenity=waste_basket) and `bollard` (barrier=bollard) points;
  classify.js keeps colour, material and the bench / bollard details. Benches face the
  nearest road or path (or `direction`). Per kind (`PROP_KINDS`, `world/prop-kinds.js`
  with `PROP_CONFIG`): mass, the closing
  speed that tears it off, the share of speed the car keeps then, lift and spin. A bench
  (110 kg) tears off above 2 m/s, the car keeping 88 %; a bin (12 kg) above 0.3 m/s,
  99.5 %, and lands ~24 m away after a hit at 25 m/s (restitution 0.1, a low hop,
  `airDrag` in the air, tumbling on the ground; it flew ~210 m before M15); bollards,
  lamps and traffic lights break away using the same parameters. AI traffic passes through standing bollards
  (they cannot steer around one in a street). Thrown props fly over cars above 1.6 m,
  bounce off walls (collision.js), knock the other props, and benches join
  the cars handed to the pedestrians, with `thrownBy` for the wanted level. Kept by OSM
  id across chunk reloads; when a chunk unloads (loader.js), the props lying in it go
  home if their point is still loaded, else are dropped. Drawn before the cars, flying
  ones after. Standing props are bucketed in 8 m cells for the contact tests. The
  street furniture comes from street-layout.js. Lamp posts, bollards and signals break away (`breakaway`):
  below 5 m/s a wall; above, the lamp falls along the car's way and lies a few meters on
  as debris without collision, the car keeping ~63 % of its speed (the impulse, then
  `kept` 0.72), its felt impact capped at 10 m/s (~5 % damage), a small yaw kick. Race and
  police cars knock them down too (traffic drives through);
  `lampsDown` counts the player's broken posts for the wanted level (`lampHit` 0.15, doubled when
  seen, never past `drivingMaxStars`). The fixed kinds (stop_sign, beacon):
  never torn off, a wall at any speed. Standing furniture is drawn above the cars by
  render/furniture-render.js (long thin shadow, base plate, current traffic light
  colour; lamps outlined, drawn wider than their hitbox, at least 3 device px, with a
  warm halo under the head and a darker, longer shadow); fallen lamps and signals are drawn as
  lying poles below cars on the corresponding road level.
- **Street layout** (`world/street-layout.js`, pure): from the road node index (arms
  per OSM node, 3+ = junction) and the `stop`, `give_way`, `traffic_signals`,
  `crossing` and `street_lamp` points: stop signs and signal poles on the driver's
  left kerb (left-hand traffic) of the approach, stop / give-way / signal lines and
  "STOP" text, zebras with beacons, lamps on lit roads every 32 m away from junctions,
  yellow kerb lines (double on primary / secondary) and white motorway edges, cut at
  junctions and zebras, except where a dual carriageway merges into a single road
  (`world/kerb-clip.js`: every arm within 35° of the road's axis): there the lines run
  on, and near every junction the pieces of a kerb line lying on another road's
  carriageway are removed (the inner lines of the two carriageways used to cross over
  the merged road). `cachedStreetLayout` recomputes when the points or roads lists
  change (~4 ms for 1,200 roads); drive-step.js feeds its furniture to the props, and
  ground.js draws its markings after the layer-0 roads (render/markings-render.js).
  Traffic lights cycle (30 s, axes take turns) for the look only: AI cars do not stop.
- **Road joins** (`world/road-joins.js`, pure; drawn by ground.js): one asphalt colour
  for every class (two greys met in seams and round patches). Ground-level drivable
  roads are stroked with flat ends; each end gets a disc no wider than the road it joins
  (a 7 m street ending on a 6.4 m road bulged out on the far side), dead ends their full
  width, and a sidewalk disc only towards a road with sidewalks. Where a way continues
  into one of another width (plain node, or straight through a junction: ends within
  0.6 rad of opposite), the narrow one widens towards the node over 3x the width
  difference (4 to 15 m). Lane markings are cut 1 m beyond the crossing road's edge at
  junctions. A way ending at a junction on a narrower road (a 9 m entry on a 6 m
  roundabout ring) narrows to that road's width over the same taper length (at most 40 %
  of the way): the taper is drawn and the way stroked short of it (`trimmed`), so its
  square end no longer sticks out across that road. An arm and a ring never pair as a
  straight continuation (the ring widened to the arm into the island). Roundabout
  `islands`: for each ring of ground-level roundabout ways that goes round (oval up to
  30 % allowed), the ring's vertices by angle pulled towards the centre by its half
  width (inner edge) and by 0.45 m more (kerb); render/islands-render.js fills the kerb,
  then grass, or a white painted dome below 2.5 m (mini roundabouts), over the ring's
  inner edge. `cachedRoadJoins` recomputes when the roads list changes; under 1 ms per
  ground tile in Nicosia.
  `tools/junction-sheet.html` (dev only, not in the site build) draws a contact sheet
  of random junctions and roundabouts of the region with the ground renderer
  (`?count=&size=&m=&seed=`, `?only=roundabouts`, or `?lat=&lon=` for one view).
  `tools/render-bench.html` (dev only) runs the game in an iframe at `?lat=&lon=`,
  pans the free camera around a square and measures the real frame rate
  (requestAnimationFrame intervals, so the browser's rasterizing counts) with every
  scenery option on, then each one off, plus an empty-page control (the browser's own
  cap); `&hour=` holds the game clock, `&post=` sends the summary as JSON. Debug mode
  keeps the last frame's raw render costs in `timing.last` (ground, middle, buildings).
- **Surface** (`world/surface.js`, pure): what the player's car is on: the OSM `surface`
  of the road or path under it (untagged: by class, tracks unpaved), else a sidewalk
  (paved) within 4 m of a road edge, else the smallest ground area (grass, sand,
  forest; town areas paved), else bare ground. `SURFACES` gives grip, traction and
  rolling resistance; looked up every 0.1 s (frame.js), eased over 0.25 s and read by
  vehicle-physics.js as `car.surface`. The road line of the HUD names loose surfaces.
  AI cars keep asphalt grip.
- **Trees** (`trees.js`): shadows in the ground tiles, crowns every frame above the cars
  (a car passes under a tree): five lobes around a disc (broadleaved), a smaller darker
  star (conifers: `leaf_type=needleleaved`, pines, cypresses) or eight fronds round a
  trunk (palms: `leaf_type=palm`, Arecaceae...; `treeKind` in classify.js), a darker rim,
  two greens per kind and a highlight, size and angle from the id; the crowns sway in the
  wind (5 % of the radius, own phase), the shadows stay still. The tree list (typed
  array) is rebuilt only when the world's point list changes; one path per pass, no
  per-frame allocation.
- **Scenery** (M16), for a livelier world:
  - `render/ground-detail.js`, baked into the ground tiles (no cost per frame): manholes
    (every ~55 m), repaired patches and cracks (~70 m) on asphalt streets 5 m wide or
    more, seeded by the road id; grass and sand textures as `CanvasPattern`s drawn once
    with vector strokes (8 m, world-anchored, so tiles join); the white lines of car
    park bays.
  - `world/scenery.js` (pure, `cachedScenery` per world lists): café terraces (cafés,
    restaurants, bars... with `outdoor_seating`, untagged ones 60 %): 2-4 tables on the
    pavement between the place and its nearest street within 30 m; surface car parks
    (`parking` untagged or `surface`) filled with back-to-back rows of 2.6 x 5 m bays
    along their longest side, 55 % taken, none on the lanes crossing them; bay footprints
    cannot cross a lot boundary or enclose a hole. Parked cars
    are props (`parked`, 1,150 kg, pushed by any car, `knocksPeople`) fed to
    world/props.js with the street furniture; drawn by props-render.js with sprites.js.
    Police cars (M19, `policeCars`): up to two at the kerb of the street nearest each
    police station within 40 m (buildings used as `police`, police grounds — area cls `police`
    —, `amenity=police` points, one per 80 m), also `parked` props. They are skipped
    where they would leave less than 3.2 m per traffic direction or block another road.
    Central Limassol: ~800 parked cars, ~400 terrace tables. Terrace tables and chairs
    are props too (`terraceProps`: kinds `cafe_table` 22 kg carrying its umbrella,
    `cafe_chair` 5 kg, light and draggy in the air: any car sends them flying, they do
    not knock people down); render/terraces-render.js draws them (through
    props-render.js) under the cars, the umbrellas above them, folded once their table
    was knocked over. Terraces off: those props are never made.
  - `world/birds.js` (pure) + `render/birds-render.js`: pigeon flocks (4-9) at a quarter
    of the benches and every pedestrian square, alive within 160 m of the player only. A
    car within 11 m faster than 1.5 m/s (or within 4 m) scares them: they fly off away
    from it at 7-10 m/s up to 6-12 m, circle 3-5.5 s and glide back to their spot.
    Drawn 1.9x life size, on the ground under the cars, flying above the roofs.
  - `render/shore.js`: surf along every coastline in view, on its sea side (land on the
    left): a wash that swells (5 s) and two broken foam lines drifting along the shore.
  - Scenery options (pause menu > Scenery, `SCENERY_OPTIONS` in ui/settings.js, all on
    by default, each saved): street detail, parked cars, café terraces, trees in the
    wind, pigeons, surf, roof detail, power lines, substations and solar farms, boats.
    A modest computer turns some off.
    Street detail, power line shadows and energy are baked in the ground tiles (main.js clears
    the tiles when they change); parked cars and pylons off are props never made
    (`props.exclude(classes)`, from drive-step.js); the others are skipped in frame.js.
    The options object is replaced on every change, so caches compare it by identity.
  - M19, harbours and energy. Extract: `power=substation|generator|plant` and
    `man_made=pier|breakwater` ways, `leisure=marina` relations (their coastline
    members are also written untagged, so the multipolygon closes). Classes:
    `substation`, `solar` (generator / plant with a solar source; `energyKind`),
    `marina`, `police` areas; `pier` lines (`kind` pier / breakwater, width 3 / 6 m
    unless tagged) or areas (`area=yes`).
    `render/energy-render.js` (tiles, option `energy`): gravel yards inside a dashed
    fence with seeded rows of transformers; solar rows east-west (2 m x 2.4 m panels,
    rows every 4.2 m), whole panels only (`solarPanels`: four corners inside the farm,
    computed once per farm), only those in the tile. `render/boats-render.js`:
    `drawPiers` (tiles, always) and `drawBoats` (frame, option `boats`, under the cars,
    rocking ±2° on a 4.5 s swell). `world/boats.js` (pure, `cachedBoats`): berths along
    both sides of the piers within 60 m of a marina, stern to the pier, 80 % taken,
    only where bow and stern are on sea or water; sail / motor / yacht / dinghy sizes,
    seeded by the pier. Central Limassol Marina: 28 boats.
  - M19b, day and night, markets, kerb parking.
    `gameplay/daylight.js` (pure): the game clock (`state.clock`, created in main.js,
    `?hour=` sets its start, else 10:00), stepped by frame.js while driving: 24 game
    hours in 24 real minutes; darkness 0 by day to 0.66 at night, smoothstep through
    a 1.25 h dusk (from 18:30) and dawn (to 06:15); lights on from 0.12.
    `render/night-render.js` (frame, option `dayNight`, after the street furniture, before the
    birds over the roofs): a veil on an offscreen canvas the screen's size, with
    radial holes under the lamp heads and a headlight beam ahead of every car
    (`fleet.all`): a cone from the nose, 26 m long, ±0.42 rad, fading with the
    distance; drawn over the world; then additive glows (lamps, a shorter beam, tail
    lights, the police's flashing blue / red). No lit windows (removed 2026-12-13).
    `world/market.js` (pure, in `cachedScenery`): stalls (2.6 x 1.8 m, props `stall`
    70 kg, any car knocks them over) on `amenity=marketplace` areas (extracted ways and
    relations; area cls `marketplace`, paved): back-to-back rows along the longest
    side, 80 % taken, wholly inside, at most 60; a marketplace point gets two facing
    rows of 3 along the nearest road. None within 1.5 m of a carriageway. Paphos
    municipal market: 60 stalls. Option `market`.
    `world/kerb-parking.js` (pure, in `cachedScenery`, option `parkedCars`): roads
    carry `parking` ('left' / 'right' / 'both', `kerbParking` in classify.js from
    `parking:<side>` or `parking:lane:<side>`); a car every 6.2 m on those sides, 70 %
    taken, its body over the kerb with 0.7 m on the carriageway (the lanes stay
    clear), not within 9 m of the way's ends, on bridges or tunnels, or across another
    drivable road; facing the traffic of its side (Cyprus drives on the left).
  - M19c. Power poles (`power_pole`, 260 kg) break away like the lamps (any race or
    police car above 6 m/s; the car keeps ~60 %; counted with the lamps for the wanted
    level); frame.js hands the fallen ones (`supportKey` of their home -> fall angle) to
    `drawPower`, which lays the pole along its fall (9 m, cross-arm at the top) and
    hangs the cables of both spans down to that top on the ground. Their baked shadows
    stay. Pylons never move.
    Fishing boats on the beaches (`beachedBoats` in world/boats.js, in `cachedScenery`,
    which now takes the world lines too): every 40 m of coastline next to a sand area,
    30 % taken, bow inland (±20°), wholly on the sand; props `boat` (350 kg, pushed),
    drawn with boats-render.js `drawBoat`; option `boats`.
    Kerb ramps: street-layout.js zebras carry `sidewalk`; markings-render.js draws a
    concrete ramp with red tactile studs on both pavements (option `streetDetail`).
    Flags: `man_made=flagpole` nodes extracted (87 in Cyprus), point cls `flagpole` with
    `flag` (`flagKind`: cyprus, greece, turkey, trnc, eu or '' from the flag tags);
    props `flagpole` (fixed), drawn by furniture-render.js with `render/flags-render.js`:
    a 2.4 x 1.6 m flag streaming downwind (south-west breeze), a travelling wave;
    option `flags`.
- **Effects** (`effects.js`): fixed pools, updated in the simulation step: skid segments
  ring buffer (2000, fade over 25 s, 4 alpha buckets), smoke and spark particles, screen
  shake (view offset only, the camera state is untouched).
- **Vehicles** (`sprites.js`): vector drawings, no images (the art style is vector, not
  pixel art). Per vehicle type a silhouette (`SHAPES`: cabin position, windscreen and rear
  window depth, corner radii, sports stripes, taxi sign, police hood and light bar);
  shadow, tyres, outlined body, side shade, cabin, headlights, tail lights glowing when
  braking. Body color from `vehicle.color` (`CAR_PAINT` names; taxis and police keep
  their livery). The player's career car has a `look` (`hatch`, `panel`, `saloon`,
  `coupe`, and since M19f `citycar`, `pickup`, `estate`, `hothatch`, `suv`, `rally`,
  `roadster`, `muscle`, `gt`, `super`) that replaces the type's silhouette; the extra
  details of those looks (pickup bed, bonnet scoop, roof rails, rally number and lamps,
  open roadster cabin, engine louvres, spare wheel) are in `car-details.js`.
  The car makers' looks (docs/CARS.md, accepted 2026-12-13, not yet sold in the game)
  are 29 more `SHAPES` entries named `maker-model` (`brand-looks.js`): a reused model
  keeps its base silhouette and adds its maker's cue set, a new model has its own; a
  `profile` gives a shaped body outline (flared, wedge, hyper, longtail) instead of the
  rounded box. Only looks with `brand: true` call the extra hooks: `car-brand-details.js`
  (stripes, trim, arches, scoops, louvres, canopy, fins, wings) and `car-lamps.js`
  (eight lamp shapes, placed from half-width tables of the body outline so that no lamp
  ever crosses it). `vehicle.color` may also be a `#rrggbb` hex paint. Dev pages:
  `tools/showroom.html` (every maker and model, large, in several colours) and
  `tools/car-pictures.html` (one picture per model, saved to `docs/cars/` by
  `tools/car_pictures.py`), both fed by `tools/car-makers.js`.
  `state.damage` adds scuffs, a cracked windscreen, a crumpled nose. Buses and trucks
  are drawn by `heavy-sprites.js`: bus liveries (`BUS_LIVERIES`: green town bus, orange
  coast bus, white and blue intercity coach, painted village bus with a loaded roof
  rack), trucks as cab + body (box, tanker, tipper with gravel, flatbed with pallets).
- **Buildings** (`buildings.js`) drawn above vehicles: a virtual camera `cameraHeight`
  = 180 m above the screen center; a roof at height h is the footprint scaled about that
  point by H / (H − h), h drawn as 45 · tanh(h / 45) m (a 170 m tower would otherwise
  lean over half the screen). Walls = quads between footprint and roof, only those
  facing the camera (back walls painted over front ones), batched in 4 shade buckets by
  orientation to the light, buildings farthest from the camera first; then the roofs,
  lowest first. Height order cached per world list; culled with the roof bbox.
  Look from the OSM tags (`classify.js buildingLook`: `kind` = `building=*`, `roof` =
  `roof:shape`, `roofColour`, `wallColour`, `use` = church / mosque / police / amenity
  or shop, `name`; height per type in `BUILDING_TYPE_HEIGHTS` when no height or levels
  are tagged). `roof-look.js` picks the roof colour (tagged, else red tiles on pitched
  roofs and 35 % of untagged houses, glass on greenhouses, metal on warehouses and
  carports, blue-grey on police stations, light concrete elsewhere) and one detail: a
  ridge (gabled) or hips (hipped) with the slope away from the light shaded, a dome on
  churches and mosques, or 1-4 solar water heaters on 65 % of flat residential roofs
  (35-2,500 m² footprints). Walls under tiles stay whitewashed; computed once per
  building (WeakMap).
  Washing lines (`washing-lines.js`, M19d, option `washing`): OSM maps none, so a rule
  places them on 40 % of the flat residential roofs without another detail (40-1,500 m²,
  at least 4 x 4 m, 6 m wide with heaters): 2-3 lines 0.55 m apart between two T posts,
  on the half of the roof away from the heaters, with clothes and sheets (seeded by the
  id hash) and their shadow on the roof; a layout leaving the roof (concave footprint,
  courtyard) drops the building. Layout in the roof frame, cached with the look; drawn
  after the roof detail with one transform per building.
- **Power lines** (`power-render.js`, M17): `power=line` and `minor_line` ways (cls
  `power`, kept by the extract with their `power=tower` / `pole` nodes). Supports at the
  line's vertices lean with height like the buildings (`roofScale`). One cross-arm per
  support, shared by every way through it (`powerArms`, cached per lines list: OSM splits
  lines at some pylons, sometimes drawn in opposite directions): perpendicular to the
  line passing through (its two most opposite neighbours), drawn once. Lattice pylons (24 m,
  four legs from a 3.2 m footing to the cross-arm, 11 m arm, 3 cables), poles (9 m, 2
  cables); cables are quadratic curves through the sagging mid-span point (5 % of the
  span, at most 5 m), drawn after the buildings. Shadows (legs and cables, offset away
  from the light) are baked in the ground tiles. The supports are fixed props
  (`power_tower` 1.6 m, `power_pole` 0.18 m half-size): walls at any speed.
- `camera.js`: `follow()` runs in the render step (it is presentation, and it uses the
  interpolated car pose so it does not jitter). It looks ahead `0.7 s` of velocity (max
  35 m) and zooms from 85 m of visible height at rest to 170 m at 35 m/s: the zoom is set
  in meters of view, so every screen size sees the same area. The player's zoom factors
  (pause menu: "Zoom when stopped", "Zoom at full speed", saved in the settings) divide
  those two views (`camera.zoomRest`, `camera.zoomFast`, set by main.js `applyZoom`).
  Free camera in debug (`C`, `ui/free-camera.js`).
- `minimap.js`: own canvas (sized by the HUD scale; a size change drops the cache), north up; water, parks, buildings, roads rendered into a
  cache covering 1400 m (re-centered when the 500 m view nears its edge, redrawn at most
  once per second when chunks change), player arrow on top.

## Audio (`src/audio/engine-audio.js`)

Procedural, no files. Engine: sawtooth + square one octave down through a low-pass whose
cutoff follows throttle and RPM; RPM from a 5-gear model (`engineRpm`, tested). An
electric car (`car.electric`, Elaia) switches the voices to sine + triangle an octave up,
pitch from the speed (`AUDIO_CONFIG.whine`), quieter. Screech:
looped noise through a band-pass, gain by sideways slip. Crash: noise burst + falling
thump scaled by impact strength, at most one per 0.18 s. The `AudioContext` starts on
the first key press; `N` mutes; the pause menu sets the volume (`setVolume`, on top of
`AUDIO_CONFIG.volume`); suspended while the page is hidden or the game paused.

## Simulation (`src/core/loop.js`)

- Fixed timestep 1/60 s with accumulator; max 5 steps per frame; render interpolates
  between previous and current entity transforms.
- Update order: input → player → AI → physics integrate → collisions → gameplay rules →
  audio. The camera follows in the render step (interpolated poses).
- Input (`core/input.js`): `BINDINGS` maps actions to `KeyboardEvent.code` (physical keys:
  `KeyW` is Z on AZERTY). `action(name)` = held, `actionPressed(name)` = went down since
  the last step.
- `loop.advance(n)` runs n steps at once: automated playtests fast-forward a race
  (an autopilot replacing `input.action` drives the route; the result is deterministic).

## Vehicle physics (`src/entities/vehicle-physics.js`)

Arcade "bicycle" model: velocity split into forward (`vf`) and lateral (`vr`) components
in the car frame. Throttle accelerates (`accel × (1 − accelFade·vf/maxSpeed)`, nothing
past `maxSpeed`; `accelFade` 1 by default, 0.6–0.7 for the electric cars) or brakes when rolling
backwards; the brake key brakes, then reverses up to `maxReverse`. Air drag (∝ v²),
rolling resistance and the handbrake never flip the direction of travel (the car really
stops). Lateral velocity decays as `exp(−grip·dt)`, with a much lower grip while
handbraking → drift. The wheel angle is reduced with speed and turns at a finite rate; the
target yaw rate is `vf·tan(steer)/wheelBase` (× `handbrakeYaw` when handbraking), and the
actual yaw rate follows it smoothly, so impact spin decays naturally. All numbers live in
`VEHICLE_TUNING` per vehicle type (the makers' models: docs/CARS.md). A loose surface
(world/surface.js) lowers grip and traction; `offroad` (the Petra 0.6, the Skiron Evo 0.3)
ignores that share of the loss. `prevX/prevY/prevAngle` are
kept for render interpolation (`lerpTransform`).

## Debugging

- `?debug=1`: FPS, chunk grid with load states, the car's collision box and the wall
  segments near it, speed/slip/yaw/impact readout, `C` toggles a free camera (later: road
  graph, AI targets). `window.__game` exposes `{ state, world, player, camera, input,
  config, loop, startAt, stop, races, records, career, careerControls, settings, pause }`.
  The pause menu's Debug cheats can add $10,000 or repair the current car (both saved),
  clear police, set noon or midnight, and travel to decimal GPS coordinates. GPS travel
  finds a safe vehicle road within 30 m (including private roads and bridges), requires
  the target to be in the loaded region and is unavailable while racing or wanted.
  Use a fixture to avoid changing a real career.
- `?race=<id>`: start at a race of the catalog and enter it at once.
- `?fixture=<name>`: replaces the region with `tests/fixtures/<name>.json` so the game and
  tests run offline and deterministically.

## Deployment (`tools/build_site.py`, `.github/workflows/pages.yml`)

Push to `main` → headless tests (`tools/run_tests.py`) → `build_site.py _site <version>`
→ GitHub Pages. Layout: `index.html` (loader) + `version.json` at the root, every game
file under `v/<version>/`, `tests/index.html` redirecting to `v/<version>/tests/`. The
loader fetches `version.json` with `cache: 'no-store'`, so even a stale cached
`index.html` loads the current release, and a new release never shares a URL with an old
one. Relative imports between modules keep working inside the versioned folder.
- The previous release's folder is published again with the new one (restored from an
  `actions/cache` entry `release-<run>` saved by the previous run): a page left open
  across a deploy keeps loading its lazy files (parser worker, modules) from it. No
  cache entry (first run, evicted after 7 days unused) only means no previous folder.
- Map data: the workflow then runs `tools/fetch_region.py cyprus _site/data/regions/cyprus`
  (Geofabrik extract cached per day with `actions/cache`). The data sits outside the
  versioned folder: releases share it, and `createStaticSource` resolves it relative to
  the page. ~2 500 chunk packs, 328 MB (about 144 MB gzip) on GitHub Pages (1 GB site
  limit); before the packs, 37 600 chunk files.
- Jobs: `test` → `build` (site, map data, `upload-pages-artifact`) → `deploy`
  (`deploy-pages`). Build and deploy are separate jobs: deploy-pages looks the artifact
  up once, without retrying, and the artifact list can lag the upload (4 deploys of 25
  failed with "No artifacts named github-pages" when both ran in one job). A failed
  deploy can be re-run alone ("Re-run failed jobs"); re-running a job that uploads again
  fails on two artifacts. GitHub's own file sync took 14 s to 3 min, once over the
  action's fixed 10 min limit with 37 600 chunk files, hence the packs (2 500 files).

## Performance budget

60 FPS on a mid-range laptop: < 4 ms update, < 8 ms render. Parsing never on the main
thread; collision geometry built in ≤ 3 ms slices. Cull everything outside the camera rect + margin. No per-frame allocations in
physics, collision and rendering loops.

Allocation (`tools/heap_sample.py [url] [seconds] [top]`: Chrome's sampling heap
profiler, collected objects included, so it attributes young garbage to its line;
needs the game served on port 8000). 2026-12-13, fixture, free roam: ~11.6 MB/s sampled
(before the clean-up: 12.1). Map keys of the spatial hash, the prop grid and the ground
tiles are small integers (SMI range, `(cx & 0x7fff) * 32768 + ...`, `tileKey`), not
doubles or strings; no `for...of` on fresh arrays, no spread or sort per frame (tile
eviction loop, insertion sort of the building walls), lamp heads from a pool. What is
left is mostly V8 boxing doubles passed to canvas calls (tree lobes `arc`, ~4 MB/s) and
`Math.hypot`: cheap nursery garbage, and none at all in Firefox (NaN-boxing).
