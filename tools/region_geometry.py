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
"""Chunk grid and coastline geometry of the region conversion (region_extract.py):
chunk of a coordinate, coastline rings clipped to chunks, land and sea rows.
"""
import bisect

CHUNK_E7 = 50000  # 0.005 deg in 1e-7 deg units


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
