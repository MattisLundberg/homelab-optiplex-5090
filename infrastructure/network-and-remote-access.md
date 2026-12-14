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

[MattisMotors](../apps/mattismotors/) has its own address on port 8444.

To open MattisMat to people outside the tailnet, see [security and public access](../apps/mattismat/docs/security.md).

### Sharing the Minecraft server

[MattisMinecraft](../apps/mattisminecraft/) is shared with friends through Tailscale **machine sharing**, not tailnet invites. Each friend uses their own free Tailscale account and can reach only this server, with nothing else in the tailnet. Nothing is published to the internet and the router has no port forward.

|  | Share the server (used) | Invite friends into the tailnet |
|---|---|---|
| What they can see | Only `optiplex-5090` | All devices |
| Their account | Their own free Tailscale account | A user in the tailnet |
| Removing access | Revoke the share | Remove the user |

**1. Lock the access policy first.** Tailscale's default policy allows everything to everything, and that includes people you share with. In the [admin console](https://login.tailscale.com/admin/acls), under **Access controls**, replace the rule that allows everything with one for your own devices and one limiting shared users to the Minecraft port:

```json
"grants": [
  {"src": ["autogroup:member"], "dst": ["*"], "ip": ["*"]},
  {"src": ["autogroup:shared"], "dst": ["*"], "ip": ["tcp:25565"]}
],
```

If the file has an older `"acls"` section instead, the same two rules are:

```json
{"action": "accept", "src": ["autogroup:member"], "dst": ["*:*"]},
{"action": "accept", "src": ["autogroup:shared"], "dst": ["*:25565"]}
```

Leave everything else in the file as it is (such as `nodeAttrs` for Funnel). The editor refuses invalid files. Afterwards check that `ssh mattis@optiplex-5090` and the apps still work from your own devices.

**2. Share the server.** In the admin console, **Machines**, open the **…** menu next to `optiplex-5090`, choose **Share** and invite each friend by email or with an invite link (unused links expire after 30 days). What each friend does is in [MattisMinecraft](../apps/mattisminecraft/README.md#letting-friends-in).

**3. Remove someone** by revoking their share from the same menu, and remove their name from the whitelist.

Shared friends reach port 25565 only: the policy blocks SSH and the web apps for them. Public Funnel addresses are separate and open to everyone, as described above.
