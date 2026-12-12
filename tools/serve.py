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
"""Static dev server that disables browser caching.

`python -m http.server` lets the browser cache ES modules heuristically, so after an
edit the page can mix new and old modules (e.g. "x is not a function"). This server
sends `Cache-Control: no-store` on every response.

Usage: python tools/serve.py [port] [dir]
  port defaults to 8000, dir to the repository root (e.g. `_site` to try a built site).
"""
import functools
import http.server
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    directory = os.path.join(ROOT, sys.argv[2]) if len(sys.argv) > 2 else ROOT
    handler = functools.partial(NoCacheHandler, directory=directory)
    with http.server.ThreadingHTTPServer(("127.0.0.1", port), handler) as server:
        print(f"Serving {directory} on http://localhost:{port}/ (no-store)")
        server.serve_forever()


if __name__ == "__main__":
    main()
