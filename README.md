# MicroCity

Top-down 2D driving game on real OpenStreetMap data. Search any address and drive there.
Vanilla JavaScript, no build step, no dependencies.

## Run

```
python -m http.server 8000
```

Open http://localhost:8000/ — tests at http://localhost:8000/tests/, or headless with
`python tools/run_tests.py`.

**Play online:** https://benerjo.github.io/microcity/ (deployed on every push to `main`).

## Docs

- [Game design](docs/GAME_DESIGN.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Roadmap](docs/ROADMAP.md) (what is left)
- [Changelog](docs/CHANGELOG.md) (what is done)

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL.
