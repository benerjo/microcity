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
"""Run the in-browser test suite headless and exit non-zero on failure.

Serves the repository, opens /tests/?report=1 in a headless Chromium-based
browser, and waits for the page to POST its results to /__report.

Usage: python tools/run_tests.py [--browser PATH] [--timeout SECONDS]
The browser defaults to $CHROME, then google-chrome / chromium / msedge.
"""
import argparse
import functools
import http.server
import json
import os
import shutil
import subprocess
import sys
import tempfile
import threading

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CANDIDATES = [
    "google-chrome", "google-chrome-stable", "chromium", "chromium-browser",
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
]


class Handler(http.server.SimpleHTTPRequestHandler):
    report = None
    done = threading.Event()

    def do_POST(self):
        if self.path != "/__report":
            self.send_error(404)
            return
        length = int(self.headers.get("Content-Length", 0))
        Handler.report = json.loads(self.rfile.read(length) or b"{}")
        self.send_response(204)
        self.end_headers()
        Handler.done.set()

    def log_message(self, *args):
        pass


def find_browser(explicit):
    for c in [explicit, os.environ.get("CHROME")] + CANDIDATES:
        if c and (shutil.which(c) or os.path.isfile(c)):
            return shutil.which(c) or c
    sys.exit("No Chromium-based browser found; pass --browser or set $CHROME")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--browser")
    ap.add_argument("--timeout", type=float, default=90)
    args = ap.parse_args()

    server = http.server.ThreadingHTTPServer(
        ("127.0.0.1", 0), functools.partial(Handler, directory=ROOT))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{server.server_address[1]}/tests/?report=1"

    profile = tempfile.mkdtemp(prefix="microcity-tests-")
    browser = subprocess.Popen(
        [find_browser(args.browser), "--headless=new", "--no-sandbox", "--disable-gpu",
         "--no-first-run", f"--user-data-dir={profile}", url],
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        finished = Handler.done.wait(args.timeout)
    finally:
        browser.kill()
        browser.wait()
        server.shutdown()
        shutil.rmtree(profile, ignore_errors=True)

    if not finished:
        print(f"Timed out after {args.timeout}s waiting for test results")
        return 1
    report = Handler.report
    for r in report["results"]:
        print(("PASS " if r["ok"] else "FAIL ") + r["name"])
        if not r["ok"]:
            print("     " + r["error"].replace("\n", "\n     "))
    print(f"\n{report['passed']} passed, {report['failed']} failed")
    return 1 if report["failed"] else 0


if __name__ == "__main__":
    sys.exit(main())
