# Architecture

| Part | Technology |
|---|---|
| App | `index.html` (page skeleton), `style.css` and `app.js`, plus `sw.js`, the manifest and the icons (see [Offline and install](#offline-and-install)). Plain HTML, CSS and JavaScript, no framework, no build step, no external libraries |
| Server | `server.py`: Python 3 standard library |
| Server storage | `data/users/<name>/data.json` |
| Accounts | `auth.py`, managed with `manage_users.py` |
| Device storage | `localStorage`: `mattismat.user`, `mattismat.v1.<name>`, `mattismat.sync.<name>` |
| Process | Docker container (`Dockerfile`, `compose.yaml`), listening on 127.0.0.1:8080; see [operations.md](operations.md) |
| Access | Tailscale Serve (HTTPS) |

## Code map (`app.js`)

`index.html` holds only the empty page structure (`#app`, `#fab`, `#sheet`, `#toast`, `#login`). `server.py` serves exactly `/`, `/index.html`, `/style.css`, `/app.js`, `/sw.js`, the manifest and the icons (the `STATIC` list), and the CSP allows scripts only from the same origin (no inline scripts). A new static file must be added to `STATIC` in `server.py`, to `deploy.sh`, to the `Dockerfile` and to the test copy list.

First half of `app.js`: the app.

- `seed()` defaults for a new install
- `render()` the four tabs (Today, Foods, Progress, Settings); Foods has a Meals, an Ingredients and a Shared view (`fv`, remembered in `localStorage`; the Shared list is fetched when that view opens and is not kept offline); Progress has a Week summary (`weekView()`) and the Weight view (`drawChart()`); the Week summary reads the same data as the calendar, so a day counts as on goal by the goal period of that day; `calendar()` week and month views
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
| `GET /api/shared` | `{meals: [{id, name, kcal, p, c, f, by, at, mine}]}`, newest first, or 401 |
| `POST /api/shared` `{name, kcal, p, c, f}` | adds a Shared meal, `{id}`; 400 invalid, 401, 409 name already shared (any case), 429 list full |
| `POST /api/shared/delete` `{id}` | removes one of your own; 401, 404 if it does not exist or is not yours |

POST and PUT require `Content-Type: application/json`. Request bodies may be gzip-compressed (`Content-Encoding: gzip`, inflated size capped at 5 MB) and responses over 1 KB are gzip-compressed when the browser accepts it.

### Shared meals

One list for the whole server in `data/shared.json` (`{rev, meals}`), written atomically inside `auth.guard()` like the account files, so the nightly backup includes it. An entry is a copy of the totals for one portion (name up to 60 characters, kcal, protein, carbs and fat), flattened from the ingredients, with the sharer's account name (`by`, always taken from the session) and the date. Saving one in the app creates an ordinary meal with a single typed line, so it never changes or follows the shared entry. Only the sharer can remove an entry in the app; the server owner can list and remove any with `manage_users.py shared list` and `shared remove ID`. Limits and abuse notes are in [security.md](security.md#limits).

Account files are changed only inside `auth.guard()` (thread lock plus a file lock), because both the server and `manage_users.py` write them. This needs Linux or macOS.

## Sync

The client does a three-way merge per item (last synced copy, local, server), then writes back. It runs after changes, when the app becomes visible, when the network returns and every 15 seconds. It waits while an add or edit screen is open. If the same item changed on two devices, one version wins.

Top-level keys other than `foods`, `meals`, `log`, `goals`, `weights`, `water` and `prefs` are **dropped by the merge** (`prefs` is merged per switch: the local value wins if it changed since the last sync). Extend `merge()` when adding new data. `server.py` refuses (400) a PUT that lacks any of these six lists, so a page from before version 3.0.0 cannot overwrite goals, weights or water; reload it. New fields inside a goal period (`bulk`, `w`, `tw`) are built by `goalObj()`, which every place that writes a period uses, so none of them is lost when a period is edited or imported.

## Offline and install

`sw.js` is a service worker that keeps `index.html`, `style.css` and `app.js` on the device. It is network first (with a 4 second timeout when a kept copy exists), so a normal visit always gets the newest files. When the server cannot be reached the kept copies start the app, which then works on the local data and syncs when the network returns. It never touches `/api/`. The first visit after an update installs the worker, so offline start works from the second load.

`manifest.webmanifest` and the icons make the app installable: Chrome on Android offers **Install app**, and iPhone uses `apple-touch-icon.png` for **Add to Home Screen**. All icons come from `icon.svg`; the PNGs are rendered from it (`rsvg-convert -w 192 icon.svg -o icon-192.png`). The artwork keeps everything inside the middle 80% so the 512 px file also works as the maskable icon. Installing on phones is described in the [README](../README.md#install-on-a-phone).

**Start screens.** Android builds its start screen from the manifest (the icon on `background_color`). iPhone does not: it shows nothing but a blank screen until the page loads, unless the page offers an `apple-touch-startup-image` for the exact screen size. `index.html` lists 11 portrait sizes (iPhone SE/8 up to the 16 and 17 Pro Max), each with a media query on `device-width`, `device-height` and `-webkit-device-pixel-ratio`, and the PNGs are in `splash/`, named by their pixel size. They show the icon artwork (the ring and the M, without its square background) on the app's navy background, in about half the screen width, so they look like the Android start screen but do not animate. They are listed in `SPLASH` in `server.py`, copied by the `Dockerfile` and `deploy.sh`, and checked by the test (the file must be exactly the size its media query asks for). To add a phone, add its size to the `index.html` list, `SPLASH` and the table of sizes, and render a new PNG the same way. iOS reads the images when the app is added to the Home Screen, so an existing install needs to be removed and added again. Landscape and iPad are not covered. The server sends them uncompressed and cacheable (`Cache-Control: public`), unlike the rest of the app, in case iOS does not accept a gzipped or `no-store` start image. If iOS still shows a blank screen on launch, the first thing to check is whether the app was removed and added again after the update.

**iPhone status bar blur (accepted).** On iOS 26 and later, a home-screen web app gets a system blur (Liquid Glass) under the clock and battery, and it reaches about twice as far down as the notch. Pages cannot switch it off or change its height. Tried and given up in 3.1.0 to 3.2.2: a solid strip at the top (as a `::before` and as a real fixed element), removing `viewport-fit=cover`, and starting the page lower. None helped or was wanted, and all were removed in 3.2.3. The owner decided to live with it; do not spend more time on it. The viewport meta keeps `viewport-fit=cover` and `:root` pads the top by the safe-area inset.

Adding an app file means adding it to `STATIC` in `server.py`, to `FILES` in `sw.js` if it should work offline, and to the Dockerfile, `deploy.sh` and the test copy list in `tests/test_app.py`.

## Compatibility code

The `50414E54` ID prefix in CSV exports comes from the app's first name (Pantry Log) and must stay, so old exports are still recognised. The `pantrylog.*` and unsuffixed `mattismat.*` localStorage keys from before accounts were adopted by the owner's first login; that code was removed in 3.2.4.

## Data size and sync cost

Measured on 615 real entries (84 days): 117 KB as JSON, about 27 KB compressed, roughly 190 bytes per entry. That is around 500 KB per year, so the 5 MB limit is about nine years away.

- Every open device asks the server "anything new since revision N?" every 15 seconds. Unchanged, the answer is about 70 bytes; the full data is only downloaded after a change.
- A change uploads the whole data, compressed (about 27 KB at this size).
- Old days stay editable. Storing less detail for old entries would save little (compression already handles repeated fields) and would lose amounts and times.
- When the data passes about 2 MB, split the log into one file per month, load the recent months and fetch older ones on demand, and send only the months that changed. Extend `merge()` and the API together, and add a data version number for the migration.
