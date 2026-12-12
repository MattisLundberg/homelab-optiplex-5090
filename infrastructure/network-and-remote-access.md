# Network and remote access

## Interfaces

| Interface | Type | Purpose | Status |
|---|---|---|---|
| `wlp0s20f3` | Wi-Fi | Primary connection | Active |
| `enp0s31f6` | Ethernet | Future wired connection | Unused |
| `tailscale0` | VPN | Remote access | Active |

The local IP address is assigned by DHCP. Tailscale assigns the Tailscale address.

## Netplan

The network is managed by systemd-networkd through Netplan. The Ethernet interface is marked `optional: true` so that boot does not wait for a cable that is not connected. Without it, boot took about 3 minutes; see [slow boot](../troubleshooting/slow-boot.md).

## SSH

OpenSSH Server is installed and starts at boot, on the default port 22.

```bash
ssh mattis@optiplex-5090
sudo systemctl status ssh
```

## Tailscale

Tailscale gives secure remote access without router port forwarding. It is installed on the server and on the Ubuntu laptop, both on the same tailnet, starts at boot and uses MagicDNS for hostnames.

```bash
tailscale status
tailscale ip -4
tailscale ping optiplex-5090
```

### Tailscale Serve

Serve gives devices on the tailnet an HTTPS address for [MattisMat](../apps/mattismat/), forwarding to `127.0.0.1:8080`.

```bash
sudo tailscale serve --bg 8080
tailscale serve status
```

[MattisMusic](../apps/mattismusic/) has its own address on port 8443, and [MattisMotors](../apps/mattismotors/) on port 8444.

To open MattisMat to people outside the tailnet, see [security and public access](../apps/mattismat/docs/security.md).
