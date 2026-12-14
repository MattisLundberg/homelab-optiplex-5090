# Storage

The server has two drives. See [hardware.md](hardware.md) for the models and sizes.

| Drive | Mounted at | Used for |
|---|---|---|
| NVMe (`nvme0n1`) | `/` | Ubuntu, Docker, the apps and their live data in the home folder |
| SATA (`sda`) | `/mnt/storage` | Backups and, later, media files |

## Rule of thumb

Live data stays on the NVMe drive. Backups and large media go on the SATA drive, so a backup survives the NVMe drive failing. Both drives are in the same machine, so important backups should still be copied to another computer now and then.

## Layout of `/mnt/storage`

| Folder | Contents |
|---|---|
| `backups/mattismat/` | Nightly `.tar.gz` backups of `~/mattismat/data`, made by `backup.sh` and kept for 30 days; see [MattisMat operations](../apps/mattismat/docs/operations.md#backups-and-restore) |
| `backups/mattisminecraft/` | Manual `.tar.gz` backups of the Minecraft world, not pruned; see [MattisMinecraft](../apps/mattisminecraft/README.md#backups) |
| `media/` | Reserved for media files |

Nothing in these folders is committed to the repository. Backups of MattisMat hold PIN hashes and everyone's food data, so keep them private.

## How the drive is set up

`sda` has no partition table: the whole drive is one ext4 filesystem, mounted by UUID at boot with `nofail`, so a missing or dead drive cannot stop the server from booting (see [slow boot](../troubleshooting/slow-boot.md)). The folder belongs to the normal user, so no `sudo` is needed to write there. The fstab line has this form:

```
UUID=<uuid of sda>  /mnt/storage  ext4  defaults,nofail  0  2
```

```bash
lsblk -f                  # drives, filesystems and UUIDs
findmnt /mnt/storage      # is it mounted?
df -h /mnt/storage        # free space
sudo findmnt --verify     # checks /etc/fstab; the warning about /swap.img is expected
```

## Making a folder for a container

Create it before the container starts, as the normal user. Otherwise Docker creates it owned by root and a container running as your user cannot write to it.

```bash
mkdir -p /mnt/storage/backups/<app>
```
