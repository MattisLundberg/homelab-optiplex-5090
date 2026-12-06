# Public access with Tailscale Funnel

Funnel lets people without Tailscale open MattisMat over HTTPS. See the [Funnel documentation](https://tailscale.com/docs/features/tailscale-funnel) and [CLI reference](https://tailscale.com/docs/reference/tailscale-cli/funnel).

## Before turning it on

1. Deploy the version with logins and create your accounts (see the README).
2. Log in over your tailnet and check your history is there.
3. Check that the server refuses anonymous requests. This must print `401`:

```bash
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:8080/api/data
```

## Turn it on

```bash
sudo tailscale funnel --bg 8080
tailscale funnel status
```

The first time, follow the link to enable Funnel for your tailnet. A new public name can take up to 10 minutes to resolve. This replaces Serve on the same port; tailnet devices keep using the same address. Test from a phone with Tailscale **off**.

## Turn it off

```bash
sudo tailscale funnel reset
sudo tailscale serve --bg 8080
```

`reset` clears all Funnel configuration on the machine.

## What protects the data

- PINs stored as salted scrypt hashes; weak PINs rejected.
- Escalating per-account lockout, permanent after 20 wrong tries, plus a global limit. Counters survive restarts.
- Random session tokens, stored hashed, in `HttpOnly; Secure; SameSite=Strict` cookies.
- Separate data per user, chosen by the session.
- No sign-up page and no list of names.
- Users can change their own PIN, which ends their other sessions.
- Security headers, request size limits and stalled-connection timeouts.

## Limits

- A 4-digit PIN has only 10,000 combinations. Lockouts make guessing hard; 6 digits is better.
- Anyone who finds the address can deliberately fail logins to lock an account or pause new logins.
- The server is Python's `http.server`, which is not designed for hostile traffic. Someone can probably make it slow or unavailable.
- It has had no independent security review.
- If someone only needs access occasionally, inviting them to Tailscale is safer than Funnel.

## Blocking countries, and where to keep the address

**Country blocking is not possible with Funnel.** Tailscale's Funnel documentation describes no country or address filter. Its access controls only decide which of your devices may create a Funnel, not who may visit it. The app cannot do it either, because it does not see visitors' addresses. A country block would also stop family who travel, and a VPN gets around it. The lockouts, 6-digit PINs and the habit of turning Funnel off when unused do more.

If you want real filtering, the options all involve more work and more risk: put a service such as Cloudflare in front with your own domain and a router port forward (which exposes your home connection), or invite people into your tailnet so nothing is public. The tailnet invite is the safer choice for regular users.

**Do not put the full address in this repository.** It is public, it names your tailnet and machine, and it would point scanners straight at the login page. Anyone who is told the address will still find it, so keep it in your own notes or a password manager and give it only to people you invite. The docs here use placeholders.

## Reading the logs

The server writes one line per event to the system journal. Passwords and PINs are never logged, and ordinary page loads are not logged.

```bash
journalctl -u mattismat -n 100                 # latest events
journalctl -u mattismat --since today
journalctl -u mattismat --since yesterday | grep -E "Login ok|Logout|PIN changed"
journalctl -u mattismat | grep "Failed"        # wrong PINs and locked accounts
journalctl -u mattismat -f                     # follow live; Ctrl+C to stop
```

| Line | Meaning |
|---|---|
| `Login ok 'name'` | someone logged in |
| `Failed login (401) for 'name'` | wrong PIN |
| `Failed login (429) for 'name'` | refused because the account or all logins are locked |
| `Failed PIN change (403) for 'name'` | wrong current PIN when changing it |
| `Logout 'name'`, `PIN changed 'name'` | as written |

Each line has a time. The log does not record IP addresses: Funnel passes requests to the server from the machine itself, so the server cannot see who is visiting. Docker: `sudo docker compose logs --tail 100 mattismat`. To see when someone last used the app, look for their last `Login ok`; a device that stays logged in does not produce one.

If the journal keeps nothing after a reboot, run `sudo mkdir -p /var/log/journal && sudo systemctl restart systemd-journald`. Use `journalctl --disk-usage` to check its size.

## Security checklist before and after going public

1. **Use 6-digit PINs**, different for each person and not a birthday or phone number. Changing one is in Settings.
2. **Check the logs now and then** for `Failed` lines you cannot explain. Many of them from names you did not create means someone is probing; turn Funnel off for a while.
3. **Know the lockout trade-off.** Because visitors' addresses are invisible, an outsider can lock an account or pause logins by guessing on purpose. You can fix it with `manage_users.py unlock NAME`; data is not at risk.
4. **Keep Ubuntu updated:** `sudo apt update && sudo apt upgrade`, or enable `unattended-upgrades`.
5. **Protect SSH separately.** Funnel only exposes the one served port, but check that your router has no port forwards, and use SSH keys only (`PasswordAuthentication no` in the sshd config).
6. **Keep copies of `~/mattismat/data` on another machine.** It holds PIN hashes, so keep the copies private.
7. **Tell users you can read their data**, and remove accounts you no longer need with `manage_users.py remove`.
8. **Turn Funnel off** (see above) while you are not using it for anyone.
9. The service runs as your normal user. If someone found a flaw in the server, they would have that user's access. Running it in Docker, or adding systemd sandboxing options, would limit that; neither is set up yet.

## Upkeep

```bash
sudo apt update && sudo apt upgrade
```

Turn Funnel off if you see many failed logins you cannot explain.

## Ideas for later

A maintained web framework and server, per-address rate limits (first check what client address Funnel passes on).
