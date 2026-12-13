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
"""Which OSM features go into the region chunks (region_extract.py).

Bump FORMAT_VERSION in region_extract.py when this selection changes the chunk format.
"""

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


# Towns and villages (tools/region_garages.py: towns.json, the town of each garage).
WANTED_PLACE_NODES = ("city", "town", "village")


def wanted_node(tags):
    return (tags.get("natural") == "tree" or "amenity" in tags or "shop" in tags
            or tags.get("barrier") in WANTED_BARRIER_NODES
            or tags.get("highway") in WANTED_HIGHWAY_NODES
            or tags.get("power") in ("tower", "pole")
            or tags.get("man_made") == "flagpole"
            or tags.get("place") in WANTED_PLACE_NODES)
