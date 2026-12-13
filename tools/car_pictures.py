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
"""Draw the pictures of docs/cars/ (one PNG per car model, see docs/CARS.md).

Serves the repository, opens tools/car-pictures.html?look=<id> in a headless
Chromium-based browser for every look listed in tools/car-makers.js, and saves a
280 x 140 screenshot as docs/cars/<id>.png.

Usage: python tools/car_pictures.py [--browser PATH] [look ...]
"""
import argparse
import functools
import http.server
import os
import re
import subprocess
import sys
import tempfile
import threading

from run_tests import ROOT, find_browser

SIZE = (280, 140)


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def looks():
    """Look ids of every maker's model, in catalogue order."""
    with open(os.path.join(ROOT, "tools", "car-makers.js"), encoding="utf-8") as f:
        return re.findall(r"m\('[^']*', '[^']*', '([a-z0-9-]+)'", f.read())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--browser")
    ap.add_argument("look", nargs="*")
    args = ap.parse_args()
    browser = find_browser(args.browser)
    server = http.server.ThreadingHTTPServer(
        ("127.0.0.1", 0), functools.partial(Quiet, directory=ROOT))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    port = server.server_address[1]
    out_dir = os.path.join(ROOT, "docs", "cars")
    os.makedirs(out_dir, exist_ok=True)
    with tempfile.TemporaryDirectory() as profile:
        for look in args.look or looks():
            path = os.path.join(out_dir, look + ".png")
            subprocess.run(
                [browser, "--headless=new", "--disable-gpu", "--hide-scrollbars",
                 "--user-data-dir=" + profile, "--virtual-time-budget=3000",
                 "--window-size=%d,%d" % SIZE, "--screenshot=" + path,
                 "http://127.0.0.1:%d/tools/car-pictures.html?look=%s" % (port, look)],
                stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True, timeout=60)
            print(look)
    server.shutdown()
    return 0


if __name__ == "__main__":
    sys.exit(main())
