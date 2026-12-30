# Security and public access

PIN login with lockouts is meant for a handful of known people. It is not hardened like a commercial service. This page covers what protects the data, the limits, and how to open MattisMat to people outside your tailnet with Tailscale Funnel. See the [Funnel documentation](https://tailscale.com/docs/features/tailscale-funnel) and [CLI reference](https://tailscale.com/docs/reference/tailscale-cli/funnel).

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
- Shared meals are visible to every account on the server, with the sharer's name. Anyone with an account can add up to 100 entries (2,000 in total, names up to 60 characters, numbers within fixed ranges) and cannot edit or remove anyone else's. Entries are shown as escaped text only. Only give accounts to people you are happy to let add to that list; the owner can remove entries with `manage_users.py shared remove`.
- It has had no independent security review.
- If someone only needs access occasionally, inviting them to Tailscale is safer than Funnel.

## Before turning Funnel on

1. Deploy the version with logins and create your accounts (see [operations.md](operations.md)).
2. Log in over your tailnet and check your history is there.
3. Check that the server refuses anonymous requests. This must print `401`:

```bash
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:8080/api/data
```

## Turn Funnel on

```bash
sudo tailscale funnel --bg 8080
tailscale funnel status
```

The first time, follow the link to enable Funnel for your tailnet. A new public name can take up to 10 minutes to resolve. This replaces Serve on the same port; tailnet devices keep using the same address. Test from a phone with Tailscale **off**.

## Turn Funnel off

```bash
sudo tailscale funnel reset
sudo tailscale serve --bg 8080
```

`reset` clears all Funnel configuration on the machine, including the [MattisMotors](../../mattismotors/) address; set that up again afterwards.

## Blocking countries, and where to keep the address

**Country blocking is not possible with Funnel.** Tailscale's Funnel documentation describes no country or address filter. Its access controls only decide which of your devices may create a Funnel, not who may visit it. The app cannot do it either, because it does not see visitors' addresses. A country block would also stop family who travel, and a VPN gets around it. The lockouts, 6-digit PINs and the habit of turning Funnel off when unused do more.

If you want real filtering, the options all involve more work and more risk: put a service such as Cloudflare in front with your own domain and a router port forward (which exposes your home connection), or invite people into your tailnet so nothing is public. The tailnet invite is the safer choice for regular users.

**Do not put the full address in this repository.** It is public, it names your tailnet and machine, and it would point scanners straight at the login page. Anyone who is told the address will still find it, so keep it in your own notes or a password manager and give it only to people you invite. The docs here use placeholders.

## Security checklist

1. **Use 6-digit PINs**, different for each person and not a birthday or phone number. Changing one is in Settings.
2. **Check the logs now and then** for `Failed` lines you cannot explain (see [reading the logs](operations.md#reading-the-logs)). Many of them from names you did not create means someone is probing; turn Funnel off for a while.
3. **Know the lockout trade-off.** Because visitors' addresses are invisible, an outsider can lock an account or pause logins by guessing on purpose. You can fix it with `manage_users.py unlock NAME`; data is not at risk.
4. **Keep Ubuntu updated:** `sudo apt update && sudo apt upgrade`, or enable `unattended-upgrades`.
5. **Protect SSH separately.** Funnel only exposes the one served port, but check that your router has no port forwards, and use SSH keys only (`PasswordAuthentication no` in the sshd config).
6. **Keep copies of `~/mattismat/data` on another machine.** It holds PIN hashes, so keep the copies private.
7. **Tell users you can read their data**, and remove accounts you no longer need with `manage_users.py remove`.
8. **Turn Funnel off** while you are not using it for anyone.
9. **Done:** the server runs in a Docker container, as your normal user's uid, with only the data folder plugged in. The container publishes its port on 127.0.0.1 only. If someone found a flaw in the server, they would reach the container and the data folder, not the rest of the machine. Do not add yourself to the `docker` group: it is effectively root access.

## Ideas for later

Hardening the container further (read-only filesystem, dropped capabilities). A maintained web framework and server, per-address rate limits (first check what client address Funnel passes on).
