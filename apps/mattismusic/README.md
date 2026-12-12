# MattisMusic

A self-hosted music server: your own library in the browser and in phone apps. It runs [Navidrome](https://www.navidrome.org/) in Docker and is reachable only inside the tailnet.

| What | Location |
|---|---|
| Music files | `~/music` on the server, read-only to Navidrome |
| Accounts, playlists, favourites, play counts | `~/mattismusic/data` |
| Daily database backups (last 7) | `~/mattismusic/data/backups` |
| Container | `mattismusic`, on 127.0.0.1:4533 |
| Settings | `.env` in this folder (not committed) |

## Setup

Commands run **on the server** unless the step says otherwise.

### 1. Get the files and make the folders

```bash
cd ~/homelab-optiplex-5090
git pull
df -h /                      # free space: needs well over the size of your music
mkdir -p ~/music ~/mattismusic/data
cd apps/mattismusic
cp .env.example .env
id                           # note uid and gid
nano .env                    # replace <user>, check uid and gid
```

Make the folders before starting the container. Otherwise Docker creates them owned by root and Navidrome cannot use them.

### 2. Start it and create your account

```bash
sudo docker compose up -d
sudo docker compose ps       # STATUS should say Up
sudo tailscale serve --bg --https=8443 http://127.0.0.1:4533
tailscale serve status
```

Open the address ending in `:8443` from `tailscale serve status`. **The first visitor creates the admin account**, so do this right away and use a long password.

### 3. Copy your music (the computer that has it)

That computer must be able to reach the server: install Tailscale on it and sign in with the same account.

Start with two albums. On Linux or macOS, change the two paths to your album folders, without a `/` at the end:

```bash
rsync -avh --progress --chmod=D755,F644 "/path/to/Album one" "/path/to/Album two" mattis@optiplex-5090:music/
```

On Windows, in PowerShell:

```powershell
scp -r "C:\path\to\Album one" "C:\path\to\Album two" mattis@optiplex-5090:music/
```

Later, copy the whole library the same way. With `rsync`, give the music folder with a `/` at the end; if it stops, run the same command again and it continues. 60 to 80 GB over Wi-Fi can take hours, so keep the computer awake.

Navidrome looks for new music every hour. To scan now, use the activity button at the top right of the web page.

**Keep your original files.** This copy is not a backup.

### 4. Phone

1. Install the Tailscale app and sign in with the same account as the server.
2. Install a music app. On iPhone, [Amperfy](https://apps.apple.com/us/app/id1530145038) is free and can download music for offline use. For Android and other choices, see [Navidrome's app list](https://www.navidrome.org/apps/).
3. In the app, enter the `:8443` address (with `https://`), your username and password.

The web page itself still calls itself Navidrome. To get the MattisMusic name on your phone's home screen, open the address in Safari, choose Share, then Add to Home Screen, and type the name.

## Tags and playlists

Navidrome sorts by the tags inside each file (artist, album, title, track number), not by folder or file names. If albums look split or wrong, fix the tags on your computer with [MusicBrainz Picard](https://picard.musicbrainz.org/) and copy again.

Make playlists in the web page or the phone app. `.m3u` playlist files inside the music folder are imported too, if the paths in them match the files. Spotify playlists do not come across by themselves.

## Updating

Read the [release notes](https://github.com/navidrome/navidrome/releases), change the version in `compose.yaml`, push, then:

```bash
cd ~/homelab-optiplex-5090 && git pull
cd apps/mattismusic
sudo docker compose up -d
```

## Troubleshooting

```bash
cd ~/homelab-optiplex-5090/apps/mattismusic
sudo docker compose ps
journalctl -t mattismusic -n 50
ls -ln ~/music ~/mattismusic     # the owner should match the uid in .env
```

## Notes

- Not public: this uses Tailscale Serve, not Funnel. Do not add it to Funnel without reviewing its security first.
- `tailscale serve reset` and `tailscale funnel reset` remove this address too. Run the `tailscale serve` command in step 2 again.
- The backups are on the same disk. Copy `~/mattismusic/data/backups` to another machine now and then, and keep it private. Restoring is described in the [backup documentation](https://navidrome.org/docs/usage/admin/backup/).
