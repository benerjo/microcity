# MicroCity — Game Design

## Pitch

Race across Cyprus. MicroCity turns real OpenStreetMap data of the whole island into a
top-down, retro-styled racing game: street races through real towns, mountain roads and
coastal highways, among pedestrians and with the police on your tail. Win races, earn money, buy and tune cars, and buy properties around the
island to garage your collection.

## Pillars

1. **A real island as the race track.** All of Cyprus (towns, villages, mountain roads,
   coast), no level design: race routes are generated on the real road network and
   streamed as you drive; the sea is the edge of the world.
2. **Driving feels good.** Arcade handling with weight, grip and handbrake drifts; every
   car and upgrade changes how it drives.
3. **Readable top-down view.** Clear roads, a route you can read at speed, fake-3D
   buildings, crisp vector cars.
4. **Race, earn, invest.** Short races feed a long-term career: cars, upgrades, garages.

## Core loop

Drive around the island and discover its races, homes and garages → enter a race at
its start flag → drive the route through checkpoints against the clock and against
rivals, dodging pedestrians and police (the wanted level rises with reckless driving) →
escape or get busted → earn prize money by finishing position → buy or upgrade cars, buy properties for
garages → unlock harder races elsewhere on the island.

## Features

### Start
- A discovery career: the player has just arrived on the island with $1,000 and their
  first car, an old worn hatchback (top speed and acceleration × 0.95), and a home in
  Limassol with room for two cars. A new career shows this arrival card once.
- Start screen: one vertical keyboard list over the dimmed island map: Continue (the
  place and the car; "Start" on a first run), Homes (start at one of them), Options,
  New career (Yes / No in place, No focused). No race list, no town buttons, no address
  search: the races are found by driving.
- The last stop (place, heading, car) is saved every 10 s and on quit; Continue starts
  there. A session that ended racing or wanted starts at the nearest home instead; after
  an arrest, at the police station. `?lat=&lon=`, `?race=` and `?fixture=` stay as debug
  and test URLs.
- The first chunks load in ~0.1 s; later chunks stream invisibly.
- Between races the player drives freely: a race starts at its start flag.
- On the first drive, a brief keyboard hint explains steering, acceleration, and Enter
  at a race flag.

### Discovery
- The island's places are found by driving within 80 m of them (150 m when driving
  fast on an open road): race starts, homes for sale, car dealers and workshops.
  Their circular world markers use category colours and logos, like the race markers
  (orange for tuning shops),
  each with a toast ("Discovered: Workshop, Limassol"). The real shops of the OSM data
  (`shop=car`, `shop=car_repair`, `shop=tyres`), thinned to one per 2 km and one dealer
  per brand per town; a fuel station is the village workshop where no workshop is
  within 5 km. Their real names are never shown.
- A new Cyprus career knows one non-hidden dealer in each of the six cities; other
  dealers are discovered by driving. Older careers retain their existing discoveries.
- Rewards: the first visit of a town $250 (a district capital $500); the island
  explored at 10 / 25 / 50 / 75 %: $1,000 / $2,500 / $5,000 / $10,000 and a special
  paint. Buying a home reveals the map and nearby races, workshops and homes within
  1.5 km (the starter home too, at the first drive); dealers still require discovery.
  A home is bought only once its board was found.
- The map screen is the discovery log: only what was found is drawn, a faint "?" over
  a town with something left to find, and a list of the places (`L`) filtered by kind
  with counts ("Dealers 1/7"), including police stations and places left to discover;
  Enter sets the marker on one; T offers fast travel to a visited place.
- Workshops: stop on the forecourt, Enter opens the workshop: the repair (10 % of the
  car's price × the damage, at least $150; partly when the money is short; broke with
  one car, half the damage for free once a session), and the upgrades at the tuning
  shops only (one per city). Each upgrade shows the next level's effects before buying.
  No repairs anywhere else.
- Tow (`G`): to the nearest found workshop or owned home, $100 + $8/km, at most $400;
  not during a race nor with the police after you.

### Map
- Roads drawn with width from OSM tags (`highway`, `lanes`, `width`), lane markings on major
  roads, sidewalks along residential/urban roads.
- Buildings are solid obstacles, drawn with a fake-3D effect (roof offset away from the
  screen center, scaled by `building:levels`/`height`), roofs drawn above vehicles.
- Coastlines are solid; inland water is not. A car in water is returned to a clear
  ground-level road or its recent dry position. Pedestrians avoid water but use bridges.
- Trees (`natural=tree`, woods) drawn as vector crowns (palms and conifers by their OSM
  tags) that sway in the wind; barriers and walls as obstacles.
- A lived-in town: manholes, patches and cracks on the streets, textured grass and sand,
  café terraces with umbrellas in front of cafés and restaurants, car parks full of
  parked cars (a car can shove them), pigeons that take off when a car comes by, surf
  along the coast, boats moored in the marinas, substations and solar farms, police
  cars in front of the police stations.
- Every part of that life can be turned on or off in the pause menu (Scenery): all on
  by default; a modest computer still runs the game, with a quieter world.
- Buildings look like what OSM says they are: red tiled roofs on houses, domes on
  churches and mosques, solar water heaters on the flat roofs of homes, glass
  greenhouses, metal warehouses; heights by type when the floors are not mapped.
- High-voltage lines cross the countryside: pylons and poles with sagging cables over
  the roofs; their feet are solid.
- Street props from OSM: public benches (~1,900), waste baskets (~1,100) and bollards
  (~400), in a few vector models, in their OSM colour or material. A bench torn off
  slows the car and flies; a bin barely slows it and lands a few car lengths away; a
  bollard breaks away like a lamp post. Thrown benches knock
  down pedestrians (counted for the driver who threw them), push cars and other props.
  A prop stays where it fell while its chunk is loaded, back in place once it was
  unloaded.
- Street lamps (mapped ones, and along lit roads every 32 m) break away: a slow car
  bounces off, a fast one knocks the lamp down and keeps about two thirds of its speed,
  with little damage; the lamp lies on the ground. Rivals and police knock them down
  too, by the same rules; the police add a little heat for it. Lamps are outlined and
  have a warm halo, readable at race speed.
- Street furniture from OSM: stop signs and zebra beacons are fixed; traffic lights
  break away like lamp posts. Lights stand on every approach of a junction (cycling
  red / amber / green), and orange beacons mark zebra crossings. Road markings in the
  Cyprus style: zebra crossings, stop lines with "STOP"
  painted, give-way lines and triangles, signal lines, double yellow lines along main
  town roads and single ones along the others, white motorway edges. Signs stand on
  the driver's left (left-hand traffic).
- Grip follows the ground: the OSM surface of the road (asphalt, sett, gravel, dirt...),
  sidewalks, grass, sand; loose surfaces are named next to the street name.
- Minimap with the player, the race route, the next checkpoint, the rivals and nearby
  police.

### Map screen
- A light map of the whole island (`M` or a click on the minimap; the game pauses):
  coastline, main roads, towns, and the points of interest: races and tours (locked
  ones in grey), homes for sale and the player's own, dealers and workshops found.
- The car's GPS position ("You are at 34.70712° N, 33.09085° E") is written at the
  top, and at the bottom of the pause menu, to tell someone where a place is.
- Filter: `F` shows one kind of place at a time (races, homes, dealers, workshops,
  police, places left), then all again; a click on a legend entry shows or hides its
  kind. The list of places (`L`) follows the filter.
- The player sets a marker (click, or Enter at the crosshair; it snaps to a point of
  interest): in the game an arrow around the car points at it as the crow flies, with
  the distance, and the minimap shows it. No GPS route: finding the roads is the game.
  Reached within 25 m, it clears itself; Delete or Backspace clears it manually.
- Places never seen are under a fog. Fast travel (`T`) goes to visited places or owned
  homes (select one in the list, or put the marker or crosshair on it): free, but not during a race nor with the
  police after you. A remotely revealed place must first be approached in the car.

### Races
- Routes are generated on the OSM road graph (A* between waypoints), so every race follows
  real, drivable streets and respects the road network.
- Cyprus has a fixed, build-time catalogue of 80 races; every player finds the same races.
  Categories set the rival car class and the models the player may enter with: city cars
  (14), light sports (14), 4x4 (12), muscle (8), grand tourers (10), supercars (10), and
  endurance (12). The race card names the category, eligible cars and their makers.
- 4x4 races use legal OSM dirt tracks as well as roads. Endurance includes several races
  of at least 30 km and the 467 km island tour; damage carries through the whole race.
- Difficulty is saved in Settings: Normal by default, Easy for slower rivals and less
  damage, Hard for the original rival speed and damage. Restarting a race restores the
  car's pre-race damage; rejoining a tour checkpoint, finishing or leaving does not.
- Race flags are discovered by driving within 60 m. Only discovered races appear in the
  map's place list; stop at a flag and press Enter to see its race card.
- Race types:
  - **Sprint**: point to point through checkpoints (e.g. Limassol marina to the old port).
  - **Circuit**: several laps of a closed loop through a town.
  - **Time trial**: alone against the clock and the best time.
  - Later: mountain hill climbs (Troodos), long coastal runs between towns.
- Two race modes, chosen per race (any race type can use either):
  - **Street race** (illegal): open roads with civilian traffic, pedestrians and police;
    racing raises the wanted level and a chase can follow (see Police).
  - **Closed roads** (sanctioned event): the route is closed off, so the race is about
    pure driving against the rivals and the clock. No police, no wanted level, no civilian
    traffic on the route; pedestrians stand as spectators behind barriers. Side streets
    leaving the route are blocked by barriers, so no shortcuts.
- Checkpoint gates on the road, a direction arrow and a yellow route with directional
  chevrons; the player is marked on the grid, and a warning appears after leaving the
  course.
- Countdown start, race timer, lap and split times, finishing position.
- Missing a checkpoint means driving back to it. In street races the route is never
  closed, so shortcuts through the real street network are allowed between checkpoints.
- Race names use real OSM names (streets, places, landmarks).
- Results screen; best times stored per race (localStorage).

### Opponents and traffic
- AI rivals follow the race route with a racing line, brake for corners, overtake, and
  use rubber banding; later race tiers have more skilled rivals and a stronger band.
- Optional civilian traffic on the roads (street races): cars follow the road graph,
  respect one-way streets and drive on the correct side.
- Vehicle vs vehicle collisions with impulses.

### Pedestrians
- Pedestrians walk on sidewalks and footways and cross at crossings; they make towns feel
  alive and are obstacles to avoid during races.
- They flee from cars driving fast or recklessly nearby or sounding the horn, and can be hit (knockback);
  hitting one raises the wanted level.

### Police and wanted level
- Street races are illegal: the police patrol the roads and react to what they see.
  Closed-road races have no police at all.
- Wanted level 0–5 stars, raised by speeding or racing in sight of a police car, crashing
  into police or civilian cars, hitting pedestrians, and taking part in races (some races
  start with a star); it decays when no police car sees the player.
- Police cars spawn more often and more aggressively with each star: pursuit steering on
  the road graph, ramming, boxing in, roadblocks at 4–5 stars.
- Speeding or racing alone never goes past 3 stars; crashes into police and hit
  pedestrians do.
- Escape by breaking line of sight long enough; busted when stopped and surrounded, or
  when a police impact causes the car to reach 100% damage:
  the race is lost and a fine is paid (at most half the race's first prize, never more
  than the player's money). The screen fades to black ("Arrested — taken to ...") and
  the car, unchanged, is released on a road by the nearest police station (else the
  nearest garage the player owns), facing back the way it came; the police leave the
  player alone for 10 s. Stations are on the map screen and the minimap. Right after,
  the player may pay a tow to their nearest garage (`G`, $150 + $10/km, at most $500).
- A chase can continue after the race; the race finish does not clear the stars, but
  the police cannot bust the player in the 5 s after crossing the line.

### Career and economy
- Race entry is free. Prize money by finishing position; police fines remain.
  Races come in three tiers: a tier opens after podiums in the tier below. Tier-1 prizes
  $2,000 / $1,300 / $900 / $600 / $400: five tier-1 races at mixed positions, repairs
  paid, always leave the player richer. Gold medal times are about the best rival's.
- Provisional early-career playtest targets: within 15 minutes, a new player should
  discover and finish a race and be able to afford a basic $400 upgrade after repairs;
  within 30 minutes, mixed racing and exploration should plausibly fund the cheapest
  $8,000 additional home. Record race finishes, medal and exploration income and
  repair costs in human sessions before adjusting payouts; these are targets, not
  measured guarantees.
- **Cars**: buy cars at the dealers, each with its own tuning; sell them there (60 %
  of what they cost). Eight invented car makers (`docs/CARS.md`), each with a story, a customer segment,
  a price band, its own dealers and a design language recognisable from above (lamp
  shape and one recurring cue across its range): Aphra (cheap and cheerful), Karavi
  (rugged), Meridian (comfort), Halcyon (light and sporty), Talos (muscle and drift),
  Aetos (exotic precision), Elaia (electric) and Ostro (two hypercars, one hidden
  dealer). 29 models from $1,600 to $390,000, every career tier covered by at least
  three makers; every model in its maker's six colours, with cosmetic options (livery,
  wheels). A maker's dealer shows its models (stat bars against the car being driven:
  green gains, red losses) and sends the bought car to the nearest home with a free
  place. Pre-owned cars at four used lots, three a session, worn and cheaper. Ostro's
  dealer hides at the end of the Akamas track, found only by driving there. Electric
  Elaia cars launch hard and whine instead of roaring. Rivals and traffic drive the
  makers' models in their colours.
- **Upgrades**: engine, gearbox, tyres (grip), brakes, weight reduction, visuals.
- **Properties**: buy properties in towns around the island; each property is a garage
  that stores a number of cars and acts as a home base (start there, fast travel there,
  switch to a car parked there, repaint the car free: the garage screen). Each owned
  property pays $50 rent after every 10 minutes of active play, with a maximum of $350
  per payout across the island.
- Damage costs money to repair, at a workshop (see Discovery); fines when busted. A full wreck slows the car by 30 %. Every career owns a free two-car
  home in Limassol: no career can get stuck with a wrecked car and no garage.
- Stuck or lost: B puts the car back on the road (in a race: on the route, +3 s). A race
  ends as did-not-finish 45 s after the last rival finished.
- Save in localStorage: money, owned cars and upgrades, properties, best times.

### Presentation
- Camera follows the car and zooms out with speed.
- Vector art style, not pixel art: the map, buildings, cars, trees and pedestrians are
  all drawn as vector shapes (no bitmap sprites).
- Procedural engine sound (pitch by RPM), tire screech, crash, countdown beeps with
  Web Audio, police siren.
- HUD, each corner with one role and scaled to the screen: race panel top left (position
  as the hero, time, gaps to the cars ahead and behind, a progress bar with the rivals,
  lap, best); the next turn top centre (arrow bent like the turn, distance, sharp /
  hairpin) with the arrow to the next gate; wanted stars and minimap top right (stars
  large and flashing red / blue while seen, a heat bar to the next star, an escape
  countdown while searching); road line (speed-limit sign, street name, "Wrong way",
  loose surface; no street name while racing) and speed, with a damage bar once the
  car is damaged, bottom left; prompts bottom centre; small notices under the minimap.
  Money only where it can be spent: prompts to buy ("you have $X"), garage, repair,
  race results, start menu; earning or spending shows "+$X" /
  "−$X" for a moment. Pause menu (`Esc` / `P`): Resume, Restart / Leave (racing),
  Map, Settings (sound, camera, scenery, controls, credits), Quit; arrows to
  move, ← → to change a setting; `M` opens the map from it. The controls screen lists
  the rebindable keys and the fixed ones. The start screen has Options (the same
  settings) and New career. Pause, garage and results dim the scene.

## Controls (keyboard)

| Action | Keys |
|---|---|
| Accelerate / brake-reverse | `W` / `S` or `↑` / `↓` (also `Z` on AZERTY) |
| Steer | `A` / `D` or `←` / `→` (also `Q` on AZERTY) |
| Handbrake | `Space` |
| Start a race (stopped on a flag) | `Enter` |
| Restart race / leave race | `R` / `Backspace` |
| Civilian traffic on / off | `T` |
| Horn | `H` |
| Pause menu | `Esc` or `P` |
| Map screen (also a click on the minimap, or `M` in the pause menu) | `M` |
| Fast travel to a visited place or owned home (map screen) | `T` |
| Clear map marker | `Delete` / `Backspace` |
| List of the places found (map screen) | `L` |
| Filter the places shown (map screen) | `F` |
| Tow to a workshop or home | `G` |
| Mute sound | `N` |

Key bindings use `KeyboardEvent.code` (physical keys) so they work on QWERTY and AZERTY.
The driving keys, mute and traffic can be rebound in the pause menu (Controls).

## Out of scope

Multiplayer, 3D, gamepad, touch/mobile, on-foot play, missions and deliveries, weapons,
interiors, pre-rendered tiles.
