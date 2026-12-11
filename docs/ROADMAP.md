# MicroCity — Roadmap

What is left to do. Each milestone ends with a runnable, playtested game. When a milestone
is implemented **and** verified (tests pass, playtest OK), move its items to
`CHANGELOG.md` and remove it from here. Estimates assume part-time work with Claude Code.

Milestone M13 comes from the UI designer and game designer reviews (2026-12-11);
their first proposals (police heat and fine caps, repair pricing, starter garage,
reset to road, DNF, attribution above the map), the race HUD (M11) and the start menu
on the map (M12) are done, see `CHANGELOG.md`.

## M13 — Career ladder and content (≈ 1 week)  ← next
- [ ] First win of each race pays a one-off bonus (e.g. 2× the prize), replays the
      normal prize; a podium pays at least its own typical repair
- [ ] Cheap used cars ($2–3k) so the first purchase is not 11 wins away
- [ ] Properties with a role: races in the town of an owned property cost half the
      fee and show on the map
- [ ] More races per town (3–4), generated at build time like `region_tours.py`
- [ ] Rival difficulty tuned against human laps (per-tier skill and rubber band are in,
      their numbers are a first guess); traffic lights or stop signs if junction
      priority feels too polite
- [ ] Balance pass: car types, upgrades, prize money, race difficulty

## M14 — Release (≈ 1 week)
- [ ] Edge cases: offline play (service worker?); a chunk failing mid-drive
- [ ] Performance pass, memory pass (long drives), browser compatibility check
- [ ] README with screenshots
- [ ] Deploy while a page is open: that page keeps the old version, and files it loads
      later from the removed `v/<old>/` folder 404 (the parser worker falls back to the
      main thread; future lazy assets would not). E.g. keep the previous release folder
