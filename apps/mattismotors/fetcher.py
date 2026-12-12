"""Fetch freely licensed car photos from Wikimedia Commons."""
import html
import json
import os
import re
import shutil
import time
import urllib.error
import urllib.parse
import urllib.request

API = os.environ.get("COMMONS_API", "https://commons.wikimedia.org/w/api.php")
PER_CAR = int(os.environ.get("PHOTOS_PER_CAR", "4"))
DELAY = float(os.environ.get("FETCH_DELAY", "1.0"))
CONTACT = os.environ.get("CONTACT", "").strip()
USER_AGENT = "CarCollectionSite/1.0 (personal hobby site%s)" % (
    "; contact: " + CONTACT if CONTACT else "")

# Words in a file name that usually mean "not a nice photo of the whole car".
REJECT = re.compile(
    r"\b(interior|engine|motor|badge|logo|emblem|dashboard|cockpit|detail|wheel|"
    r"rim|seats?|steering|headlights?|tail ?lights?|trunk|boot|brochure|advert\w*|"
    r"toy|lego|diecast|die-cast|miniature|model car|scale model|drawing|diagram|"
    r"wreck\w*|crash\w*)\b", re.I)


def http_get(url):
    """GET with polite retries when Wikimedia asks us to slow down."""
    for attempt in range(4):
        time.sleep(DELAY)
        try:
            request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(request, timeout=30) as response:
                return response.read()
        except urllib.error.HTTPError as error:
            if error.code not in (429, 503) or attempt == 3:
                raise
            wait = error.headers.get("Retry-After", "")
            time.sleep(min(int(wait) if wait.isdigit() else 30 * (attempt + 1), 300))


def clean(value):
    """Commons metadata contains HTML; keep just the text."""
    text = html.unescape(re.sub(r"<[^>]+>", " ", value or ""))
    return " ".join(text.split())[:120]


def search(query):
    params = {
        "action": "query", "format": "json", "generator": "search",
        "gsrsearch": query + " filetype:bitmap", "gsrnamespace": "6",
        "gsrlimit": "40", "prop": "imageinfo",
        "iiprop": "url|mime|size|extmetadata", "iiurlwidth": "1280",
    }
    data = json.loads(http_get(API + "?" + urllib.parse.urlencode(params)))
    if "error" in data:
        raise RuntimeError(data["error"].get("info", "Commons API error"))
    pages = data.get("query", {}).get("pages", {}).values()
    return sorted(pages, key=lambda page: page.get("index", 999))


def pick(pages, query, limit):
    words = [w for w in re.findall(r"\w+", query.lower()) if len(w) > 1]
    scored = []
    for rank, page in enumerate(pages):
        info = (page.get("imageinfo") or [None])[0]
        title = page.get("title", "")[5:].rsplit(".", 1)[0].replace("_", " ")
        if not info or info.get("mime") not in ("image/jpeg", "image/png"):
            continue
        width, height = info.get("width", 0), info.get("height", 1)
        if width < 800 or not 1.15 <= width / max(height, 1) <= 2.4:
            continue
        if REJECT.search(title):
            continue
        in_title = set(re.findall(r"\w+", title.lower()))
        score = sum(2 for word in words if word in in_title)
        score += 1 if "front" in in_title else 0
        scored.append((-score, rank, title, info))
    chosen, seen = [], set()
    for _, _, title, info in sorted(scored, key=lambda item: item[:2]):
        series = re.sub(r"[\d\W_]+", "", title.lower())  # skip near-identical shots
        if series and series in seen:
            continue
        seen.add(series)
        chosen.append(info)
        if len(chosen) == limit:
            break
    return chosen


def fetch_car(car, auto_dir):
    """Download photos for one car. meta.json marks the car as done."""
    pages = search(car["search"])
    infos = pick(pages, car["search"], PER_CAR)
    if not infos:
        fallback = car["make"] + " " + re.sub(r"\(.*?\)", "", car["model"]).strip()
        if fallback != car["search"]:
            infos = pick(search(fallback), fallback, PER_CAR)

    final = os.path.join(auto_dir, car["slug"])
    temp = final + ".partial"
    shutil.rmtree(temp, ignore_errors=True)
    os.makedirs(temp)
    photos = []
    for number, info in enumerate(infos, 1):
        url = info.get("thumburl") or info["url"]
        extension = ".png" if info["mime"] == "image/png" else ".jpg"
        name = f"{number}{extension}"
        with open(os.path.join(temp, name), "wb") as handle:
            handle.write(http_get(url))
        thumb = name
        if number == 1 and "/1280px-" in url:
            thumb = "thumb" + extension
            with open(os.path.join(temp, thumb), "wb") as handle:
                handle.write(http_get(url.replace("/1280px-", "/500px-")))
        meta = info.get("extmetadata", {})
        photos.append({
            "file": name,
            "thumb": thumb,
            "author": clean(meta.get("Artist", {}).get("value")) or "Unknown",
            "license": clean(meta.get("LicenseShortName", {}).get("value")),
            "license_url": meta.get("LicenseUrl", {}).get("value", ""),
            "source": info.get("descriptionurl", ""),
        })
    with open(os.path.join(temp, "meta.json"), "w", encoding="utf-8") as handle:
        json.dump(photos, handle, ensure_ascii=False, indent=2)
    shutil.rmtree(final, ignore_errors=True)
    os.rename(temp, final)
    return len(photos)
