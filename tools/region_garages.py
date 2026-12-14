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
"""Car dealers, workshops and towns of the region, for the discovery career (M21).

    python -I tools/region_garages.py <region dir>

Reads the chunks built by region_extract.py and writes:

<region dir>/garages.json
  format    GARAGES_FORMAT
  garages   [{ id, kind, name, town, lat, lon, entry: [lat, lon, heading], brand?, tuning?,
            maker?, used?, hidden? }]
            kind "dealer" (shop=car) or "workshop" (shop=car_repair, shop=tyres, and a
            fuel station as the village workshop where no workshop is within
            FUEL_GAP_M). Dealers: one per brand per town; every kind thinned to one per
            SPACING_M, at most NORTH_CAP of a kind north of the Green Line (the north is
            mapped unevenly). One workshop per city is the tuning shop (`tuning`: the
            upgrades). `entry` = the place projected on the nearest drivable road
            within ENTRY_MAX_M, with the road's heading (radians, x east, y south).
            Dealers get a car maker or are used lots (region_makers.py), plus Ostro's
            hidden dealer at the end of the Akamas track.
<region dir>/towns.json
  format    GARAGES_FORMAT
  towns     [{ name, kind, lat, lon }]: place=city, town and village nodes.

Called by fetch_region.py; stdlib only.
"""
import json
import math
import os
import sys
import time
from concurrent.futures import ProcessPoolExecutor

import region_makers

GARAGES_FORMAT = 1
CHUNK_E7 = 50000  # 0.005 deg, src/geo/chunks.js
M_PER_DEG = 111320
SPACING_M = 2000
FUEL_GAP_M = 5000
NORTH_CAP = 10
ENTRY_MAX_M = 120
# Town of a place: the nearest town node within its reach (cities reach farther).
TOWN_REACH_M = {"city": 6000, "town": 3000, "village": 1500}
# Roads a car can stop on (src/osm/classify.js drivable classes).
DRIVABLE = {"motorway", "trunk", "primary", "secondary", "tertiary", "unclassified", "residential",
            "service", "living_street", "road", "motorway_link", "trunk_link", "primary_link",
            "secondary_link", "tertiary_link"}
# The Green Line, west to east (lat, lon), coarse: north of it is the north.
GREEN_LINE = [(35.20, 32.55), (35.17, 32.95), (35.16, 33.20), (35.18, 33.36), (35.16, 33.55),
              (35.08, 33.75), (35.03, 33.90), (35.00, 34.10)]


def north_of_line(lat, lon):
    pts = GREEN_LINE
    if lon <= pts[0][1]:
        return lat > pts[0][0]
    for (la, oa), (lb, ob) in zip(pts, pts[1:]):
        if lon <= ob:
            return lat > la + (lb - la) * (lon - oa) / (ob - oa)
    return lat > pts[-1][0]


def dist_m(a_lat, a_lon, b_lat, b_lon):
    kx = M_PER_DEG * math.cos(math.radians((a_lat + b_lat) / 2))
    return math.hypot((a_lon - b_lon) * kx, (a_lat - b_lat) * M_PER_DEG)


def name_of(tags, fallback):
    for key in ("name:en", "name", "brand", "operator"):
        v = tags.get(key)
        if v:
            return str(v).strip()
    return fallback


def kind_of(tags):
    shop = tags.get("shop")
    if shop == "car":
        return "dealer"
    if shop in ("car_repair", "tyres"):
        return "workshop"
    if tags.get("amenity") == "fuel":
        return "fuel"
    if tags.get("place") in TOWN_REACH_M:
        return "place"
    return None


def _chunk(path, iy, ix):
    with open(path, encoding="utf-8") as f:
        doc = json.load(f)
    lat0, lon0 = iy * CHUNK_E7, ix * CHUNK_E7
    pos = doc.get("p", [])
    ids, acc = [], 0
    for d in doc.get("n", []):
        acc += d
        ids.append(acc)
    return doc, lat0, lon0, pos, ids


def _scan_row(path):
    """One row folder -> [(id, kind, lat, lon, tags)]: dealers, workshops, fuel, places."""
    out = []
    iy = int(os.path.basename(path))
    for name in os.listdir(path):
        ix = int(name.split(".")[0])
        doc, lat0, lon0, pos, ids = _chunk(os.path.join(path, name), iy, ix)
        for k, tags in (doc.get("t") or {}).items():
            if not isinstance(tags, dict):
                continue
            kind = kind_of(tags)
            if kind:
                i = int(k)
                out.append((f"n{ids[i]}", kind, (lat0 + pos[2 * i]) / 1e7, (lon0 + pos[2 * i + 1]) / 1e7, tags))
        for wid, tags, refs in doc.get("w", []):
            if not isinstance(tags, dict) or not refs:
                continue
            kind = kind_of(tags)
            if not kind or kind == "place":
                continue
            lat = sum(pos[2 * r] for r in refs) / len(refs)
            lon = sum(pos[2 * r + 1] for r in refs) / len(refs)
            out.append((f"w{wid}", kind, (lat0 + lat) / 1e7, (lon0 + lon) / 1e7, tags))
    return out


def _entries_row(job):
    """Nearest drivable segment of one row's chunks to each place: {id: (d, lat, lon, heading)}.
    A place is (lat, lon, id, reach m, tracks allowed)."""
    path, places = job
    iy = int(os.path.basename(path))
    best = {}
    for name in os.listdir(path):
        ix = int(name.split(".")[0])
        near = [p for p in places if abs(p[1] - (ix + 0.5) * CHUNK_E7 / 1e7) * 1e7 / CHUNK_E7 < 1.6 + p[3] / 400
                and abs(p[0] - (iy + 0.5) * CHUNK_E7 / 1e7) * 1e7 / CHUNK_E7 < 1.6 + p[3] / 500]
        if not near:
            continue
        doc, lat0, lon0, pos, _ = _chunk(os.path.join(path, name), iy, ix)
        for _, tags, refs in doc.get("w", []):
            hw = tags.get("highway") if isinstance(tags, dict) else None
            if (hw not in DRIVABLE and hw != "track") or len(refs) < 2:
                continue
            for a, b in zip(refs, refs[1:]):
                alat, alon = (lat0 + pos[2 * a]) / 1e7, (lon0 + pos[2 * a + 1]) / 1e7
                blat, blon = (lat0 + pos[2 * b]) / 1e7, (lon0 + pos[2 * b + 1]) / 1e7
                kx = math.cos(math.radians(alat))
                for plat, plon, pid, reach, tracks in near:
                    if hw == "track" and not tracks:
                        continue
                    # Project in local meters.
                    ax, ay = (alon - plon) * kx * M_PER_DEG, (plat - alat) * M_PER_DEG
                    bx, by = (blon - plon) * kx * M_PER_DEG, (plat - blat) * M_PER_DEG
                    dx, dy = bx - ax, by - ay
                    ll = dx * dx + dy * dy
                    if ll < 1e-6:
                        continue
                    t = max(0.0, min(1.0, -(ax * dx + ay * dy) / ll))
                    qx, qy = ax + dx * t, ay + dy * t
                    d = math.hypot(qx, qy)
                    if d > reach or (pid in best and best[pid][0] <= d):
                        continue
                    best[pid] = (d, plat - qy / M_PER_DEG, plon + qx / (kx * M_PER_DEG), math.atan2(-(blat - alat), (blon - alon) * kx))
    return best


def thin(items, spacing_m):
    """Greedy: keep an item unless a kept one of the list is closer than spacing_m."""
    kept = []
    for it in items:
        if all(dist_m(it["lat"], it["lon"], k["lat"], k["lon"]) >= spacing_m for k in kept):
            kept.append(it)
    return kept


def select(found):
    """[(id, kind, lat, lon, tags)] -> (garages, towns): the thinning rules above."""
    seen, towns, raw = set(), [], {"dealer": [], "workshop": [], "fuel": []}
    for fid, kind, lat, lon, tags in sorted(found, key=lambda f: f[0]):
        if fid in seen:
            continue
        seen.add(fid)
        if kind == "place":
            towns.append({"name": name_of(tags, "Village"), "kind": tags["place"], "lat": round(lat, 6), "lon": round(lon, 6)})
            continue
        raw[kind].append({"id": fid, "lat": lat, "lon": lon, "tags": tags})
    rank = {"city": 0, "town": 1, "village": 2}
    towns.sort(key=lambda t: (rank[t["kind"]], t["name"]))

    def town_of(lat, lon):
        best, best_d = None, math.inf
        for t in towns:
            d = dist_m(lat, lon, t["lat"], t["lon"])
            if d <= TOWN_REACH_M[t["kind"]] and d < best_d:
                best, best_d = t, d
        if best is None:
            best = min(towns, key=lambda t: dist_m(lat, lon, t["lat"], t["lon"]) + rank[t["kind"]] * 1e5, default=None)
        return best["name"] if best else ""

    # Named first (a better landmark), then by id: deterministic.
    def order(items):
        return sorted(items, key=lambda it: (not it["tags"].get("name"), it["id"]))

    out = []
    dealers, brands = [], set()
    for it in order(raw["dealer"]):
        it["town"] = town_of(it["lat"], it["lon"])
        brand = str(it["tags"].get("brand") or it["tags"].get("name") or "").lower()
        key = (it["town"], brand)
        if brand and key in brands:
            continue
        brands.add(key)
        dealers.append(it)
    workshops = order(raw["workshop"])
    workshops.sort(key=lambda it: it["tags"].get("shop") != "car_repair")  # repairs before tyres
    for kind, items in (("dealer", dealers), ("workshop", workshops)):
        kept = thin(items, SPACING_M)
        north = [it for it in kept if north_of_line(it["lat"], it["lon"])]
        # Reserve a nearby dealer for every city before applying the northern cap.
        reserved = []
        if kind == "dealer":
            for town in (t for t in towns if t["kind"] == "city"):
                candidates = [it for it in kept if dist_m(it["lat"], it["lon"], town["lat"], town["lon"]) <= TOWN_REACH_M["city"]]
                if candidates:
                    best = min(candidates, key=lambda it: (dist_m(it["lat"], it["lon"], town["lat"], town["lon"]), it["id"]))
                    if best in north and best not in reserved:
                        reserved.append(best)
        allowed = reserved + [it for it in north if it not in reserved]
        drop = {id(it) for it in allowed[NORTH_CAP:]}
        for it in kept:
            if id(it) not in drop:
                it["kind"] = kind
                out.append(it)
    # Fuel stations as village workshops where no workshop is near.
    shops = [it for it in out if it["kind"] == "workshop"]
    lone = [it for it in order(raw["fuel"]) if all(dist_m(it["lat"], it["lon"], w["lat"], w["lon"]) >= FUEL_GAP_M for w in shops)]
    for it in thin(lone, FUEL_GAP_M):
        it["kind"] = "workshop"
        it["fuel"] = True
        out.append(it)
    # The tuning shop of each city: its workshop nearest the city node.
    for t in towns:
        if t["kind"] != "city":
            continue
        near = [w for w in out if w["kind"] == "workshop" and not w.get("fuel")]
        if near:
            min(near, key=lambda w: dist_m(w["lat"], w["lon"], t["lat"], t["lon"]))["tuning"] = True
    garages = []
    for it in out:
        tags = it["tags"]
        fallback = "Car dealer" if it["kind"] == "dealer" else ("Fuel station workshop" if it.get("fuel") else "Workshop")
        g = {"id": f"{it['kind'][0]}-{it['id']}", "kind": it["kind"], "name": name_of(tags, fallback),
             "town": it.get("town") or town_of(it["lat"], it["lon"]), "lat": round(it["lat"], 6), "lon": round(it["lon"], 6)}
        if it["kind"] == "dealer" and tags.get("brand"):
            g["brand"] = str(tags["brand"])
        if it.get("tuning"):
            g["tuning"] = True
        garages.append(g)
    garages.sort(key=lambda g: g["id"])
    return garages, towns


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
    garages, towns = select(found)
    garages.append(dict(region_makers.OSTRO))
    # Entry points: the nearest drivable road, searched in the rows around each place.
    places = [(g["lat"], g["lon"], g["id"], region_makers.OSTRO_REACH_M if g.get("hidden") else ENTRY_MAX_M, bool(g.get("hidden")))
              for g in garages]
    jobs = []
    for r in rows:
        iy = int(os.path.basename(r))
        near = [p for p in places if abs(p[0] * 1e7 / CHUNK_E7 - (iy + 0.5)) < 1.6 + p[3] / 500]
        if near:
            jobs.append((r, near))
    best = {}
    with ProcessPoolExecutor() as ex:
        for part in ex.map(_entries_row, jobs, chunksize=2):
            for pid, v in part.items():
                if pid not in best or v[0] < best[pid][0]:
                    best[pid] = v
    kept = []
    for g in garages:
        e = best.get(g["id"])
        if not e:
            continue  # no road to stop on
        g["entry"] = [round(e[1], 6), round(e[2], 6), round(e[3], 3)]
        if g.get("hidden"):
            g["lat"], g["lon"] = g["entry"][0], g["entry"][1]  # the dealer at the end of the track
        kept.append(g)
    makers = region_makers.assign(kept, towns)
    with open(os.path.join(region_dir, "garages.json"), "w", encoding="utf-8") as f:
        json.dump({"format": GARAGES_FORMAT, "garages": kept}, f, separators=(",", ":"), ensure_ascii=False)
    with open(os.path.join(region_dir, "towns.json"), "w", encoding="utf-8") as f:
        json.dump({"format": GARAGES_FORMAT, "towns": towns}, f, separators=(",", ":"), ensure_ascii=False)
    count = {k: sum(1 for g in kept if g["kind"] == k) for k in ("dealer", "workshop")}
    print(f"garages: {count['dealer']} dealers, {count['workshop']} workshops "
          f"({sum(1 for g in kept if g.get('tuning'))} tuning), {len(towns)} towns ({time.time() - t0:.1f} s)")
    print("makers: " + ", ".join(f"{k} {v}" for k, v in sorted(makers.items()))
          + f", used lots {sum(1 for g in kept if g.get('used'))}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
