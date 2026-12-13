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
"""Pack the region's chunks into fewer, bigger files for the site.

Reads <region dir>/c/<iy>/<ix>.json (written by region_extract.py and read by the other
region tools) and writes <region dir>/p/<py>/<px>.json, one file per square of PACK x
PACK chunks (py = iy // PACK, px = ix // PACK):

    {"v": 1, "chunks": {"<iy>/<ix>": <chunk>, ...}}

The chunk documents are copied as they are (no re-encoding). region.json gains
"pack": PACK so the game (src/osm/source.js) fetches packs instead of chunks: about
2,400 files for Cyprus instead of 37,600 (the Pages deploy of that many small files
once went past the action's time limit), and one request for 16 chunks.
With --drop-chunks the c/ folder is removed afterwards (the deploy keeps only p/).

Usage: python tools/region_pack.py <region dir> [--drop-chunks]
"""
import json
import os
import shutil
import sys

PACK = 4
PACK_VERSION = 1


def pack_region(region_dir, drop_chunks=False):
    chunk_dir = os.path.join(region_dir, "c")
    pack_dir = os.path.join(region_dir, "p")
    shutil.rmtree(pack_dir, ignore_errors=True)
    packs = {}
    for row in sorted(os.listdir(chunk_dir), key=int):
        iy = int(row)
        for name in os.listdir(os.path.join(chunk_dir, row)):
            if not name.endswith(".json"):
                continue
            ix = int(name[:-5])
            packs.setdefault((iy // PACK, ix // PACK), []).append((iy, ix))
    for (py, px), keys in sorted(packs.items()):
        parts = []
        for iy, ix in sorted(keys):
            with open(os.path.join(chunk_dir, str(iy), f"{ix}.json"), encoding="utf-8") as f:
                parts.append(f'"{iy}/{ix}":' + f.read().strip())
        os.makedirs(os.path.join(pack_dir, str(py)), exist_ok=True)
        with open(os.path.join(pack_dir, str(py), f"{px}.json"), "w", encoding="utf-8", newline="") as f:
            f.write('{"v":%d,"chunks":{' % PACK_VERSION + ",".join(parts) + "}}")
    path = os.path.join(region_dir, "region.json")
    with open(path, encoding="utf-8") as f:
        region = json.load(f)
    region["pack"] = PACK
    with open(path, "w", encoding="utf-8") as f:
        json.dump(region, f, separators=(",", ":"))
    if drop_chunks:
        shutil.rmtree(chunk_dir, ignore_errors=True)
    print(f"packed {sum(len(k) for k in packs.values())} chunks into {len(packs)} files")
    return 0


def main(argv):
    args = [a for a in argv[1:] if not a.startswith("--")]
    if not args:
        print(__doc__)
        return 2
    return pack_region(args[0], "--drop-chunks" in argv)


if __name__ == "__main__":
    sys.exit(main(sys.argv))
