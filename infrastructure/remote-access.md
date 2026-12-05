# Remote Access

## SSH

SSH is used for remote terminal access.

Connect using:

ssh mattis@optiplex-5090

## Tailscale

Tailscale provides secure remote connectivity.

- Installed on server
- Installed on Ubuntu laptop
- Both devices connected to the same Tailnet
- MagicDNS used for hostname resolution

## Services

- SSH: Port 22
- Tailscale: VPN connectivity

## Tailscale Serve

Tailscale Serve gives devices on the tailnet an HTTPS address for [MattisMat](../apps/mattismat/), forwarding to `127.0.0.1:8080`.

    sudo tailscale serve --bg 8080
    tailscale serve status

To open MattisMat to people outside the tailnet, see [public access with Funnel](../apps/mattismat/docs/public-access.md).
