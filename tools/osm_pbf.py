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
"""Minimal OpenStreetMap PBF reader, Python stdlib only (protobuf decoded by hand).

Format: https://wiki.openstreetmap.org/wiki/PBF_Format
Yields primitive blocks; helpers decode dense nodes, ways and relations with tags.
Only what MicroCity needs: no metadata (info/denseinfo are skipped).
"""
import struct
import zlib


def _varint(buf, pos):
    result = 0
    shift = 0
    while True:
        b = buf[pos]
        pos += 1
        result |= (b & 0x7F) << shift
        if b < 0x80:
            return result, pos
        shift += 7


def fields(buf):
    """Iterate (field number, value) of a protobuf message. Length-delimited values are
    memoryviews; varints are ints; fixed 32/64 are raw ints."""
    pos = 0
    end = len(buf)
    while pos < end:
        key, pos = _varint(buf, pos)
        num, wire = key >> 3, key & 7
        if wire == 0:
            val, pos = _varint(buf, pos)
        elif wire == 2:
            ln, pos = _varint(buf, pos)
            val = buf[pos:pos + ln]
            pos += ln
        elif wire == 1:
            val = struct.unpack_from("<q", buf, pos)[0]
            pos += 8
        elif wire == 5:
            val = struct.unpack_from("<i", buf, pos)[0]
            pos += 4
        else:
            raise ValueError(f"Unsupported wire type {wire}")
        yield num, val


def packed(buf):
    """Packed unsigned varints."""
    out = []
    append = out.append
    pos = 0
    end = len(buf)
    while pos < end:
        b = buf[pos]
        pos += 1
        if b < 0x80:
            append(b)
            continue
        result = b & 0x7F
        shift = 7
        while True:
            b = buf[pos]
            pos += 1
            result |= (b & 0x7F) << shift
            if b < 0x80:
                break
            shift += 7
        append(result)
    return out


def zigzag(n):
    return (n >> 1) ^ -(n & 1)


def packed_sint_delta(buf):
    """Packed zigzag varints, delta-coded: returns absolute values."""
    out = []
    acc = 0
    for v in packed(buf):
        acc += (v >> 1) ^ -(v & 1)
        out.append(acc)
    return out


def blob_index(path):
    """(offset, size) of every OSMData blob of a .osm.pbf file, in file order."""
    out = []
    with open(path, "rb") as f:
        pos = 0
        while True:
            head = f.read(4)
            if len(head) < 4:
                return out
            (hlen,) = struct.unpack(">I", head)
            btype = None
            dsize = 0
            for num, val in fields(memoryview(f.read(hlen))):
                if num == 1:
                    btype = bytes(val).decode()
                elif num == 3:
                    dsize = val
            offset = pos + 4 + hlen
            if btype == "OSMData":
                out.append((offset, dsize))
            f.seek(dsize, 1)
            pos = offset + dsize


def decode_blob(blob):
    """Blob message -> decompressed block bytes (zlib or raw)."""
    for num, val in fields(blob):
        if num == 1:
            return bytes(val)
        if num == 3:
            return zlib.decompress(val)
        if num in (4, 5, 6, 7):
            raise ValueError("Unsupported blob compression (only zlib/raw)")
    return None


def read_block(f, offset, size):
    """Read and decompress one blob from an open file (see blob_index)."""
    f.seek(offset)
    return decode_blob(memoryview(f.read(size)))


def blocks(path):
    """Yield decompressed OSMData blocks (bytes) of a .osm.pbf file."""
    with open(path, "rb") as f:
        for offset, size in blob_index(path):
            data = read_block(f, offset, size)
            if data is not None:
                yield data


class Block:
    """One PrimitiveBlock: string table, coordinate scaling, and its groups."""

    def __init__(self, data):
        self.strings = []
        self.groups = []
        self.granularity = 100
        self.lat_offset = 0
        self.lon_offset = 0
        for num, val in fields(memoryview(data)):
            if num == 1:
                self.strings = [bytes(s).decode("utf-8") for n, s in fields(val) if n == 1]
            elif num == 2:
                self.groups.append(val)
            elif num == 17:
                self.granularity = val
            elif num == 19:
                self.lat_offset = val
            elif num == 20:
                self.lon_offset = val

    def coord(self, lat, lon):
        """Raw lat/lon -> degrees * 1e7 (int)."""
        return ((self.lat_offset + self.granularity * lat) // 100,
                (self.lon_offset + self.granularity * lon) // 100)

    def group_kinds(self, group):
        return {num for num, _ in fields(group)}

    def dense_nodes(self, group):
        """Yield (id, lat_e7, lon_e7, tags or None) for the dense nodes of a group."""
        for num, dense in fields(group):
            if num != 2:
                continue
            ids = lats = lons = kv = None
            for n, v in fields(dense):
                if n == 1:
                    ids = packed_sint_delta(v)
                elif n == 8:
                    lats = packed_sint_delta(v)
                elif n == 9:
                    lons = packed_sint_delta(v)
                elif n == 10:
                    kv = packed(v)
            s = self.strings
            k = 0
            g, lo, oo = self.granularity, self.lat_offset, self.lon_offset
            for i in range(len(ids)):
                tags = None
                if kv is not None:
                    while kv[k] != 0:
                        if tags is None:
                            tags = {}
                        tags[s[kv[k]]] = s[kv[k + 1]]
                        k += 2
                    k += 1
                yield ids[i], (lo + g * lats[i]) // 100, (oo + g * lons[i]) // 100, tags
        for num, node in fields(group):
            if num != 1:
                continue
            nid = lat = lon = 0
            keys = vals = ()
            for n, v in fields(node):
                if n == 1:
                    nid = zigzag(v)
                elif n == 2:
                    keys = packed(v)
                elif n == 3:
                    vals = packed(v)
                elif n == 8:
                    lat = zigzag(v)
                elif n == 9:
                    lon = zigzag(v)
            la, lo2 = self.coord(lat, lon)
            yield nid, la, lo2, ({self.strings[a]: self.strings[b] for a, b in zip(keys, vals)} or None)

    def _tags(self, keys, vals):
        s = self.strings
        return {s[a]: s[b] for a, b in zip(keys, vals)}

    def ways(self, group):
        """Yield (id, tags, refs)."""
        for num, way in fields(group):
            if num != 3:
                continue
            wid = 0
            keys = vals = refs = ()
            for n, v in fields(way):
                if n == 1:
                    wid = v
                elif n == 2:
                    keys = packed(v)
                elif n == 3:
                    vals = packed(v)
                elif n == 8:
                    refs = packed_sint_delta(v)
            yield wid, self._tags(keys, vals), refs

    def relations(self, group):
        """Yield (id, tags, members) with members = [(type, ref, role)]."""
        types_name = ("node", "way", "relation")
        for num, rel in fields(group):
            if num != 4:
                continue
            rid = 0
            keys = vals = roles = mems = types = ()
            for n, v in fields(rel):
                if n == 1:
                    rid = v
                elif n == 2:
                    keys = packed(v)
                elif n == 3:
                    vals = packed(v)
                elif n == 8:
                    roles = packed(v)
                elif n == 9:
                    mems = packed_sint_delta(v)
                elif n == 10:
                    types = packed(v)
            s = self.strings
            members = [(types_name[t], m, s[r]) for t, m, r in zip(types, mems, roles)]
            yield rid, self._tags(keys, vals), members
