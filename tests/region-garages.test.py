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
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(__file__)), "tools"))
import region_garages


class DealerSelectionTest(unittest.TestCase):
    def test_northern_cap_reserves_a_dealer_for_each_city(self):
        found = [
            ("city-a", "place", 35.6, 33.0, {"place": "city", "name": "A"}),
            ("city-b", "place", 35.7, 34.1, {"place": "city", "name": "B"}),
        ]
        for i in range(10):
            found.append((f"dealer-{i:02}", "dealer", 35.6, 33.0 + i * 0.03, {"name": f"Dealer {i}"}))
        found.append(("dealer-z", "dealer", 35.7, 34.1, {"name": "Last dealer"}))
        garages, _ = region_garages.select(found)
        dealers = [g for g in garages if g["kind"] == "dealer"]
        self.assertEqual(len(dealers), region_garages.NORTH_CAP)
        self.assertIn("d-dealer-z", [g["id"] for g in dealers])
        self.assertTrue(any(g["town"] == "A" for g in dealers))


if __name__ == "__main__":
    unittest.main()
