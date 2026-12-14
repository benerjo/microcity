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
"""Pre-computed tours: long races routed at build time on a region's main roads.

    python -I tools/region_tours.py <region dir> <region name> [--preview out.svg]

A tour (tools/tours.json) is a loop through hand-picked waypoints, far too long for the
game to load and route at race time (the island tour is ~600 km; a race corridor holds
~25 km). This tool reads every chunk of the region once (src/osm/parser.js format),
builds a graph of the drivable main roads, routes the loop leg by leg (A*, no U-turn where
legs meet), and writes <region dir>/tours/<id>.json, read by the game (race-route.js
routeFromTour):
  v        format version            id, name   tour id and display name
  loop     always true                length     meters
  p        [lat, lon, ...] in 1e-6 deg, delta-coded (first pair absolute)
  w        segment widths as runs [[count, width in dm], ...]
  n        road names as [[first segment, name], ...] (a new entry when the name changes)
  wp       vertex index of each waypoint
Road rules mirror src/osm/classify.js (drivable, oneway, width) and roadgraph.js
(routable, cost factors): keep them in step.
"""
import heapq
import json
import math
import os
import sys
import time
from concurrent.futures import ProcessPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
FORMAT_VERSION = 1
CHUNK_E7 = 50000  # 0.005 deg, src/geo/chunks.js

# Roads a tour may use, with the routing cost factor (roadgraph.js costFactor; service
# lanes, tracks and pedestrian streets are left out of tours).
TOUR_COST = {
    "motorway": 1, "trunk": 1, "primary": 1, "secondary": 1, "tertiary": 1,
    "motorway_link": 1, "trunk_link": 1, "primary_link": 1, "secondary_link": 1, "tertiary_link": 1,
    "unclassified": 1.15, "residential": 1.15, "road": 1.15,
}
# classify.js ROAD_WIDTHS / TUNING
ROAD_WIDTHS = {
    "motorway": 14, "trunk": 12, "primary": 11, "secondary": 10, "tertiary": 9,
    "motorway_link": 7, "trunk_link": 7, "primary_link": 7, "secondary_link": 7, "tertiary_link": 7,
    "unclassified": 7, "residential": 7, "road": 7, "track": 4.5,
}
LANE_WIDTH = 3.2
SNAP_M = 1000
START_SNAP_M = 20
# A leg longer than this many times the straight line is reported as a detour.
MAX_DETOUR = 3
# The route coming back to a junction within this distance drops the loop in between.
LOOP_CUT_M = 5000
M_PER_DEG = 111320


def parse_meters(v):
    if v is None:
        return math.nan
    s = v.strip()
    if s.endswith("m"):
        s = s[:-1].strip()
    try:
        return float(s.replace(",", "."))
    except ValueError:
        return math.nan


def road_width(tags):
    explicit = parse_meters(tags.get("width"))
    if 1 <= explicit <= 40:
        return explicit
    try:
        lanes = int(tags.get("lanes", ""))
    except ValueError:
        lanes = 0
    if 1 <= lanes <= 10:
        return max(lanes * LANE_WIDTH, ROAD_WIDTHS[tags["highway"]] * 0.6)
    return ROAD_WIDTHS[tags["highway"]]


def parse_oneway(tags):
    v = tags.get("oneway")
    if v in ("yes", "1", "true"):
        return 1
    if v in ("-1", "reverse"):
        return -1
    if v == "no":
        return 0
    if tags.get("junction") in ("roundabout", "circular"):
        return 1
    if tags.get("highway") in ("motorway", "motorway_link"):
        return 1
    return 0


def motor_vehicle_allowed(tags):
    """Apply the most specific OSM motor-vehicle access tag first."""
    for key in ("motorcar", "motor_vehicle", "vehicle", "access"):
        value = tags.get(key, "").strip().lower()
        if value:
            return value not in ("no", "private")
    return True


def tour_road(tags):
    """Tags -> (cost factor, width, oneway, name) or None (classify.js + routable())."""
    if not tags:
        return None
    hw = tags.get("highway")
    if hw not in TOUR_COST or tags.get("area") == "yes":
        return None
    if not motor_vehicle_allowed(tags):
        return None
    # Real tunnels run under buildings that stay solid; a building passage (the roof of a
    # border checkpoint) is opened by the game (classify.js `passage`).
    if tags.get("tunnel", "no") not in ("no", "building_passage"):
        return None
    try:
        layer = int(tags.get("layer", "0"))
    except ValueError:
        layer = 0
    if layer < 0:
        return None
    return TOUR_COST[hw], road_width(tags), parse_oneway(tags), tags.get("name:en") or tags.get("name") or ""


def _scan_row(path):
    """One row folder of chunks -> ({way id: (road, node ids)}, {node id: (lat, lon) e7})."""
    ways, coords = {}, {}
    iy = int(os.path.basename(path))
    for name in os.listdir(path):
        ix = int(name.split(".")[0])
        with open(os.path.join(path, name), encoding="utf-8") as f:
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
            road = tour_road(tags)
            if road is None or len(refs) < 2:
                continue
            nodes = [ids[k] for k in refs]
            ways[wid] = (road, nodes)
            for k, n in zip(refs, nodes):
                coords[n] = (lat0 + pos[2 * k], lon0 + pos[2 * k + 1])
    return ways, coords


class Graph:
    def __init__(self, ways, coords, lat0):
        self.kx = M_PER_DEG * math.cos(math.radians(lat0)) / 1e7
        self.ky = M_PER_DEG / 1e7
        self.index, self.ids, self.x, self.y, self.adj = {}, [], [], [], []
        for (cost, width, oneway, name), nodes in ways.values():
            prev = self.node(nodes[0], coords)
            for n in nodes[1:]:
                cur = self.node(n, coords)
                if cur == prev:
                    continue
                length = math.hypot(self.x[cur] - self.x[prev], self.y[cur] - self.y[prev])
                edge = (length, length * cost, width, name)
                if oneway >= 0:
                    self.adj[prev].append((cur,) + edge)
                if oneway <= 0:
                    self.adj[cur].append((prev,) + edge)
                prev = cur

    def node(self, osm_id, coords):
        i = self.index.get(osm_id)
        if i is None:
            i = len(self.ids)
            self.index[osm_id] = i
            self.ids.append(osm_id)
            lat, lon = coords[osm_id]
            self.x.append(lon * self.kx)
            self.y.append(-lat * self.ky)
            self.adj.append([])
        return i

    def nearest(self, lat, lon, max_m):
        x, y = lon * 1e7 * self.kx, -lat * 1e7 * self.ky
        best, best_d = -1, max_m * max_m
        for i in range(len(self.x)):
            if not self.adj[i]:
                continue
            d = (self.x[i] - x) ** 2 + (self.y[i] - y) ** 2
            if d < best_d:
                best, best_d = i, d
        return best

    def route(self, start, goal, not_first=-1):
        """A* -> (nodes, edges) or None."""
        gx, gy = self.x[goal], self.y[goal]
        g = {start: 0.0}
        came = {}
        closed = set()
        heap = [(math.hypot(self.x[start] - gx, self.y[start] - gy), start)]
        while heap:
            _, cur = heapq.heappop(heap)
            if cur == goal:
                break
            if cur in closed:
                continue
            closed.add(cur)
            for edge in self.adj[cur]:
                to = edge[0]
                if cur == start and to == not_first:
                    continue
                ng = g[cur] + edge[2]
                if ng < g.get(to, math.inf):
                    g[to] = ng
                    came[to] = (cur, edge)
                    heapq.heappush(heap, (ng + math.hypot(self.x[to] - gx, self.y[to] - gy), to))
        if goal not in came:
            return None
        nodes, edges = [goal], []
        while nodes[-1] != start:
            prev, edge = came[nodes[-1]]
            edges.append(edge)
            nodes.append(prev)
        return nodes[::-1], edges[::-1]


def build_tour(graph, coords, tour):
    """Route the loop -> (nodes, edges, waypoint vertex indices, report lines)."""
    wps = tour["waypoints"]
    snapped, report = [], []
    for k, (lat, lon) in enumerate(wps):
        n = graph.nearest(lat, lon, SNAP_M)
        if n < 0:
            raise SystemExit(f"{tour['id']}: waypoint {k} is not within {SNAP_M} m of a main road")
        snapped.append(n)
    # The game puts the start marker on the first waypoint (race-catalog.js): it must be
    # on the road where the route starts.
    lat, lon = wps[0]
    off = math.hypot(graph.x[snapped[0]] - lon * 1e7 * graph.kx, graph.y[snapped[0]] + lat * 1e7 * graph.ky)
    if off > START_SNAP_M:
        raise SystemExit(f"{tour['id']}: the first waypoint is {off:.0f} m from the road, put it on the road")
    snapped.append(snapped[0])
    nodes, edges, at, cum = [snapped[0]], [], [0], [0.0]
    seen = {snapped[0]: 0}
    for k in range(len(snapped) - 1):
        came_from = nodes[-2] if len(nodes) > 1 else -1
        leg = graph.route(snapped[k], snapped[k + 1], came_from) or graph.route(snapped[k], snapped[k + 1])
        if leg is None:
            raise SystemExit(f"{tour['id']}: no route from waypoint {k} to {(k + 1) % len(wps)}")
        a, b = snapped[k], snapped[k + 1]
        straight = math.hypot(graph.x[b] - graph.x[a], graph.y[b] - graph.y[a])
        length = sum(e[1] for e in leg[1])
        flag = "  DETOUR" if length > MAX_DETOUR * straight + 500 else ""
        report.append(f"  leg {k:2d} -> {(k + 1) % len(wps):2d}: {length / 1000:6.1f} km (straight {straight / 1000:5.1f}){flag}")
        for n, e in zip(leg[0][1:], leg[1]):
            nodes.append(n)
            edges.append(e)
            cum.append(cum[-1] + e[1])
            # Back on a junction passed shortly before: the route went down a dead end or
            # round a block to reach a waypoint off the through road. Cut the excursion.
            j = seen.get(n)
            if j is not None and cum[-1] - cum[j] < LOOP_CUT_M:
                for m in nodes[j + 1:-1]:
                    seen.pop(m, None)
                del nodes[j + 1:], edges[j:], cum[j + 1:]
                at = [min(i, j) for i in at]
            seen[n] = len(nodes) - 1
        at.append(len(nodes) - 1)
    if len(nodes) > 2 and nodes[1] == nodes[-2]:
        raise SystemExit(f"{tour['id']}: the start is on a dead end, move the first waypoint")
    return nodes, edges, at[:-1], report


def retraced_m(graph, nodes):
    """Meters of route driven over an edge the route also drives the other way."""
    seen = set(zip(nodes, nodes[1:]))
    total = 0.0
    for a, b in zip(nodes, nodes[1:]):
        if (b, a) in seen:
            total += math.hypot(graph.x[b] - graph.x[a], graph.y[b] - graph.y[a])
    return total


def encode(graph, coords, tour, nodes, edges, at):
    p, plat, plon = [], 0, 0
    for i, n in enumerate(nodes):
        lat, lon = coords[graph.ids[n]]
        lat, lon = round(lat / 10), round(lon / 10)
        p.extend((lat, lon) if i == 0 else (lat - plat, lon - plon))
        plat, plon = lat, lon
    runs = []
    for e in edges:
        w = round(e[3] * 10)
        if runs and runs[-1][1] == w:
            runs[-1][0] += 1
        else:
            runs.append([1, w])
    names = []
    for i, e in enumerate(edges):
        if not names or names[-1][1] != e[4]:
            names.append([i, e[4]])
    return {
        "v": FORMAT_VERSION, "id": tour["id"], "name": tour["name"], "loop": True,
        "length": round(sum(e[1] for e in edges)), "p": p, "w": runs, "n": names, "wp": at,
    }


def preview_svg(path, graph, coords, tours):
    """Quick look at the routes (debug only)."""
    pts = [coords[graph.ids[n]] for nodes in tours for n in nodes]
    s = min(p[0] for p in pts); n = max(p[0] for p in pts)
    w = min(p[1] for p in pts); e = max(p[1] for p in pts)
    k = math.cos(math.radians((s + n) / 2e7))
    scale = 1000 / ((e - w) * k)
    out = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="-10 -10 1020 {(n - s) * scale + 20:.0f}">']
    for nodes in tours:
        xy = " ".join(f"{(coords[graph.ids[i]][1] - w) * k * scale:.1f},{(n - coords[graph.ids[i]][0]) * scale:.1f}" for i in nodes[::3])
        out.append(f'<polyline fill="none" stroke="#c33" stroke-width="1.5" points="{xy}"/>')
    out.append("</svg>")
    with open(path, "w", encoding="utf-8") as f:
        f.write("\n".join(out))


def main(argv):
    args = [a for a in argv[1:] if not a.startswith("--")]
    preview = argv[argv.index("--preview") + 1] if "--preview" in argv else None
    if preview in args:
        args.remove(preview)
    region_dir, name = args[0], args[1]
    with open(os.path.join(HERE, "tours.json"), encoding="utf-8") as f:
        tours = json.load(f).get(name, [])
    if not tours:
        return 0
    t0 = time.time()
    chunk_dir = os.path.join(region_dir, "c")
    rows = [os.path.join(chunk_dir, r) for r in os.listdir(chunk_dir)]
    ways, coords = {}, {}
    with ProcessPoolExecutor() as ex:
        for w, c in ex.map(_scan_row, rows, chunksize=4):
            ways.update(w)
            coords.update(c)
    lat0 = sum(c[0] for c in coords.values()) / max(1, len(coords)) / 1e7
    graph = Graph(ways, coords, lat0)
    print(f"tours: {len(ways)} main roads, {len(graph.ids)} nodes ({time.time() - t0:.1f} s)")
    out_dir = os.path.join(region_dir, "tours")
    os.makedirs(out_dir, exist_ok=True)
    routed = []
    for tour in tours:
        nodes, edges, at, report = build_tour(graph, coords, tour)
        doc = encode(graph, coords, tour, nodes, edges, at)
        print(f"tour {tour['id']}: {doc['length'] / 1000:.1f} km, {len(nodes)} vertices, "
              f"{retraced_m(graph, nodes):.0f} m driven both ways")
        print("\n".join(report))
        with open(os.path.join(out_dir, f"{tour['id']}.json"), "w", encoding="utf-8") as f:
            json.dump(doc, f, separators=(",", ":"), ensure_ascii=False)
        routed.append(nodes)
    if preview:
        preview_svg(preview, graph, coords, routed)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
