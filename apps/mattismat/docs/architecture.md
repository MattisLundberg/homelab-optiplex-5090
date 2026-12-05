# Architecture

| Part | Technology |
|---|---|
| App | `index.html`: plain HTML, CSS and JavaScript, no framework, no build step, no external libraries |
| Server | `server.py`: Python 3 standard library |
| Server storage | `data/data.json` next to `server.py` |
| Device storage | `localStorage`: `mattismat.v1` (data), `mattismat.sync` (last synced copy) |
| Process | systemd, listening on 127.0.0.1:8080 |
| Access | Tailscale Serve (HTTPS) |

## Code map (`index.html`)

First `<script>`: the app.

- `seed()` defaults for a new install
- `render()` the four tabs; `calendar()` week and month views
- `sheet()` the add and edit screens, driven by the `ui` object (`ui.manage` means opened from Meals or Ingredients)
- `A` object: every button action, wired through `data-a` attributes
- `change(message, fn)` mutate, save, re-render, offer undo
- `simpleCSV()` / `importSimple()` Simple Calories layout; `importText()` other CSV and JSON backups

Second `<script>`: sync. It wraps `save` and `render`.

## Data model

```text
{ goal, pgoal,
  foods: [{id, name, basis: "100g"|"unit", unit, grams, kcal, p, c, f}],   // "Ingredients" in the UI
  meals: [{id, name, items: [ {fid, amt, mode: "g"|"unit"} | {name, kcal, p, c, f} ]}],
  log:   [{id, date: "YYYY-MM-DD", slot, name, detail, kcal, p, c, f, fid?, mid?, amt?, mode?, t?}] }
```

Log entries store their own nutrition values, so editing an ingredient does not rewrite history.

## API

| Request | Result |
|---|---|
| `GET /` | the app |
| `GET /api/data` | `{rev, data}`; `data` is null on a new server |
| `PUT /api/data` with `{rev, data}` as `application/json` | `{rev}`, or 409 if `rev` is stale |

## Sync

The client does a three-way merge per item (last synced copy, local, server), then writes back. It runs after changes, when the app becomes visible, when the network returns and every 15 seconds. It waits while an add or edit screen is open. If the same item changed on two devices, one version wins.

Top-level keys other than `goal`, `pgoal`, `foods`, `meals` and `log` are **dropped by the merge**. Extend `merge()` when adding new data.

There is no service worker: an open page works offline and syncs later, but loading the app needs the server.

## Compatibility code

`pantrylog.*` localStorage keys, the old `pantry-log` service handling in `install.sh` and the `50414E54` ID prefix in CSV exports come from the app's first name. The ID prefix must stay so old exports are still recognised.
