# MicroCity — Cars the player can drive

Every car below is sold by the dealer in any garage the player owns (pause menu or the
garage screen). Prices and handling come from `src/gameplay/cars.js` (`CAR_MODELS`) and
`src/entities/vehicle-physics.js` (`VEHICLE_TUNING`); the pictures are the in-game
vector drawings (`src/render/sprites.js`, `src/render/car-details.js`), seen from
above with the front to the right, in the player's red. A new career starts with the
Hatchback.

Buses and trucks only appear in the traffic: the player cannot drive them.

## How to read the numbers

- **Top speed**: the speed at which the engine stops pushing, new and with no damage.
  **Fully upgraded** is the top speed with every upgrade at level 3.
- **Acceleration**: m/s² from standstill. It falls off as the car nears its top speed.
- **Brakes**: braking deceleration in m/s².
- **Grip**: how fast sideways sliding dies out (1/s). Higher means the car sticks to the
  road; lower means it slides more in fast corners.
- **Handbrake grip**: the grip left while the handbrake is pulled. Lower values give
  longer drifts.
- **Damage taken**: the share of the normal damage an impact does to this car.
- **Upgrades**: cost of levels 1, 2 and 3 for each upgrade kind (engine, gearbox, tyres,
  brakes, weight reduction): 10, 20 and 35 % of the price, with a floor of $400, $900
  and $1,800.
- **Full repair**: the cost of repairing a car that is completely wrecked (20 % of its
  price). A roadside mechanic costs 1.5 times as much.
- A car sells for 60 % of what was paid for it (price and upgrades), less any repairs it
  needs. Full damage costs 25 % of the top speed and acceleration.

## Overview

| Car | Price | Top speed | Fully upgraded | Accel. | Brakes | Grip | Damage taken |
|---|---:|---:|---:|---:|---:|---:|---:|
| [City car](#city-car) | $1,800 | 137 km/h | 162 km/h | 8.0 | 16 | 10.5 | 100 % |
| [Panel van](#panel-van) | $2,500 | 130 km/h | 154 km/h | 6.0 | 12 | 8.0 | 50 % |
| [Hatchback](#hatchback) | $4,000 | 151 km/h | 180 km/h | 9.0 | 16 | 10.0 | 100 % |
| [Used saloon](#used-saloon) | $5,000 | 168 km/h | 199 km/h | 9.5 | 16 | 10.5 | 100 % |
| [Pickup](#pickup) | $6,500 | 144 km/h | 171 km/h | 7.5 | 13 | 8.5 | 60 % |
| [Estate](#estate) | $9,000 | 166 km/h | 197 km/h | 9.4 | 16 | 10.5 | 100 % |
| [Saloon](#saloon) | $15,000 | 173 km/h | 205 km/h | 9.8 | 16 | 10.5 | 100 % |
| [Hot hatch](#hot-hatch) | $19,000 | 180 km/h | 214 km/h | 11.0 | 18 | 11.5 | 100 % |
| [Used sports coupé](#used-sports-coupé) | $22,000 | 188 km/h | 223 km/h | 10.8 | 19 | 12.0 | 100 % |
| [SUV](#suv) | $24,000 | 169 km/h | 201 km/h | 9.5 | 15 | 9.5 | 70 % |
| [Rally car](#rally-car) | $30,000 | 191 km/h | 227 km/h | 11.5 | 18 | 11.0 | 100 % |
| [Roadster](#roadster) | $33,000 | 194 km/h | 231 km/h | 11.0 | 19 | 12.5 | 100 % |
| [Sports coupé](#sports-coupé) | $38,000 | 209 km/h | 248 km/h | 12.0 | 19 | 12.0 | 100 % |
| [Muscle car](#muscle-car) | $48,000 | 220 km/h | 261 km/h | 12.5 | 16 | 9.5 | 100 % |
| [Grand tourer](#grand-tourer) | $72,000 | 227 km/h | 269 km/h | 13.0 | 20 | 12.5 | 100 % |
| [Supercar](#supercar) | $125,000 | 245 km/h | 291 km/h | 15.0 | 22 | 14.0 | 100 % |

## City car

![City car](cars/citycar.png)

The cheapest car on the island: short, narrow and nimble (the tightest steering of all,
0.65 rad), with a white roof. Slower than the Hatchback; good for weaving through old
town streets, not for long straights.

| | |
|---|---|
| Price | $1,800 |
| Size | 3.6 × 1.65 m |
| Top speed | 137 km/h (162 fully upgraded) |
| Acceleration / brakes / grip | 8.0 / 16 / 10.5 |
| Handbrake grip | 1.1 |
| Damage taken | 100 % |
| Upgrades | $400 / $900 / $1,800 |
| Full repair | $360 |

## Panel van

![Panel van](cars/van.png)

The slowest car, with a roof rack and side stripes. Its sturdy body takes only half the
damage, which makes it cheap to keep on the road. It slides early in corners.

| | |
|---|---|
| Price | $2,500 |
| Size | 5.2 × 2.1 m |
| Top speed | 130 km/h (154 fully upgraded) |
| Acceleration / brakes / grip | 6.0 / 12 / 8.0 |
| Handbrake grip | 1.1 |
| Damage taken | 50 % |
| Upgrades | $400 / $900 / $1,800 |
| Full repair | $500 |

## Hatchback

![Hatchback](cars/hatch.png)

The car every career starts with: a balanced compact with a white roof stripe.

| | |
|---|---|
| Price | $4,000 |
| Size | 4.3 × 1.85 m |
| Top speed | 151 km/h (180 fully upgraded) |
| Acceleration / brakes / grip | 9.0 / 16 / 10.0 |
| Handbrake grip | 1.1 |
| Damage taken | 100 % |
| Upgrades | $400 / $900 / $1,800 |
| Full repair | $800 |

## Used saloon

![Used saloon](cars/used-saloon.png)

A Saloon with a tired engine (97 % of the top speed and acceleration) at a third of the
price: the first real step up from the Hatchback.

| | |
|---|---|
| Price | $5,000 |
| Size | 4.7 × 1.9 m |
| Top speed | 168 km/h (199 fully upgraded) |
| Acceleration / brakes / grip | 9.5 / 16 / 10.5 |
| Handbrake grip | 1.1 |
| Damage taken | 100 % |
| Upgrades | $500 / $1,000 / $1,800 |
| Full repair | $1,000 |

## Pickup

![Pickup](cars/pickup.png)

A workhorse with an open load bed. It is slow and long, brakes late and slides, but it
takes only 60 % of the damage: it shrugs off contact with the traffic.

| | |
|---|---|
| Price | $6,500 |
| Size | 5.3 × 1.95 m |
| Top speed | 144 km/h (171 fully upgraded) |
| Acceleration / brakes / grip | 7.5 / 13 / 8.5 |
| Handbrake grip | 1.1 |
| Damage taken | 60 % |
| Upgrades | $700 / $1,300 / $2,300 |
| Full repair | $1,300 |

## Estate

![Estate](cars/estate.png)

A long saloon with roof rails and chrome trim, nearly as quick as the Saloon for a
little over half its price.

| | |
|---|---|
| Price | $9,000 |
| Size | 4.8 × 1.9 m |
| Top speed | 166 km/h (197 fully upgraded) |
| Acceleration / brakes / grip | 9.4 / 16 / 10.5 |
| Handbrake grip | 1.1 |
| Damage taken | 100 % |
| Upgrades | $900 / $1,800 / $3,200 |
| Full repair | $1,800 |

## Saloon

![Saloon](cars/saloon.png)

A comfortable four-door with a boot spoiler and chrome trim: steady and predictable.

| | |
|---|---|
| Price | $15,000 |
| Size | 4.7 × 1.9 m |
| Top speed | 173 km/h (205 fully upgraded) |
| Acceleration / brakes / grip | 9.8 / 16 / 10.5 |
| Handbrake grip | 1.1 |
| Damage taken | 100 % |
| Upgrades | $1,500 / $3,000 / $5,300 |
| Full repair | $3,000 |

## Hot hatch

![Hot hatch](cars/hothatch.png)

A small car with a big engine: bonnet scoop, spoiler and side vents. It accelerates
like a coupé and keeps its steering sharp at speed (falloff 18 m/s).

| | |
|---|---|
| Price | $19,000 |
| Size | 4.2 × 1.85 m |
| Top speed | 180 km/h (214 fully upgraded) |
| Acceleration / brakes / grip | 11.0 / 18 / 11.5 |
| Handbrake grip | 1.1 |
| Damage taken | 100 % |
| Upgrades | $1,900 / $3,800 / $6,700 |
| Full repair | $3,800 |

## Used sports coupé

![Used sports coupé](cars/used-coupe.png)

A Sports coupé with a worn engine (90 %): still quick, at a little more than half the
price of a new one.

| | |
|---|---|
| Price | $22,000 |
| Size | 4.4 × 1.9 m |
| Top speed | 188 km/h (223 fully upgraded) |
| Acceleration / brakes / grip | 10.8 / 19 / 12.0 |
| Handbrake grip | 1.1 |
| Damage taken | 100 % |
| Upgrades | $2,200 / $4,400 / $7,700 |
| Full repair | $4,400 |

## SUV

![SUV](cars/suv.png)

A tall, wide car with roof rails and a spare wheel on the tailgate. It takes 70 % of the
damage and holds its own in the traffic, but it rolls into corners with less grip.

| | |
|---|---|
| Price | $24,000 |
| Size | 4.8 × 2.0 m |
| Top speed | 169 km/h (201 fully upgraded) |
| Acceleration / brakes / grip | 9.5 / 15 / 9.5 |
| Handbrake grip | 1.1 |
| Damage taken | 70 % |
| Upgrades | $2,400 / $4,800 / $8,400 |
| Full repair | $4,800 |

## Rally car

![Rally car](cars/rally.png)

Built for tight streets: a number roundel on the roof, a pod of four lamps on the
bonnet and a wing. Its handbrake keeps more grip (1.5) and swings the tail harder
(×1.9), so hairpins are taken sideways.

| | |
|---|---|
| Price | $30,000 |
| Size | 4.3 × 1.85 m |
| Top speed | 191 km/h (227 fully upgraded) |
| Acceleration / brakes / grip | 11.5 / 18 / 11.0 |
| Handbrake grip | 1.5 (yaw ×1.9) |
| Damage taken | 100 % |
| Upgrades | $3,000 / $6,000 / $10,500 |
| Full repair | $6,000 |

## Roadster

![Roadster](cars/roadster.png)

A small open two-seater with tan leather seats and roll hoops. Light and short, with
more grip than the coupé: the best car for twisty roads below the GT.

| | |
|---|---|
| Price | $33,000 |
| Size | 4.0 × 1.75 m |
| Top speed | 194 km/h (231 fully upgraded) |
| Acceleration / brakes / grip | 11.0 / 19 / 12.5 |
| Handbrake grip | 1.1 |
| Damage taken | 100 % |
| Upgrades | $3,300 / $6,600 / $11,600 |
| Full repair | $6,600 |

## Sports coupé

![Sports coupé](cars/coupe.png)

The classic racer: twin stripes and a rear wing, quick and grippy.

| | |
|---|---|
| Price | $38,000 |
| Size | 4.4 × 1.9 m |
| Top speed | 209 km/h (248 fully upgraded) |
| Acceleration / brakes / grip | 12.0 / 19 / 12.0 |
| Handbrake grip | 1.1 |
| Damage taken | 100 % |
| Upgrades | $3,800 / $7,600 / $13,300 |
| Full repair | $7,600 |

## Muscle car

![Muscle car](cars/muscle.png)

Long bonnet, twin stripes, a scoop: huge power on the straights, but little grip, weak
brakes for its speed and a loose handbrake (0.9). It needs space to brake before
corners.

| | |
|---|---|
| Price | $48,000 |
| Size | 4.9 × 1.95 m |
| Top speed | 220 km/h (261 fully upgraded) |
| Acceleration / brakes / grip | 12.5 / 16 / 9.5 |
| Handbrake grip | 0.9 |
| Damage taken | 100 % |
| Upgrades | $4,800 / $9,600 / $16,800 |
| Full repair | $9,600 |

## Grand tourer

![Grand tourer](cars/gt.png)

A fast, refined coupé with chrome trim and side vents: very quick, strong brakes and
grip, steering that stays sharp at high speed (falloff 21 m/s).

| | |
|---|---|
| Price | $72,000 |
| Size | 4.7 × 1.95 m |
| Top speed | 227 km/h (269 fully upgraded) |
| Acceleration / brakes / grip | 13.0 / 20 / 12.5 |
| Handbrake grip | 1.1 |
| Damage taken | 100 % |
| Upgrades | $7,200 / $14,400 / $25,200 |
| Full repair | $14,400 |

## Supercar

![Supercar](cars/super.png)

The fastest car in the game: a mid-engined wedge with the cabin pushed forward, engine
louvres and a wing. The best acceleration, brakes and grip, and the most expensive to
upgrade and repair.

| | |
|---|---|
| Price | $125,000 |
| Size | 4.5 × 2.0 m |
| Top speed | 245 km/h (291 fully upgraded) |
| Acceleration / brakes / grip | 15.0 / 22 / 14.0 |
| Handbrake grip | 1.1 |
| Damage taken | 100 % |
| Upgrades | $12,500 / $25,000 / $43,800 |
| Full repair | $25,000 |

## Keeping this page up to date

When a model or its tuning changes, update the numbers here. To redraw the pictures,
render each model with `drawVehicle` on a 280 × 140 canvas at 40 px/m (car at x 3.5 m,
y 1.65 m, angle 0, red paint, on `#4a4d52` asphalt) and save it as
`docs/cars/<model id>.png`.
