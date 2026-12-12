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
"""Assemble the static site to deploy, with every game file under a versioned folder.

    python tools/build_site.py OUT_DIR VERSION

Layout produced:
    OUT_DIR/index.html            loader (unversioned, tiny, safe to cache)
    OUT_DIR/version.json          {"version": VERSION}; the loader reads it with no-store
    OUT_DIR/v/VERSION/styles.css
    OUT_DIR/v/VERSION/src/...     game modules (relative imports stay inside the folder)
    OUT_DIR/v/VERSION/assets/...
    OUT_DIR/v/VERSION/tests/...   test page + fixtures for this version
    OUT_DIR/tests/index.html      redirect to the current version's test page

Each release gets new URLs for all game files, so browsers never mix cached modules of
an old release with new ones. Python stdlib only (no build tooling).
"""
import json
import os
import re
import shutil
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VERSIONED = ["styles.css", "src", "assets", "tests"]

TESTS_REDIRECT = """<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><title>MicroCity tests</title></head>
<body>
<p>Redirecting to the tests of the current version…</p>
<script>
  fetch('../version.json', { cache: 'no-store' })
    .then((r) => r.json())
    .then(({ version }) => location.replace(`../v/${version}/tests/${location.search}`));
</script>
</body>
</html>
"""


def main():
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    out, version = sys.argv[1], sys.argv[2]
    if not re.fullmatch(r"[\w.-]+", version):
        sys.exit(f"Invalid version {version!r}: use letters, digits, '.', '_', '-'")

    if os.path.exists(out):
        shutil.rmtree(out)
    target = os.path.join(out, "v", version)
    os.makedirs(target)

    for name in VERSIONED:
        src = os.path.join(ROOT, name)
        dst = os.path.join(target, name)
        if os.path.isdir(src):
            # Dotfiles (.gitkeep) are not published.
            shutil.copytree(src, dst, ignore=shutil.ignore_patterns(".*"))
        else:
            shutil.copy2(src, dst)

    shutil.copy2(os.path.join(ROOT, "index.html"), os.path.join(out, "index.html"))
    with open(os.path.join(out, "version.json"), "w", encoding="utf-8") as f:
        json.dump({"version": version}, f)
        f.write("\n")
    os.makedirs(os.path.join(out, "tests"))
    with open(os.path.join(out, "tests", "index.html"), "w", encoding="utf-8") as f:
        f.write(TESTS_REDIRECT)

    count = sum(len(files) for _, _, files in os.walk(out))
    print(f"Built {out}: version {version}, {count} files")


if __name__ == "__main__":
    main()
