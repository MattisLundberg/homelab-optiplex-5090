# Architecture

| Part | Technology |
|---|---|
| App | `index.html` (page skeleton), `style.css` and `app.js`, plus `sw.js`, the manifest and the icons (see [Offline and install](#offline-and-install)). Plain HTML, CSS and JavaScript, no framework, no build step, no external libraries |
| Server | `server.py`: Python 3 standard library |
| Server storage | `data/users/<name>/data.json` |
| Accounts | `auth.py`, managed with `manage_users.py` |
| Device storage | `localStorage`: `mattismat.user`, `mattismat.v1.<name>`, `mattismat.sync.<name>` |
| Process | systemd, listening on 127.0.0.1:8080 |
| Access | Tailscale Serve (HTTPS) |

## Code map (`app.js`)

`index.html` holds only the empty page structure (`#app`, `#fab`, `#sheet`, `#toast`, `#login`). `server.py` serves exactly `/`, `/index.html`, `/style.css`, `/app.js`, `/sw.js`, the manifest and the icons (the `STATIC` list), and the CSP allows scripts only from the same origin (no inline scripts). A new static file must be added to `STATIC` in `server.py`, to `deploy.sh`, to the `Dockerfile` and to the test copy list.

First half of `app.js`: the app.

- `seed()` defaults for a new install
- `render()` the four tabs (Today, Foods, Progress, Settings); Foods has a Meals and an Ingredients view (`fv`, remembered in `localStorage`); Progress has a Week summary (`weekView()`) and the Weight view (`drawChart()`); the Week summary reads the same data as the calendar, so a day counts as on goal by the goal period of that day; `calendar()` week and month views
- `sheet()` the add and edit screens, driven by the `ui` object (`ui.manage` means opened from the Foods tab)
- `A` object: every button action, wired through `data-a` attributes
- `change(message, fn)` mutate, save, re-render, offer undo
- `simpleCSV()` / `importSimple()` Simple Calories layout; `importText()` other CSV and JSON backups

Second half of `app.js`: sync and accounts. It wraps `save` and `render`. The account with `owner: true` (created with `--adopt-existing`) takes over data a device stored before accounts existed.

## Data model

```text
{ goals:   [{id, from: "YYYY-MM-DD", kcal, p, bulk?, w?, tw?}],   // periods; id = from; bulk: true = reach at least, absent = stay under; a day uses the latest period with from <= day, the earliest one if none; "1970-01-01" is the start
  weights: [{id, date: "YYYY-MM-DD", kg}],          // id = date, one per date
  water:   [{id, date: "YYYY-MM-DD", ml}],          // id = date, one total per day; shown on every day while `prefs.water` is on
  // goal fields: w = daily water goal in ml (left out when there is none), tw = goal weight in kg
  prefs:   {water: bool, protein: bool},                // master switches (Settings, Goals); water = card and goal, protein = the protein goal only. Data without prefs is migrated in norm(): water is on when the newest period had w, protein is on
  foods: [{id, fav?, name, basis: "100g"|"100ml"|"unit", unit, grams, kcal, p, c, f}],   // "Ingredients" in the UI; grams = g or ml in one unit
  meals: [{id, fav?, name, items: [ {fid, amt, mode: "g"|"ml"|"unit"} | {name, kcal, p, c, f} ]}],
  log:   [{id, date: "YYYY-MM-DD", slot, name, detail, kcal, p, c, f, fid?, mid?, mult?, per?, amt?, mode?, t?}] }
// older data with `goal` and `pgoal` is migrated by `norm()` into one period that starts at "1970-01-01"
// mid entries (saved meals) keep mult = servings and per = values for one serving, so servings can be edited later
```

Log entries store their own nutrition values, so editing an ingredient does not rewrite history.

## API

| Request | Result |
|---|---|
| `GET /` | the app |
| `POST /api/login` `{name, pin}` | sets the session cookie; `{user, owner}`, or 401, or 429 when locked |
| `POST /api/logout` `{}` | ends the session |
| `POST /api/pin` `{current, pin}` | changes the PIN and issues a new cookie; 400 unacceptable PIN, 401 no session, 403 wrong current PIN, 429 locked |
| `GET /api/data` | `{rev, data, user}`, or 401; `data` is null for a new user |
| `GET /api/data?rev=N` | `{rev, user, unchanged: true}` if the server is still at revision N, otherwise as above |
| `PUT /api/data` `{user, rev, data}` | `{rev}`; 401, 403 if `user` is not the session user, 409 if stale |

POST and PUT require `Content-Type: application/json`. Request bodies may be gzip-compressed (`Content-Encoding: gzip`, inflated size capped at 5 MB) and responses over 1 KB are gzip-compressed when the browser accepts it.

Account files are changed only inside `auth.guard()` (thread lock plus a file lock), because both the server and `manage_users.py` write them. This needs Linux or macOS.

## Sync

The client does a three-way merge per item (last synced copy, local, server), then writes back. It runs after changes, when the app becomes visible, when the network returns and every 15 seconds. It waits while an add or edit screen is open. If the same item changed on two devices, one version wins.

Top-level keys other than `foods`, `meals`, `log`, `goals`, `weights`, `water` and `prefs` are **dropped by the merge** (`prefs` is merged per switch: the local value wins if it changed since the last sync). Extend `merge()` when adding new data. `server.py` refuses (400) a PUT that lacks any of these six lists, so a page from before version 3.0.0 cannot overwrite goals, weights or water; reload it. New fields inside a goal period (`bulk`, `w`, `tw`) are built by `goalObj()`, which every place that writes a period uses, so none of them is lost when a period is edited or imported.

## Offline and install

`sw.js` is a service worker that keeps `index.html`, `style.css` and `app.js` on the device. It is network first (with a 4 second timeout when a kept copy exists), so a normal visit always gets the newest files. When the server cannot be reached the kept copies start the app, which then works on the local data and syncs when the network returns. It never touches `/api/`. The first visit after an update installs the worker, so offline start works from the second load.

`manifest.webmanifest` and the icons make the app installable: Chrome on Android offers **Install app**, and iPhone uses `apple-touch-icon.png` for **Add to Home Screen**. All icons come from `icon.svg`; the PNGs are rendered from it (`rsvg-convert -w 192 icon.svg -o icon-192.png`). The artwork keeps everything inside the middle 80% so the 512 px file also works as the maskable icon. Installing on phones is described in the [README](../README.md#install-on-a-phone).

**iPhone status bar.** A home-screen web app on iOS 26 and later draws a system blur (Liquid Glass) where content scrolls under the clock and battery. Pages cannot switch it off. What has been tried, newest first:

- 3.2.2: no `viewport-fit=cover` in the viewport meta, so the page is laid out below the status bar instead of under it and nothing scrolls under it. Side effect: `env(safe-area-inset-*)` is 0, so the tab bar sits just above the home indicator. Not confirmed on a device; if it does not help, restore `viewport-fit=cover`.
- 3.2.1: `#topcover`, a real fixed element as tall as the top inset with a solid background. WebKit hides the blur when it finds an opaque, fixed, nearly full-width box 4 px below the top centre. Keep it a real element, without `pointer-events:none` or `backdrop-filter`. It has no height without cover, so it does nothing in 3.2.2 but is harmless.
- 3.1.0: the same idea as a `::before` with `pointer-events:none`, which WebKit most likely skips.

Do not add `apple-mobile-web-app-status-bar-style: black-translucent`; it brings the blur back. The sources are third-party write-ups, not Apple documentation, and only an iPhone shows whether a change works.

Adding an app file means adding it to `STATIC` in `server.py`, to `FILES` in `sw.js` if it should work offline, and to the Dockerfile, `deploy.sh` and the test copy list in `tests/test_app.py`.

## Compatibility code

`pantrylog.*` and unsuffixed `mattismat.*` localStorage keys and the `50414E54` ID prefix in CSV exports come from the app's first name (Pantry Log). The ID prefix must stay so old exports are still recognised. The localStorage fallbacks can be removed once every device has loaded the app since the rename.

## Data size and sync cost

Measured on 615 real entries (84 days): 117 KB as JSON, about 27 KB compressed, roughly 190 bytes per entry. That is around 500 KB per year, so the 5 MB limit is about nine years away.

- Every open device asks the server "anything new since revision N?" every 15 seconds. Unchanged, the answer is about 70 bytes; the full data is only downloaded after a change.
- A change uploads the whole data, compressed (about 27 KB at this size).
- Old days stay editable. Storing less detail for old entries would save little (compression already handles repeated fields) and would lose amounts and times.
- When the data passes about 2 MB, split the log into one file per month, load the recent months and fetch older ones on demand, and send only the months that changed. Extend `merge()` and the API together, and add a data version number for the migration.
