# Running MattisMotors

Looking after the server. For what the app does and first-time setup, see the [README](../README.md).

## Where things live

| What | Location |
|---|---|
| Code and car list | this repository, `apps/mattismotors/` |
| Photos | `~/mattismotors/photos` on the server (never commit these) |
| Container | `mattismotors`, on 127.0.0.1:8090 |
| Settings | `.env` in this folder (not committed) |

## Photos

Downloaded photos are in `auto/<car>/` inside the photo folder. Each car's page shows the car's file name.

| To | Do this |
|---|---|
| Use your own photo | Save it as `<car>.jpg` in the photo folder. Add more as `<car>_2.jpg`, `<car>_3.jpg`. They replace the downloaded ones for that car |
| Remove a bad photo | Delete the file in `auto/<car>/` |
| Download a car again | Delete the whole `auto/<car>/` folder, then restart. Change the car's `search` text first to get other results |
| Stop downloading | Set `FETCH_PHOTOS` to `"0"` in `compose.yaml` |

From the laptop:

```bash
scp nissan-skyline-r34.jpg mattis@optiplex-5090:mattismotors/photos/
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

Edit the file, commit and push, then run `git pull` on the server and reload the page. No rebuild is needed. New cars get photos within the hour, or at once after a restart. Renaming a car changes its photo file name.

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
| `photos folder is not writable ...` | the uid or gid in `.env` does not match the folder owner |

## Security

There is no login: anyone who can reach the address can view the site, and nothing can be changed from it. It uses Tailscale Serve, not Funnel. Do not add it to Funnel without reviewing its security first. `tailscale serve reset` and `tailscale funnel reset` remove this address too; run the `tailscale serve` command from the [README](../README.md#2-start-it) again.
