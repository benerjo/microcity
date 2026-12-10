# MicroCity — Roadmap

What is left to do. Each milestone ends with a runnable, playtested game. When a milestone
is implemented **and** verified (tests pass, playtest OK), move its items to
`CHANGELOG.md` and remove it from here. Estimates assume part-time work with Claude Code.

## M9 — Polish & release (≈ 1 week)  ← next
- [ ] Career follow-ups: property markers on the minimap, a silhouette per car model (the
      saloon and the van share the AI cars' look), damage shown on the car, a way to
      start a new career (menu)
- [ ] Split `main.js` (~500 lines, over the ~400 guideline): bootstrap and loading apart
      from the frame loop
- [ ] Rival difficulty per race tier (skills, rubber band), tuned against human laps;
      traffic lights or stop signs if junction priority feels too polite
- [ ] Main menu, pause menu, settings (volume, key rebinding), credits
- [ ] Balance pass: car types, upgrades, prize money, race difficulty
- [ ] Edge cases: map data missing or failing to load, offline play (service worker?)
- [ ] Performance pass, memory pass (long drives), browser compatibility check
- [ ] README with screenshots; static hosting (e.g. GitHub Pages)
- [ ] Deploy while a page is open: that page keeps the old version, and files it loads
      later from the removed `v/<old>/` folder 404 (the parser worker falls back to the
      main thread; future lazy assets would not). E.g. keep the previous release folder
