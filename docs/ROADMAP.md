# MicroCity — Roadmap

What is left to do. Each milestone ends with a runnable, playtested game. When a milestone
is implemented **and** verified (tests pass, playtest OK), move its items to
`CHANGELOG.md` and remove it from here. Estimates assume part-time work with Claude Code.

Milestone M14 comes from the UI designer and game designer reviews (2026-12-11); their
other proposals (police heat and fine caps, repair pricing, starter garage, reset to
road, DNF, attribution above the map, the race HUD, the start menu on the map, the
career ladder) are done, see `CHANGELOG.md`.

## M14 — Balance and difficulty (≈ 1 week)  ← next
- [ ] Rival difficulty tuned against human laps (per-tier skill, named drivers' styles
      and rubber band are in, their numbers are a first guess); traffic lights or stop
      signs if junction priority feels too polite
- [ ] Balance pass: car types (with the used cars), upgrades, prize money (with the
      first-win bonus and podium minimum), race difficulty of the generated town races

## M15 — Release (≈ 1 week)
- [ ] Edge cases: offline play (service worker?); a chunk failing mid-drive
- [ ] Performance pass, memory pass (long drives), browser compatibility check
- [ ] README with screenshots
- [ ] Deploy while a page is open: that page keeps the old version, and files it loads
      later from the removed `v/<old>/` folder 404 (the parser worker falls back to the
      main thread; future lazy assets would not). E.g. keep the previous release folder
