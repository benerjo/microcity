---
name: add-osm-feature
description: Add support for a new kind of OpenStreetMap feature (tag) in MicroCity - query, classification, parsing, rendering, collision, tests. Use e.g. for "render railways", "make walls solid", "show fountains".
---

# Add an OSM feature type

1. Check the tag on the OSM wiki (`wiki.openstreetmap.org/wiki/Key:<key>`): geometry type
   (node / way / area / multipolygon relation), common values, related tags.
2. `tools/region_features.py`: make sure the extract retains the relevant tags and
   geometry. Update the conversion and packed chunk format as needed; when the format
   changes, bump `FORMAT_VERSION` in `tools/region_extract.py` and update `expandChunk`
   in the parser. Never add a runtime Overpass query.
3. `src/osm/classify.js`: map the tags to a feature class (and width / height / style
   defaults). Add cases to `tests/classify.test.js`, including tag combinations that must
   **not** match.
4. Parser: emit the feature in the right output group (roads / buildings / areas / lines /
   points). Make sure the fixture contains an example; if not, find a small real location
   that has one and extend or add a fixture.
5. Decide gameplay impact: solid obstacle (add edges to the spatial hash), slows vehicles
   (surface), drivable, or decorative only.
6. Rendering: add the style in the ground layer (or buildings / sprites layer), keeping the
   draw order consistent (water < landuse < roads < markings).
7. Verify with `/playtest` focused on the new feature, and update `docs/ARCHITECTURE.md`
   if an output group or data format changed.
