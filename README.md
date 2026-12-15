# homelab-optiplex-5090

Documentation and apps for my Dell OptiPlex 5090 homelab running Ubuntu Server.

## Contents

| Folder | What is in it |
|---|---|
| [infrastructure/](infrastructure/) | [Hardware](infrastructure/hardware.md), [storage](infrastructure/storage.md), [operating system](infrastructure/operating-system.md), [network and remote access](infrastructure/network-and-remote-access.md) |
| [apps/mattismat/](apps/mattismat/) | MattisMat, a self-hosted food tracker |
| [apps/mattismotors/](apps/mattismotors/) | MattisMotors, a showcase of favourite cars |
| [apps/mattisminecraft/](apps/mattisminecraft/) | MattisMinecraft, a Minecraft server for friends, in Docker |
| [apps/mattismedia/](apps/mattismedia) | *arr media stack for movies, TV, music and ebooks (prepared, not deployed) |
| [troubleshooting/](troubleshooting/) | Write-ups of problems and how they were fixed |

See [CHANGELOG.md](CHANGELOG.md) for history.

## Open items and ideas

- Verify the BIOS AC recovery setting (power on after a power cut).
- Monitoring, automated backups, network-wide DNS and virtualization experiments.
- Move from Wi-Fi to a wired Ethernet connection.
- Choose a VPN, fill in `apps/mattismedia/.env` and start the media stack.
