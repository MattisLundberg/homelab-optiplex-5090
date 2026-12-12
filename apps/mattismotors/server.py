"""Tiny web server for the car collection. Standard library only."""
import csv
import json
import mimetypes
import os
import re
import threading
import time
import unicodedata
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import fetcher

ROOT = os.path.dirname(os.path.abspath(__file__))
STATIC = ("index.html", "style.css", "app.js")
DATA = os.path.join(ROOT, "catalog", "cars.csv")
PHOTOS = os.path.join(ROOT, "photos")
AUTO = os.path.join(PHOTOS, "auto")
PORT = int(os.environ.get("PORT", "8080"))
TITLE = os.environ.get("SITE_TITLE", "Cars worth a second look")
FETCH = os.environ.get("FETCH_PHOTOS", "1") == "1"
IMAGES = (".jpg", ".jpeg", ".png", ".webp", ".gif", ".avif")

status = {"running": False, "done": 0, "total": 0}


def slugify(text):
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


def load_cars():
    cars = []
    with open(DATA, encoding="utf-8-sig", newline="") as handle:
        for row in csv.DictReader(handle, delimiter=";"):
            car = {key: (value or "").strip() for key, value in row.items() if key}
            if not car.get("make") or not car.get("model"):
                continue
            car["slug"] = slugify(car["make"] + " " + car["model"])
            car["search"] = car.get("search") or f"{car['make']} {car['model']}"
            cars.append(car)
    return cars


def own_photos():
    """Your files: photos/<car>.jpg, plus <car>_2.jpg, <car>_3.jpg ..."""
    found = {}
    for name in os.listdir(PHOTOS):
        stem, extension = os.path.splitext(name)
        if extension.lower() not in IMAGES:
            continue
        match = re.fullmatch(r"(.+?)(?:_(\d+))?", stem.lower())
        url = "/photos/" + urllib.parse.quote(name)
        found.setdefault(match[1], []).append(
            (int(match[2] or 1), {"url": url, "thumb": url}))
    return {slug: [p for _, p in sorted(items, key=lambda i: i[0])]
            for slug, items in found.items()}


def auto_photos(slug):
    folder = os.path.join(AUTO, slug)
    try:
        with open(os.path.join(folder, "meta.json"), encoding="utf-8") as handle:
            meta = json.load(handle)
    except (OSError, ValueError):
        return []
    photos = []
    for item in meta:
        if not os.path.isfile(os.path.join(folder, item["file"])):
            continue  # you deleted it, so leave it out
        base = f"/photos/auto/{slug}/"
        thumb = item.get("thumb", item["file"])
        if not os.path.isfile(os.path.join(folder, thumb)):
            thumb = item["file"]
        photos.append({**item, "url": base + item["file"], "thumb": base + thumb})
    return photos


def payload():
    own = own_photos()
    cars = load_cars()
    for car in cars:
        car["photos"] = own.get(car["slug"]) or auto_photos(car["slug"])
        car.pop("search", None)
    return {"title": TITLE, "fetch": status, "cars": cars}


def fetch_loop():
    """Fill in missing photos in the background, then look again every hour."""
    while True:
        failed = 0
        try:
            own = own_photos()
            todo = [car for car in load_cars()
                    if car["slug"] not in own
                    and not os.path.isfile(os.path.join(AUTO, car["slug"], "meta.json"))]
            status.update(running=bool(todo), done=0, total=len(todo))
            streak = 0
            for car in todo:
                try:
                    count = fetcher.fetch_car(car, AUTO)
                    print(f"photos: {car['slug']}: {count}", flush=True)
                    streak = 0
                except Exception as error:  # one bad car must not stop the rest
                    print(f"photos: {car['slug']}: failed: {error}", flush=True)
                    failed += 1
                    streak += 1
                status["done"] += 1
                if streak >= 5:
                    print("photos: too many failures in a row, pausing", flush=True)
                    break
        except Exception as error:
            print(f"photos: {error}", flush=True)
            failed += 1
        status["running"] = False
        time.sleep(600 if failed else 3600)


class Handler(BaseHTTPRequestHandler):
    server_version = "CarCollection"

    def do_GET(self):
        path = urllib.parse.unquote(urllib.parse.urlsplit(self.path).path)
        if path == "/api/cars":
            try:
                body = json.dumps(payload(), ensure_ascii=False).encode()
            except Exception as error:
                print(f"cars.csv: {error}", flush=True)
                return self.send_error(500, "Could not read cars.csv")
            return self.reply(body, "application/json; charset=utf-8", "no-store")
        if path == "/":
            path = "/index.html"
        if path.startswith("/photos/"):
            return self.send_file(PHOTOS, path[len("/photos/"):], IMAGES)
        if path[1:] not in STATIC:
            return self.send_error(404)
        return self.send_file(ROOT, path[1:], (".html", ".css", ".js"))

    def send_file(self, base, relative, allowed):
        base = os.path.realpath(base)
        try:
            target = os.path.realpath(os.path.join(base, relative))
            if (not target.startswith(base + os.sep)
                    or not target.lower().endswith(allowed)):
                return self.send_error(404)
            with open(target, "rb") as handle:
                body = handle.read()
        except (OSError, ValueError):
            return self.send_error(404)
        kind = mimetypes.guess_type(target)[0] or "application/octet-stream"
        self.reply(body, kind, "no-cache")

    def reply(self, body, kind, cache):
        self.send_response(200)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", cache)
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    try:
        os.makedirs(AUTO, exist_ok=True)
        writable = os.access(AUTO, os.W_OK)
    except OSError:
        writable = False
    if not writable:
        print("photos folder is not writable: check the uid and gid in .env", flush=True)
    elif FETCH:
        threading.Thread(target=fetch_loop, daemon=True).start()
    print(f"Listening on port {PORT}", flush=True)
    ThreadingHTTPServer(("", PORT), Handler).serve_forever()
