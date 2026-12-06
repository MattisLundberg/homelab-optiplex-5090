#!/usr/bin/env python3
"""MattisMat server: serves the app, handles logins and keeps each user's data. Standard library only."""
import json, os, shutil, threading, time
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
HEADERS = {
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Content-Security-Policy": "default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; "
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
    return (all(isinstance(data.get(k), (int, float)) for k in ("goal", "pgoal"))
            and all(isinstance(data.get(k), list) and all(isinstance(x, dict) for x in data[k])
                    for k in ("foods", "meals", "log")))

class Handler(BaseHTTPRequestHandler):
    timeout = 20  # drop connections that stall
    server_version = "MattisMat"
    sys_version = ""

    def reply(self, code, body=None, kind="application/json", cookie=None):
        if not isinstance(body, bytes):
            body = json.dumps(body or {}).encode()
        self.send_response(code)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        for name, value in HEADERS.items():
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
            value = json.loads(self.rfile.read(size))
            return value if isinstance(value, dict) else None
        except (ValueError, RecursionError):
            return None

    def do_GET(self):
        path = self.path.split("?")[0]
        if path in ("/", "/index.html"):
            return self.reply(200, (ROOT / "index.html").read_bytes(), "text/html; charset=utf-8")
        if path != "/api/data":
            return self.reply(404)
        session = auth.session_user(self.token())
        if not session:
            return self.reply(401)
        with LOCK:
            self.reply(200, {**load(session[0]), "user": session[0]})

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
