# MicroCity — Game Design

## Pitch

Drive anywhere in Cyprus. MicroCity turns real OpenStreetMap data of the whole island into
a top-down, retro-styled open world in the spirit of the first GTA games: real streets, real
buildings, real parks and coastline — plus traffic, pedestrians, jobs and police chases.

## Pillars

1. **A real island, instantly.** All of Cyprus (towns, villages, mountain roads, coast),
   no level design, streamed as you drive; the sea is the edge of the world.
2. **Driving feels good.** Arcade handling with weight, grip and handbrake drifts.
3. **Readable top-down view.** Clear roads, fake-3D buildings, punchy sprites.
4. **Small loop, endless play.** Jobs, chases and exploration on top of free roaming.

## Core loop

Explore freely → pick a job (delivery / taxi) → drive against the clock through traffic →
earn money → unlock/buy vehicles → causing chaos raises the wanted level → escape police.

## Features

### Start
- Main menu with quick-start towns (Nicosia, Limassol, Larnaca, Paphos, Famagusta,
  Kyrenia) and an address search box (Nominatim, bounded to the island).
- The first chunks load in ~0.1 s; later chunks stream invisibly.
- Recently played places are remembered (localStorage).

### Map
- Roads drawn with width from OSM tags (`highway`, `lanes`, `width`), lane markings on major
  roads, sidewalks along residential/urban roads.
- Buildings are solid obstacles, drawn with a fake-3D effect (roof offset away from the
  screen center, scaled by `building:levels`/`height`), roofs drawn above vehicles.
- Water (not drivable, car slows and gets stuck/stalled), parks, grass, forests, sand,
  parking lots, railways, bridges/tunnels (layer tag) handled progressively.
- Trees (`natural=tree`, woods) as sprites; barriers and walls as obstacles.
- Minimap with the player, the current target and nearby police.

### Vehicles
- Arcade physics: acceleration, braking, reverse, steering that depends on speed, lateral
  grip, handbrake drift, skid marks, collision bounce with damage.
- Several vehicle types (compact, sedan, sports, van, taxi, police) with different tuning.
- Damage: smoke, then fire, then explosion; the player must leave the car in time.

### On foot
- The player can exit a vehicle (`F` / `Enter`), walk/run, and enter or steal any car.
- Pedestrians walk on sidewalks and footways, flee from danger, can be hit.

### Traffic AI
- Cars follow the OSM road graph, respect one-way streets, drive on the correct side,
  slow down behind other vehicles and at intersections, react to collisions (honk, swerve).
- Spawned/despawned around the player to keep a constant density.

### Jobs
- **Delivery**: pick up at a shop/restaurant (OSM POI), deliver to an address.
- **Taxi**: pick up a pedestrian, drop them at a named place, tip depends on time and damage.
- Real POI names from OSM are shown in mission text ("Deliver to Boulangerie Dupont").
- Navigation arrow + route on the minimap (A* on the road graph).

### Police
- Wanted level 0–5 stars raised by crashes into police, hitting pedestrians, stealing cars.
- Police cars spawn, chase (pursuit steering + road graph), try to box the player in.
- Escape by breaking line of sight long enough; busted when stopped and surrounded.

### Progression
- Money from jobs, lost when busted/wasted. Buy vehicles at garages.
- Save in localStorage: money, owned vehicles, stats, last location.

### Presentation
- Camera follows the vehicle and zooms out with speed.
- Mixed art style: procedural vector map + hand-made sprites for vehicles and characters.
- Procedural engine sound (pitch by RPM), tire screech, crash, horn, siren with Web Audio.
- HUD: speed, money, wanted stars, mission timer, minimap. Pause menu, settings
  (volume, key bindings), credits with OSM attribution.

## Controls (keyboard)

| Action | Keys |
|---|---|
| Accelerate / brake-reverse | `W` / `S` or `↑` / `↓` (also `Z` on AZERTY) |
| Steer | `A` / `D` or `←` / `→` (also `Q` on AZERTY) |
| Handbrake | `Space` |
| Enter / exit vehicle | `F` or `Enter` |
| Horn | `H` |
| Map / pause | `M` / `Esc` |
| Mute sound | `N` |

Key bindings use `KeyboardEvent.code` (physical keys) so they work on QWERTY and AZERTY.

## Out of scope

Multiplayer, 3D, gamepad, touch/mobile, weapons/shooting, interiors, pre-rendered tiles.
