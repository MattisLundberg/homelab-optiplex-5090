#!/usr/bin/env python3
"""End-to-end checks against a temporary copy of the app, with made-up data.

Needs Playwright:  pip install playwright && playwright install chromium
"""
import json, os, re, shutil, struct, socket, subprocess, sys, tempfile, time, urllib.error, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

APP = Path(__file__).resolve().parent.parent
CSV = (APP / "tests/fixtures/simplecalories.csv").read_text(encoding="utf-8")

def main():
    with tempfile.TemporaryDirectory() as tmp:
        for name in ("server.py", "auth.py", "manage_users.py", "index.html", "style.css", "app.js", "sw.js", "manifest.webmanifest", "icon.svg", "icon-192.png", "icon-512.png", "apple-touch-icon.png"):
            shutil.copy(APP / name, tmp)
        shutil.copytree(APP / "splash", f"{tmp}/splash")
        with socket.socket() as s:
            s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]
        url = f"http://127.0.0.1:{port}/"
        os.environ["DATA_DIR"] = f"{tmp}/data"
        sys.path.insert(0, tmp)
        sys.dont_write_bytecode = True
        import auth, manage_users
        # data from before accounts, to be adopted by the owner
        auth.write(auth.DATA_DIR / "data.json", {"rev": 3, "data": {"goal": 2100, "pgoal": 0, "foods": [], "meals": [], "log": []}})
        manage_users.add("owner", "4826", adopt=True)
        manage_users.add("friend", "9317")
        server = subprocess.Popen([sys.executable, f"{tmp}/server.py"],
                                  env={**os.environ, "HOST": "127.0.0.1", "PORT": str(port)})
        try:
            time.sleep(1); run(url, manage_users); accounts(url, auth, manage_users)
        finally:
            server.terminate(); server.wait()
    print("All checks passed.")

def call(url, path, body=None, method="GET", cookie="", kind="application/json"):
    """(status, parsed body, cookie)"""
    req = urllib.request.Request(url + path, method=method, headers={"Content-Type": kind, "Cookie": cookie},
                                 data=None if body is None else json.dumps(body).encode())
    try:
        res = urllib.request.build_opener(urllib.request.ProxyHandler({})).open(req)
    except urllib.error.HTTPError as e:
        return e.code, None, ""
    return res.status, json.loads(res.read()), res.headers.get("Set-Cookie", "")

def log_in(url, name, pin):
    status, _, cookie = call(url, "api/login", {"name": name, "pin": pin}, "POST")
    return status, cookie.split(";")[0]

def accounts(url, auth, manage_users):
    empty = {"goals": [{"id": "1970-01-01", "from": "1970-01-01", "kcal": 2000, "p": 0}], "weights": [], "water": [], "foods": [], "meals": [], "log": []}
    old_shape = {"goal": 2000, "pgoal": 0, "foods": [], "meals": [], "log": []}
    assert call(url, "api/data")[0] == 401
    assert call(url, "api/data", {"user": "owner", "rev": 0, "data": empty}, "PUT")[0] == 401
    assert call(url, "data/users.json")[0] == 404
    assert call(url, "api/login", {"name": "owner", "pin": "4826"}, "POST", kind="text/plain")[0] == 400
    status, _, header = call(url, "api/login", {"name": "Friend", "pin": "9317"}, "POST")
    assert status == 200 and all(x in header for x in ("HttpOnly", "Secure", "SameSite=Strict"))
    friend = header.split(";")[0]
    mine = call(url, "api/data", cookie=friend)[1]
    assert mine["user"] == "friend" and "Example" not in json.dumps(mine)
    # cannot write as someone else, or with a stale revision
    assert call(url, "api/data", {"user": "owner", "rev": mine["rev"], "data": empty}, "PUT", friend)[0] == 403
    assert call(url, "api/data", {"user": "friend", "rev": 999, "data": empty}, "PUT", friend)[0] == 409
    assert call(url, "api/data", {"user": "friend", "rev": mine["rev"], "data": {"log": 1}}, "PUT", friend)[0] == 400
    assert call(url, "api/data", {"user": "friend", "rev": mine["rev"], "data": {k: v for k, v in empty.items() if k != "water"}}, "PUT", friend)[0] == 400  # nor water
    assert call(url, "api/data", {"user": "friend", "rev": mine["rev"], "data": old_shape}, "PUT", friend)[0] == 400  # old pages cannot drop goals and weights
    # cheap polling and compression
    assert call(url, f"api/data?rev={mine['rev']}", cookie=friend)[1] == {"rev": mine["rev"], "user": "friend", "unchanged": True}
    assert "data" in call(url, "api/data?rev=999", cookie=friend)[1]
    import gzip
    def zput(payload, cookie):
        req = urllib.request.Request(url + "api/data", data=payload, method="PUT",
                                     headers={"Content-Type": "application/json", "Content-Encoding": "gzip", "Cookie": cookie})
        try:
            return urllib.request.build_opener(urllib.request.ProxyHandler({})).open(req).status
        except urllib.error.HTTPError as e:
            return e.code
    assert zput(gzip.compress(json.dumps({"user": "friend", "rev": mine["rev"], "data": empty}).encode()), friend) == 200
    assert zput(gzip.compress(b"0" * 6_000_000), friend) == 400          # too large once unpacked
    assert zput(b"not gzip at all", friend) == 400
    plain = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    page = plain.open(url)
    assert b"app.js" in page.read() and page.headers["Content-Type"].startswith("text/html")
    css = plain.open(url + "style.css"); assert css.headers["Content-Type"].startswith("text/css")
    script = plain.open(urllib.request.Request(url + "app.js", headers={"Accept-Encoding": "gzip"}))
    assert script.headers["Content-Type"].startswith("text/javascript")
    assert script.headers["Content-Encoding"] == "gzip" and b"mattismat.user" in gzip.decompress(script.read())
    assert "script-src 'self';" in script.headers["Content-Security-Policy"]
    for other in ("server.py", "auth.py", "data/users.json", "../server.py"):   # only the app files are served
        assert call(url, other)[0] == 404, other
    mine = call(url, "api/data", cookie=friend)[1]
    assert call(url, "api/logout", {}, "POST", friend)[0] == 200 and call(url, "api/data", cookie=friend)[0] == 401
    # a new PIN ends sessions
    friend = log_in(url, "friend", "9317")[1]
    rows = {r["name"]: r for r in manage_users.usage_rows()}
    assert set(rows) == {"owner", "friend"} and rows["owner"]["devices"] >= 1 and rows["owner"]["last_login"], rows
    assert rows["owner"]["active_days"] >= 1 and rows["owner"]["last_change"], rows   # the owner saved data in the tests above
    assert rows["friend"]["devices"] == 2 and rows["friend"]["active_days"] == 1, rows   # the friend logged in twice (the Shared meals test page stays in) and saved on one day
    manage_users.add("quiet", "5937")
    quiet = {r["name"]: r for r in manage_users.usage_rows()}["quiet"]
    assert quiet["devices"] == 0 and quiet["active_days"] == 0 and quiet["last_change"] is None and quiet["last_login"] is None, quiet   # never used
    manage_users.main(["remove", "quiet"])
    manage_users.show_usage()
    manage_users.save_user("friend", "7351", False)
    assert call(url, "api/data", cookie=friend)[0] == 401
    # lockout: five wrong tries, then even the right PIN waits
    friend = log_in(url, "friend", "7351")[1]
    assert [log_in(url, "friend", "0001")[0] for _ in range(5)] == [401] * 5
    assert log_in(url, "friend", "7351")[0] == 429
    assert call(url, "api/data", cookie=friend)[0] == 200  # logged-in devices keep working
    assert auth.read("attempts.json", {})["friend"]["fails"] == 5  # kept on disk
    manage_users.unlock("friend")
    assert log_in(url, "friend", "7351")[0] == 200
    # permanent lock after 20
    auth.write(auth.DATA_DIR / "attempts.json", {"friend": {"fails": 20, "until": 0, "last": 0}})
    assert log_in(url, "friend", "7351")[0] == 429
    manage_users.unlock("friend")
    # limit across all names
    codes = [log_in(url, f"nobody{i}", "1357")[0] for i in range(31)]
    assert codes[:30] == [401] * 30 and codes[30] == 429
    manage_users.unlock("friend")
    # users changing their own PIN
    here, there = log_in(url, "friend", "7351")[1], log_in(url, "friend", "7351")[1]
    def change(cookie, current, pin):
        return call(url, "api/pin", {"current": current, "pin": pin}, "POST", cookie)
    assert change("", "7351", "6042")[0] == 401
    assert change(here, "7351", "1234")[0] == 400 and change(here, "7351", "12")[0] == 400
    assert change(here, "0001", "6042")[0] == 403
    status, _, header = change(here, "7351", "6042")
    assert status == 200
    assert call(url, "api/data", cookie=header.split(";")[0])[0] == 200  # this device stays in
    assert call(url, "api/data", cookie=there)[0] == 401 and call(url, "api/data", cookie=here)[0] == 401
    assert log_in(url, "friend", "7351")[0] == 401 and log_in(url, "friend", "6042")[0] == 200
    manage_users.unlock("friend")
    here = log_in(url, "friend", "6042")[1]  # guessing the current PIN is locked out too
    assert [change(here, "0001", "8263")[0] for _ in range(6)] == [403] * 5 + [429]
    manage_users.unlock("friend")
    # Shared meals: a list every account reads, where only the sharer removes their own
    owner_c, friend_c = log_in(url, "owner", "4826")[1], log_in(url, "friend", "6042")[1]
    meal = {"name": "Shared one", "kcal": 450, "p": 30.5, "c": 40, "f": 12}
    assert call(url, "api/shared")[0] == 401 and call(url, "api/shared", meal, "POST")[0] == 401
    assert call(url, "api/shared/delete", {"id": "x"}, "POST")[0] == 401
    assert call(url, "api/shared", meal, "POST", owner_c, kind="text/plain")[0] == 400
    status, made, _ = call(url, "api/shared", meal, "POST", owner_c); assert status == 200 and made["id"]
    assert call(url, "api/shared", {**meal, "name": "SHARED ONE"}, "POST", friend_c)[0] == 409   # same name, any case
    for bad in ({**meal, "name": ""}, {**meal, "name": "x" * 61}, {**meal, "name": 5}, {**meal, "kcal": -1}, {**meal, "kcal": 99999},
                {**meal, "p": "30"}, {**meal, "c": True}, {**meal, "f": None}, {k: v for k, v in meal.items() if k != "f"}):
        assert call(url, "api/shared", bad, "POST", owner_c)[0] == 400, bad
    seen = call(url, "api/shared", cookie=friend_c)[1]["meals"]
    assert [(m["name"], m["by"], m["mine"], m["kcal"], m["p"]) for m in seen] == [("Shared one", "owner", False, 450, 30.5)] and set(seen[0]) == {"id", "name", "kcal", "p", "c", "f", "by", "at", "mine"}
    assert call(url, "api/shared", {**meal, "by": "friend", "id": "hack", "name": "Other"}, "POST", friend_c)[0] == 200
    mine = {m["name"]: m for m in call(url, "api/shared", cookie=friend_c)[1]["meals"]}
    assert mine["Other"]["by"] == "friend" and mine["Other"]["id"] != "hack" and not mine["Shared one"]["mine"]   # the sender comes from the session
    assert call(url, "api/shared/delete", {"id": made["id"]}, "POST", friend_c)[0] == 404   # not theirs
    assert call(url, "api/shared/delete", {"id": "nothing"}, "POST", friend_c)[0] == 404
    assert call(url, "api/shared/delete", {"id": mine["Other"]["id"]}, "POST", friend_c)[0] == 200
    assert [m["name"] for m in call(url, "api/shared", cookie=owner_c)[1]["meals"]] == ["Shared one"]
    for i in range(99):
        assert call(url, "api/shared", {**meal, "name": f"Bulk {i}"}, "POST", owner_c)[0] == 200
    assert call(url, "api/shared", {**meal, "name": "One too many"}, "POST", owner_c)[0] == 429   # 100 each
    assert call(url, "api/shared", {**meal, "name": "Friend's"}, "POST", friend_c)[0] == 200
    manage_users.main(["shared", "list"])
    manage_users.main(["shared", "remove", made["id"]])
    assert "Shared one" not in [m["name"] for m in call(url, "api/shared", cookie=friend_c)[1]["meals"]]
    for m in call(url, "api/shared", cookie=friend_c)[1]["meals"]:
        manage_users.main(["shared", "remove", m["id"]])
    assert call(url, "api/shared", cookie=friend_c)[1]["meals"] == []
    try:
        manage_users.main(["shared", "remove", "nothing"]); assert False
    except SystemExit:
        pass
    assert oct((auth.DATA_DIR / "shared.json").stat().st_mode & 0o777) == "0o600"
    assert auth.weak_pin("1234") and auth.weak_pin("0000") and not auth.weak_pin("4826")

def run(url, manage_users):
    with sync_playwright() as p:
        browser = p.chromium.launch(); errors = []
        def device(width=360, name="owner", pin="4826"):
            page = browser.new_context(timezone_id="Europe/Oslo", viewport={"width": width, "height": 780}).new_page()
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.goto(url); page.wait_for_selector("#loginform")
            page.fill("#lname", name); page.fill("#lpin", pin); page.click("#loginform button")
            page.wait_for_selector("#addbtn"); assert page.evaluate("USER") == name; page.wait_for_timeout(900)
            return page
        a = device()
        # installable: manifest, icons and head links are served, and Chromium finds nothing missing
        for path, kind in (("manifest.webmanifest", "application/manifest+json"), ("icon-192.png", "image/png"), ("icon-512.png", "image/png"),
                           ("apple-touch-icon.png", "image/png"), ("icon.svg", "image/svg+xml")):
            res = urllib.request.build_opener(urllib.request.ProxyHandler({})).open(url + path)
            assert res.status == 200 and res.headers["Content-Type"] == kind, path
        rels = a.evaluate("[...document.head.querySelectorAll('link')].map(l => l.rel)")
        assert sorted(set(rels)) == ["apple-touch-icon", "apple-touch-startup-image", "icon", "manifest", "stylesheet"]
        # iPhone start-up images: each link's file is served and is exactly the screen size its media query asks for
        starts = a.evaluate("[...document.querySelectorAll('link[rel=apple-touch-startup-image]')].map(l => [l.getAttribute('media'), l.getAttribute('href')])")
        assert len(starts) == 11 and len({h for _, h in starts}) == 11
        for media, href in starts:
            w, h, r = (int(x) for x in re.search(r"device-width: (\d+)px.*device-height: (\d+)px.*pixel-ratio: (\d)", media).groups())
            res = urllib.request.build_opener(urllib.request.ProxyHandler({})).open(urllib.request.Request(url + href, headers={"Accept-Encoding": "gzip"}))
            png = res.read()
            assert res.headers.get("Content-Encoding") is None and "max-age" in res.headers["Cache-Control"], href   # sent as is, and cacheable
            assert res.headers["Content-Type"] == "image/png" and png[:8] == b"\x89PNG\r\n\x1a\n", href
            assert struct.unpack(">II", png[16:24]) == (w * r, h * r) and href == f"splash/{w * r}x{h * r}.png", href
        cdp = a.context.new_cdp_session(a)
        errors_found = cdp.send("Page.getInstallabilityErrors")["installabilityErrors"]
        assert not errors_found, errors_found
        # offline start: after one visit the app files are kept, so a reload with no network still opens the app
        a.wait_for_function("navigator.serviceWorker.ready.then(() => caches.keys()).then(k => k.length > 0)")
        a.wait_for_function("caches.open('mattismat-shell').then(c => c.keys()).then(k => k.length === 3)")
        ctx = a.context; ctx.set_offline(True)
        a.reload(); a.wait_for_selector("#addbtn")
        assert a.evaluate("USER") == "owner" and a.is_visible("#app")
        a.evaluate("S.weights.push({id: '2026-11-01', date: '2026-11-01', kg: 77.5}); save()"); a.wait_for_timeout(500)
        assert "Cannot reach your server" in a.inner_text("#app")
        ctx.set_offline(False); a.evaluate("dispatchEvent(new Event('online'))"); a.wait_for_timeout(1500)
        assert "Cannot reach your server" not in a.inner_text("#app")
        assert any(w["kg"] == 77.5 for w in call(url, "api/data", cookie=log_in(url, "owner", "4826")[1])[1]["data"]["weights"])
        a.evaluate("S.weights = S.weights.filter(w => w.id !== '2026-11-01'); save()"); a.wait_for_timeout(900)
        assert a.evaluate("goalOn(iso(new Date())).kcal") == 2100  # adopted data, migrated to goal periods

        # Simple Calories import, repeat import and export
        a.evaluate("t => importText(t)", CSV)
        assert a.evaluate("S.log.map(e => e.date)") == ["2026-01-10", "2026-01-10"]
        a.evaluate("t => importText(t)", CSV)
        assert a.evaluate("S.log.length") == 2 and a.evaluate("goalOn(iso(new Date())).kcal") == 2000
        out = a.evaluate("simpleCSV()")
        assert all(line in out.split("\n") for line in CSV.strip().split("\n"))

        # Meals tab only manages
        a.click("nav [data-v=Foods]"); a.click("[data-a=fview][data-v=Meals]"); a.click("[data-a=newmeal]")
        assert a.locator("#sh [data-a=logmeal]").count() == 0
        a.fill("#mname", "Example meal"); a.click("[data-a=custom]"); a.fill("#ci0kcal", "400"); a.click("[data-a=savemeal]")
        assert a.evaluate("S.log.length") == 2 and a.is_hidden("#addbtn")

        # logging on an earlier day
        a.click("nav [data-v=Today]"); a.click("[data-a=day][data-v='-1']")
        day = a.evaluate("day"); a.click("#addbtn"); a.click("#sh [data-a=meal] >> text=Example meal"); a.click("[data-a=logmeal]")
        assert a.evaluate("S.log.at(-1).date") == day
        a.wait_for_timeout(1000)

        # second device and stale writes
        b = device(1366)
        assert b.evaluate("S.log.length") == 3
        b.click("[data-a=month]")
        b.evaluate("S.log = S.log.slice(1); save()"); b.wait_for_timeout(1000)
        a.evaluate("sync()"); a.wait_for_timeout(1000)
        assert a.evaluate("S.log.length") == 2

        # another account sees nothing of the owner's, and logging out clears the device
        c = device(name="friend", pin="9317")
        assert c.evaluate("S.log.length + S.meals.length") == 0
        c.click("nav [data-v=Settings]"); c.click("[data-a=logout]"); c.wait_for_selector("#loginform")
        assert c.evaluate("Object.keys(localStorage)") == [] and c.is_hidden("#app")
        # "Copy previous" opens a menu of yesterday's entries; items can be left out and sent to another meal
        a.click("nav [data-v=Today]")
        a.evaluate("day = iso(new Date()); window.keepLog = JSON.stringify(S.log); S.log = []; S.log.push({id: 'c1', date: shift(day, -1), slot: 'Dinner', name: 'Example stew', detail: '', kcal: 550, p: 0, c: 0, f: 0}, {id: 'c2', date: shift(day, -1), slot: 'Dinner', name: 'Example rice', detail: '', kcal: 200, p: 0, c: 0, f: 0}); render()")
        assert a.inner_text("[data-a=copyprev][data-v=Dinner]") == "Copy previous"
        a.click("[data-a=copyprev][data-v=Dinner]")
        assert "Copy 2 items (750 kcal)" in a.inner_text("#sh [data-a=docopy]")
        a.uncheck("#sh input[data-id=c2]")
        assert "Copy 1 item (550 kcal)" in a.inner_text("#sh [data-a=docopy]")
        a.select_option("#slot", "Lunch"); a.click("#sh [data-a=docopy]")
        assert a.evaluate("S.log.filter(e => e.date === day).map(e => e.name + '@' + e.slot)") == ["Example stew@Lunch"]
        assert a.is_hidden("#sheet")
        a.evaluate("S.log = JSON.parse(window.keepLog); save(); render()")
        # drinks per 100 ml, with a can size
        a.click("nav [data-v=Foods]"); a.click("[data-a=fview][data-v=Ingredients]"); a.click("[data-a=newfood]")
        a.fill("#name", "Example cola"); a.select_option("#basis", "100ml"); a.fill("#kcal", "42"); a.fill("#unit", "can"); a.fill("#grams", "330")
        assert "Millilitres in 1 unit" in a.inner_text("#gw"); a.click("[data-a=savefood]")
        assert a.evaluate("calc(S.foods.find(f => f.name === 'Example cola'), 250, 'ml').kcal") == 105
        assert a.evaluate("calc(S.foods.find(f => f.name === 'Example cola'), 1, 'unit').kcal") == 138.6
        a.click("nav [data-v=Today]"); a.click("#addbtn"); a.click("#sh [data-a=pick] >> text=Example cola")
        assert a.input_value("#amt") == "1"  # starts on cans
        a.click("#sh [data-a=mode][data-v=ml]")
        assert "Millilitres drunk" in a.inner_text("#sh") and a.input_value("#amt") == "100"
        a.fill("#amt", "250"); a.click("[data-a=log]")
        assert a.evaluate("S.log.at(-1).detail") == "250 ml" and a.evaluate("S.log.at(-1).kcal") == 105
        # left + eaten must add up to the goal on screen, even when the total ends in .5
        a.evaluate("day = iso(new Date()); S.log = S.log.filter(e => e.date !== day); S.goals = [{id: BEGIN, from: BEGIN, kcal: 2000, p: 0}]; S.log.push({id: 'r1', date: day, slot: 'Lunch', name: 'x', detail: '', kcal: 349.5, p: 0, c: 0, f: 0}, {id: 'r2', date: day, slot: 'Lunch', name: 'y', detail: '', kcal: 420, p: 0, c: 0, f: 0}); render()")
        assert "770 eaten" in a.inner_text("#app") and "Goal 2000 kcal" in a.inner_text("#app") and a.inner_text(".big") == "1230"
        a.evaluate("S.log = S.log.filter(e => e.id !== 'r1' && e.id !== 'r2'); save(); render()")
        # one-off entry from per-100 values, typed as half of a 350 g pizza
        a.click("nav [data-v=Today]"); a.click("#addbtn"); a.click("#sh [data-a=quickform]")
        a.fill("#name", "Example pizza"); a.fill("#kcal", "262"); a.fill("#p", "11"); a.fill("#c", "31"); a.fill("#f", "9.5")
        a.select_option("#qbasis", "100g"); assert "Amount eaten (g)" in a.inner_text("#qamt")
        a.fill("#qa", "350/2"); assert "459" in a.inner_text("#prev")
        a.click("[data-a=keep]"); assert a.evaluate("S.foods.some(f => f.name === 'Example pizza' && f.basis === '100g' && f.kcal === 262)")
        a.click("[data-a=savequick]")
        last = a.evaluate("S.log.at(-1)")
        assert last["kcal"] == 458.5 and last["detail"] == "175 g (262 kcal per 100 g)", last
        a.click("#addbtn"); a.click("#sh [data-a=quickform]"); a.fill("#name", "Zero"); a.select_option("#qbasis", "100ml"); a.click("[data-a=savequick]")
        assert a.evaluate("S.log.at(-1).name") == "Example pizza" and "Enter how much" in a.inner_text("#toast")
        a.click("#sh [data-a=close]")
        # two of a saved meal
        a.click("nav [data-v=Foods]"); a.click("[data-a=fview][data-v=Meals]"); a.click("[data-a=newmeal]"); a.fill("#mname", "Example sandwich"); a.click("[data-a=custom]"); a.fill("#ci0kcal", "300"); a.click("[data-a=savemeal]")
        a.click("nav [data-v=Today]"); a.click("#addbtn"); a.click("#sh [data-a=meal] >> text=Example sandwich")
        assert a.inner_text("#multv") == "1"; a.click("[data-a=mset][data-v=\"2\"]"); assert "600" in a.inner_text("#prev")
        a.click("[data-a=logmeal]"); last = a.evaluate("S.log.at(-1)")
        assert last["name"] == "Example sandwich" and last["kcal"] == 600 and last["detail"].startswith("2 servings"), last
        # editing the servings of a saved meal entry, and saving entries as ingredients or meals
        a.click("nav [data-v=Today]"); a.click("#app .item >> text=Example sandwich")
        assert a.inner_text("#multv") == "2"; a.click("[data-a=minc]"); assert "900" in a.inner_text("#prev")
        a.click("[data-a=saveserve]"); last = a.evaluate("S.log.find(e => e.name === 'Example sandwich')")
        assert last["kcal"] == 900 and last["mult"] == 3 and last["detail"].startswith("3 servings"), last
        a.click("#app .item >> text=Example sandwich"); a.click("[data-a=mset][data-v=\"1\"]"); a.click("[data-a=saveserve]")
        last = a.evaluate("S.log.find(e => e.name === 'Example sandwich')")
        assert last["kcal"] == 300 and not last["detail"].startswith("1 servings"), last
        a.click("#app .item >> text=Example sandwich")
        assert a.locator("#sh [data-a=asmeal]").count() == 0 and a.locator("#sh [data-a=asfood]").count() == 1   # the meal still exists
        a.click("#sh [data-a=asfood]"); assert a.evaluate("S.foods.find(f => f.name === 'Example sandwich').kcal") == 300
        a.click("#app .item >> text=Example pizza"); a.click("#sh [data-a=asfood]")
        assert "already have an ingredient" in a.inner_text("#toast"); a.click("#sh [data-a=asmeal]")
        assert a.evaluate("S.meals.find(m => m.name === 'Example pizza').items[0].kcal") == 458.5
        # Shared meals: share one, a second account finds and saves it, only the sharer removes it
        a.click("nav [data-v=Foods]"); a.click("[data-a=fview][data-v=Meals]")
        a.click(".ent:has-text('Example sandwich') .item"); a.click("#sh [data-a=sharemeal]")
        a.wait_for_function("() => document.querySelector('#toast').textContent.includes('Shared with everyone')")
        a.click("[data-a=fview][data-v=Shared]"); a.wait_for_selector("#shq")
        assert a.evaluate("localStorage.getItem('mattismat.fview')") == "Shared"
        row = a.locator("#shlist .ent:has-text('Example sandwich')"); assert "owner" in row.inner_text() and "300" in row.inner_text()
        a.click("#shlist .item"); assert a.locator("#shlist [data-a=shsave]").count() == 1 and a.locator("#shlist [data-a=shdel]").count() == 1
        assert "Per portion: 300 kcal" in a.inner_text("#shlist")
        a.click("#shlist [data-a=shsave]"); assert "already have a meal" in a.inner_text("#toast")   # same name as the original
        friendpage = device(name="friend", pin="9317")
        friendpage.click("nav [data-v=Foods]"); friendpage.click("[data-a=fview][data-v=Shared]"); friendpage.wait_for_selector("#shq")
        friendpage.fill("#shq", "zzz"); assert "Nothing matches" in friendpage.inner_text("#shlist")
        friendpage.fill("#shq", "sandw"); friendpage.click("#shlist .item")
        assert friendpage.locator("#shlist [data-a=shdel]").count() == 0 and friendpage.locator("#shlist [data-a=shsave]").count() == 1
        friendpage.click("#shlist [data-a=shsave]")
        assert friendpage.evaluate("S.meals.map(m => [m.name, m.items[0].kcal])") == [["Example sandwich", 300]]
        friendpage.click("#shlist [data-a=shsave]"); assert "already have a meal" in friendpage.inner_text("#toast")
        friendpage.fill("#shq", "<img src=x onerror=alert(1)>"); assert friendpage.locator("#shlist img").count() == 0
        a.click("#shlist [data-a=shdel]"); a.wait_for_function("() => document.querySelector('#shlist').textContent.includes('Nothing shared yet')")
        assert "Example sandwich" in a.evaluate("S.meals.map(m => m.name)")   # the owner's own meal stays
        friendpage.context.close()
        # favourites
        a.click("nav [data-v=Foods]"); a.click("[data-a=fview][data-v=Ingredients]"); a.click(".ent:has-text('Example cola') [data-a=fav]")
        assert a.evaluate("S.foods.find(f => f.name === 'Example cola').fav") is True
        a.click("nav [data-v=Today]"); a.click("#addbtn")
        assert "favourites" in a.inner_text("#results .card >> nth=0").lower() and "Example cola" in a.inner_text("#results .card >> nth=0")
        assert "Example cola" not in a.locator("#results .card", has_text="Saved ingredients").inner_text()
        a.click("#results [data-a=fav] >> nth=0"); assert not a.evaluate("S.foods.find(f => f.name === 'Example cola').fav")
        a.click("#sh [data-a=close]")
        # changing the PIN in the app
        a.click("nav [data-v=Settings]"); a.click("[data-a=pin]")
        a.fill("#pcur", "4826"); a.fill("#pnew", "5937"); a.fill("#prep", "5938"); a.click("#pinform button")
        assert "do not match" in a.inner_text("#pinmsg")
        a.fill("#prep", "5937"); a.click("#pinform button"); a.wait_for_selector("#sheet", state="hidden")
        a.evaluate("sync()"); a.wait_for_timeout(600)
        assert a.is_hidden("#login")
        b.evaluate("sync()"); b.wait_for_selector("#loginform")
        b.fill("#lpin", "5937"); b.click("#loginform button"); b.wait_for_selector("#addbtn")
        manage_users.save_user("owner", "4826", True)
        a.reload(); a.fill("#lpin", "4826"); a.click("#loginform button"); a.wait_for_selector("#addbtn")
        # download still works under the security headers
        a.click("nav [data-v=Settings]")
        assert "version " + a.evaluate("VERSION") in a.inner_text("#about")
        a.click("nav [data-v=Today]")
        for w, h in ((1280, 600), (1536, 730), (1920, 855)):      # Today is one page on computer screens
            a.set_viewport_size({"width": w, "height": h})
            assert a.evaluate("document.documentElement.scrollHeight <= innerHeight"), ("today", w, h)
        a.click("nav [data-v=Settings]")
        a.set_viewport_size({"width": 1280, "height": 800})
        with a.expect_download() as download:
            a.click("[data-a=json]")
        assert download.value.suggested_filename == "mattismat-backup.json"
        # goals are periods: a new goal never changes the colour of earlier days
        a.evaluate("""S.goals = [{id: BEGIN, from: BEGIN, kcal: 2000, p: 0}]; S.log = S.log.filter(e => e.date !== '2026-02-01' && e.date !== iso(new Date()));
            S.log.push({id:'gp1',date:'2026-02-01',slot:'Lunch',name:'x',detail:'',kcal:1900,p:0,c:0,f:0},{id:'gp2',date:iso(new Date()),slot:'Lunch',name:'y',detail:'',kcal:1900,p:0,c:0,f:0}); save(); render()""")
        a.click("nav [data-v=Settings]"); a.fill("#goal", "1800"); a.dispatch_event("#goal", "change")
        assert a.evaluate("S.goals.length") == 2 and a.evaluate("goalOn('2026-02-01').kcal") == 2000 and a.evaluate("goalOn(iso(new Date())).kcal") == 1800
        assert 'class="met ' in a.evaluate("cell('2026-02-01', false)") and 'class="missed ' in a.evaluate("cell(iso(new Date()), false)")
        a.fill("#goal", "1800"); a.dispatch_event("#goal", "change"); assert a.evaluate("S.goals.length") == 2   # same value: no new period
        a.fill("#goal", "1700"); a.dispatch_event("#goal", "change"); assert a.evaluate("S.goals.length") == 2   # same day: replaced
        a.click("[data-a=goals]"); a.locator(".gh").first.locator(".gd").fill("2026-01-15"); a.locator(".gh").first.locator(".gd").dispatch_event("change")
        assert a.evaluate("goalOn('2026-02-01').kcal") == 1700 and 'class="missed ' in a.evaluate("cell('2026-02-01', false)")  # a back-dated period changes that day on purpose
        a.fill("#gfrom", "2026-02-10"); a.fill("#gk", "2400"); a.click("[data-a=gadd]")      # a goal for the past, added from the history sheet
        assert a.evaluate("goalOn('2026-02-01').kcal") == 1700 and a.evaluate("goalOn('2026-02-10').kcal") == 2400 and a.evaluate("S.goals.length") == 3
        a.click("[data-a=close]"); a.click("nav [data-v=Today]")
        assert "Goal 2400 kcal" in a.inner_text("#app")  # the newest period applies today
        # a changed goal shows in the calendar: tinted bands for the periods, and a note that lists them
        assert a.evaluate("bands(['2026-02-08','2026-02-09','2026-02-10','2026-02-11'])") == [False, False, True, True]
        a.evaluate("month = '2026-02-01'; render()")
        assert a.locator(".week button.alt").count() == 19 and a.locator(".week button").count() == 28
        note = a.inner_text(".periods")
        assert "1 Feb – 9 Feb: 1700 kcal" in note and "10 Feb – 28 Feb: 2400 kcal" in note
        a.evaluate("month = '2026-03-01'; render()")
        assert a.locator(".periods").count() == 0 and a.locator(".week button.alt").count() == 0   # one goal all month: nothing extra
        a.evaluate("month = null; day = '2026-02-09'; render()")
        assert a.locator(".week button.alt").count() == 6 and "10 Feb – 15 Feb: 2400 kcal" in a.inner_text(".periods")   # the week view too
        a.evaluate("day = iso(new Date()); render()")
        # bulking: the goal is a minimum, so days below it are red and days at or above it are green, from today on only
        a.click("nav [data-v=Settings]"); a.select_option("#gtype", "bulk"); a.click("nav [data-v=Today]")
        assert a.evaluate("goalOn(iso(new Date())).bulk") is True and not a.evaluate("!!goalOn('2026-02-10').bulk")
        assert 'class="missed ' in a.evaluate("cell(iso(new Date()), false)") and 'class="missed ' in a.evaluate("cell('2026-02-01', false)")   # 1900 kcal is below 2400; the past day is still judged as cutting (1900 over 1700)
        assert "Goal at least 2400 kcal" in a.inner_text("#app") and "to go" in a.inner_text("#app")
        a.evaluate("S.log.push({id:'gp3',date:iso(new Date()),slot:'Dinner',name:'z',detail:'',kcal:600,p:0,c:0,f:0}); save(); render()")
        assert 'class="met ' in a.evaluate("cell(iso(new Date()), false)") and "above goal" in a.inner_text("#app")   # 2500 kcal reaches 2400
        a.evaluate("S.log = S.log.filter(e => e.id !== 'gp3'); save(); render()")

        # weight tab
        a.set_viewport_size({"width": 390, "height": 844}); a.click("nav [data-v=Progress]"); a.click("[data-a=pview][data-v=Weight]")
        a.add_style_tag(content="#fab{padding-bottom:46px!important}")      # pretend to be an iPhone: the home-indicator inset makes the bar taller
        for tab in ("Progress", "Settings", "Foods"):                # the end of every long page must clear the fixed bar
            a.click(f"nav [data-v={tab}]"); a.evaluate("window.scrollTo(0, document.body.scrollHeight)"); a.wait_for_timeout(150)
            end = a.evaluate("(() => { const c = [...document.querySelectorAll('#app > *')].pop().getBoundingClientRect().bottom; return c })()")
            assert end <= a.evaluate("document.querySelector('#fab').getBoundingClientRect().top") - 8, (tab, end)
        a.evaluate("document.documentElement.style.removeProperty('--bar')")      # even without the measured height there is a valid fallback
        assert a.evaluate("parseFloat(getComputedStyle(document.querySelector('#app')).paddingBottom)") >= 80
        a.click("nav [data-v=Progress]")
        assert a.is_visible("nav button.on span") and a.locator("nav button:not(.on) span:visible").count() == 0 and a.locator("nav svg:visible").count() == 4   # icons only, except the open tab
        assert a.evaluate("document.documentElement.scrollWidth <= innerWidth")
        box = a.locator("#wdate").bounding_box(); card = a.locator("#wdate").locator("xpath=ancestor::div[contains(@class,'card')]").bounding_box()
        assert box["x"] + box["width"] <= card["x"] + card["width"] - 8, (box, card)     # nothing sticks out of the card on a phone
        a.set_viewport_size({"width": 1280, "height": 800})
        a.fill("#wkg", "82,4"); a.click("[data-a=wsave]")
        a.fill("#wdate", "2026-12-01"); a.fill("#wkg", "83.1"); a.click("[data-a=wsave]")
        assert a.evaluate("wsorted().map(w => w.kg)") == [83.1, 82.4]
        a.fill("#wkg", "8"); a.click("[data-a=wsave]"); assert a.evaluate("S.weights.length") == 2      # nonsense is refused
        a.wait_for_selector("#wchart svg"); assert a.locator("#wchart circle[r='4']").count() == 2
        a.hover("#wchart svg"); assert "kg" in a.inner_text("#wtip")
        a.click("[data-a=wrange][data-v='30']"); a.click("[data-a=wrange][data-v='0']")
        a.click("[data-a=wdel] >> nth=0"); assert a.evaluate("S.weights.length") == 1
        a.click("[data-a=undo]"); assert a.evaluate("S.weights.length") == 2
        a.click("[data-a=wedit] >> nth=0"); assert a.input_value("#wkg") in ("82.4", "83.1")
        for w, h in ((1280, 600), (1536, 730), (1920, 855)):      # the weight tab is one page on computer screens
            a.set_viewport_size({"width": w, "height": h})
            assert a.evaluate("document.documentElement.scrollHeight <= innerHeight"), ("weight", w, h)
        a.set_viewport_size({"width": 1280, "height": 800})
        a.evaluate("document.activeElement.blur()"); a.wait_for_timeout(1500)   # sync waits while a field has focus
        remote = a.evaluate("fetch('api/data').then(r => r.json())")["data"]
        assert sorted(w["kg"] for w in remote["weights"]) == [82.4, 83.1] and len(remote["goals"]) == 4, remote   # synced
        csv = a.evaluate("simpleCSV()")
        assert any(l.startswith("weight,") and l.endswith(",83.1,,") for l in csv.split("\n"))
        a.evaluate("t => importText(t)", "type,id,date,title,calories,protein,carbohydrates,fat,weight,settingKey,settingValue\nweight,CFCED9A5-F9EE-474B-93FB-43E1DC28154B,2026-09-25T22:00:00Z,,,,,,80.7,,\n")
        assert a.evaluate("S.weights.some(w => w.kg === 80.7 && w.date === iso(new Date('2026-09-25T22:00:00Z')))")


        # chart: 7-day average line and goal weight
        a.evaluate("S.weights = []; [[12, 83], [10, 82.6], [8, 82.2], [2, 82.0]].forEach(([n, k]) => { const d = shift(iso(new Date()), -n); S.weights.push({id: d, date: d, kg: k}) }); save(); render()")
        a.wait_for_selector("#wchart svg")
        assert a.locator("#wchart path[stroke='var(--acc)']").count() == 1 and "7-day average" in a.inner_text("#wleg") and "Goal" not in a.inner_text("#wleg")
        a.click("nav [data-v=Settings]"); a.fill("#twgoal", "80"); a.press("#twgoal", "Tab")
        assert a.evaluate("goalOn(iso(new Date())).tw") == 80
        a.click("nav [data-v=Progress]"); a.wait_for_selector("#wchart svg")
        assert "Goal 80.0" in a.inner_text("#wchart") and "Goal" in a.inner_text("#wleg") and "to lose" in a.inner_text("#app")
        a.click("nav [data-v=Settings]"); a.fill("#twgoal", "60"); a.press("#twgoal", "Tab")
        a.click("nav [data-v=Progress]"); a.wait_for_selector("#wchart svg")
        assert "Goal 60" not in a.inner_text("#wchart")        # a goal far from the data does not flatten the trend
        a.click("nav [data-v=Settings]"); a.fill("#twgoal", ""); a.press("#twgoal", "Tab"); assert not a.evaluate("goalOn(iso(new Date())).tw")

        # water: optional, off by default
        a.click("nav [data-v=Today]"); assert a.locator(".water").count() == 0
        a.click("nav [data-v=Settings]"); assert a.locator("#wgoal").count() == 0 and a.evaluate("S.prefs.water") is False
        a.check("#wtrack")
        assert a.evaluate("S.prefs.water") is True and a.evaluate("goalOn(iso(new Date())).w") is None and a.is_visible("#wgoal")
        a.fill("#wgoal", "2000"); a.press("#wgoal", "Tab"); assert a.evaluate("goalOn(iso(new Date())).w") == 2000
        assert a.evaluate("JSON.stringify(goalObj('2026-01-01', 2100, 0, false, 2000, 80))") == '{"id":"2026-01-01","from":"2026-01-01","kcal":2100,"p":0,"w":2000,"tw":80}'
        a.click("nav [data-v=Today]")
        a.click("[data-a=wateradd][data-v='250']"); a.click("[data-a=wateradd][data-v='500']")
        assert a.evaluate("waterOf(day)") == 750 and "750 / 2000 ml" in a.inner_text(".water")
        a.click("[data-a=undo]"); assert a.evaluate("waterOf(day)") == 250
        a.click("[data-a=wateredit]"); a.fill("#wml", "1800"); a.click("[data-a=watersave]")
        assert a.evaluate("waterOf(day)") == 1800 and a.evaluate("S.water.length") == 1
        a.click("[data-a=wateredit]"); a.fill("#wml", "99999"); a.click("[data-a=watersave]"); assert a.evaluate("waterOf(day)") == 1800   # nonsense is refused
        a.click("[data-a=close]")
        a.click("[data-a=day][data-v='-1']"); assert a.locator(".water").count() == 1 and "/" not in a.inner_text(".water .row")   # earlier days show water too, just without a goal bar
        a.click("[data-a=today]")
        a.evaluate("document.activeElement.blur()"); a.wait_for_timeout(1500)
        assert call(url, "api/data", cookie=log_in(url, "owner", "4826")[1])[1]["data"]["water"][0]["ml"] == 1800     # synced
        # water goal in the history: a period without one stays blank
        a.click("nav [data-v=Settings]"); a.click("[data-a=goals]")
        assert a.locator(".gh .gw").count() == a.evaluate("S.goals.length") and a.is_visible("#gw")
        a.fill("#gfrom", "2026-02-12"); a.fill("#gk", "2300"); a.fill("#gw", "1500"); a.click("[data-a=gadd]")
        assert a.evaluate("goalOn('2026-02-12').w") == 1500 and a.evaluate("goalOn('2026-02-11').w") is None
        a.fill(".gh[data-id='2026-02-12'] .gw", ""); a.press(".gh[data-id='2026-02-12'] .gw", "Tab"); assert a.evaluate("goalOn('2026-02-12').w") is None
        a.click("[data-a=close]")
        a.click("nav [data-v=Settings]"); a.uncheck("#wtrack"); assert a.evaluate("S.prefs.water") is False and a.evaluate("goalOn(iso(new Date())).w") == 2000   # the goal itself is kept
        a.click("nav [data-v=Today]"); assert a.locator(".water").count() == 0 and a.evaluate("S.water.length") == 1      # hidden, but what was logged stays saved
        a.click("nav [data-v=Settings]"); a.check("#wtrack"); a.click("nav [data-v=Today]")
        a.click("[data-a=wateredit]"); a.fill("#wml", ""); a.click("[data-a=watersave]"); assert a.evaluate("S.water.length") == 0

        # protein goal switch: hides the field and the goal on Today, keeps the numbers
        a.click("nav [data-v=Settings]"); a.fill("#pgoal", "130"); a.press("#pgoal", "Tab"); assert a.evaluate("goalOn(iso(new Date())).p") == 130
        a.uncheck("#ptrack"); assert a.locator("#pgoal").count() == 0 and a.evaluate("S.prefs.protein") is False and a.evaluate("goalOn(iso(new Date())).p") == 130
        a.click("nav [data-v=Today]"); assert "/ 130" not in a.inner_text(".macros")
        a.click("nav [data-v=Settings]"); a.click("[data-a=goals]"); assert a.locator(".gh .gp").count() == 0 and a.locator("#gp").count() == 0; a.click("[data-a=close]")
        a.click("nav [data-v=Settings]"); a.check("#ptrack"); assert a.input_value("#pgoal") == "130"
        a.click("nav [data-v=Today]"); assert "/ 130" in a.inner_text(".macros")
        # the switches are stored with the data and survive a merge between devices
        assert a.evaluate("JSON.stringify(merge(norm({foods:[],meals:[],log:[]}), (() => {const x = norm({foods:[],meals:[],log:[]}); x.prefs.water = true; return x})(), norm({foods:[],meals:[],log:[]})).prefs)") == '{"water":true,"protein":true}'
        assert a.evaluate("JSON.stringify(norm({foods:[],meals:[],log:[],goals:[{id:'a',from:'a',kcal:2000,p:0,w:0}]}).prefs)") == '{"water":true,"protein":true}'   # data from before 3.2.0 keeps its water setting

        # week summary: averages use finished days only, so the unfinished today does not pull them down
        a.evaluate("S.goals = [{id: BEGIN, from: BEGIN, kcal: 2000, p: 100}]; S.log = []; const m = shift(monday(iso(new Date())), -7); S.log.push({id: 'wk1', date: m, slot: 'Lunch', name: 'a', detail: '', kcal: 1500, p: 80, c: 0, f: 0}, {id: 'wk2', date: shift(m, 1), slot: 'Lunch', name: 'b', detail: '', kcal: 2500, p: 120, c: 0, f: 0}, {id: 'wk3', date: iso(new Date()), slot: 'Lunch', name: 'c', detail: '', kcal: 300, p: 10, c: 0, f: 0}); save(); render()")
        a.click("nav [data-v=Progress]"); a.click("[data-a=pview][data-v=Week]")
        txt = a.inner_text("#app")
        assert a.evaluate("document.querySelector('#app').className") == "summary" and "This week" in txt, txt
        assert "Today counts once it is over" in txt and "kcal a day" not in txt and "No finished day logged yet" in txt, txt   # only today is logged: nothing to average yet
        assert a.is_disabled("[data-a=wkmove][data-v='1']")
        a.click("[data-a=wkmove][data-v='-1']")
        txt = a.inner_text("#app")
        assert "Last week" in txt and "2000" in txt and "2 of 7 finished days logged" in txt and "1 on goal" in txt and "Today counts" not in txt, txt
        assert a.locator(".wbars button").count() == 7 and a.locator(".wbars .b.met").count() == 1 and a.locator(".wbars .b.missed").count() == 1
        assert "100 g" in a.inner_text(".macros")   # protein average of 80 and 120
        # the bars can show protein or water as well as kcal; every bar also shows the second number underneath
        a.evaluate("S.prefs.protein = true; S.prefs.water = false; render()")
        assert [x.strip() for x in a.locator(".wm button").all_inner_texts()] == ["Calories", "Protein"]
        first = a.locator(".wbars button").nth(0)
        assert first.locator("small").all_inner_texts() == ["1500", "P 80"] and first.locator("small.s2").count() == 1
        a.click("[data-a=wmetric][data-v=protein]")
        assert a.text_content(".card.span h3") == "Protein" and "100" in a.inner_text(".card.span .big") and "g a day" in a.inner_text(".card.span")
        first = a.locator(".wbars button").nth(0)
        assert first.locator("small").all_inner_texts() == ["1500", "P 80"] and first.locator("small:not(.s2)").all_inner_texts() == ["P 80"]   # the chosen metric stands out
        assert a.locator(".wbars .b.met").count() == 1 and a.locator(".wbars .b.missed").count() == 1   # 120 g reaches the goal of 100, 80 g does not
        assert a.evaluate("localStorage.getItem('mattismat.wmetric')") == "protein"
        a.evaluate("S.prefs.water = true; S.water.push({id: shift(monday(iso(new Date())), -7), date: shift(monday(iso(new Date())), -7), ml: 1800}); S.log.push({id: 'wat', date: shift(monday(iso(new Date())), -7), slot: 'Lunch', name: 'w', detail: '', kcal: 0, p: 0, c: 0, f: 0}); render()")
        assert [x.strip() for x in a.locator(".wm button").all_inner_texts()] == ["Calories", "Protein", "Water"]
        assert a.locator(".wbars button").nth(0).locator("small").all_inner_texts() == ["1500", "P 80", "W 1800"]   # water appears under the bars when tracked
        a.evaluate("S.log = S.log.filter(e => e.id !== 'wat'); S.water = []; S.prefs.protein = false; render()")   # protein switched off: the bars fall back to kcal
        assert a.text_content(".card.span h3") == "Calories"
        a.evaluate("S.prefs.protein = true; S.prefs.water = false; wm = 'kcal'; render()")
        a.click("[data-a=wkmove][data-v='-1']"); assert "Nothing logged this week" in a.inner_text("#app")
        a.click("[data-a=wkmove][data-v='1']")
        a.click(".wbars button >> nth=1"); assert a.evaluate("tab") == "Today" and a.evaluate("day") == a.evaluate("shift(monday(iso(new Date())), -6)")
        a.click("nav [data-v=Progress]"); assert a.evaluate("pv") == "Week"                  # the view is remembered
        for w, h in ((390, 844), (1280, 800)):
            a.set_viewport_size({"width": w, "height": h}); assert a.evaluate("document.documentElement.scrollWidth <= innerWidth"), ("week", w)
        a.set_viewport_size({"width": 1280, "height": 800})

        # recent foods at the top of Add
        a.evaluate("S.foods.push({id: 'rf1', name: 'RecentFood', basis: '100g', grams: 0, unit: '', kcal: 100, p: 0, c: 0, f: 0, fav: false}); S.log.push({id: 'rl1', date: iso(new Date()), slot: 'Lunch', name: 'RecentFood', detail: '', kcal: 100, p: 0, c: 0, f: 0, fid: 'rf1'}); save()")
        a.click("nav [data-v=Today]"); a.click("#addbtn")
        assert "Recent" in a.inner_text("#results") and a.locator("#results h3:text-is('Recent')").count() == 1
        a.fill("#q", "Recent"); assert a.locator("#results h3:text-is('Recent')").count() == 0 and "RecentFood" in a.inner_text("#results")
        a.click("[data-a=close]")

        # order: favourites first, then A to Z (numbers in order, case ignored)
        assert a.evaluate("favFirst([{name: 'rice 10'}, {name: 'Rice 2'}, {name: 'chicken rice', fav: true}, {name: 'Chicken'}, {name: 'chicken rice big'}]).map(x => x.name).join('|')") == "chicken rice|Chicken|chicken rice big|Rice 2|rice 10"

        # last synced
        a.click("nav [data-v=Settings]"); a.evaluate("syncedAt = Date.now() - 5 * 60000; showSynced()")
        assert "Last synced 5 min ago" in a.inner_text("#lastsync")
        a.evaluate("document.activeElement.blur()"); a.wait_for_timeout(1500); assert "just now" in a.inner_text("#lastsync")

        for page in (a, b):
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert not errors, errors
        browser.close()

if __name__ == "__main__":
    main()
