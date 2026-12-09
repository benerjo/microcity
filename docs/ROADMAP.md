# MicroCity — Roadmap

What is left to do. Each milestone ends with a runnable, playtested game. When a milestone
is implemented **and** verified (tests pass, playtest OK), move its items to
`CHANGELOG.md` and remove it from here. Estimates assume part-time work with Claude Code.

## M2 — Drivable prototype (≈ 4 days)  ← first playable
- [ ] `core/input.js` with `KeyboardEvent.code` bindings (QWERTY + AZERTY)
- [ ] Arcade vehicle physics with drift (tested: straight-line accel, stops, turns)
- [ ] Spatial hash + OBB vs segment collision against buildings (tested)
- [ ] Collision response: push out, bounce, speed loss
- [ ] Camera follow with speed zoom and look-ahead
- [ ] Placeholder car sprite, basic HUD (speed)

## M3 — Streaming world (≈ 4 days)
- [ ] Parser moved to a Web Worker with transferable buffers
- [ ] Chunks load/unload around the player, nearest first, loading indicator
- [ ] Faster cold start: Overpass took 35–60 s per chunk when measured in M1, so a fresh
      city takes minutes. Options: playable as soon as the first chunk is in, 2 request
      slots (Overpass allows 2 per IP), merging the first chunks into one request.
- [ ] Ground layer pre-rendered per chunk (offscreen canvas), LOD by zoom
- [ ] Water/barriers/walls as obstacles, culling, debug overlay (`?debug=1`)
- [ ] Perf check: 60 FPS while streaming in a dense city center

## M4 — Look & feel (≈ 5 days)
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
