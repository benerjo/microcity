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
"""Town races generated at build time on a region's street network.

    python -I tools/region_races.py <region dir> <region name> [--preview out.svg]

For the category targets in tools/town_races.json this tool reads OSM cities and towns
from towns.json, builds a graph of legal, drivable roads around their centres and looks
for races of the asked type and length:
  sprint   a walk from a start near the center, preferring wide roads and going on
           straight more than turning, without reusing a road segment, ending far enough
           from its start;
  circuit  a walk of half the lap, then the shortest way back inside the town radius
           that does not revisit a junction.
Many seeded tries are scored (length, turns, wide roads, away from the town's other
starts) and the best is kept. The game routes a race between its waypoints at race
time, so the route is written as waypoints every ~160 m along it.

Writes <region dir>/races.json, read by the game (src/osm/source.js loadRaces):
  { "v": 2, "races": [ { id, region, town, name, type, tier, mode, laps, lengthM,
    category, enduranceClass?, waypoints: [[lat, lon], ...] } ] }
Deterministic: same map data, same races (seeded by town and index; files read sorted).
"""
import heapq
import json
import math
import os
import random
import re
import sys
import time
import unicodedata

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from region_tours import motor_vehicle_allowed, parse_oneway, road_width, tour_road, CHUNK_E7, M_PER_DEG  # noqa: E402
from region_race_plan import plan_races  # noqa: E402

FORMAT_VERSION = 2
CHUNK_DEG = CHUNK_E7 / 1e7
# Waypoints every this many meters along a generated route.
WAYPOINT_EVERY_M = 160
# Tries per race; the best scoring route is kept.
TRIES = 600
# Track circuits and sprints are uncommon inside town limits, so 4x4 gets a larger
# deterministic search budget than street-only race categories.
TRACK_TRIES = 3000
# Starts closer than this to another race start of the town are avoided (m).
START_GAP_M = 350
# A sprint must end at least this share of its length from its start (straight line).
SPRINT_REACH = 0.45
# A walk prefers wide roads (weight = width^WIDTH_POW) and going straight on.
WIDTH_POW = 2
# A junction turn sharper than this (radians) counts as a turn of the route.
TURN_RAD = math.radians(40)
# A start is on a straight bit of road: it bends less than this there.
START_BEND_RAD = math.radians(25)
# Score: turns per km wanted, and their weight.
TURNS_PER_KM = 3.0


def race_road(tags):
    """Include ordinary tour roads and accessible tracks for 4x4 race planning."""
    if not isinstance(tags, dict) or not tags:
        return None
    road = tour_road(tags)
    if road:
        return (*road, tags.get("highway", ""))
    if tags.get("highway") != "track" or tags.get("area") == "yes" or not motor_vehicle_allowed(tags):
        return None
    if tags.get("tunnel", "no") not in ("no", "building_passage"):
        return None
    try:
        layer = int(tags.get("layer", "0"))
    except ValueError:
        layer = 0
    if layer < 0:
        return None
    return 1.3, road_width(tags), parse_oneway(tags), tags.get("name:en") or tags.get("name") or "", "track"


def scan(region_dir, towns):
    """Chunks around the towns -> ({way id: (road, node ids)}, {node id: (lat, lon) e7})."""
    files = set()
    for t in towns:
        dlat = t.get("searchRadiusM", t["radiusM"]) / M_PER_DEG + CHUNK_DEG
        dlon = dlat / math.cos(math.radians(t["lat"]))
        for iy in range(math.floor((t["lat"] - dlat) / CHUNK_DEG), math.floor((t["lat"] + dlat) / CHUNK_DEG) + 1):
            for ix in range(math.floor((t["lon"] - dlon) / CHUNK_DEG), math.floor((t["lon"] + dlon) / CHUNK_DEG) + 1):
                path = os.path.join(region_dir, "c", str(iy), f"{ix}.json")
                if os.path.exists(path):
                    files.add((iy, ix, path))
    ways, coords = {}, {}
    for iy, ix, path in sorted(files):
        with open(path, encoding="utf-8") as f:
            doc = json.load(f)
        lat0, lon0 = iy * CHUNK_E7, ix * CHUNK_E7
        ids, nid = [], 0
        for d in doc.get("n", []):
            nid += d
            ids.append(nid)
        pos = doc.get("p", [])
        for wid, tags, refs in doc.get("w", []):
            if wid in ways:
                continue
            road = race_road(tags)
            if road is None or len(refs) < 2:
                continue
            nodes = [ids[k] for k in refs]
            ways[wid] = (road, nodes)
            for k, n in zip(refs, nodes):
                coords[n] = (lat0 + pos[2 * k], lon0 + pos[2 * k + 1])
    return ways, coords


class Streets:
    """Directed street graph in meters (x east, y north)."""

    def __init__(self, ways, coords, lat0):
        self.kx = M_PER_DEG * math.cos(math.radians(lat0)) / 1e7
        self.ky = M_PER_DEG / 1e7
        self.index, self.ids, self.x, self.y, self.adj = {}, [], [], [], []
        for wid in sorted(ways):
            (cost, width, oneway, name, highway), nodes = ways[wid]
            prev = self.node(nodes[0], coords)
            for n in nodes[1:]:
                cur = self.node(n, coords)
                if cur == prev:
                    continue
                length = math.hypot(self.x[cur] - self.x[prev], self.y[cur] - self.y[prev])
                if oneway >= 0:
                    self.adj[prev].append((cur, length, length * cost, width, name, highway))
                if oneway <= 0:
                    self.adj[cur].append((prev, length, length * cost, width, name, highway))
                prev = cur
        # Undirected degree: a junction has 3 or more neighbours.
        self.degree = [0] * len(self.ids)
        nb = [set() for _ in self.ids]
        for a, edges in enumerate(self.adj):
            for e in edges:
                nb[a].add(e[0])
                nb[e[0]].add(a)
        self.degree = [len(s) for s in nb]
        self.nb = [sorted(s) for s in nb]

    def straight_at(self, i, max_rad):
        """A node in the middle of a road (two neighbours) where the road bends less than max_rad."""
        if self.degree[i] != 2:
            return False
        a, c = self.nb[i]
        a1 = math.atan2(self.y[i] - self.y[a], self.x[i] - self.x[a])
        a2 = math.atan2(self.y[c] - self.y[i], self.x[c] - self.x[i])
        return abs((a2 - a1 + math.pi) % (2 * math.pi) - math.pi) < max_rad

    def node(self, osm_id, coords):
        i = self.index.get(osm_id)
        if i is None:
            i = len(self.ids)
            self.index[osm_id] = i
            self.ids.append(osm_id)
            lat, lon = coords[osm_id]
            self.x.append(lon * self.kx)
            self.y.append(lat * self.ky)
            self.adj.append([])
        return i

    def xy(self, lat, lon):
        return lon * 1e7 * self.kx, lat * 1e7 * self.ky

    def latlon(self, i):
        return round(self.y[i] / self.ky / 1e7, 5), round(self.x[i] / self.kx / 1e7, 5)

    def shortest(self, start, goal, banned, allowed=None):
        """A* avoiding `banned` nodes and nodes rejected by `allowed`."""
        gx, gy = self.x[goal], self.y[goal]
        g = {start: 0.0}
        came = {}
        heap = [(0.0, start)]
        closed = set()
        while heap:
            _, cur = heapq.heappop(heap)
            if cur == goal:
                break
            if cur in closed:
                continue
            closed.add(cur)
            for e in self.adj[cur]:
                to = e[0]
                if to in banned and to != goal:
                    continue
                if allowed and not allowed(to):
                    continue
                ng = g[cur] + e[2]
                if ng < g.get(to, math.inf):
                    g[to] = ng
                    came[to] = (cur, e)
                    heapq.heappush(heap, (ng + math.hypot(self.x[to] - gx, self.y[to] - gy), to))
        if goal not in came:
            return None
        nodes, edges = [goal], []
        while nodes[-1] != start:
            prev, e = came[nodes[-1]]
            edges.append(e)
            nodes.append(prev)
        return nodes[::-1], edges[::-1]


def walk(g, start, length, rng, inside, category, allow_crossings=False):
    """Random walk preferring wide roads and going straight, without reusing a segment."""
    nodes, edges, seen, seen_edges, dist = [start], [], {start}, set(), 0.0
    drift = rng.uniform(0, 2 * math.pi) if allow_crossings else None
    while dist < length:
        cur = nodes[-1]
        options = []
        for e in g.adj[cur]:
            to = e[0]
            edge = (min(cur, to), max(cur, to))
            if not inside(to) or (edge in seen_edges if allow_crossings else to in seen):
                continue
            options.append(e)
        if not options:
            return None
        weights = []
        for e in options:
            w = e[3] ** WIDTH_POW
            if category == "4x4":
                w *= 4 if e[5] == "track" else 0.25
            if len(nodes) > 1:
                p = nodes[-2]
                a1 = math.atan2(g.y[cur] - g.y[p], g.x[cur] - g.x[p])
                a2 = math.atan2(g.y[e[0]] - g.y[cur], g.x[e[0]] - g.x[cur])
                turn = abs((a2 - a1 + math.pi) % (2 * math.pi) - math.pi)
                w *= 0.25 + (1 + math.cos(turn)) / 2
            if drift is not None:
                dx, dy = g.x[e[0]] - g.x[cur], g.y[e[0]] - g.y[cur]
                w *= math.exp(2 * (dx * math.cos(drift) + dy * math.sin(drift)) / e[1])
            weights.append(w)
        e = rng.choices(options, weights)[0]
        nodes.append(e[0])
        edges.append(e)
        seen.add(e[0])
        seen_edges.add((min(cur, e[0]), max(cur, e[0])))
        dist += e[1]
    return nodes, edges, dist


def turns(g, nodes, loop):
    """Junction turns sharper than TURN_RAD along the route."""
    n = 0
    pts = nodes + nodes[1:2] if loop else nodes
    for k in range(1, len(pts) - 1):
        a, b, c = pts[k - 1], pts[k], pts[k + 1]
        if g.degree[b] < 3:
            continue
        a1 = math.atan2(g.y[b] - g.y[a], g.x[b] - g.x[a])
        a2 = math.atan2(g.y[c] - g.y[b], g.x[c] - g.x[b])
        if abs((a2 - a1 + math.pi) % (2 * math.pi) - math.pi) > TURN_RAD:
            n += 1
    return n


def score(g, nodes, edges, dist, want, loop, category):
    wide = sum(e[1] * e[3] for e in edges) / max(1.0, dist)
    t = turns(g, nodes, loop)
    turns_per_km = 1.5 if category == "muscle" else TURNS_PER_KM
    wanted_turns = turns_per_km * dist / 1000
    score_value = wide - 1.5 * abs(t - wanted_turns) - 4 * abs(dist - want) / want
    if category in ("grand-tourers", "supercars"):
        fast = {"motorway", "trunk", "primary", "secondary"}
        fast_share = sum(e[1] for e in edges if e[5] in fast) / max(1.0, dist)
        score_value += fast_share * 4
    return score_value


def waypoints(g, nodes, edges, loop):
    """Points every WAYPOINT_EVERY_M along the route, the first and (sprint) the last."""
    out, since = [g.latlon(nodes[0])], 0.0
    for n, e in zip(nodes[1:], edges):
        since += e[1]
        if since >= WAYPOINT_EVERY_M:
            out.append(g.latlon(n))
            since = 0.0
    if loop:
        # The game routes the last leg back to the start by the shortest way: a point
        # ~100 m before the line makes it arrive the way the lap does (no U-turn).
        while len(out) > 3 and since < 160:
            out.pop()
            since += WAYPOINT_EVERY_M
        rest = 0.0
        for n, e in zip(reversed(nodes[:-1]), reversed(edges)):
            rest += e[1]
            if rest >= 100:
                out.append(g.latlon(n))
                break
    elif out[-1] != g.latlon(nodes[-1]):
        if since < WAYPOINT_EVERY_M * 0.4 and len(out) > 2:
            out.pop()
        out.append(g.latlon(nodes[-1]))
    return out


def street_name(edges, taken):
    """The street (Latin name: the UI is in English) the route drives longest on, not
    already the name of another race of the town."""
    by = {}
    for e in edges:
        if e[4] and all(ord(c) < 0x250 for c in e[4]) and e[4] not in taken:
            by[e[4]] = by.get(e[4], 0) + e[1]
    return max(by, key=by.get) if by else ""


def generate(g, town, spec, k, starts):
    cx, cy = g.xy(town["lat"], town["lon"])
    loop = spec["type"] == "circuit"
    r = town["radiusM"] if loop else town.get("searchRadiusM", town["radiusM"])
    center_radius = town["radiusM"] * 0.6
    inside = lambda i: math.hypot(g.x[i] - cx, g.y[i] - cy) < r  # noqa: E731
    near = [i for i in range(len(g.ids)) if g.adj[i] and math.hypot(g.x[i] - cx, g.y[i] - cy) < center_radius
            and g.straight_at(i, START_BEND_RAD) and all(math.hypot(g.x[i] - sx, g.y[i] - sy) > START_GAP_M for sx, sy in starts)]
    if spec["category"] == "4x4":
        track_starts = [i for i in near if any(e[5] == "track" for e in g.adj[i])]
        if track_starts:
            near = track_starts
    if not near:
        raise SystemExit(f"{town['town']}: no free start near the center")
    rng = random.Random(f"{town['town']}-{k}")
    want = spec["lengthM"]
    best = None
    tries = TRACK_TRIES if spec["category"] == "4x4" else TRIES
    for _ in range(tries):
        s = rng.choice(near)
        w = walk(g, s, want * (0.5 if loop else 1), rng, inside, spec["category"], allow_crossings=not loop)
        if not w:
            continue
        nodes, edges, dist = w
        if loop:
            back = g.shortest(nodes[-1], s, set(nodes[1:-1]), inside)
            if not back:
                continue
            nodes, edges = nodes + back[0][1:], edges + back[1]
            dist = sum(e[1] for e in edges)
            if not 0.75 * want <= dist <= 1.35 * want or len(set(nodes)) < len(nodes) - 1:
                continue
            if not all(inside(node) for node in nodes):
                continue
        elif math.hypot(g.x[nodes[-1]] - g.x[s], g.y[nodes[-1]] - g.y[s]) < SPRINT_REACH * dist:
            continue
        if spec.get("minTrackShare", 0) and sum(e[1] for e in edges if e[5] == "track") / dist < spec["minTrackShare"]:
            continue
        sc = score(g, nodes, edges, dist, want, loop, spec["category"])
        if best is None or sc > best[0]:
            best = (sc, nodes, edges, dist)
    if not best:
        raise SystemExit(f"{town['town']}: no {spec['type']} of {want} m found")
    _, nodes, edges, dist = best
    return nodes, edges, dist, waypoints(g, nodes, edges, loop)


def catalog_starts():
    """First waypoints of the hand-picked races (src/gameplay/race-catalog.js)."""
    with open(os.path.join(HERE, "..", "src", "gameplay", "race-catalog.js"), encoding="utf-8") as f:
        src = f.read()
    return [(float(a), float(b)) for a, b in re.findall(r"waypoints: \[\[(-?\d+\.\d+), (-?\d+\.\d+)\]", src)]


def slugify(text):
    normalized = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode("ascii").lower()
    return re.sub(r"[^a-z0-9]+", "-", normalized).strip("-")


def preview_svg(path, g, routes):
    """Quick look at the routes (debug only)."""
    pts = [(g.x[n], g.y[n]) for nodes in routes for n in nodes]
    minx = min(p[0] for p in pts); maxx = max(p[0] for p in pts)
    miny = min(p[1] for p in pts); maxy = max(p[1] for p in pts)
    s = 1000 / max(maxx - minx, maxy - miny)
    out = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="-10 -10 1020 1020">']
    for k, nodes in enumerate(routes):
        xy = " ".join(f"{(g.x[n] - minx) * s:.1f},{(maxy - g.y[n]) * s:.1f}" for n in nodes)
        out.append(f'<polyline fill="none" stroke="hsl({k * 47 % 360},70%,45%)" stroke-width="1.5" points="{xy}"/>')
    out.append("</svg>")
    with open(path, "w", encoding="utf-8") as f:
        f.write("\n".join(out))


def main(argv):
    args = [a for a in argv[1:] if not a.startswith("--")]
    preview = argv[argv.index("--preview") + 1] if "--preview" in argv else None
    if preview in args:
        args.remove(preview)
    region_dir, name = args[0], args[1]
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(errors="replace")
    with open(os.path.join(HERE, "town_races.json"), encoding="utf-8") as f:
        config = json.load(f).get(name, {})
    out_path = os.path.join(region_dir, "races.json")
    if not config:
        return 0
    towns_path = os.path.join(region_dir, "towns.json")
    if not os.path.isfile(towns_path):
        raise SystemExit(f"{towns_path} is missing; build region garages before races")
    with open(towns_path, encoding="utf-8") as f:
        town_data = json.load(f).get("towns", [])
    towns = plan_races(config, town_data)
    if not towns:
        raise SystemExit("Race plan produced no generated races")
    t0 = time.time()
    ways, coords = scan(region_dir, towns)
    lat0 = sum(t["lat"] for t in towns) / len(towns)
    g = Streets(ways, coords, lat0)
    print(f"races: {len(ways)} streets, {len(g.ids)} nodes around {len(towns)} towns ({time.time() - t0:.1f} s)")
    starts = [g.xy(lat, lon) for lat, lon in catalog_starts()]
    races, routes = [], []
    for town in towns:
        for k, spec in enumerate(town["races"]):
            nodes, edges, dist, wps = generate(g, town, spec, k, starts)
            starts.append((g.x[nodes[0]], g.y[nodes[0]]))
            slug = slugify(town["town"])
            street = street_name(edges, {r["street"] for r in races if r["town"] == town["town"]})
            laps = spec.get("laps", 1)
            if spec["category"] == "endurance":
                laps = max(laps, math.ceil(30000 / dist))
            race = {
                "id": f"{slug}-{spec['key']}", "region": name, "town": town["town"],
                "name": f"{town['town']} · {street}" if street else f"{town['town']} · {spec['type'].capitalize()} {k + 1}",
                "type": spec["type"], "tier": spec["tier"], "mode": spec["mode"], "laps": laps,
                "lengthM": round(dist * laps), "category": spec["category"],
                "enduranceClass": spec.get("enduranceClass"), "waypoints": wps, "street": street,
            }
            races.append(race)
            routes.append(nodes)
            print(f"  {race['id']}: {race['name']}, {dist / 1000:.2f} km a lap, {turns(g, nodes, spec['type'] == 'circuit')} turns, "
                  f"{len(wps)} waypoints")
    expected = sum(config["categoryTargets"].values()) - sum(config["fixedCategoryCounts"].values())
    if len(races) != expected:
        raise SystemExit(f"Race plan expected {expected} generated races, got {len(races)}")
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump({"v": FORMAT_VERSION, "races": [{k: v for k, v in r.items() if k != "street"} for r in races]}, f, separators=(",", ":"), ensure_ascii=False)
    if preview:
        preview_svg(preview, g, routes)
    print(f"races: {len(races)} generated; {len(races) + sum(config['fixedCategoryCounts'].values())} total with fixed races ({time.time() - t0:.1f} s)")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
