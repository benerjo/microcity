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
from region_features import WAY_KEYS, WANTED_POWER_WAYS, WANTED_MAN_MADE_WAYS, WANTED_BARRIER_NODES, WANTED_HIGHWAY_NODES, wanted_way, wanted_relation, wanted_node  # noqa: E402,F401
from region_geometry import CHUNK_E7, chunk_of, segment_chunks, assemble_rings, clip_ring, border_pos, land_polygons, land_rows, center_on_land, coast_runs, row_runs  # noqa: E402,F401

FORMAT_VERSION = 2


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
