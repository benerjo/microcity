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
"""Police stations of a region, for M18 (busted: the car is towed to the nearest one).

    python -I tools/region_stations.py <region dir>

Reads the chunks built by region_extract.py and writes <region dir>/stations.json:

  format    STATIONS_FORMAT
  stations  [[lat, lon, name], ...] (degrees, 6 decimals): amenity=police nodes and the
            centroids of amenity=police ways, merged within MERGE_M (one station mapped
            as a building and a point), "UN ..." posts (the buffer zone) dropped.

Called by region_overview.py; stdlib only.
"""
import json
import math
import os
import sys
import time
from concurrent.futures import ProcessPoolExecutor

STATIONS_FORMAT = 1
CHUNK_E7 = 50000  # 0.005 deg, src/geo/chunks.js
MERGE_M = 150
M_PER_DEG = 111320
# Not places a driver is taken to: United Nations posts of the buffer zone.
SKIP_PREFIXES = ("un ", "unficyp", "united nations")


def station_name(tags):
    """English name if any, else the name, else a generic one."""
    for key in ("name:en", "name", "official_name", "operator"):
        v = tags.get(key)
        if v:
            return v.strip()
    return "Police station"


def skipped(tags):
    """A United Nations post: one of its names or its operator starts with a UN prefix."""
    for key in ("name:en", "name", "operator"):
        v = str(tags.get(key, "")).lower().strip()
        if v.startswith(SKIP_PREFIXES):
            return True
    return False


def _scan_row(path):
    """One row folder -> [(id, lat, lon, tags), ...] in degrees (ways: centroid of points)."""
    out = []
    iy = int(os.path.basename(path))
    for name in os.listdir(path):
        ix = int(name.split(".")[0])
        with open(os.path.join(path, name), encoding="utf-8") as f:
            doc = json.load(f)
        lat0, lon0 = iy * CHUNK_E7, ix * CHUNK_E7
        pos = doc.get("p", [])
        ids, acc = [], 0
        for d in doc.get("n", []):
            acc += d
            ids.append(acc)
        for k, tags in (doc.get("t") or {}).items():
            if isinstance(tags, dict) and tags.get("amenity") == "police":
                i = int(k)
                out.append((f"n{ids[i]}", (lat0 + pos[2 * i]) / 1e7, (lon0 + pos[2 * i + 1]) / 1e7, tags))
        for wid, tags, refs in doc.get("w", []):
            if not isinstance(tags, dict) or tags.get("amenity") != "police" or not refs:
                continue
            lat = sum(pos[2 * r] for r in refs) / len(refs)
            lon = sum(pos[2 * r + 1] for r in refs) / len(refs)
            # A way crossing chunks is in each: its centroid per chunk differs, merged below.
            out.append((f"w{wid}", (lat0 + lat) / 1e7, (lon0 + lon) / 1e7, tags))
    return out


def merge(found, merge_m=MERGE_M):
    """[(id, lat, lon, tags)] -> [[lat, lon, name]]: duplicates and close ones merged
    (a named one wins over "Police station"), UN posts dropped. Deterministic order."""
    seen, items = set(), []
    for fid, lat, lon, tags in sorted(found, key=lambda f: f[0]):
        if fid in seen or skipped(tags):
            continue
        seen.add(fid)
        items.append([lat, lon, station_name(tags)])
    stations = []
    for lat, lon, name in items:
        kx = M_PER_DEG * math.cos(math.radians(lat))
        near = next((s for s in stations if math.hypot((s[1] - lon) * kx, (s[0] - lat) * M_PER_DEG) < merge_m), None)
        if near is None:
            stations.append([lat, lon, name])
        elif near[2] == "Police station" and name != "Police station":
            near[2] = name
    stations.sort(key=lambda s: (-s[0], s[1]))
    return [[round(s[0], 6), round(s[1], 6), s[2]] for s in stations]


def main(argv):
    if len(argv) < 2:
        sys.exit(__doc__)
    region_dir = argv[1]
    t0 = time.time()
    chunk_dir = os.path.join(region_dir, "c")
    rows = [os.path.join(chunk_dir, r) for r in os.listdir(chunk_dir)]
    found = []
    with ProcessPoolExecutor() as ex:
        for part in ex.map(_scan_row, rows, chunksize=4):
            found.extend(part)
    stations = merge(found)
    path = os.path.join(region_dir, "stations.json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump({"format": STATIONS_FORMAT, "stations": stations}, f, separators=(",", ":"), ensure_ascii=False)
    print(f"stations: {len(found)} police features -> {len(stations)} stations, "
          f"{os.path.getsize(path) / 1024:.1f} KB ({time.time() - t0:.1f} s)")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
