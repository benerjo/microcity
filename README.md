# MicroCity

Top-down 2D racing game on real OpenStreetMap data of Cyprus. Pick a town or search an
address on the island and race on its real streets.
Vanilla JavaScript, no build step, no dependencies.

![Start menu: the races of each town on the map of Cyprus](docs/screenshots/menu.jpg)

![A street race on the seafront of Limassol, at the start](docs/screenshots/race.jpg)

## Play

Win races to earn money, buy and upgrade cars, and buy garages around the island. Each
tier of races opens when you reach the podium in enough races of the tier below. Street
races are illegal: the police chase reckless drivers, and a busted driver pays a fine.

| Key | Action |
| --- | --- |
| ↑ / W, ↓ / S | Accelerate, brake and reverse |
| ← / A, → / D | Steer |
| Space | Handbrake |
| B | Back on the road |
| R / Backspace | Restart / leave the race |
| M | Map of the island |
| Esc / P | Pause, settings and key bindings |
| N, T | Sound on / off, traffic on / off |

Keyboard only. The keys can be changed in the pause menu.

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

## GitHub Copilot in VS Code

Open the repository in VS Code with GitHub Copilot Chat enabled. Project-wide
instructions are in [`.github/copilot-instructions.md`](.github/copilot-instructions.md).
Select `producer` in the chat agent picker for studio coordination; the other
specialists can also be selected or used as subagents. Project skills include
`/playtest`, `/add-osm-feature` and `/next-milestone`.

Use **Chat: Open Customizations** to inspect the agents, skills and instructions.
Start a new chat after changes and check the available tools: browser interaction and
subagent delegation depend on the session. Claude Code permission settings are not
Copilot security controls; review Copilot's own tool approvals before running commands.

## Docs

- [Game design](docs/GAME_DESIGN.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Roadmap](docs/ROADMAP.md) (what is left)
- [Changelog](docs/CHANGELOG.md) (what is done)
- [Cars](docs/CARS.md) (every car the player can drive)

## License

MicroCity is free software, licensed under the
[GNU General Public License, version 3 or (at your option) any later version](LICENSE)
(`GPL-3.0-or-later`). Every source file carries the GPL notice.

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), under
the [Open Database License](https://opendatacommons.org/licenses/odbl/) (ODbL), not the
GPL.
