"""Accounts, PIN checks, lockouts and sessions. Standard library only.

users.json is written only by manage_users.py; sessions.json and attempts.json by the server.
"""
import hashlib, hmac, json, os, re, secrets, threading, time
from pathlib import Path

DATA_DIR = Path(os.environ.get("DATA_DIR") or Path(__file__).resolve().parent / "data")
SESSION_SECONDS = 90 * 86400
LOCKS = {5: 15 * 60, 10: 60 * 60, 15: 24 * 3600}  # wrong tries -> seconds locked
HARD_LOCK = 20                                    # then locked until manage_users.py unlock
GLOBAL_LIMIT, GLOBAL_WINDOW = 30, 15 * 60         # wrong tries across all names
NAME = re.compile(r"[a-z0-9_-]{1,20}")
LOCK = threading.Lock()

def read(name, default):
    try:
        return json.loads((DATA_DIR / name).read_text(encoding="utf-8"))
    except FileNotFoundError:
        return default

def write(path, value):
    """Atomic write, readable only by the owner."""
    path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    tmp = path.with_name(path.name + ".tmp")
    with open(os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w", encoding="utf-8") as f:
        json.dump(value, f)
    tmp.replace(path)

def hash_pin(pin, salt):
    return hashlib.scrypt(pin.encode(), salt=bytes.fromhex(salt), n=2**14, r=8, p=1).hex()

def weak_pin(pin):
    steps = {(int(b) - int(a)) % 10 for a, b in zip(pin, pin[1:])}
    return len(set(pin)) == 1 or steps in ({1}, {9}) or pin in ("1212", "6969", "2580", "1004")

def login(name, pin):
    """Returns (status, token). 200 ok, 401 wrong, 429 locked."""
    with LOCK:  # one attempt at a time, so parallel guesses cannot skip the counters
        now = time.time()
        attempts = read("attempts.json", {})
        recent = [t for t in attempts.get("*", []) if t > now - GLOBAL_WINDOW]
        entry = attempts.get(name, {"fails": 0, "until": 0, "last": 0})
        if len(recent) >= GLOBAL_LIMIT or entry["fails"] >= HARD_LOCK or entry["until"] > now:
            return 429, None
        user = read("users.json", {}).get(name)
        salt = user["salt"] if user else "00" * 16  # same work for unknown names
        ok = hmac.compare_digest(hash_pin(pin, salt), user["hash"] if user else "")
        if not ok:
            entry = {"fails": entry["fails"] + 1, "until": 0, "last": now}
            entry["until"] = now + LOCKS.get(entry["fails"], 0)
            attempts[name] = entry
            attempts["*"] = recent + [now]
            attempts = {k: v for k, v in attempts.items()
                        if k == "*" or v["fails"] >= HARD_LOCK or v["last"] > now - 7 * 86400}
            write(DATA_DIR / "attempts.json", attempts)
            return 401, None
        if attempts.pop(name, None):
            write(DATA_DIR / "attempts.json", attempts)
        token = secrets.token_urlsafe(32)
        sessions = {k: v for k, v in read("sessions.json", {}).items() if v["expires"] > now}
        sessions[digest(token)] = {"user": name, "salt": salt, "expires": now + SESSION_SECONDS}
        write(DATA_DIR / "sessions.json", sessions)
        return 200, token

def digest(token):
    return hashlib.sha256(token.encode()).hexdigest()

def session_user(token):
    """(name, record) for a valid session, else None. A new PIN or removed user ends sessions."""
    if not token:
        return None
    s = read("sessions.json", {}).get(digest(token))
    if not s or s["expires"] < time.time():
        return None
    user = read("users.json", {}).get(s["user"])
    return (s["user"], user) if user and user["salt"] == s["salt"] else None

def logout(token):
    with LOCK:
        sessions = read("sessions.json", {})
        if sessions.pop(digest(token or ""), None):
            write(DATA_DIR / "sessions.json", sessions)
