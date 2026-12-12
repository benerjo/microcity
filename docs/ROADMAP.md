# MicroCity — Roadmap

What is left to do. Each milestone ends with a runnable, playtested game. When a milestone
is implemented **and** verified (tests pass, playtest OK), move its items to
`CHANGELOG.md` and remove it from here. Estimates assume part-time work with Claude Code.

Human playtests with the debug race log (`?debug=1`, M14) should tune the rivals'
skills (`RIVAL_CONFIG.tierSkill`) and the medal factors before the release.

## M15b — Release tuning (needs human playtests)  ← next
- [ ] Rival skill and medal times tuned against human laps (race log); traffic lights or
      stop signs if junction priority feels too polite
- [ ] Performance on real hardware: steady 60 FPS in central Limassol and Nicosia, a long
      drive across the island (heap stable, chunk unloads), Firefox and Safari checks
      (the in-app browser runs throttled: its numbers are not representative)
- [ ] Offline play: a service worker caching the release folder and the chunks already
      visited (decide first: the versioned folders and the 331 MB of map data make a
      full offline copy unreasonable; replay of visited areas only)

## M16 — Terrain elevation (study, then implementation)
- [ ] Study first, written up in `docs/` before any code:
      - Data: OSM has almost no terrain heights (`ele` on peaks only), so a digital
        elevation model is needed (e.g. Copernicus GLO-30 or SRTM, 30 m). Check licence
        and attribution, and how it fits the hard constraint "raw OSM data, served as
        static chunks": converted at deploy time by `tools/` (Python stdlib) into a
        height grid per chunk, like the map; size per chunk, format version.
      - Gameplay: slopes change speed (uphill slower, downhill faster), braking distance
        and maybe crests; what the rivals' and police AI must know; Troodos hill climbs.
      - Rendering in top-down vector art: hillshading of the ground tiles, contour hints,
        car shadow, no 3D; bridges and tunnels (`layer`, levels) stay consistent.
      - Cost: memory, chunk load time, frame time; a go / no-go with the chosen design.
- [ ] Implementation of the chosen design: data conversion, height lookup (pure, tested),
      physics, AI, rendering, attribution of the elevation source.

## M17 — A livelier world (graphics)
- [ ] More visual detail so the streets feel inhabited, in vector shapes, within the
      frame budget:
      - ground detail: road markings at crossings, manholes, cracks, parking bays, kerb
        ramps; grass and sand textures drawn as vector patterns;
      - street life: parked cars along kerbs, café terraces with tables and umbrellas,
        market stalls, washing lines, swaying palm trees and trees in the wind;
      - ambience: birds flying off when a car passes, flags, sea waves and boats along
        the coast, day/night with street lamps lit and lit windows;
      - details tied to OSM tags where they exist (`amenity`, `shop`, `leisure`,
        `natural`), placed by seeded randomness elsewhere.
- [ ] Performance check: steady 60 FPS in central Limassol with everything on; a
      quality setting that drops the cosmetic layers.
