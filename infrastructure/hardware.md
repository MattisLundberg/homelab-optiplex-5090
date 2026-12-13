# Hardware

Dell OptiPlex 5090 Micro, used as a dedicated homelab server. See [operating-system.md](operating-system.md) for the software side and [network-and-remote-access.md](network-and-remote-access.md) for network interfaces.

## System

| Component | Specification |
|---|---|
| Manufacturer / model | Dell Inc. OptiPlex 5090 Micro |
| Architecture | x86_64 |
| SMBIOS version | 3.4 |

## CPU

| Component | Specification |
|---|---|
| Processor | Intel Core i5-10500T (Comet Lake) |
| Cores / threads | 6 / 12 |
| Base / max turbo | 2.30 GHz / 3.80 GHz |
| Cache | L1 384 KiB, L2 1.5 MiB, L3 12 MiB |
| Virtualization | Intel VT-x (suitable for KVM/QEMU, possibly Proxmox VE) |

## Memory

| Component | Specification |
|---|---|
| Installed RAM | 32 GB (about 29 GB available at last check) |
| Swap | 8 GB |

## Storage

| Device | Capacity | Purpose |
|---|---|---|
| nvme0n1 | 238.5 GB | Ubuntu installation |
| sda | 238.5 GB | Backups and media, see [storage.md](storage.md) |

| Partition | Size | Mount point |
|---|---|---|
| nvme0n1p1 | 1 GB | /boot/efi |
| nvme0n1p2 | 237.4 GB | / |
| sda (whole drive, ext4, no partitions) | 238.5 GB | /mnt/storage |
