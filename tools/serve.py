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
