# MicroCity — Roadmap

What is left to do. Each milestone ends with a runnable, playtested game. When a milestone
is implemented **and** verified (tests pass, playtest OK), move its items to
`CHANGELOG.md` and remove it from here. Estimates assume part-time work with Claude Code.

Human playtests with the debug race log (`?debug=1`, M14) should tune the rivals'
skills (`RIVAL_CONFIG.tierSkill`) and the medal factors before the release.

## Studio review and director's decisions (2026-12-13)

The studio audited the prototype (game design, UI, art and audio, tech, world, QA): the
engine and the foundations are sound; content, race feel and sound are missing. The
director then reshaped the career around **discovering the island**:
- a minimal start screen; a session starts only where the last one stopped or at one
  of the player's homes; no address search, no free choice of the start place;
- building and shop names are no longer drawn in the game;
- cars are bought at dealers of invented makers (docs/CARS.md), a few known at the
  start, the others discovered by driving past them; models with colours and options;
- repairs only in dedicated workshops.
Answers to the open questions: stored cars stay **physically** in the home where they
were parked (drive there to switch); free fast travel **between owned homes only**
(not racing, not wanted); at the start **one dealer per city** is known (6 cities)
besides the Limassol home, workshop and races; **the north is playable with a capped
density** of places (it holds 46 % of the real dealers, mostly Gönyeli).

Map data (world-designer census of the extract): 293 `shop=car`, 246
`shop=car_repair`, 78 `shop=tyres`, 428 `amenity=fuel`, all within 80 m of a drivable
road and already in the chunks (no format bump). `place=*` nodes (6 cities, 39 towns,
465 villages) are not in the chunks: extract them into a region-level `towns.json`.

## M20 — Homes and last stop  ← next
- [ ] Start screen: one vertical keyboard list (Continue / Homes / Options / New
      career) over the dimmed island map; Continue shows the place and the car (reads
      Start on a first run); Homes opens a sub-list; New career asks Yes / No in place
      (No focused). Remove the tabs, race list and card, legend, town buttons, address
      search, extra key hints (`index.html`, `src/ui/menu.js`, `menu-map.js`,
      `styles.css`)
- [ ] Last stop saved (position, heading, car) every 10 s and on quit; a session that
      ended racing or wanted resumes at the nearest home; after an arrest, at the
      police station
- [ ] Remove `src/ui/nominatim.js` (and its test, its wiring in `src/main.js`);
      `?lat=&lon=`, `?race=` and `?fixture=` stay as debug / test URLs only
- [ ] Remove the name signs (`src/render/signs-render.js`, its `signs` scenery option)
- [ ] New career: intro card (the player has just arrived on the island with $1,000
      in their pocket and their first car), the Limassol starter home (2 slots), an
      old worn Aphra (0.95 wear) and $1,000
- [ ] Fast travel (map `T`) only between owned homes, free, not racing or wanted;
      travel to any explored place removed
- [ ] Beginner economy: tier-1 prizes [2000, 1300, 900, 600, 400], no tier-1 entry
      fee, a full wreck slows the car 30 %; done when 5 simulated tier-1 races at mixed
      positions leave more money than at the start (today last place pays $350 and
      the repair costs $760-1,140)
- [ ] Police bug: on contact the police car aims at the player's speed + 3 km/h and
      pushes it forever (up to 95 km/h), so the arrest never happens
      (`src/ai/police.js:251`)
- [ ] Quick fixes from the audit: gold medal times about 20 % faster than the best
      rival (align them with the rival skills); `M` does nothing in the pause menu;
      the controls screen is incomplete; trial runs write the real race records
- [ ] `docs/GAME_DESIGN.md`: the discovery career replaces the free start and the
      race list

## M21 — Discovery and workshops
- [ ] `tools/region_garages.py` (like `region_stations.py`) writes `garages.json`:
      dealers (`shop=car`) and workshops (`shop=car_repair`, `shop=tyres`) thinned to
      one per 2 km in cities, one per brand per town, the north capped; each with id,
      kind, town, lat/lon and an entry point projected on the nearest drivable edge
      (with its heading); a fuel station as the village workshop where there is none
      within 5 km; `towns.json` from the `place` nodes
- [ ] Places discovered by driving within 80 m of them (150 m on open roads), with a
      toast ("Discovered: Meridian dealer, Nicosia"); the chunk fog stays
- [ ] Vector landmarks in place of the signs: forecourt flags in the maker's colour
      (dealer), a wrench pad on the road (workshop), a "for sale" board (home)
- [ ] Map screen (`M`) as the discovery log: fog, homes, dealers, workshops, race
      flags, a faint "?" over a town with something left to find; a filtered list with
      counts ("Dealers 1/7"), Enter sets a waypoint; undiscovered places not drawn
- [ ] Workshops: stop on the forecourt, Enter opens the workshop screen (shared shop
      shell `src/ui/shop-screen.js`): repair at the top (10 % of the price, at least
      $150, partial if money is short), upgrades only at the tuning shops (one per
      district town), so `garage.js` keeps only switching cars
- [ ] Roadside and home repairs removed (pause menu "Repair the car" goes); the tow
      (`G`) goes to the nearest discovered workshop or home, $100 + $8/km, at most
      $400; with $0 and one car a workshop repairs up to 50 % once per session
- [ ] Stored cars stay in the home where they were parked; switching car happens there
- [ ] Rewards: first visit of a town $250 ($500 for a district capital); island
      explored at 10 / 25 / 50 / 75 %: $1,000 / $2,500 / $5,000 / $10,000 and a special
      paint; buying a home reveals 1.5 km around it; a home is bought only after its
      "for sale" board was found

## M22 — Car makers and dealers (design accepted 2026-12-13, docs/CARS.md)
- [ ] Catalogue by maker in `src/gameplay/cars.js`: the 29 models (names, looks,
      prices, damage factors), the two pre-owned cars of the used lots, old model ids
      of existing saves mapped to the new models
- [ ] The 13 new handling types in `VEHICLE_TUNING` (docs/CARS.md "New handling
      types"), with `accelFade` for the electric cars, and the Brisa / Vela / Pulce
      price changes
- [ ] Paint: each model in its maker's six colours (free), livery (+$300) and wheel
      style (+$200) as cosmetic options, saved with the car; the car drawn in its paint
      in the game, the garage and the results
- [ ] Dealers in the world (from `garages.json`, a maker per dealer chosen from its
      OSM id, a real premium `brand=` steering it); Ostro's single dealer hidden at the
      end of the Akamas peninsula, never pre-revealed; 3-4 used lots whose stock
      rotates each session (0.90-0.97 wear, 45-65 % of the price)
- [ ] Dealer screen in the shop shell: maker → model → colour → option, stat bars
      against the current car (green gain, red loss), "need $x" when too expensive;
      buying and selling (60 %) only at a dealer; the bought car goes to a home slot
- [ ] Electric whine for Elaia cars instead of the engine sound
- [ ] Rivals and traffic drive makers' models (their race balance kept)

## M23 — Races across the island
- [ ] A race generator in the deploy-time tools only (world-designer, Python stdlib,
      like `tools/region_races.py`): it proposes races for the whole island, the studio
      checks and keeps them, and they are written to the region data. The game never
      generates a race: every player finds the same fixed set of races, no random race
- [ ] **80 races** in all, the existing ones included like any other, spread over the
      whole island (the north too, capped), every one in a **category**. A category
      fixes the kind of car the rivals drive (similar cars, so the race is fair) and
      the cars the player may enter with. First split, to tune with the game designer:

      | Category | Rivals' cars (docs/CARS.md) | Roads | Races |
      |---|---|---|---|
      | City cars | Aphra Pulce, Elaia Kokki and the like | town centres, 3-5 km | 14 |
      | Light sports | Strada Sprint, Zefiro, Brisa, Lumo | towns, coast roads | 14 |
      | 4x4 | Karavi Petra, Mulo, Atlas, Skiron | dirt tracks (`highway=track`), Troodos, Akamas | 12 |
      | Muscle | Talos range | long straights, industrial zones, drift sections | 8 |
      | Grand tourers | Meridian range, Elaia Aura | town to town, motorway | 10 |
      | Supercars | Aetos, Elaia Astrapi, Ostro | coast and mountain passes, motorway | 10 |
      | Endurance | by class (one race per category at least) | 30 km to the 467 km island tour | 12 |

- [ ] Endurance races: long races from about 30 km up to the island tour (467 km, one
      of the biggest), damage carried all the way; several of them, not only the tour
- [ ] A race card and the race board show the category and the cars allowed; a player
      without a suitable car sees which maker sells one
- [ ] Every race start discovered by driving past its flag (about 60 m); stop on it and
      press Enter for the race card; the race board lists only discovered races

## M24 — Race feel (from the audit)
- [ ] Race guidance: the route in its own colour with chevrons (yellow reads as the
      Cypriot road marking), a warning when leaving the course, a marker on the
      player's car on the grid
- [ ] Rewards for escaping the police; properties as bases that pay a rent

## M25 — Sound (from the audit: the furthest from the target quality)
- [ ] An engine voice per handling type, start beeps, checkpoint and finish sounds,
      audible traffic, ambience (town, coast, night)

## M26 — Look of the island (from the audit)
- [ ] A brighter palette: ground, roofs and pedestrian areas all share one grey-beige
      today; Cyprus should read white and sunny
- [ ] Roads readable at night
- [ ] Garage and dealer screens that make buying a car feel like a reward

## M15b — Release tuning (needs human playtests)
- [ ] Rival skill and medal times tuned against human laps (race log); traffic lights or
      stop signs if junction priority feels too polite
- [ ] Performance on real hardware: steady 60 FPS in central Limassol and Nicosia (every
      scenery option on, at night too: 1.8-2.9 ms of CPU in the in-app browser), a long
      drive across the island (heap stable, chunk unloads), Firefox and Safari checks
      (the in-app browser runs throttled: its numbers are not representative)
- [ ] Offline play: a service worker caching the release folder and the chunks already
      visited (decide first: the versioned folders and the 331 MB of map data make a
      full offline copy unreasonable; replay of visited areas only)
