# Terrain elevation — study (M16)

> **Decision (2026-12-12): no-go.** The game uses map data from Geofabrik only, and
> Geofabrik provides no terrain heights. Elevation stays out of the game unless such
> data comes from Geofabrik one day. This study is kept as a record.

Study before any code (2026-12-12). It covers where heights would come from, what they
would change in play, how to draw them in top-down vector art, what they cost, and the
decisions left to the user. **Recommendation: go, in two steps.** Step 1 is a prototype
on one tile, to measure how noisy the road heights are in town. Step 2 is the full
implementation if the prototype passes.

## 1. Data

OSM has almost no terrain heights: `ele` is set on peaks and a few other points, and
`incline` on a few steep streets. A digital elevation model is needed.

| Source | Resolution | Surface | Licence | Access |
|---|---|---|---|---|
| **Copernicus DEM GLO-30** | 1″ (~30 m) | DSM (buildings and trees included) | free, worldwide, attribution required | public AWS bucket, no account |
| SRTM 1″ | ~30 m | DSM, older (2000) | public domain | NASA Earthdata account |
| FABDEM | ~30 m | bare earth (buildings and trees removed) | CC BY-NC-SA, non-commercial only | Bristol University download |
| EU-DEM v1.1 | 25 m | DSM | free with attribution | EEA, Europe only |

**Choice: Copernicus GLO-30.** It is the most recent data, can be fetched without an
account, and allows redistribution. FABDEM would avoid the building problem below, but
its non-commercial clause is a trap for a game.

- **Tiles:** 1° × 1° Cloud Optimized GeoTIFFs, float32, DEFLATE. Cyprus needs 5 tiles:
  N34 E032, N34 E033, N35 E032, N35 E033 and N35 E034 (the Karpas peninsula). That is
  about 100–150 MB to download, once: the DEM does not change, unlike the daily OSM
  extract.
- **Licence:** distributing the data to the public requires showing its source notice,
  plus a notice that the data was modified. The short form would sit beside the OSM
  attribution, with the full text on a credits page. The licence text linked from the
  AWS bucket may be outdated, so check the current one on the Copernicus site first.
- **Hard constraints.** "Raw OSM data, served as static chunks" stays true for the map.
  The DEM would be a second source, converted at deploy time by `tools/` (Python stdlib)
  into the same static chunks: no live API, no pre-rendered tiles. The OSM-only wording
  of `CLAUDE.md` must be updated, which needs the user's OK.
- **GeoTIFF reading in Python stdlib:** TIFF tags, tiled layout, `zlib` for DEFLATE, and
  the floating-point predictor if one is set. That is about 200 lines with tests. Risk:
  moderate, because one tile has to be inspected to know the exact layout.

### The DSM problem

GLO-30 is a *surface* model: in a town, a 30 m cell next to a street carries some of
the roof heights. Sampled as is, the roads of central Limassol would get bumps of 5 to
15 m, which no player should feel. The planned fix:

- Height of each road node: the *lowest* DEM value within ~15 m (streets are below the
  roofs).
- Then smoothing along each way, with a ~60 m window, and the slope capped at 15 %
  except where OSM maps an `incline`.
- Ground off the roads: the same lowest-value filter with a larger radius. It is only
  used for shading.
- The prototype step measures what remains. A seafront road must come out flat within
  ±1 m, and a known climb such as the road up to Troodos must keep its slope.

## 2. Format and cost

- The chunks are 0.005° (~556 m × 458 m), which is only 18 × 18 cells of 1″. Each chunk
  would hold a 19 × 19 grid with shared edges, as int16 decimetres (the Olympus summit,
  1,952 m, fits), delta-encoded in the chunk JSON as a new field `h`. Each road node
  would get its filtered height, in a parallel array `rh`.
- About 1–1.5 KB per chunk, so ~45 MB for 37,580 chunks: +14 % on the current 331 MB.
  The file count does not change, which matters because GitHub Pages sync time grows
  with the number of files.
- `FORMAT_VERSION` bump in `tools/region_extract.py` and `expandChunk`.
- **Runtime:**
  - Height lookup is a pure function: a bilinear read plus its gradient, about 1 µs per
    car per step.
  - Memory is negligible: ~20 KB for the loaded chunks.
  - Parsing stays in the worker.
  - The main cost is the hillshade baked into the ground tiles, paid once per tile
    rather than per frame. Measure it, against a budget of ≤ 2 ms per tile.

## 3. Gameplay

- **Slope force:** `a = −g · (∇h · heading)`. A 5 % grade gives ±0.49 m/s², a 10 % grade
  ±0.98 m/s², against 6–12 m/s² of engine acceleration and 12–19 m/s² of braking:
  - **In town:** a small but real effect. Uphill sprints feel slower, downhill braking
    takes longer.
  - **In the Troodos:** clearly felt, which is where the hill climbs in the game design
    would come from.
- **Not modelled:**
  - side slope;
  - jumps and crests (a top-down view gives no airtime cue, and the roads have no z);
  - props or pedestrians rolling downhill.
- **Bridges and tunnels:** a bridge deck follows a straight line between the heights of
  its two end nodes, not the DEM (which shows the valley under it). `levels.js` still
  decides which deck a car is on, unchanged.
- **AI:** rivals and police use the same vehicle physics, so slopes affect them through
  the same force (fair). The backward braking pass of `speedProfile` would use
  `brake − g·grade` on descents so that rivals still make the corners. Traffic needs
  nothing.
- **Medal times:** they come from simulated laps (M14), so they follow automatically.

## 4. Rendering (top-down, vector, no 3D)

- **Hillshade:** each ground tile is multiplied by a shade computed from the height
  gradient, lit from the same direction as the building shadows. It is subtle in town
  and strong in the mountains.
- **Optional:** 10 m contour lines in the countryside only; a tint of the island map by
  altitude.
- **HUD:** an optional grade arrow next to the speed limit sign ("↗ 8 %") on climbs above
  5 %.

## 5. Plan if go (~1 week part-time)

1. **Prototype (go/no-go for physics):** `tools/` reader for one GLO-30 tile (N34 E033:
   Limassol and the Troodos), the road filter, and a report with height profiles of 5
   known roads. If the town roads stay noisy after filtering, keep the shading only and
   leave physics out.
2. **Conversion:** all 5 tiles, the chunk fields `h` and `rh`, the format bump, a cache
   in `_data/` and in the deploy workflow (one key, kept forever).
3. **`world/terrain.js`:** a pure height and gradient lookup, with tests. Then the slope
   force in `vehicle-physics.js` and the AI braking pass.
4. **Rendering:** hillshade in `ground-tiles.js` and the HUD grade; then the attribution
   and credits.
5. **Checks:** a playtest on a fixture with a synthetic slope, and frame times in town
   and in the Troodos.

## 6. Decisions for the user

- **Go or no-go** for M16. The alternatives are shading only (no physics), or leaving
  elevation for later.
- OK to add a **second data source** (Copernicus) and to update the "raw OSM data"
  wording of `CLAUDE.md`.
- OK for the **attribution** beside the OSM line in game.
- Whether slopes should also show in the **HUD** (grade arrow).

## Sources

- [Copernicus DEM on the AWS Registry of Open Data](https://registry.opendata.aws/copernicus-dem/)
- [Copernicus DEM GLO-30 licence (Copernicus Data Space)](https://documentation.dataspace.copernicus.eu/APIs/SentinelHub/Data/DEM/resources/license/License-COPDEM-30.pdf)
- [Copernicus DEM collection description](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM)
- [Copernicus DEM data on AWS (Sentinel Hub forum, tile format)](https://forum.sentinel-hub.com/t/copernicus-dem-data-available-on-aws/3027)
- [Copernicus DEM licence update on AWS (Sentinel Hub forum)](https://forum.sentinel-hub.com/t/copernicus-dem-license-update-on-aws/3815)
