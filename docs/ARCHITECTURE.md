# MicroCity — Architecture

Static site, native ES modules, no build. Everything below runs in the browser.

## Data flow

```
address ──Nominatim──▶ lat/lon (origin)
                          │
             chunk grid around player (src/geo/chunks.js)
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
 spatial hash   road graph   ground layer bitmaps   POIs      collision shapes
     │              │              │                 │               │
 collision.js    ai/*        render/ground-layer   missions     entities/*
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

- Endpoints (`ENDPOINTS`), starting from the last one that worked; after a full failed
  pass, exponential backoff, 3 passes max:
  `https://overpass-api.de/api/interpreter`,
  `https://maps.mail.ru/osm/tools/overpass/api/interpreter`,
  `https://overpass.private.coffee/api/interpreter`.
  Checked in M1 (2026-12): kumi.systems and private.coffee answered **HTTP 200 with an HTML
  error page**, so bodies are validated (`parseResponse`: must be JSON with `elements`,
  and a `remark` mentioning an error/timeout is a failure).
- Measured latency: 35–60 s and ~1–1.2 MB per chunk in central Paris.
- One request in flight at a time (global queue). Requests are `POST` with `data=<query>`.
- Query per chunk (bbox is `south,west,north,east`):

```
[out:json][timeout:25];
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
out body;
>;
out skel qt;
```

- `QUERY_VERSION` constant is stored with every cached chunk; a mismatch means refetch.

## Cache (`src/osm/cache.js`)

- IndexedDB database `microcity`, object store `chunks`, key = chunk id.
- Record: `{ id, version, fetchedAt, data }` where `data` is the **raw Overpass JSON**.
- TTL 30 days, then refetch in the background while the stale copy is used.
- Store `places`: recent searched locations. Save game lives in localStorage (small).

## Chunk sources (`src/osm/source.js`)

`loadChunk(key) -> raw Overpass JSON`, two implementations:
- live: cache first (fresh → use; stale → use and refresh in background; missing or other
  `QUERY_VERSION` → download), works without IndexedDB.
- fixture (`?fixture=<name>`): `tests/fixtures/<name>.json` =
  `{ name, description, center: {lat, lon}, chunks: { "<key>": <raw Overpass JSON> } }`.
  Chunks missing from the fixture are empty. `paris-small` = chunks `9771_472` and
  `9771_473` (Le Marais, Place des Vosges).

## Parser (`src/osm/parser.js`, worker in M3)

Pure function `parseOsm(raw, projection)`; runs on the main thread until M3 moves it to
`parser.worker.js` (11–18 ms per dense Paris chunk, measured in M1). Output, per chunk:

- `roads`: `{ id, cls, width, drivable, oneway, layer, bridge, tunnel, name, points, nodes, bbox }`
  (`nodes` = OSM node ids, kept for the road graph).
- `buildings`: `{ id, height, layer, rings, bbox }`. Multipolygon relations are assembled
  from member ways (ring stitching); several outers give several features `r123`, `r123#1`.
- `areas`: `{ id, cls, layer, rings, bbox }` — water, park, grass, forest, sand, parking,
  pitch, pedestrian, landuse.
- `lines`: `{ id, cls, width, points, bbox }` — waterway, rail, barrier (`solid`), tree_row.
- `points`: `{ id, cls, x, y }` — trees, POIs (`kind`, `name`) used by missions.
- `points`/`rings` are `Float32Array [x0, y0, x1, y1, …]` in world meters; rings are
  closed (first point repeated). Features with missing nodes or unclosable rings are dropped.
- In the worker (M3), results are posted with transferable buffers.

Tag → feature class mapping is centralized in `src/osm/classify.js` (pure, unit tested),
including default road widths per `highway` value.

## World (`src/world/`)

- `world.js` owns loaded chunks, de-duplicates features, and exposes queries. It also
  owns `world.obstacles`, the static segment grid: a building's ring edges are added when
  the building first appears and removed when its last chunk goes (owner = feature id).
  M3 adds solid barriers/walls and water outlines to the same grid.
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
- **M1 state**: `ground.js` draws every visible feature each frame from a cached `Path2D`
  per feature (0.5 ms at 2 px/m, 1.9 ms at 0.5 px/m for 2 Paris chunks), `debug.js` draws
  the chunk grid. Fine for a few chunks; replaced by the pre-rendered layer below in M3.
- **Ground layer**: each chunk is pre-rendered once into an offscreen canvas (in the parser
  worker with OffscreenCanvas when available, otherwise on the main thread in idle time):
  areas, water, roads, markings, sidewalks. Drawn per frame as bitmaps → cheap.
  Re-rendered when zoom crosses a level-of-detail threshold.
- **Dynamic layer**: skid marks (ring buffer canvas), vehicles, pedestrians, particles,
  using the sprite atlas (`assets/sprites/atlas.png` + `atlas.json`). Until sprites exist,
  `sprites.js` draws procedural placeholders with the same API.
- **Buildings layer** drawn on top of entities: walls extruded from footprint toward the
  roof, roof offset = (building center − camera center) × height × `PERSPECTIVE`, giving
  the classic GTA-like parallax. Sorted by height, culled by the spatial hash.
- `camera.js`: `follow()` runs in the render step (it is presentation, and it uses the
  interpolated car pose so it does not jitter). It looks ahead `0.7 s` of velocity (max
  35 m) and zooms from 85 m of visible height at rest to 170 m at 35 m/s: the zoom is set
  in meters of view, so every screen size sees the same area. Free camera in debug (`C`).
- `sprites.js`: procedural placeholder car (body, glass, lights, brake lights, shadow).
- `minimap.js`: low-res roads render + markers.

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

## Performance budget

60 FPS on a mid-range laptop: < 4 ms update, < 8 ms render. Parsing never on the main
thread. Cull everything outside the camera rect + margin. No per-frame allocations in
physics, collision and rendering loops.
