# MicroCity — Roadmap

What is left to do. Each milestone ends with a runnable, playtested game. When a milestone
is implemented **and** verified (tests pass, playtest OK), move its items to
`CHANGELOG.md` and remove it from here. Estimates assume part-time work with Claude Code.

## M4 — Look & feel (≈ 5 days)  ← next
- [ ] Fake-3D buildings with parallax roofs drawn above vehicles
- [ ] Road markings, sidewalks, bridges/tunnels by `layer`
- [ ] Sprite atlas loader; vehicle sprites (several types); trees
- [ ] Skid marks, smoke and spark particles, screen shake on impact
- [ ] Minimap
- [ ] Web Audio: engine pitch by speed, tire screech, crash

## M5 — Traffic (≈ 5 days)
- [ ] Road graph built and merged across chunks (tested on fixture)
- [ ] AI cars follow lanes on the correct side, respect oneway
- [ ] Car-following, intersection yielding, spawn/despawn around player
- [ ] Vehicle vs vehicle collisions (OBB vs OBB with impulses)

## M6 — On foot & pedestrians (≈ 5 days)
- [ ] Player exits/enters vehicles, walking/running controller, steal any car
- [ ] Pedestrian sprites with walk animation, sidewalk/footway navigation
- [ ] Pedestrians flee from danger, can be hit (ragdoll-lite knockback)

## M7 — Jobs & progression (≈ 5 days)
- [ ] POI index from OSM (shops, restaurants, named amenities)
- [ ] A* routing on the road graph, navigation arrow + route on minimap
- [ ] Delivery and taxi missions with timer, payout, tips
- [ ] Money, save/load in localStorage, recent places
- [ ] Vehicle damage states (smoke → fire → explosion), wasted screen

## M8 — Police (≈ 5 days)
- [ ] Wanted level rules and HUD stars
- [ ] Police spawning, pursuit steering, ramming, roadblocks at 4–5 stars
- [ ] Line-of-sight escape, busted/wasted outcomes, siren audio + lights

## M9 — Polish & release (≈ 1 week)
- [ ] Main menu, pause menu, settings (volume, key rebinding), credits
- [ ] Garages: buy vehicles; vehicle types balance pass
- [ ] Edge cases: no data / ocean / desert locations, API down, offline from cache
- [ ] Performance pass, memory pass (long drives), browser compatibility check
- [ ] README with screenshots; static hosting (e.g. GitHub Pages)
- [ ] Deploy while a page is open: that page keeps the old version, and files it loads
      later from the removed `v/<old>/` folder 404 (the parser worker falls back to the
      main thread; future lazy assets would not). E.g. keep the previous release folder
- [ ] If loading is still too slow or Overpass quotas become an issue with many players:
      vector tiles (OpenFreeMap: 0.2 s per z14 tile) for display/collisions, with
      Overpass in the background for details (decision needed: not raw data)
