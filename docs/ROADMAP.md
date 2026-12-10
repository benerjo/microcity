# MicroCity — Roadmap

What is left to do. Each milestone ends with a runnable, playtested game. When a milestone
is implemented **and** verified (tests pass, playtest OK), move its items to
`CHANGELOG.md` and remove it from here. Estimates assume part-time work with Claude Code.

## M11 — Release (≈ 1 week)  ← next
- [ ] Rival difficulty tuned against human laps (per-tier skill and rubber band are in,
      their numbers are a first guess); traffic lights or stop signs if junction
      priority feels too polite
- [ ] Balance pass: car types, upgrades, prize money, race difficulty
- [ ] Edge cases: offline play (service worker?); a chunk failing mid-drive
- [ ] Performance pass, memory pass (long drives), browser compatibility check
- [ ] README with screenshots
- [ ] Deploy while a page is open: that page keeps the old version, and files it loads
      later from the removed `v/<old>/` folder 404 (the parser worker falls back to the
      main thread; future lazy assets would not). E.g. keep the previous release folder
