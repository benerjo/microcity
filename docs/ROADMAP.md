# MicroCity — Roadmap

What is left to do. Each milestone ends with a runnable, playtested game. When a milestone
is implemented **and** verified (tests pass, playtest OK), move its items to
`CHANGELOG.md` and remove it from here. Estimates assume part-time work with Claude Code.

Human playtests with the debug race log (`?debug=1`, M14) should tune the rivals'
skills (`RIVAL_CONFIG.tierSkill`) and the medal factors before the release.

## Studio review and director's decisions

The discovery-career decisions already delivered in M20–M22 are recorded in
`CHANGELOG.md`; completed decisions are not repeated here. Remaining review findings
are assigned to the milestones below. One director decision is still outstanding:
M27 must reveal one dealer per city at the start of a new career, not just the Aphra
dealer nearest the Limassol starter home.

## M23 — Races across the island  ← next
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
- [ ] Route only on roads legal for motor vehicles: handle `access=private`,
      `vehicle=no` and `motorcar=no` consistently in game classification and deploy-time
      race/tour generation
- [ ] Keep generated circuit closure paths inside the town's configured radius, and
      reconcile the island-tour distance in the catalog, architecture docs and generator

## M24 — Race feel (from the audit)
- [ ] Race guidance: the route in its own colour with chevrons (yellow reads as the
      Cypriot road marking), a warning when leaving the course, a marker on the
      player's car on the grid
- [ ] Rewards for escaping the police; properties as bases that pay a rent
- [ ] Remove race entry fees completely: no charge, fee-based eligibility, discounts or
      fee prompts; keep race prizes, tier unlocks and police fines
- [ ] Give the first free drive a brief keyboard-controls hint, including how to enter a
      race at its flag
- [ ] Add Police and Places left to discover to the map's keyboard place list and filters
- [ ] Add integration tests for a complete arrest/lost-race/save/recovery cycle and for
      civil traffic being absent from closed-road races

## M25 — Sound (from the audit: the furthest from the target quality)
- [ ] An engine voice per handling type, start beeps, checkpoint and finish sounds,
      audible traffic, ambience (town, coast, night)

## M26 — Look of the island (from the audit)
- [ ] A brighter palette: ground, roofs and pedestrian areas all share one grey-beige
      today; Cyprus should read white and sunny
- [ ] Improve night-time contrast on roads and road markings without washing out the scene
- [ ] Add a vector car preview to garage and dealer screens; update it for selected paint
      and options so buying and repainting feel tangible

## M27 — Career and quality follow-up (from the studio review)
- [ ] At the start of a new career, reveal one dealer in each of the six cities; keep
      other dealers undiscovered until found by driving
- [ ] Apply the owned-town prize bonus to the first-win bonus as well as the race prize
- [ ] Validate the complete structure of loaded career and tour saves before using fields
- [ ] Remove pause-repair claims from the pause-menu documentation; repairs remain
      workshop-only
- [ ] Use coherent accessible semantics for the start-menu button list
- [ ] Test worker failure with queued chunks; avoid an unbounded synchronous parse on
      the main thread and make the degraded loading behavior explicit
- [ ] Add stable performance regression checks, and split `map-screen.js` and `career.js`
      by responsibility where useful
- [ ] Set early-career earning targets and verify race, medal and exploration rewards in
      human playtests before changing payout values

## M15b — Release tuning (needs human playtests)
- [ ] Rival skill and medal times tuned against human laps (race log); traffic lights or
      stop signs if junction priority feels too polite
- [ ] Performance on real hardware: steady 60 FPS in central Limassol and Nicosia (every
      scenery option on, at night too: 1.8-2.9 ms of CPU in the in-app browser), a long
      drive across the island (heap stable, chunk unloads), Firefox and Safari checks
      (the in-app browser runs throttled: its numbers are not representative)
- [ ] Include a stable automated performance regression check where the test environment
      can measure it reliably; keep GPU-dependent rendering benchmarks on suitable hardware
- [ ] Offline play: a service worker caching the release folder and the chunks already
      visited (decide first: the versioned folders and the 331 MB of map data make a
      full offline copy unreasonable; replay of visited areas only)
