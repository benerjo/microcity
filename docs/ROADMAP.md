# MicroCity — Roadmap

What is left to do. Each milestone ends with a runnable, playtested game. When a milestone
is implemented **and** verified (tests pass, playtest OK), move its items to
`CHANGELOG.md` and remove it from here. Estimates assume part-time work with Claude Code.

## M10 — Release (≈ 1 week)  ← next
- [ ] Rival difficulty tuned against human laps (per-tier skill and rubber band are in,
      their numbers are a first guess); traffic lights or stop signs if junction
      priority feels too polite
- [ ] Settings: key rebinding (the pause menu has volume and mute)
- [ ] Balance pass: car types, upgrades, prize money, race difficulty
- [ ] Edge cases: map data missing or failing to load, offline play (service worker?)
- [ ] Performance pass, memory pass (long drives), browser compatibility check
- [ ] README with screenshots
- [ ] Deploy while a page is open: that page keeps the old version, and files it loads
      later from the removed `v/<old>/` folder 404 (the parser worker falls back to the
      main thread; future lazy assets would not). E.g. keep the previous release folder
- [ ] `?race=<id>` (a debug shortcut) enters a locked race and charges its entry fee to
      the real career: skip the lock and the fee for URL-started races, or refuse them
