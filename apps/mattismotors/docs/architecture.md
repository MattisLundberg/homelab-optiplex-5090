# Architecture

| Part | Technology |
|---|---|
| App | `index.html`, `style.css`, `app.js`. Plain HTML, CSS and JavaScript, no framework, no build step. Fonts come from Google Fonts, with system fonts as fallback |
| Server | `server.py`: Python 3 standard library |
| Photo download | `fetcher.py`: Wikimedia Commons API |
| Car list | `catalog/cars.csv`, read on every request |
| Process | Docker container (`Dockerfile`, `compose.yaml`), see [operations.md](operations.md) |

## Server

`server.py` serves `index.html`, `style.css`, `app.js` (the `STATIC` list), images under `/photos/`, and `/api/cars`, which returns the car list with each car's photos. A new static file must be added to `STATIC` and to the `Dockerfile`.

## Photos

A background thread downloads photos for cars that have neither your own photo nor an `auto/<car>/meta.json`, then looks again every hour. `meta.json` holds author, licence and source, and marks the car as done even when nothing was found. Search results are filtered to landscape JPEG and PNG files at least 800 px wide, and file names suggesting interiors, engines, models or wrecks are skipped. The filter only sees file names, so some wrong photos get through.
