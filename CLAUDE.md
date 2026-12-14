# MicroCity

A top-down 2D **racing game** played on **real OpenStreetMap data of Cyprus**. The player
arrives on the island and discovers it by driving, the game streams the map around them,
and they race on routes laid on the real street network. Races earn money to buy and
upgrade cars and to buy properties that serve as garages. Pedestrians walk the streets and
the police chase reckless drivers (wanted level). Buildings and the sea are solid.
Not a GTA clone: no missions, deliveries or on-foot play.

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
- **Raw OSM data, served as static chunks.** The map is the Geofabrik extract of Cyprus,
  converted at deploy time by `tools/fetch_region.py` (Python stdlib) into per-chunk OSM
  data under `data/regions/cyprus/`, read by the game's own parser. Never use pre-rendered
  map tiles; no live map API (Overpass) at runtime.
- **Vector art style, not pixel art**: cars, trees, map and UI are drawn as vector shapes
  (Canvas paths); no bitmap sprites, no pixelated scaling.
- **OSM attribution** "© OpenStreetMap contributors" must always be visible in-game (ODbL).
- **License: GPL-3.0-or-later** (`LICENSE`). Every source file (`.js`, `.py`, `.html`,
  `.css`) starts with the GPL notice ending in `SPDX-License-Identifier: GPL-3.0-or-later`
  (after `<!DOCTYPE html>` in HTML): copy it from an existing file into every new one.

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
- Jump into a race: `http://localhost:8000/?race=limassol-seafront` (ids in
  `src/gameplay/race-catalog.js`; `?fixture=paris-small&race=fixture-marais` offline)
- Debug overlay: add `&debug=1` (FPS, chunk grid, collision shapes, road graph)
- Offline fixture (no network): add `&fixture=paris-small` (loads `tests/fixtures/*.json`)
- **Map data first**: `python -I tools/fetch_region.py` downloads the Geofabrik extract
  (at most once a day, kept in `_data/`) and builds `data/regions/cyprus/` (~1 min on all
  cores). Both folders are gitignored; without them the game cannot start.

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
src/app/              game session loading (loader.js), simulation step and render (frame.js)
src/core/             loop, input, events, math (vec2, geometry), seeded rng
src/geo/              projection (lat/lon <-> meters), chunk grid
src/osm/              chunk sources (static region, fixtures), parser worker, tag classification, road graph
src/world/            world state, spatial hash, collision
src/render/           renderer, camera, ground layer, buildings, sprites, minimap
src/entities/         vehicle physics, car, player
src/ai/               race rivals, traffic, pedestrians, police, pathfinding
src/gameplay/         races, wanted level, career, economy (cars, upgrades, properties), save
src/ui/               hud, start screen, pause and map screens, garage
src/audio/            procedural engine / sfx with Web Audio
assets/               static assets loaded by modules (the art itself is vector, drawn in code)
tests/                in-browser test runner, *.test.js, fixtures/
tools/                dev scripts (python, stdlib only): serve.py, run_tests.py,
                      build_site.py, region_tours.py, region_overview.py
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

- Geofabrik: download the extract at most once a day (`fetch_region.py` caches it; the
  deploy workflow caches it per day too), check its `.md5`.
- Bump `FORMAT_VERSION` in `tools/region_extract.py` (and `expandChunk` in the parser)
  whenever the chunk format changes; feature selection lives in `wanted_*()` in
  `tools/region_features.py`. Chunks ship packed 4 x 4 (`tools/region_pack.py`).
- Tests and automated playtests must use fixtures (`?fixture=`), not the live APIs.

## Testing and verification

- Every pure module gets a `tests/<module>.test.js`, registered in `tests/all.js`.
- After a change: open `/tests/` and check the title is `PASS`, then playtest the game
  (`/playtest` skill or the `playtester` agent): no console errors, steady 60 FPS, the
  feature visibly works.
- `window.__game` exposes the live game state (world, player, camera, config) in debug
  mode for automated checks from the browser.

## Studio

The main agent is the **producer** (`.claude/agents/producer.md`, set by `"agent"` in
`.claude/settings.json`): the user talks to it, it delegates to seven studio members in
`.claude/agents/`: `game-designer`, `world-designer`, `ui-designer`, `art-director`,
`tech-lead`, `gameplay-programmer`, `playtester`.
For GitHub Copilot in VS Code, select `producer` in the agent picker. Copilot project
instructions are in `.github/copilot-instructions.md`, and project skills have moved to
`.github/skills/`; their slash commands are no longer installed in `.claude/skills/`.

## Workflow

- Work milestone by milestone from `docs/ROADMAP.md`, which only lists what is left. When a
  milestone is done and verified, move it to `docs/CHANGELOG.md` (newest first, with the
  date and notable measurements/decisions) and remove it from the roadmap.
  `/next-milestone` drives this.
- Git: exactly one commit per milestone, message starting with `Mx:`.
- Keep `docs/ARCHITECTURE.md` in sync when a module's role or a data format changes.
- Prefer small, playable increments: the game must stay runnable after every change.
