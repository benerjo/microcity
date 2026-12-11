# MicroCity — Roadmap

What is left to do. Each milestone ends with a runnable, playtested game. When a milestone
is implemented **and** verified (tests pass, playtest OK), move its items to
`CHANGELOG.md` and remove it from here. Estimates assume part-time work with Claude Code.

Milestones M12–M13 come from the UI designer and game designer reviews (2026-12-11);
their first proposals (police heat and fine caps, repair pricing, starter garage,
reset to road, DNF, attribution above the map) and the race HUD (M11) are done, see
`CHANGELOG.md`.

## M12 — Start menu on the map (≈ 1 week)  ← next
- [ ] The menu is the island map (vector, reusing the map screen rendering) behind a
      card; race pins coloured by tier and state (locked, new, podium, won)
- [ ] Arrow keys move between races, Enter starts; focus starts on the first unlocked
      race; locked races dimmed with what unlocks them, not selectable; one yellow
      focus ring on every control; styled buttons (no browser defaults)
- [ ] Race card: length, type and mode, laps, rivals' tier, fee and prizes for 1st–3rd,
      best time and position, what it unlocks; a small vector route preview
- [ ] "Continue" (last garage or last place, saved in the career) and a highlighted
      "Start here" race on the first launch
- [ ] Free roam as a secondary tab: towns, owned garages, address search
- [ ] Named rivals: a roster per tier (name, car model, skill, e.g. "Andreas, saloon,
      aggressive", new `ai/rival-roster.js`), shown in the standings and on race cards

## M13 — Career ladder and content (≈ 1 week)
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
