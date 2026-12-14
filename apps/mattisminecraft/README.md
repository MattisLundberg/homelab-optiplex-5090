# MattisMinecraft

A Minecraft Java Edition server for me and a few friends. It runs in Docker with the [itzg/minecraft-server](https://docker-minecraft-server.readthedocs.io/en/latest/) image, with the Fabric mod loader and a whitelist. Friends reach it through Tailscale or through a public Playit address; see [Letting friends in](#letting-friends-in).

| What | Location |
|---|---|
| World, mods, whitelist, server settings | `~/mattisminecraft/data` on the server (never commit this) |
| Containers | `minecraft` (port 25565) and `playit` (the Playit agent) |
| Settings | `compose.yaml` here, and `.env` (not committed; copy `.env.example`) |
| Backups | `/mnt/storage/backups/mattisminecraft/`, made by hand (see [Backups](#backups)) |

Friends' player names are personal data, so they are not in the repository: they live in the data folder and are added with a command.

## Setup

Commands run **on the server**. Docker is already installed there, see [operating system](../../infrastructure/operating-system.md).

```bash
cd ~/homelab-optiplex-5090
git pull
mkdir -p ~/mattisminecraft/data
cd apps/mattisminecraft
cp .env.example .env
id                            # note uid and gid
nano .env                     # check the data path, uid and gid
sudo docker compose up -d
sudo docker compose logs -f   # watch it start; Ctrl+C stops watching, not the server
```

Make the data folder before starting. Otherwise Docker creates it owned by root and the server cannot write the world. The first start downloads the server and creates the world, which takes a few minutes. It is ready when the log says `Done (...)! For help, type "help"`.

**The version is pinned.** `VERSION` in `compose.yaml` is a fixed number, so a restart never upgrades the world; an upgrade cannot be undone. To see what the server runs, look for `Starting minecraft server version` in the log. Change the number only on purpose, and edit it in the repository, not only on the server. Mods only work with the versions they were built for, so upgrade only when all your mods support the new version, and back up first.

To join from your own computer, add a server in Minecraft with the address `optiplex-5090` (works on the tailnet through MagicDNS).

## Commands

Every `docker compose` command works on the app whose folder you are in, so start with `cd ~/homelab-optiplex-5090/apps/mattisminecraft`.

| What | Command |
|---|---|
| Status | `sudo docker compose ps` |
| Logs, follow live | `sudo docker compose logs -f` |
| Restart | `sudo docker compose restart` |
| Stop / start | `sudo docker compose stop` / `sudo docker compose start` |
| Apply changes to `compose.yaml` | `sudo docker compose up -d` |
| Update the image (after changing `VERSION`) | `sudo docker compose pull && sudo docker compose up -d` |
| Memory and CPU | `sudo docker stats` (Ctrl+C to leave) |
| Any server command | `sudo docker compose exec minecraft rcon-cli <command>` |

### A short command for the console

The console line is long. To shorten it, add an alias once, as your normal user. After that, `mcc <command>` works from any folder:

```bash
echo "alias mcc='sudo docker compose -f ~/homelab-optiplex-5090/apps/mattisminecraft/compose.yaml exec minecraft rcon-cli'" >> ~/.bashrc
source ~/.bashrc
mcc list          # who is online
```

The examples below use the short form. Without the alias, write `sudo docker compose exec minecraft rcon-cli` instead of `mcc`.

### Players and whitelist

Only players on the whitelist can join. Tailscale decides who can reach the server, and the whitelist decides who can play.

| What | Command |
|---|---|
| Add a player | `mcc whitelist add Name` |
| Remove a player | `mcc whitelist remove Name` |
| Show the whitelist | `mcc whitelist list` |
| Make someone operator (admin) | `mcc op Name` |
| Remove operator | `mcc deop Name` |
| Who is online | `mcc list` |
| Kick | `mcc kick Name` |
| Ban / unban | `mcc ban Name` / `mcc pardon Name` |
| Say something to everyone | `mcc say Server restarts in 5 minutes` |
| Save the world now | `mcc save-all` |

Use the exact Minecraft name. Names are case-insensitive but spelling must match.

### Game settings

| What | Command |
|---|---|
| Difficulty | `mcc difficulty hard` (`peaceful`, `easy`, `normal`, `hard`) |
| Time | `mcc time set day` |
| Weather | `mcc weather clear` |
| Keep inventory on death | `mcc gamerule keepInventory true` |
| Game mode for a player | `mcc gamemode creative Name` |

Settings that should survive a recreated container (difficulty, player limit, MOTD, memory) belong in `compose.yaml`, not in console commands. The full list of variables is in the [itzg documentation](https://docker-minecraft-server.readthedocs.io/en/latest/variables/).

## Mods

The server runs Fabric. Mods come in three kinds, and it matters where each one goes:

| Kind | Where it goes | Examples |
|---|---|---|
| Client-only | Each player installs it in their own game. Never on the server. | Sodium (better FPS), Iris (shaders), minimaps |
| Server-only | Only on the server. Players can join with plain Minecraft. | Lithium (faster game logic), FerriteCore (less memory) |
| Both sides | On the server **and** in every player's game, same version. | Anything that adds new blocks, items or mobs |

The server installs `fabric-api` and `lithium` from [Modrinth](https://modrinth.com/) on every start (the `MODRINTH_PROJECTS` list in `compose.yaml`). Players who want Sodium install Fabric with the [Fabric installer](https://fabricmc.net/use/installer/) or a launcher such as Modrinth App or Prism Launcher, then put Sodium in their own mods folder. Players without it can still join.

To add a server mod:

1. Find it on Modrinth and check that it supports Fabric and your Minecraft version, and that it is server-side.
2. Add its name from the address (`modrinth.com/mod/<name>`) as a new line under `MODRINTH_PROJECTS`.
3. Make a [backup](#backups), then run `sudo docker compose up -d`. The log shows the download.
4. For a both-sides mod, send your friends the same mod and version.

## Backups

The world is in `~/mattisminecraft/data`. The safest backup stops the server for a moment so the files are consistent. This one goes to the second drive (see [storage](../../infrastructure/storage.md)):

```bash
mkdir -p /mnt/storage/backups/mattisminecraft
cd ~/homelab-optiplex-5090/apps/mattisminecraft
sudo docker compose stop
sudo tar czf /mnt/storage/backups/mattisminecraft/mattisminecraft-$(date +%F).tar.gz -C ~/mattisminecraft data
sudo docker compose start
```

Run it before any version change or mod change. Nothing deletes old backups, so remove ones you do not need (`ls -lh /mnt/storage/backups/mattisminecraft`). Copy one to another computer now and then. There is no automatic backup yet.

To restore: stop the server, move the current `~/mattisminecraft/data` aside, unpack the backup into `~/mattisminecraft`, and start the server again.

## Letting friends in

There are two ways in, and both can be on at the same time: [Tailscale](#tailscale), private and a little more setup for each friend, and [Playit](#playit), a public address that needs nothing installed.

### Tailscale

Friends connect through Tailscale machine sharing, which gives each of them access to the server only, from their own free Tailscale account. The one-time setup of the access policy and the sharing steps are in [network and remote access](../../infrastructure/network-and-remote-access.md#sharing-the-minecraft-server). **Lock the policy down before sharing the server.**

Each friend then:

1. Installs Tailscale from [tailscale.com/download](https://tailscale.com/download) and signs up (free).
2. Accepts your invite. The server then shows up in their Tailscale app.
3. Adds the server in Minecraft with the address you send them privately (the `100.x.y.z` address from `tailscale ip -4`, or the full `.ts.net` name). Do not put it in the repository.
4. Keeps Tailscale switched on while playing.

You also add their Minecraft name to the whitelist. To remove someone, revoke their share and run `mcc whitelist remove Name`.

### Playit

[Playit.gg](https://playit.gg/) gives the server a public address. A small agent on the server connects out to Playit, and friends type the Playit address into Minecraft with nothing to install. It runs as the second container in `compose.yaml`, next to the server.

Set it up once:

1. Create an account at [playit.gg](https://playit.gg/) and, in the dashboard, add a new agent. Choose the Docker option and copy its secret key.
2. Put the key in `.env` on the server (`nano .env`, the line `PLAYIT_SECRET=`). Never commit it.
3. Start both containers: `cd ~/homelab-optiplex-5090/apps/mattisminecraft && sudo docker compose up -d`. `sudo docker compose ps` should list `minecraft` and `playit` as Up, and `journalctl -t playit -n 20` shows the agent connecting.
4. In the dashboard, add a tunnel for the agent: Minecraft Java, pointing at local address `127.0.0.1`, port `25565`. Playit then shows the public address to give your friends.

The whitelist still decides who can join. The agent uses the server's network (`network_mode: host`) so it can reach `127.0.0.1:25565`; that means the key gives whoever holds the Playit account a way to point a tunnel at other local ports, so keep the key private and do not reuse the password. The server is reachable from the whole internet while the tunnel exists, so keep the whitelist on, keep the version up to date and stop the tunnel (`sudo docker compose stop playit`) while nobody plays if you want. Playit relays the game traffic and may change its free plan, see its site.

If the key leaks, delete the agent in the dashboard and make a new one. To remove Playit, delete the `playit` block from `compose.yaml` and run `sudo docker compose up -d --remove-orphans`.

## Troubleshooting

```bash
cd ~/homelab-optiplex-5090/apps/mattisminecraft
sudo docker compose ps                  # STATUS should say Up
sudo docker compose logs --tail 50
tailscale ping optiplex-5090            # from your own computer
ls -ln ~/mattisminecraft                # the owner should match the uid in .env
```

- **Cannot connect:** check that the container is up and that Tailscale is on for the player.
- **"You are not whitelisted":** add the exact name with `mcc whitelist add`.
- **Permission errors in the log:** the uid or gid in `.env` does not match the owner of the data folder.
- **Out of memory:** `MEMORY` in `compose.yaml` is the server's share of the machine's 32 GB. Check `sudo docker stats`.

## Notes

- The container publishes port 25565 on every network the server is on, so people on the home Wi-Fi can join too (the whitelist still applies). That is harmless as long as the router has **no port forward** for 25565. Docker adds its own firewall rules, so a `ufw` firewall does not block this port.
- Deleting the container (`docker compose down`) never deletes the world; it lives in the data folder.
- `EULA: "TRUE"` in `compose.yaml` means you accept [Mojang's EULA](https://aka.ms/MinecraftEULA).
