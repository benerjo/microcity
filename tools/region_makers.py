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
"""Car makers of the dealers (M22, docs/CARS.md), for region_garages.py.

Every dealer of garages.json gets a `maker` (or `used: true`, a used lot):
  - a real premium `brand=` steers it (PREMIUM: Volvo -> Meridian, ...);
  - Aphra: the dealer nearest each city node (the dealer known from the start);
  - Aetos: the dealer nearest each of two marinas (Limassol, Ayia Napa);
  - used lots: the dealer nearest each of USED_LOT_CITIES;
  - the others by zone (Nicosia, other cities, the rest of the island), each taking
    the maker of its zone with the fewest dealers so far (ties: list order);
  - Ostro: one dealer of its own, hidden at the end of the Akamas peninsula track
    (`hidden: true`: never revealed by a home bought nearby).
Deterministic: dealers are handled in id order. Stdlib only.
"""
import math

M_PER_DEG = 111320

PREMIUM = {
    "mercedes-benz": "meridian", "mercedes": "meridian", "bmw": "meridian", "audi": "meridian",
    "lexus": "meridian", "volvo": "meridian", "jaguar": "meridian",
    "porsche": "aetos", "ferrari": "aetos", "lamborghini": "aetos", "mclaren": "aetos", "maserati": "aetos",
    "land rover": "karavi", "jeep": "karavi", "toyota": "karavi", "mitsubishi": "karavi", "isuzu": "karavi",
    "ssangyong": "karavi", "suzuki": "karavi",
    "tesla": "elaia", "byd": "elaia", "polestar": "elaia",
    "ford": "talos", "dodge": "talos", "chevrolet": "talos",
    "mazda": "halcyon", "mini": "halcyon", "alfa romeo": "halcyon", "abarth": "halcyon",
}
CITY_REACH_M = 8000
MARINAS = [(34.6713, 33.0425), (34.9840, 34.0085)]
MARINA_REACH_M = 15000
USED_LOT_CITIES = ("Nicosia", "Limassol", "Larnaca", "Paphos")
ZONES = {
    "nicosia": ["elaia", "meridian", "talos"],
    "city": ["meridian", "talos", "halcyon", "elaia"],
    "island": ["karavi", "halcyon", "talos"],
}
# Ostro: the end of the Akamas track (Cape Arnaoutis), its entry on a road or track.
OSTRO = {"id": "d-ostro", "kind": "dealer", "name": "Hidden atelier", "town": "Akamas",
         "lat": 35.1036, "lon": 32.2797, "maker": "ostro", "hidden": True}
OSTRO_REACH_M = 6000


def dist_m(a_lat, a_lon, b_lat, b_lon):
    kx = M_PER_DEG * math.cos(math.radians((a_lat + b_lat) / 2))
    return math.hypot((a_lon - b_lon) * kx, (a_lat - b_lat) * M_PER_DEG)


def assign(garages, towns):
    """Set `maker` or `used` on every dealer of `garages` (in place)."""
    dealers = sorted((g for g in garages if g["kind"] == "dealer"), key=lambda g: g["id"])
    cities = [t for t in towns if t["kind"] == "city"]
    free = lambda: [d for d in dealers if "maker" not in d and not d.get("used")]

    def nearest(lat, lon, reach):
        cands = [d for d in free() if dist_m(d["lat"], d["lon"], lat, lon) <= reach]
        return min(cands, key=lambda d: dist_m(d["lat"], d["lon"], lat, lon), default=None)

    for d in dealers:
        m = PREMIUM.get(str(d.get("brand", "")).lower())
        if m:
            d["maker"] = m
    for c in cities:
        d = nearest(c["lat"], c["lon"], CITY_REACH_M)
        if d:
            d["maker"] = "aphra"
    for lat, lon in MARINAS:
        d = nearest(lat, lon, MARINA_REACH_M)
        if d:
            d["maker"] = "aetos"
    for c in cities:
        if c["name"] in USED_LOT_CITIES:
            d = nearest(c["lat"], c["lon"], CITY_REACH_M)
            if d:
                d["used"] = True
    count = {}
    for d in dealers:
        if "maker" in d:
            count[d["maker"]] = count.get(d["maker"], 0) + 1
    nicosia = next((c for c in cities if c["name"] == "Nicosia"), None)
    for d in free():
        if nicosia and dist_m(d["lat"], d["lon"], nicosia["lat"], nicosia["lon"]) <= CITY_REACH_M * 1.25:
            zone = "nicosia"
        elif any(dist_m(d["lat"], d["lon"], c["lat"], c["lon"]) <= CITY_REACH_M for c in cities):
            zone = "city"
        else:
            zone = "island"
        m = min(ZONES[zone], key=lambda k: count.get(k, 0))
        d["maker"] = m
        count[m] = count.get(m, 0) + 1
    return count
