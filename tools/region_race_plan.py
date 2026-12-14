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
"""Deterministic island-wide race requests, balanced over OSM cities and towns."""

CATEGORY_ORDER = (
    "city-cars", "light-sports", "4x4", "muscle",
    "grand-tourers", "supercars", "endurance",
)

RADIUS_M = {
    "city-cars": 2600,
    "light-sports": 3800,
    "4x4": 6500,
    "muscle": 4800,
    "grand-tourers": 6200,
    "supercars": 6200,
    "endurance": 5000,
}
SPRINT_RADIUS_FACTOR = 1.5


def race_spec(category, index, endurance_classes):
    """Category and ordinal -> a reproducible town-race request."""
    loop = index % 2 == 0
    if category == "city-cars":
        length = 1800 if loop else 3000
        tier = 1 if index % 3 == 0 else 2
        laps = 2 if loop else 1
    elif category == "light-sports":
        length = 2600 if loop else 4200
        tier = 2
        laps = 2 if loop else 1
    elif category == "4x4":
        length = 3200 if loop else 5200
        tier = 2 if index % 3 else 3
        laps = 2 if loop else 1
    elif category == "muscle":
        length = 3500 if loop else 5800
        tier = 2 if index % 2 else 3
        laps = 2 if loop else 1
    elif category == "grand-tourers":
        length = 4300 if loop else 7200
        tier = 3
        laps = 1
    elif category == "supercars":
        length = 4600 if loop else 7800
        tier = 3
        laps = 1
    elif category == "endurance":
        length = 3600 + (index % 3) * 400
        tier = 3
        laps = max(8, (30000 + length - 1) // length)
        loop = True
    else:
        raise ValueError(f"Unknown race category {category!r}")

    spec = {
        "key": f"{category}-{index + 1:02d}",
        "category": category,
        "type": "circuit" if loop else "sprint",
        "tier": tier,
        "mode": "street" if index % 2 else "closed",
        "laps": laps,
        "lengthM": length,
    }
    if category == "endurance":
        spec["enduranceClass"] = endurance_classes[index % len(endurance_classes)]
        spec["laps"] = max(8, (30000 + length - 1) // length)
    if category == "4x4":
        spec["minTrackShare"] = 0.2
    return spec


def plan_races(config, towns):
    """Build the generated-race plan from the fixed targets and extracted OSM places."""
    targets = config.get("categoryTargets", {})
    fixed = config.get("fixedCategoryCounts", {})
    endurance_classes = config.get("enduranceClasses", [])
    if sum(targets.values()) != config.get("targetRaces"):
        raise ValueError("Race category targets must add up to targetRaces")
    if not endurance_classes:
        raise ValueError("Endurance races need at least one car class")

    places = sorted(
        (p for p in towns if p.get("kind") in ("city", "town") and p.get("name")),
        key=lambda p: (p["lat"], p["lon"], p["name"]),
    )
    if not places:
        raise ValueError("No OSM cities or towns are available for the race catalog")

    remaining = {}
    for category in CATEGORY_ORDER:
        target = targets.get(category)
        if target is None:
            raise ValueError(f"Missing target for race category {category!r}")
        remaining[category] = target - fixed.get(category, 0)
        if remaining[category] < 0:
            raise ValueError(f"Fixed {category} races exceed the category target")
    requests = []
    for i in range(max(remaining.values())):
        for category in CATEGORY_ORDER:
            if i >= remaining[category]:
                continue
            place = places[len(requests) % len(places)]
            spec = race_spec(category, i, endurance_classes)
            radius = RADIUS_M[category]
            search_radius = max(radius, spec["lengthM"] * SPRINT_RADIUS_FACTOR) if spec["type"] == "sprint" else radius
            requests.append({
                "town": place["name"],
                "kind": place["kind"],
                "lat": place["lat"],
                "lon": place["lon"],
                "radiusM": radius,
                "searchRadiusM": search_radius,
                "races": [spec],
            })

    if len(requests) + sum(fixed.values()) != config["targetRaces"]:
        raise ValueError("Fixed and generated races do not match targetRaces")
    return requests
