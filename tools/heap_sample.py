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
"""Which functions allocate memory in the running game (dev tool).

Starts a headless Chromium with the DevTools protocol, opens the game (by default the
offline fixture), waits for it to settle, then samples every allocation for a few
seconds (collected objects included) and prints the functions that allocate the most,
in KB per second. The game must be served (python tools/serve.py 8000).

Usage: python tools/heap_sample.py [url] [seconds] [top]
Note: in Chromium most of the churn left is numbers boxed by V8 (canvas calls,
polymorphic field loads), cheap young garbage that Firefox does not make at all.
"""
import base64
import json
import os
import shutil
import socket
import struct
import subprocess
import sys
import tempfile
import time
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from run_tests import find_browser  # noqa: E402

PORT = 9333


class WS:
    def __init__(self, url):
        host, rest = url[len("ws://"):].split("/", 1)
        h, p = host.split(":")
        self.s = socket.create_connection((h, int(p)))
        key = base64.b64encode(os.urandom(16)).decode()
        self.s.sendall((f"GET /{rest} HTTP/1.1\r\nHost: {host}\r\nUpgrade: websocket\r\n"
                        f"Connection: Upgrade\r\nSec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n").encode())
        buf = b""
        while b"\r\n\r\n" not in buf:
            buf += self.s.recv(4096)
        self.buf = buf.split(b"\r\n\r\n", 1)[1]
        self.id = 0

    def _recv(self, n):
        while len(self.buf) < n:
            chunk = self.s.recv(1 << 20)
            if not chunk:
                raise EOFError
            self.buf += chunk
        out, self.buf = self.buf[:n], self.buf[n:]
        return out

    def send(self, method, params=None):
        self.id += 1
        data = json.dumps({"id": self.id, "method": method, "params": params or {}}).encode()
        mask = os.urandom(4)
        n = len(data)
        head = bytes([0x81])
        if n < 126:
            head += bytes([0x80 | n])
        elif n < 65536:
            head += bytes([0x80 | 126]) + struct.pack(">H", n)
        else:
            head += bytes([0x80 | 127]) + struct.pack(">Q", n)
        self.s.sendall(head + mask + bytes(b ^ mask[i % 4] for i, b in enumerate(data)))
        want = self.id
        while True:
            msg = self.read()
            if msg.get("id") == want:
                return msg

    def read(self):
        payload = b""
        while True:
            b0, b1 = self._recv(2)
            n = b1 & 0x7F
            if n == 126:
                n = struct.unpack(">H", self._recv(2))[0]
            elif n == 127:
                n = struct.unpack(">Q", self._recv(8))[0]
            payload += self._recv(n)
            if b0 & 0x80:
                break
        return json.loads(payload)


def main():
    url = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8000/?fixture=paris-small&debug=1"
    secs = float(sys.argv[2]) if len(sys.argv) > 2 else 6
    top = int(sys.argv[3]) if len(sys.argv) > 3 else 30
    profile = tempfile.mkdtemp(prefix="heap-")
    br = subprocess.Popen([find_browser(None), "--headless=new", "--no-sandbox", "--disable-gpu", "--no-first-run",
                           f"--remote-debugging-port={PORT}", "--window-size=1280,800",
                           f"--user-data-dir={profile}", url],
                          stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(50):
            try:
                tabs = json.load(urllib.request.urlopen(f"http://127.0.0.1:{PORT}/json"))
                page = next(t for t in tabs if t["type"] == "page")
                break
            except Exception:
                time.sleep(0.3)
        ws = WS(page["webSocketDebuggerUrl"])
        time.sleep(12)  # load, chunks, warm-up
        ws.send("HeapProfiler.enable")
        ws.send("HeapProfiler.startSampling", {"samplingInterval": 256, "includeObjectsCollectedByMajorGC": True, "includeObjectsCollectedByMinorGC": True})
        time.sleep(secs)
        prof = ws.send("HeapProfiler.stopSampling")["result"]["profile"]
        fps = ws.send("Runtime.evaluate", {"expression": "window.__game ? window.__game.loop.stats.fps : -1", "returnByValue": True})
    finally:
        br.kill()
        br.wait()
        shutil.rmtree(profile, ignore_errors=True)
    agg = {}
    total = 0

    def walk(node):
        nonlocal total
        cf = node["callFrame"]
        key = f'{cf["functionName"] or "(anon)"}  {cf["url"].rsplit("/", 2)[-2:] and "/".join(cf["url"].rsplit("/", 2)[-2:])}:{cf["lineNumber"] + 1}'
        agg[key] = agg.get(key, 0) + node["selfSize"]
        total += node["selfSize"]
        for c in node.get("children", []):
            walk(c)

    walk(prof["head"])
    print(f"fps {fps.get('result', {}).get('result', {}).get('value')}  total {total / secs / 1e6:.2f} MB/s (sampled)")
    for k, v in sorted(agg.items(), key=lambda kv: -kv[1])[:top]:
        print(f"{v / secs / 1024:9.1f} KB/s  {k}")


if __name__ == "__main__":
    main()
