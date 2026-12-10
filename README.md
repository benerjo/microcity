# MicroCity

Top-down 2D racing game on real OpenStreetMap data of Cyprus. Pick a town or search an
address on the island and race on its real streets.
Vanilla JavaScript, no build step, no dependencies.

## Run

```
python -I tools/fetch_region.py
python tools/serve.py 8000
```

The first command downloads the Cyprus extract from Geofabrik (38 MB, at most once a day)
and builds the map data in `data/regions/cyprus/` (about a minute, on all CPU cores).

Open http://localhost:8000/ — tests at http://localhost:8000/tests/, or headless with
`python tools/run_tests.py`.

**Play online:** https://benerjo.github.io/microcity/ (deployed on every push to `main`).

## Docs

- [Game design](docs/GAME_DESIGN.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Roadmap](docs/ROADMAP.md) (what is left)
- [Changelog](docs/CHANGELOG.md) (what is done)

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL.
