"""Opens the phone app on this PC for testing: python phone/serve.py, then http://localhost:8080"""
import http.server
from functools import partial
from pathlib import Path


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript", ".mjs": "text/javascript",
                      ".wasm": "application/wasm", ".webmanifest": "application/manifest+json"}

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


if __name__ == "__main__":
    print("Open http://localhost:8080 in Chrome. Press Ctrl+C to stop.", flush=True)
    http.server.ThreadingHTTPServer(("127.0.0.1", 8080), partial(Handler, directory=Path(__file__).parent)).serve_forever()
