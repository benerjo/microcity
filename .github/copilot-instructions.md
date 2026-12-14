# MicroCity

MicroCity is a top-down 2D racing game on real OpenStreetMap data of Cyprus.
Players drive and race to earn money for cars, upgrades and garages. It is not a
GTA clone: no missions, deliveries or on-foot play.

Read `docs/GAME_DESIGN.md`, `docs/ARCHITECTURE.md`, `docs/ROADMAP.md` and
`docs/CHANGELOG.md` as relevant to the task.

## Constraints

- Use HTML, CSS and vanilla JavaScript: native ES modules, Canvas 2D, Web Workers,
  IndexedDB, Web Audio and Fetch. No frameworks, libraries, CDN scripts, npm, Node,
  package manager, bundler or application build step.
- Use English for identifiers, comments, documentation, UI and commit messages.
  The game is keyboard-only and uses vector art, not bitmap sprites or pixel art.
- Show "© OpenStreetMap contributors" in-game at all times. Every new `.js`, `.py`,
  `.html` or `.css` file must start with the existing GPL notice and
  `SPDX-License-Identifier: GPL-3.0-or-later` (after `<!DOCTYPE html>` in HTML).
- Use static chunks from the Geofabrik Cyprus extract, converted by
  `tools/fetch_region.py`; no pre-rendered map tiles or runtime Overpass queries.
  The extract is cached and downloaded at most once a day; verify its `.md5`.
- Keep deployment URLs relative for GitHub Pages. Load assets relative to their
  module with `new URL(..., import.meta.url)`, not relative to the page. Game files
  are loaded through modules, not directly from `index.html`.

## Development

- Run `python tools/serve.py 8000`; do not use `python -m http.server`, which may
  serve stale cached modules. Run the tests with `python tools/run_tests.py` or open
  `http://localhost:8000/tests/` and check for `PASS`.
- For automated testing and playtesting use `?fixture=paris-small`; use
  `&race=fixture-marais` for an offline race and `&debug=1` for `window.__game`.
  Driving, crashes and spending money on Cyprus URLs affect the user's real save:
  only look around there. Never stop a program you did not start.
- `python -I tools/fetch_region.py` generates the ignored Cyprus data when needed.
  The optional deployment check is `python tools/build_site.py _site test-1`,
  served with `python tools/serve.py 8001 _site`.
- Use named exports and explicit `.js` import extensions. Keep modules focused and
  under approximately 400 lines. Use meters, seconds and radians; x points east,
  y south, and positive angles turn clockwise.
- Gameplay runs at a fixed 1/60 s step, not in the render path. Keep pure logic free
  of DOM access, avoid allocations in hot loops, and use `src/core/rng.js` for seeded
  randomness. Put gameplay tunables in a module-level CONFIG/TUNING object and add
  JSDoc types to public functions.
- Add focused tests for changed pure logic and register new test modules in
  `tests/all.js`. Run the relevant tests and playtest visible or gameplay changes;
  report checks that could not be performed.
- Feature selection is in `tools/region_features.py`. If the chunk format changes,
  update `FORMAT_VERSION` in `tools/region_extract.py` and `expandChunk` in the
  parser. Keep `docs/ARCHITECTURE.md` current when a module role or format changes.
- Work in small, playable increments. When a roadmap milestone is complete and
  verified, move it from `docs/ROADMAP.md` to the top of `docs/CHANGELOG.md` with
  the date and noteworthy decisions. Commit or push only when the user asks; use
  one commit per milestone with a message starting with `Mx:`.

## Studio

The project has specialist agents in `.claude/agents/`, a VS Code-supported agent
location. Select `producer` in the agent picker for studio coordination; selecting
it is manual, not a project-wide default. The project skills are in `.github/skills/`
and include `/playtest`, `/add-osm-feature` and `/next-milestone`.
