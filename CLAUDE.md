# MicroCity

A top-down 2D driving game (in the spirit of the first GTA games) played on **real
OpenStreetMap data**. The player searches an address, the game downloads the raw OSM data
around it, and the player drives freely through the real streets. Buildings are solid.

Target: a playable prototype first, then an indie-quality game (~1–2 months of work).
See `docs/GAME_DESIGN.md` (what), `docs/ARCHITECTURE.md` (how), `docs/ROADMAP.md` (what is left),
`docs/CHANGELOG.md` (what is done).

## Hard constraints (do not break)

- **HTML + vanilla JavaScript only.** Native ES modules, Canvas 2D, Web Workers, IndexedDB,
  Web Audio, Fetch. No frameworks, no libraries, no CDN scripts.
- **No npm / node / bundler / build step.** Never create `package.json`, never run `npm`,
  `npx`, `yarn`, `pnpm`. The repo must run as-is from a static file server.
- **English everywhere**: identifiers, comments, docs, UI text, commit messages.
- **Keyboard only** (PC). No gamepad / touch code.
- **Raw OSM data, cached locally.** Download raw OSM JSON from the Overpass API and cache it
  in the player's browser (IndexedDB). Never use pre-rendered map tiles.
- **OSM attribution** "© OpenStreetMap contributors" must always be visible in-game (ODbL).

## Running

```
python tools/serve.py 8000
```

(`tools/serve.py` = static server with `Cache-Control: no-store`; plain
`python -m http.server` lets the browser mix cached old modules with new ones.)

- Game: http://localhost:8000/
- Tests: http://localhost:8000/tests/ (page title becomes `PASS n` or `FAIL n`)
- Tests headless (same as CI): `python tools/run_tests.py` (exit code 1 on failure)
- Skip the menu: `http://localhost:8000/?lat=48.8584&lon=2.2945`
- Debug overlay: add `&debug=1` (FPS, chunk grid, collision shapes, road graph)
- Offline fixture (no network): add `&fixture=paris-small` (loads `tests/fixtures/*.json`)

In the Claude desktop app, use `preview_start` with the `microcity` config from
`.claude/launch.json` instead of running the server through Bash.

## Deployment

Every push to `main` runs `.github/workflows/pages.yml`: headless tests, then publication
to GitHub Pages at https://benerjo.github.io/microcity/ (game) and `/microcity/tests/`.
The site is served from a sub-path, so **all URLs must stay relative** (no leading `/`).

**Versioned files**: `tools/build_site.py` puts every game file under
`v/<run number>-<commit>/` (`styles.css`, `src/`, `assets/`, `tests/`), so each release
has new URLs and browsers never mix cached files of two releases. Only `index.html` (a
small loader) and `version.json` sit at the root: the loader reads `version.json` with
`cache: 'no-store'` and loads `styles.css` and `src/main.js` from that folder. In the
repository `version.json` is `{ "version": null }` and everything loads from the root.
Consequences for code:
- Never load game files from `index.html` directly; add them to the modules.
- Load assets relative to the module (`new URL('../../assets/x.png', import.meta.url)`),
  never relative to the page, or they would miss the versioned folder.
- Try a build locally: `python tools/build_site.py _site test-1`, then the
  `microcity-site` launch config (port 8001).

## Project layout

```
index.html            entry page: canvas, HUD, start menu, attribution
src/main.js           bootstrap: reads URL params, wires modules, starts the loop
src/core/             loop, input, events, math (vec2, geometry), seeded rng
src/geo/              projection (lat/lon <-> meters), chunk grid
src/osm/              overpass client, IndexedDB cache, parser worker, tag classification, road graph
src/world/            world state, spatial hash, collision
src/render/           renderer, camera, ground layer, buildings, sprites, minimap
src/entities/         vehicle physics, car, pedestrian, player
src/ai/               traffic, pedestrians, police, pathfinding
src/gameplay/         missions, wanted level, economy, save
src/ui/               hud, menus, nominatim address search
src/audio/            procedural engine / sfx with Web Audio
assets/sprites/       pixel-art atlas (png + json), built by tools/make_sprites.py
tests/                in-browser test runner, *.test.js, fixtures/
tools/                dev scripts (python, stdlib only): serve.py, run_tests.py,
                      build_site.py, make_sprites.py
docs/                 design, architecture, roadmap, changelog
```

## Code conventions

- ES modules with explicit `.js` extensions in imports; named exports, no default exports.
- One responsibility per module; keep files under ~400 lines.
- Plain classes and plain objects; composition over inheritance; no ECS framework.
- **Units: meters, seconds, radians.** World axes: `x` = east, `y` = south (matches canvas).
  Angle 0 points east, positive angles turn clockwise on screen.
- Simulation runs at a **fixed timestep of 1/60 s** (`src/core/loop.js`); rendering
  interpolates. Never put gameplay logic in the render path.
- Pure logic (math, geometry, projection, parsing, physics, pathfinding) must not touch the
  DOM so it can be unit tested and run in workers.
- No allocations in hot loops (per-frame, per-entity): reuse vectors/arrays.
- Randomness through `src/core/rng.js` (seeded) so AI and spawns are reproducible.
- JSDoc type comments on public functions (`@param`, `@returns`); no TypeScript.
- Tunable gameplay numbers live in a `CONFIG`/`TUNING` object at the top of the module
  that owns them, never as magic numbers buried in code.

## OSM / network rules

- Overpass: one request at a time, retry with backoff, fall back between endpoints listed in
  `src/osm/overpass.js`. Fetch per chunk (see ARCHITECTURE), never huge bounding boxes.
- Nominatim: max 1 request per second, search only on submit (no autocomplete).
- Bump `QUERY_VERSION` in `src/osm/overpass.js` whenever the Overpass query changes so
  cached chunks are invalidated.
- Tests and automated playtests must use fixtures (`?fixture=`), not the live APIs.

## Testing and verification

- Every pure module gets a `tests/<module>.test.js`, registered in `tests/all.js`.
- After a change: open `/tests/` and check the title is `PASS`, then playtest the game
  (`/playtest` skill or the `playtester` agent): no console errors, steady 60 FPS, the
  feature visibly works.
- `window.__game` exposes the live game state (world, player, camera, config) in debug
  mode for automated checks from the browser.

## Workflow

- Work milestone by milestone from `docs/ROADMAP.md`, which only lists what is left. When a
  milestone is done and verified, move it to `docs/CHANGELOG.md` (newest first, with the
  date and notable measurements/decisions) and remove it from the roadmap.
  `/next-milestone` drives this.
- Git: exactly one commit per milestone, message starting with `Mx:`.
- Keep `docs/ARCHITECTURE.md` in sync when a module's role or a data format changes.
- Prefer small, playable increments: the game must stay runnable after every change.
