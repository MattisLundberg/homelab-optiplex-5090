# MattisMedia

MattisMedia is an *arr media stack: automated movies, TV, music and ebooks, hosted with Jellyfin. Runs as its own Docker Compose project, separate from MattisMat and the Minecraft stack.

> **Status: prepared, not deployed.** The stack is waiting for a VPN subscription. Do not run `docker compose up` until `.env` has the VPN details, because qBittorrent only starts behind gluetun. To try the hosting side early, `docker compose up -d jellyfin` starts Jellyfin alone.

## What runs

| Service | Purpose | Port |
| --- | --- | --- |
| Prowlarr | Manages indexers once, syncs them to the managers | 9696 |
| Sonarr | TV shows | 8989 |
| Radarr | Movies | 7878 |
| Lidarr | Music | 8686 |
| Bindery | Ebooks (replaces Readarr, which was retired in June 2025), also serves OPDS | 8787 |
| qBittorrent | Download client, runs inside the VPN | 8081 |
| gluetun | VPN container that qBittorrent shares | none |
| FlareSolverr | Cloudflare helper for some indexers | internal |
| Jellyfin | Streams movies, TV and music | 8096 |
| Seerr | Request page for movies and TV (successor to Overseerr and Jellyseerr) | 5055 |

Port 8080 is taken by MattisMat, which is why qBittorrent uses 8081.

By default every port is bound to `127.0.0.1`. See [network and remote access](../../infrastructure/network-and-remote-access.md) for Tailscale and the exposure model.

## Before you start

1. Docker and Docker Compose are installed, and your user is in the `docker` group.
2. You have a WireGuard config or OpenVPN login from a VPN provider that allows torrenting. Gluetun's [provider list](https://github.com/qdm12/gluetun-wiki/tree/main/setup/providers) shows the fields each one needs.
3. The second disk is mounted at `/mnt/storage` with `media/` and `backups/` folders. Confirm that `media/` and `backups/` are plain folders on that one disk and not separate mounts: `findmnt -T /mnt/storage/media` and `findmnt -T /mnt/storage/backups` should show the same source.

Everything under `DATA_ROOT` (`/mnt/storage`) must be on **one filesystem**. That is what lets Sonarr, Radarr and Lidarr hardlink finished downloads into the library. The apps will also see `backups/` inside `/data`, so never add it as a root folder.

## Setup

```bash
cd apps/mattismedia
cp .env.example .env
nano .env                      # PUID/PGID, DATA_ROOT, VPN details

# Folder layout. media/ already exists, so existing files are left alone.
sudo mkdir -p /mnt/storage/torrents/{movies,tv,music,books}
sudo mkdir -p /mnt/storage/media/{movies,tv,music,books}
sudo chown -R "$(id -u):$(id -g)" /mnt/storage/torrents /mnt/storage/media

getent group render             # put the number in RENDER_GID

docker compose up -d
docker compose ps
```

Check the VPN is working before adding any indexers. The two addresses must differ:

```bash
curl -s https://ifconfig.me; echo
docker exec qbittorrent curl -s https://ifconfig.me; echo
```

## First-run configuration

Order matters. Container-to-container addresses use the service name, not `localhost`.

1. **qBittorrent** (`:8081`). The first-run password is printed by `docker compose logs qbittorrent`. Set a new one. Under Options > Downloads set the default save path to `/data/torrents`. Under Options > Advanced, bind to the `tun0` interface as an extra safety net.
2. **Prowlarr** (`:9696`). Add your indexers. Add FlareSolverr under Settings > Indexers with host `http://flaresolverr:8191`. Then add Sonarr, Radarr and Lidarr under Settings > Apps (Prowlarr server `http://prowlarr:9696`, app URLs such as `http://sonarr:8989`, API keys from each app's Settings > General).
3. **Sonarr, Radarr, Lidarr.** In each:
   - Settings > Download Clients: add qBittorrent with host `gluetun`, port `8081`, and a category (`tv`, `movies`, `music`).
   - Settings > Media Management: add the root folder `/data/media/tv`, `/data/media/movies` or `/data/media/music`. Make sure hardlinks are enabled ("Use Hardlinks instead of Copy").
   - Quality profiles: the [TRaSH Guides](https://trash-guides.info/) have ready-made recommendations.
4. **Bindery** (`:8787`). Create the admin account, add the Prowlarr or indexer connection, and add qBittorrent (host `gluetun`, port `8081`, category `books`). Downloads land in `/data/torrents/books` and are imported into `/data/media/books`.
5. **Jellyfin** (`:8096`). Run the setup wizard and add libraries from `/data/media/movies`, `/data/media/tv` and `/data/media/music`. Under Dashboard > Playback, enable VAAPI or QuickSync hardware acceleration.
6. **Seerr** (`:5055`). Sign in with Jellyfin, then connect Sonarr (`http://sonarr:8989`) and Radarr (`http://radarr:7878`) so requests flow straight into them.

## Reading ebooks

Bindery exposes an OPDS catalogue at `http://<host>:8787/opds`. Point an e-reader app that supports OPDS (KOReader, Moon+ Reader, Librera) at it, or add a web reader such as Kavita later.

## Remote access

Use Tailscale Serve rather than opening ports on your router. Each web UI needs its own HTTPS port on the tailnet, for example:

```bash
sudo tailscale serve --bg --https=8443 8096    # Jellyfin
sudo tailscale serve --bg --https=8444 5055    # Seerr
tailscale serve status
```

Keep Sonarr, Radarr, Lidarr, Prowlarr, Bindery and qBittorrent private. Only Jellyfin and Seerr need to be reachable by other people, and sharing them means adding those friends to your tailnet or using Tailscale node sharing.

## Updating and backups

```bash
docker compose pull
docker compose up -d
docker image prune
```

Everything worth backing up is in `config/` (the media itself is large and replaceable). Stop the stack first for a clean copy, and store it on the backup folder:

```bash
docker compose stop
mkdir -p /mnt/storage/backups/mattismedia
tar czf /mnt/storage/backups/mattismedia/mattismedia-config-$(date +%F).tar.gz config/
docker compose start
```

## Known rough edges

- **Lidarr** depends on MusicBrainz metadata and its metadata server has been unreliable since 2025. If searching for artists fails, check the Lidarr and Servarr wiki for the current workaround.
- **Bindery** is young (first released in 2026). If it does not suit you, Chaptarr, LazyLibrarian and Livrarr are the other active options.
- **Seerr** does not handle music or books. Add those through Lidarr and Bindery directly.
- **Wi-Fi.** The server is on Wi-Fi today. It works, but moving to the Ethernet port (already on the open-items list) will help with large downloads and streaming.
