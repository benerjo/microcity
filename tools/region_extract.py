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
"""Convert a Geofabrik .osm.pbf extract into static MicroCity chunks (Python stdlib only).

    python -I tools/region_extract.py <in.osm.pbf> <out dir> <name> [south west north east] [--workers N]

Writes <out>/region.json and <out>/c/<iy>/<ix>.json (the c/ folder is rebuilt), one file
per chunk of the game's grid (src/geo/chunks.js, 0.005 deg), in the compact format read by
expandChunk() in src/osm/parser.js:
  key   chunk key "<iy>_<ix>"            v  format version
  n     node id deltas                   p  [dlat, dlon, ...] 1e-7 deg from the SW corner
  t     {local node index: tags}         w  [[way id, tags|0, [local node indices]]]
  r     [[relation id, tags, [[type, ref, role]]]]
  s     sea rings (evenodd: chunk rectangle, then the land inside it), same units as p
Chunks entirely at sea with no features are not written; region.json lists the chunks that
exist ("rows": {iy: [[ix first, ix last], ...]}) so the game never asks for a missing one.
Feature selection mirrors buildQuery() in src/osm/overpass.js; coastline pieces become
natural=coastline ways (solid in the game).

Runs on every CPU core: blocks are decoded in parallel (node coordinates shared with the
workers through shared memory), then chunks are written by row bands in parallel.
"""
import atexit
import bisect
import json
import os
import shutil
import sys
import time
from array import array
from concurrent.futures import FIRST_COMPLETED, ProcessPoolExecutor, wait
from multiprocessing import shared_memory

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import osm_pbf  # noqa: E402

FORMAT_VERSION = 2
CHUNK_E7 = 50000  # 0.005 deg in 1e-7 deg units
WAY_KEYS = ("highway", "building", "natural", "landuse", "leisure", "waterway", "railway", "barrier")


# Overhead power lines (render/power-render.js), police station grounds (M18),
# substations and solar farms (M19, render/energy-render.js).
WANTED_POWER_WAYS = ("line", "minor_line", "substation", "generator", "plant")
# Piers and breakwaters: the boats moor along them (M19). Marketplaces: stalls (M19b).
WANTED_MAN_MADE_WAYS = ("pier", "breakwater")


def wanted_way(tags):
    return (any(k in tags for k in WAY_KEYS) or tags.get("amenity") in ("parking", "police", "marketplace")
            or tags.get("power") in WANTED_POWER_WAYS or tags.get("man_made") in WANTED_MAN_MADE_WAYS)


def wanted_relation(tags):
    return ("building" in tags or tags.get("natural") == "water" or tags.get("leisure") == "marina"
            or tags.get("amenity") == "marketplace")


# Point props the game moves or collides with (amenity points are kept already).
WANTED_BARRIER_NODES = ("bollard",)
# Street furniture and road markings (world/street-layout.js).
WANTED_HIGHWAY_NODES = ("street_lamp", "stop", "give_way", "traffic_signals", "crossing")


def wanted_node(tags):
    return (tags.get("natural") == "tree" or "amenity" in tags or "shop" in tags
            or tags.get("barrier") in WANTED_BARRIER_NODES
            or tags.get("highway") in WANTED_HIGHWAY_NODES
            or tags.get("power") in ("tower", "pole")
            or tags.get("man_made") == "flagpole")


def chunk_of(v):
    return v // CHUNK_E7


def segment_chunks(lat_a, lon_a, lat_b, lon_b, out):
    """Chunks touched by a segment (its bbox: segments are short)."""
    for iy in range(chunk_of(min(lat_a, lat_b)), chunk_of(max(lat_a, lat_b)) + 1):
        for ix in range(chunk_of(min(lon_a, lon_b)), chunk_of(max(lon_a, lon_b)) + 1):
            out.add((iy, ix))


# ---------------------------------------------------------------- coastline / sea

def assemble_rings(ways):
    """Join coastline ways (lists of node ids) end to start. Coastlines are oriented
    (land on the left), so no reversal. Returns closed rings and the open leftovers."""
    by_start = {}
    for w in ways:
        by_start.setdefault(w[0], []).append(w)
    used = set()
    rings, broken = [], []
    for w in ways:
        if id(w) in used:
            continue
        used.add(id(w))
        cur = list(w)
        while cur[0] != cur[-1]:
            nxt = next((c for c in by_start.get(cur[-1], []) if id(c) not in used), None)
            if nxt is None:
                break
            used.add(id(nxt))
            cur.extend(nxt[1:])
        (rings if cur[0] == cur[-1] and len(cur) >= 4 else broken).append(cur)
    return rings, broken


def clip_ring(segs, s, w, n, e):
    """Liang-Barsky clip of a closed ring to a rectangle. `segs` are the ring's segments
    (ay, ax, by, bx), in ring order, keeping at least every segment touching the rectangle
    (the others are skipped anyway). Returns (chains, inside_whole): chains run from an
    entry point on the border to an exit point; inside_whole is True when the ring never
    crosses the border and lies inside."""
    chains = []
    cur = None
    first_open = None  # the chain the ring started inside, completed at the end
    for ay, ax, by, bx in segs:
        dx, dy = bx - ax, by - ay
        t0, t1 = 0.0, 1.0
        ok = True
        for p, q in ((-dx, ax - w), (dx, e - ax), (-dy, ay - s), (dy, n - ay)):
            if p == 0:
                if q < 0:
                    ok = False
                    break
            else:
                r = q / p
                if p < 0:
                    if r > t1:
                        ok = False
                        break
                    if r > t0:
                        t0 = r
                elif r < t0:
                    ok = False
                    break
                elif r < t1:
                    t1 = r
        if not ok:
            continue
        if t0 > 0:
            cur = [(ay + dy * t0, ax + dx * t0)]
        elif cur is None:
            cur = [(ay, ax)]
            first_open = cur
        if t1 < 1:
            cur.append((ay + dy * t1, ax + dx * t1))
            if cur is not first_open:
                chains.append(cur)
            cur = None
        else:
            cur.append((by, bx))
    if first_open is not None:
        if cur is first_open:
            return [], True  # never left the rectangle
        # The ring started inside: the last open chain continues into the first one.
        if cur is not None:
            chains.append(cur[:-1] + first_open)
    return chains, False


def border_pos(pt, s, w, n, e):
    """Counter-clockwise position along the border (x = lon, y = lat), from the SW corner."""
    lat, lon = pt
    W, H = e - w, n - s
    d = [abs(lat - s), abs(lon - e), abs(lat - n), abs(lon - w)]
    side = d.index(min(d))
    if side == 0:
        return lon - w
    if side == 1:
        return W + (lat - s)
    if side == 2:
        return W + H + (e - lon)
    return 2 * W + H + (n - lat)


def land_polygons(chains, s, w, n, e):
    """Close clipped coastline chains (land on the left) along the border, CCW."""
    W, H = e - w, n - s
    P = 2 * (W + H)
    corners = [(W, (s, e)), (W + H, (n, e)), (2 * W + H, (n, w)), (P, (s, w))]
    items = [{"pts": c, "in": border_pos(c[0], s, w, n, e), "out": border_pos(c[-1], s, w, n, e)} for c in chains]
    polys = []
    remaining = set(range(len(items)))
    while remaining:
        start = remaining.pop()
        poly = list(items[start]["pts"])
        cur = start
        for _ in range(len(items) + 1):
            pos = items[cur]["out"]
            # Next entry point counter-clockwise from the exit (the starting chain included).
            cand = [start] + list(remaining)
            nxt = min(cand, key=lambda k: (items[k]["in"] - pos) % P)
            dist = (items[nxt]["in"] - pos) % P
            for cpos, cpt in corners + [(c + P, p) for c, p in corners]:
                if pos < cpos < pos + dist:
                    poly.append(cpt)
            if nxt == start:
                break
            remaining.discard(nxt)
            poly.extend(items[nxt]["pts"])
            cur = nxt
        poly.append(poly[0])
        polys.append(poly)
    return polys


def land_rows(rings, rows):
    """For every chunk row in `rows`, the sorted longitudes where the row's center line
    crosses a coastline ring (even-odd: land between pairs)."""
    cross = {r: [] for r in rows}
    for ring in rings:
        for i in range(len(ring) - 1):
            (ay, ax), (by, bx) = ring[i], ring[i + 1]
            if ay == by:
                continue
            lo, hi = min(ay, by), max(ay, by)
            for r in range(chunk_of(lo), chunk_of(hi) + 1):
                if r not in cross:
                    continue
                y = r * CHUNK_E7 + CHUNK_E7 / 2
                if (ay > y) != (by > y):
                    cross[r].append(ax + (bx - ax) * (y - ay) / (by - ay))
    for r in cross:
        cross[r].sort()
    return cross


def center_on_land(cross, iy, ix):
    x = ix * CHUNK_E7 + CHUNK_E7 / 2
    return bisect.bisect_left(cross.get(iy, []), x) % 2 == 1


# ---------------------------------------------------------------- workers

ROW_BAND = 64  # chunks per write task
COAST_MARGIN_E7 = 200000  # features farther than 0.02 deg from the coastline bbox are dropped
# (e.g. ferry terminals abroad, members of ferry routes)
_W = {}  # per-process worker state


def _init_worker(src, shm_names, count, member_ways):
    _W["f"] = open(src, "rb")
    _W["member_ways"] = member_ways or set()
    if shm_names:
        shms = [shared_memory.SharedMemory(name=nm) for nm in shm_names]
        views = [shms[0].buf[:count * 8], shms[1].buf[:count * 4], shms[2].buf[:count * 4]]
        casts = [views[0].cast("q"), views[1].cast("i"), views[2].cast("i")]
        _W["ids"], _W["lat"], _W["lon"] = casts

        def release():
            # Views must be released before the mapping closes, or the interpreter
            # complains at exit ("cannot close exported pointers exist").
            _W.pop("ids"), _W.pop("lat"), _W.pop("lon")
            for v in casts + views:
                v.release()
            for s in shms:
                s.close()

        atexit.register(release)


def _coord(nid):
    ids = _W["ids"]
    i = bisect.bisect_left(ids, nid)
    if i < len(ids) and ids[i] == nid:
        return _W["lat"][i], _W["lon"][i]
    return None


def _pass_nodes(job):
    """Block -> (node ids, lats, lons as bytes, wanted tagged nodes, wanted relations, has ways)."""
    b = osm_pbf.Block(osm_pbf.read_block(_W["f"], *job))
    ids, lats, lons = array("q"), array("i"), array("i")
    points, rels, has_ways = [], [], False
    for g in b.groups:
        kinds = b.group_kinds(g)
        if 1 in kinds or 2 in kinds:
            for nid, la, lo, tags in b.dense_nodes(g):
                ids.append(nid)
                lats.append(la)
                lons.append(lo)
                if tags and wanted_node(tags):
                    points.append((nid, la, lo, tags))
        if 3 in kinds:
            has_ways = True
        if 4 in kinds:
            for rid, tags, members in b.relations(g):
                if wanted_relation(tags):
                    rels.append((rid, tags, members))
    return ids.tobytes(), lats.tobytes(), lons.tobytes(), points, rels, has_ways


def _pass_ways(job):
    """Block -> kept ways (id, tags, refs, touched chunks, wanted) and coastline ways
    (id, refs, coords). Ways with a node outside the extract are dropped."""
    b = osm_pbf.Block(osm_pbf.read_block(_W["f"], *job))
    member_ways = _W["member_ways"]
    kept, coast = [], []
    for g in b.groups:
        if 3 not in b.group_kinds(g):
            continue
        for wid, tags, refs in b.ways(g):
            is_coast = tags.get("natural") == "coastline"
            wanted = not is_coast and wanted_way(tags)
            if not (is_coast or wanted or wid in member_ways):
                continue
            pts = [_coord(r) for r in refs]
            if not pts or any(p is None for p in pts):
                continue
            touched = set()
            if is_coast:
                coast.append((wid, refs, pts))
                if wid not in member_ways:
                    continue
                # Also the edge of a kept relation (a marina along the shore): written
                # untagged as a member, the coastline itself comes from `coast`.
                tags = {}
            for i in range(len(pts) - 1):
                segment_chunks(*pts[i], *pts[i + 1], touched)
            if len(pts) == 1:
                touched.add((chunk_of(pts[0][0]), chunk_of(pts[0][1])))
            kept.append((wid, tags, refs, list(touched), wanted))
    return kept, coast


def _write_band(task):
    """Write the chunks of one row band. Returns (chunks written, bytes)."""
    out_dir, iy, band_ways, items = task
    total = 0
    os.makedirs(os.path.join(out_dir, "c", str(iy)), exist_ok=True)
    for ix, point_tags, wids, rels, members, coast_pieces, ring_segs, land in items:
        # Sea rings, clipped with a half-unit offset so no vertex lies on the border.
        s, w = iy * CHUNK_E7 - 0.5, ix * CHUNK_E7 - 0.5
        n, e = s + CHUNK_E7, w + CHUNK_E7
        chains, holes = [], []
        for segs in ring_segs:
            ch, whole = clip_ring(segs, s, w, n, e)
            chains.extend(ch)
            if whole:
                holes.append([(sg[0], sg[1]) for sg in segs] + [(segs[0][0], segs[0][1])])
        holes.extend(land_polygons(chains, s, w, n, e))
        rect = [(s, w), (s, e), (n, e), (n, w), (s, w)]
        sea = [rect] + holes if (chains or not land) else holes

        # Compact format: coordinates relative to the chunk's south-west corner, node ids
        # delta-coded, ways pointing at local node indices.
        lat0, lon0 = iy * CHUNK_E7, ix * CHUNK_E7
        node_set = set(point_tags)
        way_list = []
        for wid in sorted(set(wids) | set(members)):
            tags, refs = band_ways[wid]
            node_set.update(refs)
            way_list.append([wid, tags or 0, refs])
        for cid, nodes in coast_pieces:
            node_set.update(nodes)
            way_list.append([cid, {"natural": "coastline"}, nodes])
        ids, pos, tagged = [], [], {}
        for nid in sorted(node_set):
            c = _coord(nid)
            if c is None:
                continue
            if nid in point_tags:
                tagged[len(ids)] = point_tags[nid]
            ids.append(nid)
            pos.extend((c[0] - lat0, c[1] - lon0))
        local = {nid: k for k, nid in enumerate(ids)}
        deltas = [ids[0]] + [ids[k] - ids[k - 1] for k in range(1, len(ids))] if ids else []
        for wl in way_list:
            wl[2] = [local[r] for r in wl[2] if r in local]
        doc = {"key": f"{iy}_{ix}", "v": FORMAT_VERSION, "n": deltas, "p": pos}
        if tagged:
            doc["t"] = tagged
        if way_list:
            doc["w"] = way_list
        if rels:
            doc["r"] = [[rid, tags, [[t, ref, role] for t, ref, role in mem]] for rid, tags, mem in rels]
        if sea:
            doc["s"] = [[round(v) for pt in ring for v in (pt[0] - lat0, pt[1] - lon0)] for ring in sea]
        text = json.dumps(doc, separators=(",", ":"), ensure_ascii=False)
        with open(os.path.join(out_dir, "c", str(iy), f"{ix}.json"), "w", encoding="utf-8") as f:
            f.write(text)
        total += len(text.encode("utf-8"))
    return len(items), total


def coast_runs(wid, refs, idx):
    """Consecutive vertex indices of a coastline way -> [(piece id, node ids)]."""
    pieces = []
    run = [idx[0]]
    for i in idx[1:] + [None]:
        if i is not None and i == run[-1] + 1:
            run.append(i)
            continue
        if len(run) >= 2:
            pieces.append((f"{wid}.{run[0]}", [refs[j] for j in run]))
        if i is not None:
            run = [i]
    return pieces


def row_runs(keys):
    """{iy: [[ix first, ix last], ...]} of a set of chunk keys."""
    rows = {}
    for iy, ix in sorted(keys):
        runs = rows.setdefault(str(iy), [])
        if runs and runs[-1][1] == ix - 1:
            runs[-1][1] = ix
        else:
            runs.append([ix, ix])
    return rows


# ---------------------------------------------------------------- main

def main(argv):
    workers = os.cpu_count() or 1
    if "--workers" in argv:
        i = argv.index("--workers")
        workers = max(1, int(argv[i + 1]))
        argv = argv[:i] + argv[i + 2:]
    if len(argv) not in (4, 8):
        print(__doc__)
        return 2
    src, out_dir, name = argv[1], argv[2], argv[3]
    clip = tuple(round(float(v) * 1e7) for v in argv[4:8]) if len(argv) == 8 else None
    t_start = time.time()

    def log(msg):
        print(f"[{time.time() - t_start:5.1f} s] {msg}", flush=True)

    index = osm_pbf.blob_index(src)
    log(f"{len(index)} blocks, {workers} workers")

    # Pass 1: nodes (coordinates for everything) and relations.
    node_ids, node_lat, node_lon = array("q"), array("i"), array("i")
    points, relations, way_jobs = [], [], []
    with ProcessPoolExecutor(workers, initializer=_init_worker, initargs=(src, None, 0, None)) as ex:
        for job, (bi, bl, bo, pts, rels, has_ways) in zip(index, ex.map(_pass_nodes, index, chunksize=4)):
            node_ids.frombytes(bi)
            node_lat.frombytes(bl)
            node_lon.frombytes(bo)
            points.extend(pts)
            relations.extend(rels)
            if has_ways:
                way_jobs.append(job)
    count = len(node_ids)
    if any(node_ids[i] > node_ids[i + 1] for i in range(0, count - 1, max(1, count // 1000))):
        raise SystemExit("Nodes are not sorted by id (expected Sort.Type_then_ID)")
    member_ways = {ref for _, _, members in relations for t, ref, _ in members if t == "way"}
    log(f"pass 1: {count} nodes, {len(points)} points, {len(relations)} relations")

    shms = []
    try:
        for arr in (node_ids, node_lat, node_lon):
            raw = arr.tobytes()
            shm = shared_memory.SharedMemory(create=True, size=max(8, len(raw)))
            shm.buf[:len(raw)] = raw
            shms.append(shm)
        del node_ids, node_lat, node_lon, raw

        # Pass 2: ways, coordinates resolved in the workers.
        ways, way_chunks, wanted_ids, coast = {}, {}, set(), []
        initargs = (src, [s.name for s in shms], count, member_ways)
        with ProcessPoolExecutor(workers, initializer=_init_worker, initargs=initargs) as ex:
            for kept, cst in ex.map(_pass_ways, way_jobs, chunksize=2):
                for wid, tags, refs, touched, wanted in kept:
                    ways[wid] = (tags, refs)
                    way_chunks[wid] = touched
                    if wanted:
                        wanted_ids.add(wid)
                coast.extend(cst)
        log(f"pass 2: {len(ways)} ways, {len(coast)} coastline ways")

        chunks = {}

        def chunk(key):
            c = chunks.get(key)
            if c is None:
                c = chunks[key] = {"nodes": set(), "ways": set(), "rels": set(), "coast": {}}
            return c

        point_by_id = {}
        for nid, la, lo, tags in points:
            point_by_id[nid] = tags
            chunk((chunk_of(la), chunk_of(lo)))["nodes"].add(nid)
        for wid in wanted_ids:
            for k in way_chunks[wid]:
                chunk(k)["ways"].add(wid)
        rel_by_id = {}
        for rid, tags, members in relations:
            rel_by_id[rid] = (rid, tags, members)
            touched = set()
            for t, ref, _ in members:
                if t == "way" and ref in way_chunks:
                    touched.update(way_chunks[ref])
            for k in touched:
                chunk(k)["rels"].add(rid)

        # Coastline: rings for the sea, and per-chunk pieces as solid lines.
        coast_coord, coast_refs = {}, {}
        for wid, refs, pts in coast:
            coast_refs[wid] = refs
            coast_coord.update(zip(refs, pts))
            touched = {}
            for i in range(len(pts) - 1):
                seg = set()
                segment_chunks(*pts[i], *pts[i + 1], seg)
                for k in seg:
                    touched.setdefault(k, set()).update((i, i + 1))
            for k, idx in touched.items():
                chunk(k)["coast"][wid] = sorted(idx)
        rings_ids, broken = assemble_rings([refs for _, refs, _ in coast])
        rings = [[coast_coord[r] for r in ids] for ids in rings_ids]
        log(f"coastline: {len(rings)} rings, {len(broken)} open fragments (ignored for the sea)")

        # Land / sea per chunk: every land chunk is written, even empty.
        keys = set(chunks)
        cross = {}
        if rings:
            lat_lo = min(p[0] for r in rings for p in r)
            lat_hi = max(p[0] for r in rings for p in r)
            lon_lo = min(p[1] for r in rings for p in r)
            lon_hi = max(p[1] for r in rings for p in r)
            rows = {k[0] for k in keys} | set(range(chunk_of(lat_lo), chunk_of(lat_hi) + 1))
            cross = land_rows(rings, rows)
            m = COAST_MARGIN_E7
            keys = {k for k in keys if chunk_of(lat_lo - m) <= k[0] <= chunk_of(lat_hi + m)
                    and chunk_of(lon_lo - m) <= k[1] <= chunk_of(lon_hi + m)}
            for iy in range(chunk_of(lat_lo), chunk_of(lat_hi) + 1):
                for ix in range(chunk_of(lon_lo), chunk_of(lon_hi) + 1):
                    if center_on_land(cross, iy, ix):
                        keys.add((iy, ix))
        if clip:
            cs, cw, cn, ce = clip
            keys = {k for k in keys if chunk_of(cs) <= k[0] <= chunk_of(cn) and chunk_of(cw) <= k[1] <= chunk_of(ce)}

        # Ring segments per chunk, so each chunk clips only what touches it.
        ring_segs = {}
        for r, ring in enumerate(rings):
            for i in range(len(ring) - 1):
                (ay, ax), (by, bx) = ring[i], ring[i + 1]
                seg = set()
                segment_chunks(ay, ax, by, bx, seg)
                for k in seg:
                    if k in keys:
                        ring_segs.setdefault(k, {}).setdefault(r, []).append((ay, ax, by, bx))
        log(f"{len(keys)} chunks to write")

        def tasks():
            empty = {"nodes": (), "ways": set(), "rels": (), "coast": {}}
            by_row = {}
            for iy, ix in sorted(keys):
                by_row.setdefault(iy, []).append(ix)
            for iy, ixs in by_row.items():
                for b0 in range(0, len(ixs), ROW_BAND):
                    band_ways, items = {}, []
                    for ix in ixs[b0:b0 + ROW_BAND]:
                        c = chunks.get((iy, ix), empty)
                        rels = [rel_by_id[r] for r in sorted(c["rels"])]
                        members = {ref for _, _, mem in rels for t, ref, _ in mem
                                   if t == "way" and ref in ways and ref not in c["ways"]}
                        for wid in c["ways"] | members:
                            band_ways[wid] = ways[wid]
                        pieces = [p for wid, idx in c["coast"].items() for p in coast_runs(wid, coast_refs[wid], idx)]
                        items.append((ix, {nid: point_by_id[nid] for nid in c["nodes"]}, sorted(c["ways"]), rels,
                                      sorted(members), pieces, list(ring_segs.get((iy, ix), {}).values()),
                                      center_on_land(cross, iy, ix)))
                    yield (out_dir, iy, band_ways, items)

        shutil.rmtree(os.path.join(out_dir, "c"), ignore_errors=True)
        os.makedirs(out_dir, exist_ok=True)
        written = total_bytes = 0
        with ProcessPoolExecutor(workers, initializer=_init_worker, initargs=initargs) as ex:
            pending = set()
            for task in tasks():
                pending.add(ex.submit(_write_band, task))
                if len(pending) >= workers * 2:  # bounded: tasks are built lazily
                    done, pending = wait(pending, return_when=FIRST_COMPLETED)
                    for d in done:
                        n_, b_ = d.result()
                        written += n_
                        total_bytes += b_
            for d in wait(pending)[0]:
                n_, b_ = d.result()
                written += n_
                total_bytes += b_
    finally:
        for shm in shms:
            shm.close()
            shm.unlink()

    # Default start: the chunk with the most roads (a town center).
    def road_count(k):
        return sum(1 for wid in chunks.get(k, {}).get("ways", ()) if "highway" in ways[wid][0])
    start = max(keys, key=road_count)
    lat_all = [k[0] for k in keys]
    lon_all = [k[1] for k in keys]
    region = {
        "name": name,
        "format": FORMAT_VERSION,
        "chunkDeg": CHUNK_E7 / 1e7,
        "bbox": {"south": min(lat_all) * CHUNK_E7 / 1e7, "west": min(lon_all) * CHUNK_E7 / 1e7,
                 "north": (max(lat_all) + 1) * CHUNK_E7 / 1e7, "east": (max(lon_all) + 1) * CHUNK_E7 / 1e7},
        "start": {"lat": round((start[0] + 0.5) * CHUNK_E7 / 1e7, 6), "lon": round((start[1] + 0.5) * CHUNK_E7 / 1e7, 6)},
        "chunks": len(keys),
        "source": os.path.basename(src),
        "built": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "rows": row_runs(keys),
    }
    with open(os.path.join(out_dir, "region.json"), "w", encoding="utf-8") as f:
        json.dump(region, f, separators=(",", ":"))
    log(f"wrote {written} chunks, {total_bytes / 1e6:.1f} MB")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
