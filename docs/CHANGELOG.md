# MicroCity — Changelog

Finished milestones, newest first. Each milestone is one git commit. What is left to do
lives in `ROADMAP.md`; when a milestone is done and verified, its items move here.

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
