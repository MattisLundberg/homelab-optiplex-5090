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

## Upkeep

```bash
journalctl -u mattismat | grep "Failed login"
sudo apt update && sudo apt upgrade
```

Turn Funnel off if you see many failed logins you cannot explain. Keep a copy of `data/` on another machine.

## Ideas for later

A maintained web framework and server, per-address rate limits (first check what client address Funnel passes on).
