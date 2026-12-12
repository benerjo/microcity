# MicroCity: a top-down racing game on the real streets of Cyprus.
# Copyright (C) 2026 benerjo
#
# This program is free software: you can redistribute it and/or modify
# it under the terms of the GNU General Public License as published by
# the Free Software Foundation, either version 3 of the License, or
# (at your option) any later version.
#
# This program is distributed in the hope that it will be useful,
# but WITHOUT ANY WARRANTY; without even the implied warranty of
# MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
# GNU General Public License for more details.
#
# You should have received a copy of the GNU General Public License
# along with this program.  If not, see <https://www.gnu.org/licenses/>.
#
# SPDX-License-Identifier: GPL-3.0-or-later
"""Overview of a region for the game's map screen: the main roads, simplified.

    python -I tools/region_overview.py <region dir>

Reads the chunks built by region_extract.py (<region dir>/c/<iy>/<ix>.json) and writes
<region dir>/overview.json:

  format   OVERVIEW_FORMAT
  classes  road classes, index = the class number of a road
  roads    [[class, lat0, lon0, dlat1, dlon1, ...], ...] in 1e-5 degrees (about 1 m),
           the first point absolute, the others as deltas
  sea      [[lat0, lon0, dlat1, dlon1, ...], ...] the sea rings of the coastal chunks
           (chunk `s`: the chunk rectangle, then the land inside it), simplified; filled
           even-odd over region.json's land chunks, they draw the coastline Run by
fetch_region.py after the tours; stdlib only.
"""
import json
import math
import os
import sys
import time
from concurrent.futures import ProcessPoolExecutor

OVERVIEW_FORMAT = 1
CHUNK_E7 = 50000  # 0.005 deg, src/geo/chunks.js
CLASSES = ["motorway", "trunk", "primary", "secondary"]
# Links join the main roads: drawn with the class they serve.
LINKS = {f"{c}_link": c for c in CLASSES}
# Douglas-Peucker tolerance (meters): the map screen shows the island, not lanes.
SIMPLIFY_M = 25
COAST_SIMPLIFY_M = 15
M_PER_DEG = 111320


def road_class(tags):
    hw = tags.get("highway") if isinstance(tags, dict) else None
    hw = LINKS.get(hw, hw)
    return CLASSES.index(hw) if hw in CLASSES else -1


def _scan_row(path):
    """One row folder of chunks -> ({way id: (class, [(lat, lon) e7, ...])}, [sea ring, ...])."""
    ways, seas = {}, []
    iy = int(os.path.basename(path))
    for name in os.listdir(path):
        ix = int(name.split(".")[0])
        with open(os.path.join(path, name), encoding="utf-8") as f:
            doc = json.load(f)
        lat0, lon0 = iy * CHUNK_E7, ix * CHUNK_E7
        pos = doc.get("p", [])
        for ring in doc.get("s", []):
            seas.append([(lat0 + ring[i], lon0 + ring[i + 1]) for i in range(0, len(ring), 2)])
        for wid, tags, refs in doc.get("w", []):
            if wid in ways or len(refs) < 2:
                continue
            cls = road_class(tags)
            if cls < 0:
                continue
            ways[wid] = (cls, [(lat0 + pos[2 * k], lon0 + pos[2 * k + 1]) for k in refs])
    return ways, seas


def simplify(points, tol_m, kx, ky):
    """Douglas-Peucker on (lat, lon) e7 points, distances in meters (iterative)."""
    if len(points) < 3:
        return points
    xy = [(p[1] * kx, p[0] * ky) for p in points]
    keep = [False] * len(points)
    keep[0] = keep[-1] = True
    stack = [(0, len(points) - 1)]
    while stack:
        a, b = stack.pop()
        ax, ay = xy[a]
        bx, by = xy[b]
        dx, dy = bx - ax, by - ay
        length = math.hypot(dx, dy)
        best, best_d = -1, tol_m
        for i in range(a + 1, b):
            px, py = xy[i]
            if length == 0:
                d = math.hypot(px - ax, py - ay)
            else:
                d = abs(dy * (px - ax) - dx * (py - ay)) / length
            if d > best_d:
                best, best_d = i, d
        if best >= 0:
            keep[best] = True
            stack.append((a, best))
            stack.append((best, b))
    return [p for p, k in zip(points, keep) if k]


def encode(cls, points):
    """[class, lat0, lon0, dlat, dlon, ...] in 1e-5 degrees (no class: cls None)."""
    out = [] if cls is None else [cls]
    plat = plon = 0
    for i, (lat, lon) in enumerate(points):
        la, lo = round(lat / 100), round(lon / 100)
        if i == 0:
            out += [la, lo]
        else:
            out += [la - plat, lo - plon]
        plat, plon = la, lo
    return out


def main(argv):
    if len(argv) < 2:
        sys.exit(__doc__)
    region_dir = argv[1]
    t0 = time.time()
    chunk_dir = os.path.join(region_dir, "c")
    rows = [os.path.join(chunk_dir, r) for r in os.listdir(chunk_dir)]
    ways, seas = {}, []
    with ProcessPoolExecutor() as ex:
        for w, s in ex.map(_scan_row, rows, chunksize=4):
            ways.update(w)
            seas.extend(s)
    lats = [p[0] for _, pts in ways.values() for p in pts[:1]]
    lat0 = (sum(lats) / max(1, len(lats))) / 1e7
    ky = M_PER_DEG / 1e7
    kx = ky * math.cos(math.radians(lat0))
    roads = []
    before = after = 0
    for cls, pts in sorted(ways.values(), key=lambda w: w[0], reverse=True):
        s = simplify(pts, SIMPLIFY_M, kx, ky)
        before += len(pts)
        after += len(s)
        roads.append(encode(cls, s))
    sea = [encode(None, simplify(r, COAST_SIMPLIFY_M, kx, ky)) for r in seas]
    doc = {"format": OVERVIEW_FORMAT, "classes": CLASSES, "roads": roads, "sea": sea}
    path = os.path.join(region_dir, "overview.json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump(doc, f, separators=(",", ":"))
    print(f"overview: {len(roads)} main roads, {before} -> {after} points, {len(sea)} sea rings, "
          f"{os.path.getsize(path) / 1024:.0f} KB ({time.time() - t0:.1f} s)")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
