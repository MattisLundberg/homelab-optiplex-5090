# Running MattisMotors

Looking after the server. For what the app does and first-time setup, see the [README](../README.md).

## Where things live

| What | Location |
|---|---|
| Code and car list | this repository, `apps/mattismotors/` |
| Photos | `~/mattismotors/photos` on the server (never commit these) |
| Container | `mattismotors`, on 127.0.0.1:8090 |
| Personal settings | `.env` in this folder (not committed) |
| Other settings | `compose.yaml` |

## Settings

| Setting | Where | Meaning |
|---|---|---|
| `MATTISMOTORS_PHOTOS` | `.env` | Photo folder on the server |
| `MATTISMOTORS_UID`, `MATTISMOTORS_GID` | `.env` | User the container runs as; must match the owner of the photo folder |
| `MATTISMOTORS_CONTACT` | `.env` | Email sent to Wikimedia with downloads |
| `SITE_TITLE` | `compose.yaml` | Heading on the front page |
| `PHOTOS_PER_CAR` | `compose.yaml` | Photos downloaded per car. Applies to new downloads only |
| `FETCH_PHOTOS` | `compose.yaml` | `"0"` turns downloading off |

After changing a setting, run `sudo docker compose up -d`. Make changes to `compose.yaml` in the repository, so that `git pull` keeps working.

## Photos

Downloaded photos are in `auto/<car>/` inside the photo folder. Each car's page shows the car's file name.

| To | Do this |
|---|---|
| Use your own photo | Save it as `<car>.jpg` in the photo folder. Add more as `<car>_2.jpg`, `<car>_3.jpg`. They replace the downloaded ones for that car |
| Remove a bad photo | Delete the file in `auto/<car>/` |
| Download a car again | Delete the whole `auto/<car>/` folder, then restart. Change the car's `search` text first to get other results |
| Stop downloading | Set `FETCH_PHOTOS` to `"0"`, see [Settings](#settings) |

From the laptop:

```bash
scp nissan-skyline-r34.jpg mattis@optiplex-5090:mattismotors/photos/
```

Your own photos can be `.jpg`, `.jpeg`, `.png`, `.webp`, `.gif` or `.avif`. They exist only on the server, so keep the originals. To copy the whole photo folder to the laptop:

```bash
scp -r mattis@optiplex-5090:mattismotors/photos ~/mattismotors-backup
```

Downloaded photos belong to their authors. Keep the credit line on the site.

## Car list

`catalog/cars.csv` is semicolon separated, one car per line:

| Column | Meaning |
|---|---|
| `make`, `model` | Shown on the site. Together they give the photo file name |
| `years`, `engine`, `power`, `drive`, `note` | Shown on the car's page |
| `search` | What to search for on Wikimedia Commons |

The specs were written from general knowledge and have not been checked against sources. Many cars had several engines; one typical or top version, or a range, is shown.

To change a car, edit its line, then [publish the change](#publish-the-change). Renaming a car changes its photo file name.

### Add a car

1. On the laptop, run `git pull` in the repository, then open `apps/mattismotors/catalog/cars.csv` in a text editor.
2. Add one line, next to the other cars of the same make, with the fields in this order:

```text
make;model;years;engine;power;drive;search;note
```

For example:

```text
Volvo;850 R;1996–1997;2.3 L turbo inline-5;250 PS;FWD;Volvo 850 R;The flying brick.
```

- Only `make` and `model` are required. Keep the semicolons for fields you leave empty: `Volvo;850 R;;;;;;`
- An empty `search` uses the make and model.
- Do not use semicolons inside a field.
- Spell the make the same way as on the other lines, or it counts as a new make.
- A new make needs no other changes; it gets its own filter button.
- The order of the lines is the order in the Showroom.

3. [Publish the change](#publish-the-change).

To remove a car, delete its line. Its photos stay in the photo folder until you delete them.

### Publish the change

On the laptop:

```bash
cd ~/homelab-optiplex-5090
git add apps/mattismotors/catalog/cars.csv
git commit -m "Update car list"
git push
```

On the server:

```bash
cd ~/homelab-optiplex-5090 && git pull
```

Reload the page. No rebuild is needed. New cars get photos within the hour; to get them at once:

```bash
cd ~/homelab-optiplex-5090/apps/mattismotors
sudo docker compose restart
```

## Updating

```bash
cd ~/homelab-optiplex-5090 && git pull
cd apps/mattismotors
sudo docker compose up -d --build
```

## Troubleshooting

```bash
cd ~/homelab-optiplex-5090/apps/mattismotors
sudo docker compose ps
journalctl -t mattismotors -n 50
ls -ln ~/mattismotors          # the owner should match the uid in .env
sudo docker compose restart
```

| Log line | Meaning |
|---|---|
| `photos: <car>: 4` | four photos downloaded for that car |
| `photos: <car>: 0` | nothing suitable found; change its `search` text |
| `photos: <car>: failed: ...` | download error; it is tried again later |
| `photos: too many failures in a row, pausing` | check the server's internet connection; retried after 10 minutes |
| `cars.csv: ...` | the car list could not be read; check the last edit |
| `photos folder is not writable ...` | the uid or gid in `.env` does not match the folder owner |

## Security

- There is no login: anyone who can reach the address can view every page and photo. Nothing can be changed from the site.
- The server is Python's `http.server`, which is not designed for hostile traffic, and it has no timeout for stalled connections. Someone can probably make it slow or unavailable.
- It has had no independent security review.
- `tailscale serve reset` and `tailscale funnel reset` remove this address too. Set it up again afterwards.

## Public access with Funnel

The [setup](../README.md#2-start-it) uses Tailscale Serve, which keeps the site inside the tailnet. Funnel makes it public. It only works on ports 443, 8443 and 10000, and MattisMat and MattisMusic use the first two, so MattisMotors takes 10000.

Before turning it on, check your own photos for license plates, your home and people.

```bash
sudo tailscale serve --https=8444 off
sudo tailscale funnel --bg --https=10000 http://127.0.0.1:8090
tailscale funnel status
```

Test from a phone with Tailscale **off**, on the address ending in `:10000`. To go back:

```bash
sudo tailscale funnel --https=10000 off
sudo tailscale serve --bg --https=8444 http://127.0.0.1:8090
```

All apps on the server share one hostname, so someone with the public address can also try the other ports. They only get an answer on ports that `tailscale funnel status` lists. Funnel traffic has a bandwidth limit.
