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
"""Download a Geofabrik extract and build the game's static region from it (stdlib only).

    python -I tools/fetch_region.py [region] [out dir] [--max-age-h H] [--workers N] [--drop-chunks]

Defaults: region "cyprus", out dir data/regions/<region>. The .osm.pbf is kept in
_data/geofabrik/ and downloaded again only when older than --max-age-h (default 20 h:
Geofabrik rebuilds extracts daily), checked against Geofabrik's .md5 file. Then
tools/region_extract.py converts it, and tools/region_tours.py pre-computes the long
routes of tools/tours.json (tours/<id>.json), tools/region_races.py the town races of
tools/town_races.json (races.json), tools/region_overview.py the map screen's
overview.json, tools/region_stations.py the police stations (stations.json) and
tools/region_garages.py the dealers, workshops and towns (garages.json, towns.json); last,
tools/region_pack.py packs the chunks 4 x 4 for the site (p/; --drop-chunks then removes
the c/ chunk files, as the deploy does). Used locally and by the deploy workflow.
"""
import hashlib
import json
import os
import shutil
import sys
import time
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import region_extract  # noqa: E402
import region_tours  # noqa: E402
import region_races  # noqa: E402
import region_overview  # noqa: E402
import region_stations  # noqa: E402
import region_garages  # noqa: E402
import region_pack  # noqa: E402

REGIONS = {
    "cyprus": {
        "title": "Cyprus",
        "url": "https://download.geofabrik.de/europe/cyprus-latest.osm.pbf",
        # Quick-start buttons of the start menu (the car spawns on the nearest road).
        "places": [
            {"label": "Nicosia", "lat": 35.1725, "lon": 33.3650},
            {"label": "Limassol", "lat": 34.6750, "lon": 33.0440},
            {"label": "Larnaca", "lat": 34.9170, "lon": 33.6360},
            {"label": "Paphos", "lat": 34.7570, "lon": 32.4130},
            {"label": "Famagusta", "lat": 35.1250, "lon": 33.9410},
            {"label": "Kyrenia", "lat": 35.3400, "lon": 33.3190},
        ],
    },
}
CACHE_DIR = os.path.join(HERE, "..", "_data", "geofabrik")
USER_AGENT = "microcity-region-build/1 (static game data; daily at most)"


def fetch(url, path):
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    tmp = path + ".part"
    with urllib.request.urlopen(req, timeout=120) as res, open(tmp, "wb") as f:
        shutil.copyfileobj(res, f, 1 << 20)
    os.replace(tmp, path)


def md5_of(path):
    h = hashlib.md5()
    with open(path, "rb") as f:
        for block in iter(lambda: f.read(1 << 20), b""):
            h.update(block)
    return h.hexdigest()


def ensure_pbf(name, max_age_h):
    url = REGIONS[name]["url"]
    os.makedirs(CACHE_DIR, exist_ok=True)
    path = os.path.join(CACHE_DIR, os.path.basename(url))
    if os.path.exists(path) and time.time() - os.path.getmtime(path) < max_age_h * 3600:
        print(f"using {path} ({os.path.getsize(path) / 1e6:.1f} MB, cached)")
        return path
    print(f"downloading {url}")
    fetch(url, path)
    fetch(url + ".md5", path + ".md5")
    with open(path + ".md5", encoding="ascii") as f:
        expected = f.read().split()[0]
    if md5_of(path) != expected:
        os.remove(path)
        raise SystemExit(f"Checksum mismatch for {url}")
    print(f"downloaded {os.path.getsize(path) / 1e6:.1f} MB, md5 ok")
    return path


def main(argv):
    max_age_h = 20.0
    passthrough = []
    drop_chunks = False
    args = []
    i = 1
    while i < len(argv):
        if argv[i] == "--max-age-h":
            max_age_h = float(argv[i + 1])
            i += 2
        elif argv[i] == "--drop-chunks":
            drop_chunks = True
            i += 1
        elif argv[i] == "--workers":
            passthrough += argv[i:i + 2]
            i += 2
        else:
            args.append(argv[i])
            i += 1
    name = args[0] if args else "cyprus"
    if name not in REGIONS:
        raise SystemExit(f"Unknown region {name!r} (known: {', '.join(REGIONS)})")
    out_dir = args[1] if len(args) > 1 else os.path.join(HERE, "..", "data", "regions", name)
    pbf = ensure_pbf(name, max_age_h)
    code = region_extract.main(["region_extract.py", pbf, out_dir, name] + passthrough)
    if code:
        return code
    # Region metadata for the game (title, start menu places).
    path = os.path.join(out_dir, "region.json")
    with open(path, encoding="utf-8") as f:
        region = json.load(f)
    region["title"] = REGIONS[name]["title"]
    region["places"] = REGIONS[name]["places"]
    with open(path, "w", encoding="utf-8") as f:
        json.dump(region, f, separators=(",", ":"))
    # Long races routed on the whole region (tools/tours.json).
    code = region_tours.main(["region_tours.py", out_dir, name])
    if code:
        return code
    # More races in each town, generated on its streets (tools/town_races.json).
    code = region_races.main(["region_races.py", out_dir, name])
    if code:
        return code
    # Main roads of the whole region, for the map screen.
    code = region_overview.main(["region_overview.py", out_dir])
    if code:
        return code
    # Police stations: where a busted driver is taken (M18).
    code = region_stations.main(["region_stations.py", out_dir])
    if code:
        return code
    # Car dealers, workshops and towns: the discovery career (M21).
    code = region_garages.main(["region_garages.py", out_dir])
    if code:
        return code
    # Last: the chunks packed 4 x 4 for the site (the tools above read the chunk files).
    return region_pack.pack_region(out_dir, drop_chunks)


if __name__ == "__main__":
    sys.exit(main(sys.argv))
