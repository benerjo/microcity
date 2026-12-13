# MicroCity — Car makers and their cars

The island's cars come from **eight invented makers**. Each maker has its own story, its
customers, its dealers and a design language you can recognise from above: the same lamp
shape and the same cue on every model of its range. In total there are 29 models,
from a $1,600 city car to a $390,000 hypercar, plus pre-owned cars at used lots.

**Status.** This catalogue is the accepted design (2026-12-13). The drawings already
exist in the game's renderer (`src/render/brand-looks.js`, `car-brand-details.js`,
`car-lamps.js`), and the data lives in `tools/car-makers.js` for the dev pages
`tools/showroom.html` (the makers' showroom) and `tools/car-pictures.html`. Moving the
catalogue into the career (`src/gameplay/cars.js`, the new handling types, paint and
options, makers' dealers) is a roadmap milestone. Until then the game sells the 16
plain models listed under [Current models](#current-models-until-the-makers-milestone).

Pictures: the in-game vector drawings, seen from above with the nose to the right, in
the maker's first signature colour. Buses and trucks only appear in the traffic: the
player cannot drive them.

## The makers at a glance

| Maker | Identity | Customers | Prices | Dealers | Models |
|---|---|---|---|---|---:|
| [Aphra](#aphra--cheap-and-cheerful) | cheap and cheerful | beginners, everyday drivers | $1.6k – 7.5k | every city centre | 4 |
| [Karavi](#karavi--rugged) | rugged | tough roads, players who crash a lot | $3.4k – 64k | inland towns and villages | 5 |
| [Meridian](#meridian--comfort) | comfort | tourers, stability | $9k – 72k | coastal cities | 4 |
| [Halcyon](#halcyon--light-and-sporty) | light and sporty | cornering specialists | $19k – 58k | coast and resort towns | 4 |
| [Talos](#talos--muscle-and-drift) | muscle and drift | drifters, straight-line speed | $12.5k – 98k | city outskirts, industrial estates | 3 |
| [Aetos](#aetos--exotic-precision) | exotic precision | endgame grip racers | $88k – 180k | two marinas | 3 |
| [Elaia](#elaia--electric) | electric | street sprints, old towns | $2.8k – 112k | Nicosia and new districts | 4 |
| [Ostro](#ostro--hypercars) | hypercars | the final goal of the career | $260k – 390k | one, hidden | 2 |

Every career tier is covered by at least three makers: under $6k (Aphra, Elaia,
Karavi), $6–20k (5 makers), $20–50k (5), $50–200k (6), and Ostro alone above.

## How to read the numbers

- **Top speed**: the speed at which the engine stops pushing, new and with no damage.
- **Size**: length × width in meters (the collision box).
- **Reuses**: a model built on an existing car keeps its handling (`VEHICLE_TUNING`
  type) and silhouette, with its maker's cues added. A **new** model gets its own
  silhouette and a new handling type (see [New handling types](#new-handling-types)).
- **Damage taken**: the share of the normal damage an impact does to this car (100 %
  when not given).
- Upgrades, repairs and selling follow the rules under [Money](#money).

## Aphra — cheap and cheerful

Founded in a Limassol garage that made scooters, Aphra builds simple, cheerful cars that
are cheap to fix. Values: honesty, colour, repairability.

- **Customers**: beginners and everyday drivers. A new career starts in a worn Strada.
- **Dealers**: one in every city centre (the dealer known from the start).
- **Design**: a contrasting roof stripe (the whole roof on the Pulce); round lamps.
- **Paint** (the first three are the signature colours): coral `#e85d3a`, mustard `#f2c14e`, teal `#3aa0a8`, cream
  `#f2efe6`, leaf `#7cb55a`, ink `#2d3a4a`.

| Model | Body | Price | Top speed | Size | Built on | Notes |
|---|---|---:|---:|---|---|---|
| Pulce | city car | $1,600 | 137 km/h | 3.6 × 1.65 | City car | tightest steering |
| Furgo | panel van | $2,500 | 130 km/h | 5.2 × 2.1 | Panel van | damage 50 % |
| Strada | hatchback | $4,000 | 151 km/h | 4.3 × 1.85 | Hatchback | the starter car |
| Strada Sprint | warm hatch | $7,500 | 166 km/h | 4.3 × 1.85 | **new** (`warmhatch`) | |

![Aphra Pulce](cars/aphra-pulce.png) ![Aphra Furgo](cars/aphra-furgo.png)
![Aphra Strada](cars/aphra-strada.png) ![Aphra Strada Sprint](cars/aphra-sprint.png)

- **Pulce**: "Parks anywhere, fits through any alley."
- **Furgo**: "Shrugs off bumps; slow but unbreakable."
- **Strada**: "The island's favourite first car."
- **Strada Sprint**: "A Strada with a sense of humour." Twin stripes and a lip spoiler.

## Karavi — rugged

Founded by a mining-truck repairer from the Troodos foothills. Values: toughness and
traction.

- **Customers**: tough roads, unpaved shortcuts, players who crash a lot.
- **Dealers**: inland towns and villages, mostly found by driving there.
- **Design**: black roof rack or rails, black wheel arches and a bolt-on bumper bar at
  the front; square lamps set wide.
- **Paint** (the first three are the signature colours): olive `#6b7a4b`, sand `#c8a165`, rust `#9c3b2a`, chalk
  `#e9e4d8`, graphite `#3b3f45`, amber `#d9822b`.

| Model | Body | Price | Top speed | Size | Built on | Notes |
|---|---|---:|---:|---|---|---|
| Petra | short 4x4 | $3,400 | 133 km/h | 3.9 × 1.8 | **new** (`jeep`) | damage 60 %, best off asphalt |
| Mulo | pickup | $6,500 | 144 km/h | 5.3 × 1.95 | Pickup | damage 60 % |
| Atlas | SUV | $24,000 | 169 km/h | 4.8 × 2.0 | SUV | damage 70 % |
| Skiron | rally hatch | $30,000 | 191 km/h | 4.3 × 1.85 | Rally car | |
| Skiron Evo | homologation rally car | $64,000 | 209 km/h | 4.35 × 1.95 | **new** (`rallyevo`) | |

![Karavi Petra](cars/karavi-petra.png) ![Karavi Mulo](cars/karavi-mulo.png)
![Karavi Atlas](cars/karavi-atlas.png) ![Karavi Skiron](cars/karavi-skiron.png)
![Karavi Skiron Evo](cars/karavi-evo.png)

- **Petra**: "Goes where the map turns brown." Boxy, spare wheel at the rear.
- **Mulo**: "Load bed, steel bumpers, no fuss."
- **Atlas**: "Mountain roads, family on board."
- **Skiron**: "Built to slide on gravel."
- **Skiron Evo**: "The stage winner, street-legal." Flared arches, bonnet vents, big wing.

## Meridian — comfort

A Nicosia coachbuilder that moved on to building its own cars. Values: calm, quality,
long distances.

- **Customers**: tourers and players who want stability. Heavy cars that win shoving
  matches.
- **Dealers**: the coastal cities (Limassol, Larnaca, Paphos).
- **Design**: a wide chrome grille bar across the nose and a thin chrome window line;
  long slit lamps that wrap round the corners.
- **Paint** (the first three are the signature colours): navy `#1f3a5f`, silver `#c9ccd1`, claret `#6e1f2b`, ivory
  `#f4f1ea`, onyx `#2b2b2e`, cypress `#4a6b5d`.

| Model | Body | Price | Top speed | Size | Built on | Notes |
|---|---|---:|---:|---|---|---|
| Viaggio | estate | $9,000 | 166 km/h | 4.8 × 1.9 | Estate | |
| Corsa | saloon | $15,000 | 173 km/h | 4.7 × 1.9 | Saloon | |
| Imperio | executive limousine | $44,000 | 205 km/h | 5.1 × 1.95 | **new** (`luxury`) | damage 80 % |
| Orizzonte | grand tourer | $72,000 | 227 km/h | 4.7 × 1.95 | Grand tourer | |

![Meridian Viaggio](cars/meridian-viaggio.png) ![Meridian Corsa](cars/meridian-corsa.png)
![Meridian Imperio](cars/meridian-imperio.png) ![Meridian Orizzonte](cars/meridian-orizzonte.png)

- **Viaggio**: "Room for everything, smooth over everything."
- **Corsa**: "Quiet, quick enough, always composed."
- **Imperio**: "Arrive first, unruffled." Extra-long cabin, two-tone roof.
- **Orizzonte**: "Coast to coast at full speed."

## Halcyon — light and sporty

Founded in Paphos by two racing mechanics who believe that lightness wins. Values:
handling and driver feel.

- **Customers**: cornering specialists, twisty old towns and coast roads.
- **Dealers**: coast roads and resort towns (Paphos, Protaras), found by driving.
- **Design**: one offset racing stripe over the bonnet and roof, bonnet vents; teardrop
  lamps.
- **Paint** (the first three are the signature colours): white `#f5f5f0`, azure `#2e6fd8`, yellow `#ffd23f`, red
  `#d7263d`, black `#1b1b1e`, aqua `#5fc2b7`.

| Model | Body | Price | Top speed | Size | Built on | Notes |
|---|---|---:|---:|---|---|---|
| Zefiro | hot hatch | $19,000 | 180 km/h | 4.2 × 1.85 | Hot hatch | |
| Brisa | roadster | $28,000 | 194 km/h | 4.0 × 1.75 | Roadster | was $33,000 |
| Vela | sports coupé | $40,000 | 209 km/h | 4.4 × 1.9 | Sports coupé | was $38,000 |
| Piuma | track car | $58,000 | 216 km/h | 3.9 × 1.8 | **new** (`track`) | |

![Halcyon Zefiro](cars/halcyon-zefiro.png) ![Halcyon Brisa](cars/halcyon-brisa.png)
![Halcyon Vela](cars/halcyon-vela.png) ![Halcyon Piuma](cars/halcyon-piuma.png)

- **Zefiro**: "Small, angry, always on the limit."
- **Brisa**: "Top down, best grip on the island."
- **Vela**: "The all-rounder for every race type."
- **Piuma**: "A race car with number plates." Open, roll hoop, splitter and wing.

The Brisa and Vela prices move apart so that the two cars do not do the same job at the
same price.

## Talos — muscle and drift

Named after the bronze giant of Greek myth: a family of engine builders from the Larnaca
industrial zone. Values: big engines, rear-wheel drive.

- **Customers**: drifters and lovers of straight-line speed. Every Talos has a loose
  handbrake (low handbrake grip).
- **Dealers**: city outskirts, industrial estates, highway junctions.
- **Design**: wide bonnet stripes and a raised scoop, a long bonnet and a short deck;
  twin round lamps in a black grille.
- **Paint** (the first three are the signature colours): bronze `#b5651d`, black `#111214`, fire `#e03a1e`, white
  `#f2f2f2`, racing green `#2a5d3c`, saffron `#f0a202`.

| Model | Body | Price | Top speed | Size | Built on | Notes |
|---|---|---:|---:|---|---|---|
| Arges | pony coupé | $12,500 | 176 km/h | 4.6 × 1.85 | **new** (`pony`) | |
| Brontes | muscle car | $48,000 | 220 km/h | 4.9 × 1.95 | Muscle car | |
| Steropes | four-door super-saloon | $98,000 | 230 km/h | 5.0 × 1.95 | **new** (`supersaloon`) | damage 85 % |

![Talos Arges](cars/talos-arges.png) ![Talos Brontes](cars/talos-brontes.png)
![Talos Steropes](cars/talos-steropes.png)

- **Arges**: "Your first sideways car." A shortened muscle car, one stripe, no scoop.
- **Brontes**: "Thunder on the straights, smoke in the bends."
- **Steropes**: "Seats four, drifts like two." Twin scoops, quad exhaust.

## Aetos — exotic precision

"Eagle" in Greek: an aerospace engineer's carbon-fibre workshop. Values: precision,
aerodynamics, exclusivity.

- **Customers**: endgame grip racers.
- **Dealers**: two marinas (Limassol, Ayia Napa), both found by driving.
- **Design**: an angular wedge nose, a louvre grid on the engine cover and a black
  canopy; thin angled blade lamps.
- **Paint** (the first three are the signature colours): titanium `#c0c4c8`, petrol blue `#0f4c5c`, orange `#f27d0c`,
  white `#fafafa`, carbon `#161616`, violet `#8a1c7c`.

| Model | Body | Price | Top speed | Size | Built on | Notes |
|---|---|---:|---:|---|---|---|
| Ala | front-mid berlinetta | $88,000 | 230 km/h | 4.5 × 1.95 | **new** (`berlinetta`) | |
| Aquila | supercar | $125,000 | 245 km/h | 4.5 × 2.0 | Supercar | |
| Aquila R | track supercar | $180,000 | 259 km/h | 4.6 × 2.0 | **new** (`superR`) | |

![Aetos Ala](cars/aetos-ala.png) ![Aetos Aquila](cars/aetos-aquila.png)
![Aetos Aquila R](cars/aetos-aquila-r.png)

- **Ala**: "Lighter and sharper than any GT." Lighter and twitchier than the heavy,
  stable Meridian Orizzonte.
- **Aquila**: "Mid-engine, wings, no compromises."
- **Aquila R**: "Barely legal, barely tamed." Bigger wing, splitter, side fins.

## Elaia — electric

"Olive" in Greek: a university spin-off from Nicosia. Values: silence, efficiency,
instant torque.

- **Customers**: street sprints and tight old towns. Elaia cars launch hard but have a
  lower top speed; they whine instead of roaring.
- **Dealers**: Nicosia and the new districts.
- **Design**: a closed smooth nose with no grille, one light bar across the front and
  the rear, a glass roof drawn as a dark band.
- **Paint** (the first three are the signature colours): olive green `#9bb53a`, pearl `#f3f4ef`, slate `#2c4a52`, clay
  `#e3b5a4`, sky `#7fb7d9`, graphite `#3c3c3c`.

| Model | Body | Price | Top speed | Size | Built on | Notes |
|---|---|---:|---:|---|---|---|
| Kokki | electric micro | $2,800 | 130 km/h | 3.4 × 1.6 | **new** (`evmicro`) | |
| Lumo | EV hatch | $10,500 | 169 km/h | 4.2 × 1.85 | **new** (`ev`) | |
| Aura | EV sports saloon | $34,000 | 198 km/h | 4.7 × 1.9 | **new** (`evsport`) | |
| Astrapi | EV performance coupé | $112,000 | 223 km/h | 4.6 × 1.95 | **new** (`evperf`) | |

![Elaia Kokki](cars/elaia-kokki.png) ![Elaia Lumo](cars/elaia-lumo.png)
![Elaia Aura](cars/elaia-aura.png) ![Elaia Astrapi](cars/elaia-astrapi.png)

- **Kokki**: "Silent dart for old-town alleys."
- **Lumo**: "Fastest off the line in its class."
- **Aura**: "Launches like a supercar, hums like a fridge."
- **Astrapi**: "Lightning, quite literally." Wide fastback, light-bar wing.

## Ostro — hypercars

Named after the southern wind: a hidden atelier that builds a handful of cars a year.
Values: speed and legend.

- **Customers**: the final goal of the career.
- **Dealers**: one, hidden at the end of the Akamas peninsula dirt track, never shown on
  the map before the player drives past it.
- **Design**: a teardrop canopy, long twin rear fins, a gold pinstripe and very wide
  rear arches; four small pinpoint lamps.
- **Paint** (the first three are the signature colours): gloss black `#0b0b0d`, gold `#c9a227`, oxblood `#7a0e14`, bone
  `#e8e6e1`, midnight `#1e3d6b`, gunmetal `#3f3f44`.

| Model | Body | Price | Top speed | Size | Built on | Notes |
|---|---|---:|---:|---|---|---|
| Libeccio | hypercar | $260,000 | 274 km/h | 4.6 × 2.05 | **new** (`hyper`) | |
| Tramontana | track hypercar | $390,000 | 295 km/h | 4.8 × 2.05 | **new** (`hyperX`) | the fastest car on the island |

![Ostro Libeccio](cars/ostro-libeccio.png) ![Ostro Tramontana](cars/ostro-tramontana.png)

- **Libeccio**: "The wind you hear after it passes." Low wing.
- **Tramontana**: "The fastest thing on the island." Longtail, full-width active wing.

The hypercars only make sense on long, fast roads (the A1 motorway, the Limassol–Paphos
road): the races of the top tier have to use them.

## Used lots

Used lots belong to no maker: they sell pre-owned cars with a tired engine (top speed
and acceleration × wear), cheaper than new.

| Car | Built on | Price | Wear |
|---|---|---:|---:|
| Meridian Corsa, pre-owned | Saloon | $5,000 | 0.97 |
| Halcyon Vela, pre-owned | Sports coupé | $22,000 | 0.9 |

These replace the "Used saloon" and "Used sports coupé" of the current dealer list.

## All models by price

| Price | Maker | Model | Body | Top speed |
|---:|---|---|---|---:|
| $1,600 | Aphra | Pulce | city car | 137 km/h |
| $2,500 | Aphra | Furgo | panel van | 130 km/h |
| $2,800 | Elaia | Kokki | electric micro | 130 km/h |
| $3,400 | Karavi | Petra | short 4x4 | 133 km/h |
| $4,000 | Aphra | Strada | hatchback | 151 km/h |
| $5,000 | used lot | Corsa, pre-owned | saloon | 168 km/h |
| $6,500 | Karavi | Mulo | pickup | 144 km/h |
| $7,500 | Aphra | Strada Sprint | warm hatch | 166 km/h |
| $9,000 | Meridian | Viaggio | estate | 166 km/h |
| $10,500 | Elaia | Lumo | EV hatch | 169 km/h |
| $12,500 | Talos | Arges | pony coupé | 176 km/h |
| $15,000 | Meridian | Corsa | saloon | 173 km/h |
| $19,000 | Halcyon | Zefiro | hot hatch | 180 km/h |
| $22,000 | used lot | Vela, pre-owned | sports coupé | 188 km/h |
| $24,000 | Karavi | Atlas | SUV | 169 km/h |
| $28,000 | Halcyon | Brisa | roadster | 194 km/h |
| $30,000 | Karavi | Skiron | rally hatch | 191 km/h |
| $34,000 | Elaia | Aura | EV sports saloon | 198 km/h |
| $40,000 | Halcyon | Vela | sports coupé | 209 km/h |
| $44,000 | Meridian | Imperio | limousine | 205 km/h |
| $48,000 | Talos | Brontes | muscle car | 220 km/h |
| $58,000 | Halcyon | Piuma | track car | 216 km/h |
| $64,000 | Karavi | Skiron Evo | rally car | 209 km/h |
| $72,000 | Meridian | Orizzonte | grand tourer | 227 km/h |
| $88,000 | Aetos | Ala | berlinetta | 230 km/h |
| $98,000 | Talos | Steropes | super-saloon | 230 km/h |
| $112,000 | Elaia | Astrapi | EV coupé | 223 km/h |
| $125,000 | Aetos | Aquila | supercar | 245 km/h |
| $180,000 | Aetos | Aquila R | track supercar | 259 km/h |
| $260,000 | Ostro | Libeccio | hypercar | 274 km/h |
| $390,000 | Ostro | Tramontana | track hypercar | 295 km/h |

## New handling types

Target numbers for the 13 new `VEHICLE_TUNING` types, each a variation of an existing
type (unlisted values are those of the base). Units: m, m/s, m/s², 1/s. They are a
starting point for tuning, not final.

| Type | Model | Base | Size | Top | Accel. | Brakes | Grip | Other |
|---|---|---|---|---:|---:|---:|---:|---|
| `warmhatch` | Aphra Strada Sprint | compact | 4.3 × 1.85 | 46 | 10 | 16 | 11 | |
| `jeep` | Karavi Petra | compact | 3.9 × 1.8 | 37 | 8 | | 9.5 | best grip off asphalt |
| `rallyevo` | Karavi Skiron Evo | rally | 4.35 × 1.95 | 58 | 13.5 | | 12.5 | handbrake grip 1.4 |
| `luxury` | Meridian Imperio | sedan | 5.1 × 1.95 | 57 | 11 | 17 | 10.5 | heavy |
| `track` | Halcyon Piuma | roadster | 3.9 × 1.8 | 60 | 13 | 22 | 14 | steer falloff 22 |
| `pony` | Talos Arges | muscle | 4.6 × 1.85 | 49 | 10.5 | | 9.5 | handbrake grip 0.8 |
| `supersaloon` | Talos Steropes | muscle | 5.0 × 1.95 | 64 | 14 | | 11 | handbrake grip 0.9 |
| `berlinetta` | Aetos Ala | gt | 4.5 × 1.95 | 64 | 13.5 | 21 | 13.5 | lighter than the GT |
| `superR` | Aetos Aquila R | super | 4.6 × 2.0 | 72 | 16 | 23 | 15 | steer falloff 24 |
| `evmicro` | Elaia Kokki | micro | 3.4 × 1.6 | 36 | 10 | | 10.5 | accel fade 0.6 |
| `ev` | Elaia Lumo | compact | 4.2 × 1.85 | 47 | 11.5 | | 10.5 | accel fade 0.7 |
| `evsport` | Elaia Aura | sedan | 4.7 × 1.9 | 55 | 14 | | 11.5 | accel fade 0.7 |
| `evperf` | Elaia Astrapi | sports | 4.6 × 1.95 | 62 | 16 | | 12.5 | accel fade 0.7 |
| `hyper` | Ostro Libeccio | super | 4.6 × 2.05 | 76 | 17 | 24 | 15.5 | |
| `hyperX` | Ostro Tramontana | super | 4.8 × 2.05 | 82 | 18.5 | 25 | 16 | steer falloff 24 |

**Accel fade** (electric cars only, a new optional tuning field, default 1): below 1
the acceleration stays strong near the top speed:
`accel × (1 − accelFade × speed / maxSpeed)`.

## Money

These are today's rules. The discovery career moves repairs to workshops and upgrades
to tuning shops; this section changes with it.

- **Upgrades**: engine, gearbox, tyres (grip), brakes, weight reduction; levels 1, 2
  and 3 cost 10, 20 and 35 % of the price, with a floor of $400, $900 and $1,800.
- **Full repair**: 20 % of the price for a wrecked car; a roadside mechanic costs 1.5
  times as much.
- **Selling**: 60 % of what was paid (price and upgrades), less any repairs needed.
- Full damage costs 25 % of the top speed and acceleration.
- **Paint and options** (with the makers' milestone): every model comes in its maker's
  six colours at no cost; a stripe or two-tone livery costs $300, a wheel style $200.
  Options are cosmetic only.

## Current models (until the makers milestone)

The game still sells these 16 plain models, drawn without the makers' cues, in any
garage the player owns. Their numbers (`src/gameplay/cars.js`, `VEHICLE_TUNING`):

| Car | Becomes | Price | Top speed | Accel. | Brakes | Grip | Damage taken |
|---|---|---:|---:|---:|---:|---:|---:|
| City car | Aphra Pulce | $1,800 | 137 km/h | 8.0 | 16 | 10.5 | 100 % |
| Panel van | Aphra Furgo | $2,500 | 130 km/h | 6.0 | 12 | 8.0 | 50 % |
| Hatchback | Aphra Strada | $4,000 | 151 km/h | 9.0 | 16 | 10.0 | 100 % |
| Used saloon | used Meridian Corsa | $5,000 | 168 km/h | 9.5 | 16 | 10.5 | 100 % |
| Pickup | Karavi Mulo | $6,500 | 144 km/h | 7.5 | 13 | 8.5 | 60 % |
| Estate | Meridian Viaggio | $9,000 | 166 km/h | 9.4 | 16 | 10.5 | 100 % |
| Saloon | Meridian Corsa | $15,000 | 173 km/h | 9.8 | 16 | 10.5 | 100 % |
| Hot hatch | Halcyon Zefiro | $19,000 | 180 km/h | 11.0 | 18 | 11.5 | 100 % |
| Used sports coupé | used Halcyon Vela | $22,000 | 188 km/h | 10.8 | 19 | 12.0 | 100 % |
| SUV | Karavi Atlas | $24,000 | 169 km/h | 9.5 | 15 | 9.5 | 70 % |
| Rally car | Karavi Skiron | $30,000 | 191 km/h | 11.5 | 18 | 11.0 | 100 % |
| Roadster | Halcyon Brisa | $33,000 | 194 km/h | 11.0 | 19 | 12.5 | 100 % |
| Sports coupé | Halcyon Vela | $38,000 | 209 km/h | 12.0 | 19 | 12.0 | 100 % |
| Muscle car | Talos Brontes | $48,000 | 220 km/h | 12.5 | 16 | 9.5 | 100 % |
| Grand tourer | Meridian Orizzonte | $72,000 | 227 km/h | 13.0 | 20 | 12.5 | 100 % |
| Supercar | Aetos Aquila | $125,000 | 245 km/h | 15.0 | 22 | 14.0 | 100 % |

Saves keep the old model ids: the makers milestone maps them to the new models.

## Keeping this page up to date

When a model or its tuning changes, update `tools/car-makers.js` and the numbers here.
To redraw the pictures, run `python tools/car_pictures.py` (all models, or a list of
look ids): it opens `tools/car-pictures.html?look=<id>` in a headless Chromium-based
browser and saves a 280 × 140 screenshot (40 px/m, car at x 3.5 m, y 1.65 m, in the
maker's first colour, on `#4a4d52` asphalt) as `docs/cars/<look id>.png`.
`tools/showroom.html` shows every maker and model large, in several colours.
