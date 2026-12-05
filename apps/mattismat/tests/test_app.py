#!/usr/bin/env python3
"""End-to-end checks against a temporary copy of the app, with made-up data.

Needs Playwright:  pip install playwright && playwright install chromium
"""
import json, os, shutil, socket, subprocess, sys, tempfile, time, urllib.error, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

APP = Path(__file__).resolve().parent.parent
CSV = (APP / "tests/fixtures/simplecalories.csv").read_text(encoding="utf-8")

def main():
    with tempfile.TemporaryDirectory() as tmp:
        for name in ("server.py", "index.html"):
            shutil.copy(APP / name, tmp)
        with socket.socket() as s:
            s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]
        url = f"http://127.0.0.1:{port}/"
        server = subprocess.Popen([sys.executable, f"{tmp}/server.py"],
                                  env={**os.environ, "HOST": "127.0.0.1", "PORT": str(port)})
        try:
            time.sleep(1); run(url)
        finally:
            server.terminate(); server.wait()
    print("All checks passed.")

def status(url, body):
    req = urllib.request.Request(url + "api/data", data=body, method="PUT", headers={"Content-Type": "application/json"})
    try:
        return urllib.request.build_opener(urllib.request.ProxyHandler({})).open(req).status
    except urllib.error.HTTPError as e:
        return e.code

def run(url):
    assert status(url, b"nonsense") == 400
    with sync_playwright() as p:
        browser = p.chromium.launch(); errors = []
        def device(width=360):
            page = browser.new_context(timezone_id="Europe/Oslo", viewport={"width": width, "height": 780}).new_page()
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.goto(url); page.wait_for_timeout(900)
            return page
        a = device()

        # Simple Calories import, repeat import and export
        a.evaluate("t => importText(t)", CSV)
        assert a.evaluate("S.log.map(e => e.date)") == ["2026-01-10", "2026-01-10"]
        a.evaluate("t => importText(t)", CSV)
        assert a.evaluate("S.log.length") == 2 and a.evaluate("S.goal") == 2000
        out = a.evaluate("simpleCSV()")
        assert all(line in out.split("\n") for line in CSV.strip().split("\n"))

        # Meals tab only manages
        a.click("nav [data-v=Meals]"); a.click("[data-a=newmeal]")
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
        assert status(url, json.dumps({"rev": 0, "data": {"foods": [], "meals": [], "log": []}}).encode()) == 409
        for page in (a, b):
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert not errors, errors
        browser.close()

if __name__ == "__main__":
    main()
