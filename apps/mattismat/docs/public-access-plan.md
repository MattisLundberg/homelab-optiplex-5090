# Plan: public access with profiles and PINs

Status: **planned, not built.** Do not enable Tailscale Funnel for MattisMat before this is done and tested. Today anyone with the address could read, change or erase everything.

## Goal

A few fixed users (owner, friends, family). Each picks a profile, enters a PIN, and sees only their own log, meals, ingredients and goals.

## Consider first

Inviting people to the tailnet, or sharing the machine with them in Tailscale, avoids exposing anything publicly. They need the Tailscale app, and profiles are still needed to keep logs separate.

## Design

- **Users** are created only from the server command line (for example `manage_users.py add <name>`). No sign-up page.
- **Secrets** live in `data/users.json`, never in this public repository. PINs are stored as salted `hashlib.scrypt` hashes.
- **PINs** are at least 6 digits. A short PIN is only acceptable with strict limits: lock a profile after 5 wrong tries for 15 minutes, longer on repeats, plus a global limit across all profiles. Persist the counters across restarts.
- **Sessions**: random token of 32 bytes, stored hashed on the server, sent as an `HttpOnly; Secure; SameSite=Strict` cookie, with expiry and logout. Changing a PIN ends that user's sessions.
- **Data**: one file per user, `data/users/<id>/data.json`, each with its own revision and backups. The server picks the file from the session, never from anything the client sends.
- **Profile picker** is visible to anyone who finds the address, so use nicknames, or ask people to type their name instead.

## API changes

| Endpoint | Purpose |
|---|---|
| `GET /api/profiles` | names for the picker (if used) |
| `POST /api/login` | name and PIN, sets the cookie |
| `POST /api/logout` | ends the session |
| `GET/PUT /api/data` | require a session, return 401 without one |

## App changes

- Login screen, profile name and logout in Settings.
- Separate `localStorage` keys per user. Never merge one user's cached data into another's.
- On 401, show login and keep unsynced changes for the same user.
- Logout on a shared device removes that user's cached data, after warning about unsynced changes.
- New users start with empty data and their own goals. Simple Calories export uses their goal.

## Migration

Back up `data/`, then move the existing `data.json` to the owner's user folder. Check devices have synced first.

## Hardening before going public

- Request body size limits and socket timeouts (`http.server` is not designed for hostile traffic; consider a maintained web framework and server).
- Validate the shape and types of saved data on the server.
- Review every place user or imported text reaches HTML; add a Content-Security-Policy.
- Log failed logins.
- Find out what client address information reaches the server through Funnel before relying on per-IP limits.
- Off-disk backups, and automatic OS updates.

## Tests required

No session gives 401; one user cannot read or write another's data; lockout works and survives restart; sessions expire; logout works; existing data migrates intact.

## Going live

See the [Tailscale Funnel documentation](https://tailscale.com/docs/features/tailscale-funnel). It needs MagicDNS, HTTPS certificates and the `funnel` node attribute; public ports are limited to 443, 8443 and 10000. A port is either Serve (private) or Funnel (public).

```bash
sudo tailscale funnel --bg 8080
tailscale funnel status
```

To make it private again:

```bash
sudo tailscale funnel reset
sudo tailscale serve --bg 8080
```
