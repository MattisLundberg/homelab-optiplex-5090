# Operating system

| Property | Value |
|---|---|
| Operating system | Ubuntu Server 26.04.1 LTS (Resolute Raccoon) |
| Hostname | `optiplex-5090` |
| Init system | systemd |
| Network configuration | Netplan with systemd-networkd, see [network-and-remote-access.md](network-and-remote-access.md) |

## Configuration

- Runs headless: no monitor, keyboard or mouse needed.
- SSH and Tailscale start automatically at boot. The Ethernet interface does not block startup.
- Sleep and hibernation are disabled, because the machine is meant to run continuously.
- The second drive is mounted at `/mnt/storage`; see [storage.md](storage.md).
- BIOS AC recovery (power on after a power cut): still to be verified.

## Installed software

| Software | Purpose |
|---|---|
| OpenSSH Server | Remote administration |
| Tailscale | Secure remote networking |
| Docker Engine and Compose | Runs the apps in containers, see [`apps/`](../apps/); container logs are capped in `/etc/docker/daemon.json` |
| Netplan | Network configuration |

Applications are listed under [`apps/`](../apps/).

## Useful commands

```bash
cat /etc/os-release                          # OS version
uname -r                                     # kernel version
uptime
systemd-analyze                              # boot performance
df -h                                        # disk usage
systemctl --type=service --state=running     # running services
```
