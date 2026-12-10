# MicroCity — Roadmap

What is left to do. Each milestone ends with a runnable, playtested game. When a milestone
is implemented **and** verified (tests pass, playtest OK), move its items to
`CHANGELOG.md` and remove it from here. Estimates assume part-time work with Claude Code.

## M6 — Rivals & traffic (≈ 5 days)  ← next
- [ ] AI rivals: racing line along the route, corner braking, overtaking,
      difficulty-tuned rubber banding, live race positions in the HUD
- [ ] Vehicle vs vehicle collisions (OBB vs OBB with impulses)
- [ ] Optional civilian traffic: lane following on the correct side, oneway,
      car-following, spawn/despawn around the player

## M7 — Pedestrians & police (≈ 1 week)
- [ ] Pedestrian sprites with walk animation, sidewalk/footway navigation, crossings
- [ ] Pedestrians flee from fast/reckless cars, can be hit (knockback)
- [ ] Wanted level rules (speeding/racing near police, crashes, hitting pedestrians,
      illegal races), decay out of sight, HUD stars
- [ ] Police patrols and spawning by star level, pursuit steering on the road graph,
      ramming, roadblocks at 4–5 stars
- [ ] Line-of-sight escape, busted outcome (race lost), siren audio + lights, police
      on the minimap
- [ ] Race modes: street race (police, traffic, pedestrians, wanted level) vs closed
      roads (no police, no wanted level, no traffic on the route, spectators behind
      barriers, side streets blocked by barriers); mode shown when picking a race

## M8 — Career & economy (≈ 1 week, later)
- [ ] Prize money by position, entry fees, race tiers unlocked across the island
- [ ] Car dealer: buy and sell cars; car types with distinct tuning
- [ ] Upgrades (engine, gearbox, tyres, brakes, weight) applied to the physics
- [ ] Properties in towns: buy them, each is a garage holding N cars and a home base
      (switch cars, start from there); garage screen
- [ ] Damage and repair costs, fines when busted; save/load in localStorage

## M9 — Polish & release (≈ 1 week)
- [ ] Main menu, pause menu, settings (volume, key rebinding), credits
- [ ] Balance pass: car types, upgrades, prize money, race difficulty
- [ ] Edge cases: map data missing or failing to load, offline play (service worker?)
- [ ] Performance pass, memory pass (long drives), browser compatibility check
- [ ] README with screenshots; static hosting (e.g. GitHub Pages)
- [ ] Deploy while a page is open: that page keeps the old version, and files it loads
      later from the removed `v/<old>/` folder 404 (the parser worker falls back to the
      main thread; future lazy assets would not). E.g. keep the previous release folder
