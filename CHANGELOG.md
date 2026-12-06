# Changelog

Significant changes to the homelab and its apps, newest first.

## 2026-12-06 – Repository cleanup

- Merged the networking, remote access and OS network notes into `infrastructure/network-and-remote-access.md`, and renamed `infrastructure.md` to `hardware.md`.
- Renamed `notes/troubleshooting1.md` to `troubleshooting/slow-boot.md`.
- MattisMat docs are now the README (using the app), `docs/operations.md` (running it, including Docker), `docs/security.md` and `docs/architecture.md`.
- Removed the one-time Pantry Log migration from `install.sh`.

## 2026-12-06 – MattisMat drinks

- Replaced the long "Copy from day before" button with a compact **Copy previous** button next to Add. It opens a list of the day before's entries to tick, with a choice of which meal to copy from and to.
- Fixed kcal left being 1 too high when the day's total ended in .5.
- Saved meals can be logged with a number of servings.
- One-off entries can use per-100 g or per-100 ml values with the amount eaten.
- The server logs successful logins, logouts and PIN changes. Added a security checklist and log guide.
- Ingredients can now be per 100 ml, for drinks, and logged in millilitres.

## 2026-12-05 – MattisMat accounts

- Users can change their own PIN in Settings.
- Added user accounts with name and PIN, lockouts and separate data per user.
- Added `manage_users.py` for managing accounts on the server.
- Documented public access through Tailscale Funnel.

## 2026-12-05 – MattisMat

- Built MattisMat, a self-hosted calorie and macro tracker (first working name: Pantry Log).
- Runs as a Python systemd service, reached over Tailscale Serve and used from computer and phone.
- Syncs between devices and keeps daily data backups on the server.
- Added saved meals and ingredients, week and month goal views, and a desktop layout.
- Added Simple Calories CSV import and export.
- Added the app source, deploy script, tests and documentation under `apps/mattismat/`.
- Prepared Docker files (not yet built or run) and a plan for public access with profiles and PINs (not yet built).

## 2026-11-25 – Initial setup

- Set up the Dell OptiPlex 5090 Micro as the homelab server and installed Ubuntu Server 26.04.1 LTS, headless, with hostname `optiplex-5090`.
- Installed OpenSSH and Tailscale, both starting at boot, and verified remote access after a reboot.
- Configured Wi-Fi as the primary connection and Ethernet as optional, which fixed a 3-minute boot delay.
- Disabled sleep and hibernation.
- Created the documentation structure for hardware and the operating system.
