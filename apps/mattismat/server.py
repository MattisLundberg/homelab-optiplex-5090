#!/usr/bin/env python3
"""MattisMat server: serves the app, handles logins and keeps each user's data. Standard library only."""
import gzip, json, os, secrets, shutil, threading, time, zlib
from urllib.parse import parse_qs, urlsplit
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import auth

ROOT = Path(__file__).resolve().parent
HOST = os.environ.get("HOST", "127.0.0.1")
PORT = int(os.environ.get("PORT", "8080"))
LOCK = threading.Lock()
COOKIE = "mm_session"
MAX_DATA = 5_000_000
STATIC = {
    "/index.html": "text/html; charset=utf-8",
    "/style.css": "text/css; charset=utf-8",
    "/app.js": "text/javascript; charset=utf-8",
    "/sw.js": "text/javascript; charset=utf-8",
    "/manifest.webmanifest": "application/manifest+json",
    "/icon.svg": "image/svg+xml",
    "/icon-192.png": "image/png",
    "/icon-512.png": "image/png",
    "/apple-touch-icon.png": "image/png",
}
SPLASH = ("1320x2868", "1290x2796", "1284x2778", "1260x2736", "1206x2622", "1179x2556", "1170x2532", "1125x2436", "1242x2688", "828x1792", "750x1334")  # iPhone start-up images, see docs/architecture.md
STATIC.update({f"/splash/{n}.png": "image/png" for n in SPLASH})
HEADERS = {
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
                               "img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
}

def data_file(user):
    return auth.DATA_DIR / "users" / user / "data.json"

def load(user):
    path = data_file(user)
    if path.exists():
        return json.loads(path.read_text(encoding="utf-8"))
    return {"rev": 0, "data": None}

def store(user, doc):
    path = data_file(user)
    if path.exists():  # one backup per day: the state before that day's first change
        backup = path.parent / f"backup-{time.strftime('%Y-%m-%d')}.json"
        if not backup.exists():
            shutil.copy(path, backup)
    auth.write(path, doc)

def valid(data):
    return all(isinstance(data.get(k), list) and all(isinstance(x, dict) for x in data[k])
               for k in ("foods", "meals", "log", "goals", "weights", "water"))

SHARED_PER_USER, SHARED_TOTAL = 100, 2000  # limits for the Shared meals list, see docs/security.md

def shared_meal(new, user):
    """A clean shared-meal entry from what the app sent, or None when something is off."""
    name = new.get("name")
    if not isinstance(name, str) or not 1 <= len(name.strip()) <= 60:
        return None
    entry = {"id": secrets.token_hex(6), "name": name.strip(), "by": user, "at": time.strftime("%Y-%m-%d")}
    for key, top in (("kcal", 5000), ("p", 500), ("c", 1000), ("f", 500)):
        value = new.get(key)
        if isinstance(value, bool) or not isinstance(value, (int, float)) or not 0 <= value <= top or value != value:
            return None
        entry[key] = round(value, 1)
    return entry

def shared_list():
    return auth.read("shared.json", {"rev": 0, "meals": []})

class Handler(BaseHTTPRequestHandler):
    timeout = 20  # drop connections that stall
    server_version = "MattisMat"
    sys_version = ""

    def reply(self, code, body=None, kind="application/json", cookie=None):
        if not isinstance(body, bytes):
            body = json.dumps(body or {}).encode()
        packed = len(body) > 1024 and kind != "image/png" and "gzip" in self.headers.get("Accept-Encoding", "")  # PNGs are compressed already
        if packed:
            body = gzip.compress(body, 5)
        self.send_response(code)
        if packed:
            self.send_header("Content-Encoding", "gzip")
        self.send_header("Vary", "Accept-Encoding")
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        for name, value in HEADERS.items():
            if name == "Cache-Control" and kind == "image/png":
                value = "public, max-age=86400"  # icons and start images never change under the same name
            self.send_header(name, value)
        if cookie is not None:
            age = auth.SESSION_SECONDS if cookie else 0
            self.send_header("Set-Cookie", f"{COOKIE}={cookie}; Path=/; Max-Age={age}; HttpOnly; Secure; SameSite=Strict")
        self.end_headers()
        self.wfile.write(body)

    def token(self):
        try:
            return SimpleCookie(self.headers.get("Cookie", ""))[COOKIE].value
        except Exception:
            return None

    def body(self, limit):
        """The JSON object sent, or None. Requiring the JSON type blocks cross-site form posts."""
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if self.headers.get("Content-Type") != "application/json" or not 0 < size <= limit:
                return None
            raw = self.rfile.read(size)
            encoding = self.headers.get("Content-Encoding", "identity")
            if encoding == "gzip":  # never inflate past the limit, so a tiny file cannot expand into gigabytes
                inflater = zlib.decompressobj(31)
                raw = inflater.decompress(raw, limit + 1)
                if len(raw) > limit or inflater.unconsumed_tail:
                    return None
            elif encoding != "identity":
                return None
            value = json.loads(raw)
            return value if isinstance(value, dict) else None
        except (ValueError, RecursionError, zlib.error):
            return None

    def do_GET(self):
        url = urlsplit(self.path)
        path = url.path
        if path == "/":
            path = "/index.html"
        if path in STATIC:  # the app itself: a fixed list of files, nothing else is ever served from disk
            return self.reply(200, (ROOT / path[1:]).read_bytes(), STATIC[path])
        if path not in ("/api/data", "/api/shared"):
            return self.reply(404)
        session = auth.session_user(self.token())
        if not session:
            return self.reply(401)
        if path == "/api/shared":
            meals = shared_list()["meals"]
            return self.reply(200, {"meals": [{**m, "mine": m["by"] == session[0]} for m in meals]})
        with LOCK:
            doc = load(session[0])
        if parse_qs(url.query).get("rev") == [str(doc["rev"])]:  # nothing new: a tiny answer instead of all the data
            return self.reply(200, {"rev": doc["rev"], "user": session[0], "unchanged": True})
        self.reply(200, {**doc, "user": session[0]})

    def do_POST(self):
        new = self.body(1000)
        if new is None:
            return self.reply(400)
        if self.path == "/api/logout":
            session = auth.session_user(self.token())
            auth.logout(self.token())
            if session:
                print(f"Logout '{session[0]}'", flush=True)
            return self.reply(200, cookie="")
        if self.path == "/api/pin":
            return self.change_pin(new)
        if self.path in ("/api/shared", "/api/shared/delete"):
            return self.shared(new)
        if self.path != "/api/login":
            return self.reply(404)
        name, pin = str(new.get("name", "")).strip().lower(), str(new.get("pin", ""))
        if not (auth.NAME.fullmatch(name) and pin.isascii() and pin.isdigit() and 4 <= len(pin) <= 8):
            return self.reply(401)
        status, token = auth.login(name, pin)
        if status != 200:
            print(f"Failed login ({status}) for '{name}'", flush=True)
            return self.reply(status)
        print(f"Login ok '{name}'", flush=True)
        owner = auth.read("users.json", {})[name]["owner"]
        self.reply(200, {"user": name, "owner": owner}, cookie=token)

    def shared(self, new):
        session = auth.session_user(self.token())
        if not session:
            return self.reply(401)
        user = session[0]
        with auth.guard():
            doc = shared_list()
            meals = doc["meals"]
            if self.path == "/api/shared/delete":
                mine = [m for m in meals if m["id"] == new.get("id") and m["by"] == user]
                if not mine:  # not there, or somebody else's
                    return self.reply(404)
                doc["meals"] = [m for m in meals if m is not mine[0]]
            else:
                entry = shared_meal(new, user)
                if not entry:
                    return self.reply(400)
                if any(m["name"].lower() == entry["name"].lower() for m in meals):
                    return self.reply(409)
                if sum(m["by"] == user for m in meals) >= SHARED_PER_USER or len(meals) >= SHARED_TOTAL:
                    return self.reply(429)
                doc["meals"] = [entry] + meals
            doc["rev"] += 1
            auth.write(auth.DATA_DIR / "shared.json", doc)
        self.reply(200, {"id": entry["id"]} if self.path == "/api/shared" else {})

    def change_pin(self, new):
        session = auth.session_user(self.token())
        if not session:
            return self.reply(401)
        current, pin = str(new.get("current", "")), str(new.get("pin", ""))
        problem = auth.pin_problem(pin)
        if problem:
            return self.reply(400, {"error": problem})
        if not (current.isascii() and current.isdigit() and 4 <= len(current) <= 8):
            return self.reply(403)
        status, token = auth.change_pin(session[0], current, pin)
        if status != 200:
            print(f"Failed PIN change ({status}) for '{session[0]}'", flush=True)
            return self.reply(403 if status == 401 else status)
        print(f"PIN changed '{session[0]}'", flush=True)
        self.reply(200, cookie=token)

    def do_PUT(self):
        if self.path != "/api/data":
            return self.reply(404)
        session = auth.session_user(self.token())
        if not session:
            return self.reply(401)
        user = session[0]
        new = self.body(MAX_DATA)
        if new is None or not isinstance(new.get("data"), dict) or not valid(new["data"]):
            return self.reply(400)
        if new.get("user") != user:  # another account was logged in on this browser meanwhile
            return self.reply(403)
        with LOCK:
            current = load(user)
            if new.get("rev") != current["rev"]:  # another device saved first
                return self.reply(409)
            store(user, {"rev": current["rev"] + 1, "data": new["data"]})
        self.reply(200, {"rev": current["rev"] + 1})

    def log_message(self, *args):
        pass

if __name__ == "__main__":
    print(f"MattisMat on http://{HOST}:{PORT}", flush=True)
    if not auth.read("users.json", {}):
        print("No accounts yet. Create one with manage_users.py.", flush=True)
    ThreadingHTTPServer((HOST, PORT), Handler).serve_forever()
