# MicroCity — Architecture

Static site, native ES modules, no build. Everything below runs in the browser.

## Data flow

```
address ──Nominatim──▶ lat/lon (origin)
                          │
             chunk grid around player + ahead (src/world/streamer.js, src/geo/chunks.js)
                          │ missing chunk?
          IndexedDB cache ◀──hit── src/osm/cache.js
                          │ miss
                  Overpass API (src/osm/overpass.js) ── raw OSM JSON ──▶ cache
                          │
            parser worker (src/osm/parser.worker.js)
            raw OSM ──▶ classified features in world meters
                          │ transferable typed arrays
                    World (src/world/world.js)
     ┌──────────────┬──────────────┼───────────────┬───────────────┐
 obstacle grid  road graph   ground tiles          POIs      collision shapes
 (obstacles.js)     │        (render/ground-tiles)   │               │
 collision.js    ai/*                            missions     entities/*
```

## Coordinate system (`src/geo/projection.js`)

- The **origin** is the searched location. All world coordinates are meters relative to it.
- Local equirectangular projection:
  `x = (lon - lon0) * K * cos(lat0)`, `y = -(lat - lat0) * K`, with
  `K = 6378137 * PI / 180` meters per degree. `x` = east, `y` = south (canvas orientation).
- Error stays well under 1% within ~20 km of the origin, which is fine for a driving game.
  If the player drives much further, a later milestone may re-center the origin.

## Chunks (`src/geo/chunks.js`)

- Fixed geographic grid of `CHUNK_DEG = 0.005°` (≈ 555 m north-south, ≈ 350 m east-west at
  50°N). Chunk id: `"${floor(lat / CHUNK_DEG)}_${floor(lon / CHUNK_DEG)}"`.
  The grid is independent of the origin so cached chunks are reusable across sessions.
- Load radius: chunks overlapping a box of `LOAD_RADIUS_M` around the player are requested,
  nearest first; chunks beyond `UNLOAD_RADIUS_M` are dropped from memory (not from cache).
- A way that crosses chunk borders is returned by both chunks: the world de-duplicates
  features by OSM id (`w123`, `r456`).

## Overpass client (`src/osm/overpass.js`)

- Endpoints (`ENDPOINTS`): `maps.mail.ru`, `overpass-api.de`, `overpass.private.coffee`.
  Each request starts from the last endpoint that worked, remembered across sessions in
  `localStorage` (`microcity.overpass.endpoint`). After a full failed pass: backoff
  2, 4, 8, 16 s (5 passes, ~30 s), because the public servers often all fail at once for
  a few seconds (504/502 within 0.1–0.6 s).
- Bodies are validated (`parseResponse`: must be JSON with `elements`, a `remark`
  mentioning an error/timeout is a failure): kumi.systems and private.coffee answered
  **HTTP 200 with an HTML error page**.
- Measured 2026-12-09 for one Paris chunk: mail.ru 9 s, overpass-api.de 28–46 s (its status
  page reported the developer's IP as banned); one request for 4 chunks: 44 s. ~180 KB
  gzipped per chunk: the wait is server time, not transfer.
- Up to 2 requests in flight (the per-IP slot limit), FIFO; a finished request hands its
  slot to the next waiting one. Requests are `POST` with `data=<query>`.
- Query per request (bbox is `south,west,north,east`, usually a 2×2 chunk block):

```
[out:json][timeout:60];
(
  way["highway"]({{bbox}});
  way["building"]({{bbox}});      relation["building"]({{bbox}});
  way["natural"]({{bbox}});       relation["natural"="water"]({{bbox}});
  way["landuse"]({{bbox}});       way["leisure"]({{bbox}});
  way["waterway"]({{bbox}});      way["railway"]({{bbox}});
  way["barrier"]({{bbox}});       way["amenity"="parking"]({{bbox}});
  node["natural"="tree"]({{bbox}});
  node["amenity"]({{bbox}});      node["shop"]({{bbox}});
);
out geom qt;
```

`out geom` puts coordinates and `bounds` on every way and relation member, so no
recursion (`>`) is needed and a response can be split per chunk by bounds.

- `QUERY_VERSION` constant is stored with every cached chunk; a mismatch means refetch.

## Cache (`src/osm/cache.js`)

- IndexedDB database `microcity`, object store `chunks`, key = chunk id.
- Record: `{ id, version, fetchedAt, data }` where `data` is the **raw Overpass JSON**.
- TTL 30 days, then refetch in the background while the stale copy is used.
- Store `places`: recent searched locations. Save game lives in localStorage (small).

## Chunk sources (`src/osm/source.js`)

`loadChunks(keys, onChunk, onError)`: delivers each chunk as soon as it is available.
- live: cache first (fresh → deliver now; stale → deliver and refresh in background;
  missing or other `QUERY_VERSION` → download), works without IndexedDB. Missing chunks
  are grouped by `planBatches` into one request per 2×2 block of the chunk grid
  (nearest block first); `splitByChunks` cuts each response back into per-chunk records
  (nodes by position, ways/relations by `bounds`, so border features go to both chunks).
- fixture (`?fixture=<name>`): `tests/fixtures/<name>.json` =
  `{ name, description, center: {lat, lon}, chunks: { "<key>": <raw Overpass JSON> } }`.
  Chunks missing from the fixture are empty. `paris-small` = chunks `9771_472` and
  `9771_473` (Le Marais, Place des Vosges), in `out geom` format.

## Streaming (`src/world/streamer.js`)

- `wantedChunks`: chunks overlapping a 400 m square half-size around the player, nearest
  first, then chunks within 250 m of a prefetch point (position + 6 s of velocity, at most
  300 m ahead). Checked every 0.5 s (`CONFIG.streamIntervalS` in `main.js`); with the free
  camera, around the camera.
- Unload when the square distance to the chunk edge exceeds 800 m (hysteresis against
  load/unload flapping at a border). Each load carries a token: a chunk unloaded while
  downloading or parsing is dropped when it arrives. Failed chunks retry after 30 s.
- Pipeline: `source.loadChunks` → `parser.parse` (worker) → `world.addChunk` →
  `onLoaded` (spawn, ground tile invalidation). Indicator "Loading map (n)…" top-right.
- Limit (measured 2026-12-09): a new area costs 10–50 s per 2×2 block from public
  Overpass servers, so driving at 90 km/h into never-visited streets outruns the
  download; cached areas stream instantly.

## Parser (`src/osm/parser.js`, `parser.worker.js`, `parser-client.js`)

Pure function `parseOsm(raw, projection)`. Reads both `out geom` (coordinates inline;
relation members get synthetic negative node ids per distinct coordinate so rings can be
stitched) and the older `out body; >; out skel` format. Runs in a module worker
(`parser.worker.js`, 11–18 ms per dense chunk) through `createParser(origin)`
(`parser-client.js`), which falls back to the main thread if workers fail. Output, per chunk:

- `roads`: `{ id, cls, width, drivable, oneway, layer, bridge, tunnel, passage, lanes, sidewalk, name, points, nodes, bbox }`
  (`passage` = `tunnel=building_passage` or `covered=yes`; `lanes` from the tag or the
  width; `sidewalk` from `sidewalk=*` or the class)
  (`nodes` = OSM node ids, kept for the road graph).
- `buildings`: `{ id, height, layer, rings, bbox }`. Multipolygon relations are assembled
  from member ways (ring stitching); several outers give several features `r123`, `r123#1`.
- `areas`: `{ id, cls, layer, rings, bbox }` — water, park, grass, forest, sand, parking,
  pitch, pedestrian, landuse.
- `lines`: `{ id, cls, width, points, bbox }` — waterway, rail, barrier (`solid`), tree_row.
- `points`: `{ id, cls, x, y }` — trees, POIs (`kind`, `name`) used by missions.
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
  opened by drivable building passages and by roads at another layer ≥ 0; water areas by
  bridges; barriers (walls, fences, hedges…) by drivable non-tunnel roads (gates sit on
  the road). Underground ramps keep the building wall (entrance blocked). `carve` cuts
  openings of road width + 1 m per side (wider for oblique crossings, max 30 m), with road
  ends extended 3 m because bridge ways often stop exactly on the bank.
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
- `spawn.js`: `findRoadSpawn` puts a vehicle on the closest drivable road to a point
  (excluding tunnels and negative layers, which often run under buildings), aligned with
  the road (reversed for `oneway=-1`), at the first candidate where the box is free.

## Road graph (`src/osm/roadgraph.js`)

- Nodes = OSM nodes shared by ≥ 2 drivable ways or way endpoints; edges = way segments
  between them, with length, oneway, speed class, lane count.
- Graph merges across chunks as they load (shared OSM node ids).
- Used by traffic AI (lane following), police pursuit and mission routing (A*).

## Rendering (`src/render/`)

- Canvas 2D, single visible canvas, device-pixel-ratio aware.
- **Ground layer** (`ground-tiles.js`): `ground.js` (vector drawing with a cached `Path2D`
  per feature) is rendered into 512 px world tiles at a power-of-two scale ≥ the screen
  scale (LOD), 3 tiles per frame, LRU of 48 tiles (~1 MB each); a 1 px border overlaps
  neighbors so no seams show. While a visible tile is missing the frame draws vectors.
  Tiles over a chunk that loads or unloads (+30 m) are invalidated. Measured: 0.1 ms of
  main-thread time per frame vs 0.3–0.5 ms for vectors (Paris fixture).
  Tiles are not rendered in a worker: canvas drawing is main-thread here, and the
  gain did not justify it.
- **Ground content** (`ground.js`): areas, waterways, then roads layer by layer (bridge
  shadow, sidewalks, footways, casing or bridge parapets, surface, dashed lane markings
  from `lanes`, tunnel walls), barriers, building shadows, trees (atlas sprites, circles
  before the atlas loads). Draw order per frame: ground tiles → skid marks → vehicles →
  smoke/sparks → buildings → debug.
- **Effects** (`effects.js`): fixed pools, updated in the simulation step: skid segments
  ring buffer (2000, fade over 25 s, 4 alpha buckets), smoke and spark particles, screen
  shake (view offset only, the camera state is untouched).
- **Sprites** (`atlas.js`, `sprites.js`): `assets/sprites/atlas.json` + `atlas.png`,
  generated by `tools/make_sprites.py` from pixel art in text (1 px ≈ 0.25 m, vehicles
  face east). Frames `car.<type>` and `tree.<n>`, drawn without smoothing, stretched to
  the vehicle size. Brake lights and shadows are drawn procedurally; without the atlas,
  `drawCar` draws a procedural car.
- **Buildings** (`buildings.js`) drawn above vehicles: a virtual camera `cameraHeight`
  = 180 m above the screen center; a roof at height h is the footprint scaled about that
  point by H / (H − h) (h clamped to 0.6 H). Walls = quads between footprint and roof,
  batched in 4 shade buckets by orientation to the light; walls facing away end up under
  the roof, drawn last. Sorted by height (cached per world list), culled with the roof
  bbox.
- `camera.js`: `follow()` runs in the render step (it is presentation, and it uses the
  interpolated car pose so it does not jitter). It looks ahead `0.7 s` of velocity (max
  35 m) and zooms from 85 m of visible height at rest to 170 m at 35 m/s: the zoom is set
  in meters of view, so every screen size sees the same area. Free camera in debug (`C`).
- `minimap.js`: own 180 px canvas, north up; water, parks, buildings, roads rendered into a
  cache covering 1400 m (re-centered when the 500 m view nears its edge, redrawn at most
  once per second when chunks change), player arrow on top.

## Audio (`src/audio/engine-audio.js`)

Procedural, no files. Engine: sawtooth + square one octave down through a low-pass whose
cutoff follows throttle and RPM; RPM from a 5-gear model (`engineRpm`, tested). Screech:
looped noise through a band-pass, gain by sideways slip. Crash: noise burst + falling
thump scaled by impact strength, at most one per 0.18 s. The `AudioContext` starts on
the first key press; `N` mutes; suspended while the page is hidden.

## Simulation (`src/core/loop.js`)

- Fixed timestep 1/60 s with accumulator; max 5 steps per frame; render interpolates
  between previous and current entity transforms.
- Update order: input → player → AI → physics integrate → collisions → gameplay rules →
  audio. The camera follows in the render step (interpolated poses).
- Input (`core/input.js`): `BINDINGS` maps actions to `KeyboardEvent.code` (physical keys:
  `KeyW` is Z on AZERTY). `action(name)` = held, `actionPressed(name)` = went down since
  the last step.

## Vehicle physics (`src/entities/vehicle-physics.js`)

Arcade "bicycle" model: velocity split into forward (`vf`) and lateral (`vr`) components
in the car frame. Throttle accelerates (`accel × (1 − vf/maxSpeed)`) or brakes when rolling
backwards; the brake key brakes, then reverses up to `maxReverse`. Air drag (∝ v²),
rolling resistance and the handbrake never flip the direction of travel (the car really
stops). Lateral velocity decays as `exp(−grip·dt)`, with a much lower grip while
handbraking → drift. The wheel angle is reduced with speed and turns at a finite rate; the
target yaw rate is `vf·tan(steer)/wheelBase` (× `handbrakeYaw` when handbraking), and the
actual yaw rate follows it smoothly, so impact spin decays naturally. All numbers live in
`VEHICLE_TUNING` per vehicle type (only `compact` so far). `prevX/prevY/prevAngle` are
kept for render interpolation (`lerpTransform`).

## Debugging

- `?debug=1`: FPS, chunk grid with load states, the car's collision box and the wall
  segments near it, speed/slip/yaw/impact readout, `C` toggles a free camera (later: road
  graph, AI targets). `window.__game` exposes `{ state, world, player, camera, input,
  config, loop, startAt }`.
- `?fixture=<name>`: replaces the Overpass client with `tests/fixtures/<name>.json` so the
  game and tests run offline and deterministically.

## Deployment (`tools/build_site.py`, `.github/workflows/pages.yml`)

Push to `main` → headless tests (`tools/run_tests.py`) → `build_site.py _site <version>`
→ GitHub Pages. Layout: `index.html` (loader) + `version.json` at the root, every game
file under `v/<version>/`, `tests/index.html` redirecting to `v/<version>/tests/`. The
loader fetches `version.json` with `cache: 'no-store'`, so even a stale cached
`index.html` loads the current release, and a new release never shares a URL with an old
one. Relative imports between modules keep working inside the versioned folder.

## Performance budget

60 FPS on a mid-range laptop: < 4 ms update, < 8 ms render. Parsing never on the main
thread; collision geometry built in ≤ 3 ms slices. Cull everything outside the camera rect + margin. No per-frame allocations in
physics, collision and rendering loops.
