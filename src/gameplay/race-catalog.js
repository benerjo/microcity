/**
 * Hand-picked races. Only waypoints are stored ([lat, lon], each within ROUTE_CONFIG.snapM
 * of a drivable road): the route between them is computed on the road graph at race
 * time, and the name comes from the OSM roads it uses (race-route.js routeName).
 * `region` matches the map: a static region name, or "fixture:<name>" for test fixtures.
 */

/**
 * @typedef {{ id: string, region: string, town: string, type: 'sprint'|'circuit',
 *   mode: 'street'|'closed', laps?: number, rivals?: number, waypoints: [number, number][] }} RaceDef
 * mode: street race (police, traffic, wanted level) or closed roads (barriers, spectators)
 */

/** @type {RaceDef[]} */
export const RACES = [
  // Limassol
  { id: 'limassol-seafront', mode: 'street', region: 'cyprus', town: 'Limassol', type: 'sprint',
    waypoints: [[34.67165, 33.04227], [34.67798, 33.05053], [34.68443, 33.06009], [34.68736, 33.06591]] },
  { id: 'limassol-old-town', mode: 'closed', region: 'cyprus', town: 'Limassol', type: 'circuit', laps: 2,
    waypoints: [[34.67900, 33.04105], [34.68674, 33.03747], [34.68505, 33.04413], [34.68115, 33.04340]] },
  // Nicosia
  { id: 'nicosia-walls', mode: 'street', region: 'cyprus', town: 'Nicosia', type: 'sprint',
    waypoints: [[35.17319, 33.35208], [35.16563, 33.35208], [35.16341, 33.35567], [35.16518, 33.36770]] },
  { id: 'nicosia-centre', mode: 'closed', region: 'cyprus', town: 'Nicosia', type: 'circuit', laps: 1,
    waypoints: [[35.16869, 33.36075], [35.16518, 33.36770], [35.16258, 33.37398], [35.17183, 33.37395]] },
  // Larnaca
  { id: 'larnaca-coast', mode: 'closed', region: 'cyprus', town: 'Larnaca', type: 'sprint',
    waypoints: [[34.92825, 33.63693], [34.91764, 33.63784], [34.90924, 33.62942]] },
  { id: 'larnaca-centre', mode: 'street', region: 'cyprus', town: 'Larnaca', type: 'circuit', laps: 1,
    waypoints: [[34.91700, 33.62788], [34.91128, 33.61867], [34.91108, 33.63158]] },
  // Paphos
  { id: 'paphos-europis', mode: 'street', region: 'cyprus', town: 'Paphos', type: 'sprint',
    waypoints: [[34.76080, 32.43613], [34.75606, 32.42479], [34.75548, 32.41875], [34.75606, 32.41564]] },
  { id: 'paphos-tombs', mode: 'closed', region: 'cyprus', town: 'Paphos', type: 'circuit', laps: 1,
    waypoints: [[34.76613, 32.41056], [34.75985, 32.41226], [34.76404, 32.41830]] },
  // Famagusta
  { id: 'famagusta-boulevards', mode: 'closed', region: 'cyprus', town: 'Famagusta', type: 'sprint',
    waypoints: [[35.12234, 33.94856], [35.12053, 33.94082], [35.12108, 33.93513], [35.13003, 33.92798]] },
  // Kyrenia
  { id: 'kyrenia-harbour', mode: 'street', region: 'cyprus', town: 'Kyrenia', type: 'sprint',
    waypoints: [[35.33914, 33.32042], [35.33279, 33.31973], [35.33031, 33.32431], [35.33289, 33.33457]] },
  // Test fixture (Paris, Marais)
  { id: 'fixture-marais', mode: 'street', region: 'fixture:paris-small', town: 'Marais', type: 'sprint',
    waypoints: [[48.85815, 2.36448], [48.85550, 2.36364], [48.85583, 2.36850], [48.85939, 2.36763]] },
  // Same streets the other way, closed roads (tests barriers and spectators offline).
  { id: 'fixture-marais-closed', mode: 'closed', region: 'fixture:paris-small', town: 'Marais', type: 'sprint',
    waypoints: [[48.85939, 2.36763], [48.85583, 2.36850], [48.85550, 2.36364], [48.85815, 2.36448]] },
];

/**
 * Races of a map.
 * @param {string} region static region name or "fixture:<name>"
 * @param {RaceDef[]} [races]
 * @returns {RaceDef[]}
 */
export function racesFor(region, races = RACES) {
  return races.filter((r) => r.region === region);
}
