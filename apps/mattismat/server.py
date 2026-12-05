#!/usr/bin/env python3
"""MattisMat server: serves the app and keeps one shared copy of your data. Standard library only."""
import json, os, shutil, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "data" / "data.json"
HOST = os.environ.get("HOST", "127.0.0.1")
PORT = int(os.environ.get("PORT", "8080"))
LOCK = threading.Lock()

def load():
    if DATA.exists():
        return json.loads(DATA.read_text(encoding="utf-8"))
    return {"rev": 0, "data": None}

def store(doc):
    DATA.parent.mkdir(exist_ok=True)
    if DATA.exists():  # one backup per day: the state before that day's first change
        backup = DATA.parent / f"backup-{time.strftime('%Y-%m-%d')}.json"
        if not backup.exists():
            shutil.copy(DATA, backup)
    tmp = DATA.with_suffix(".tmp")
    tmp.write_text(json.dumps(doc), encoding="utf-8")
    tmp.replace(DATA)

class Handler(BaseHTTPRequestHandler):
    def reply(self, code, body, kind="application/json"):
        self.send_response(code)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        path = self.path.split("?")[0]
        if path in ("/", "/index.html"):
            self.reply(200, (ROOT / "index.html").read_bytes(), "text/html; charset=utf-8")
        elif path == "/api/data":
            with LOCK:
                self.reply(200, json.dumps(load()).encode())
        else:
            self.reply(404, b"{}")

    def do_PUT(self):
        size = int(self.headers.get("Content-Length") or 0)
        if self.path != "/api/data" or self.headers.get("Content-Type") != "application/json" or not 0 < size <= 10_000_000:
            return self.reply(400, b"{}")
        try:
            new = json.loads(self.rfile.read(size))
            assert all(isinstance(new["data"][k], list) for k in ("foods", "meals", "log"))
        except Exception:
            return self.reply(400, b"{}")
        with LOCK:
            current = load()
            if new.get("rev") != current["rev"]:  # another device saved first
                return self.reply(409, b"{}")
            store({"rev": current["rev"] + 1, "data": new["data"]})
        self.reply(200, json.dumps({"rev": current["rev"] + 1}).encode())

    def log_message(self, *args):
        pass

if __name__ == "__main__":
    print(f"MattisMat on http://{HOST}:{PORT}")
    ThreadingHTTPServer((HOST, PORT), Handler).serve_forever()
