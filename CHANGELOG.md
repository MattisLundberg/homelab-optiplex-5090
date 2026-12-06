# Homelab Changelog

This file documents significant changes, additions and modifications to the homelab infrastructure.

## 2026-12-06 – MattisMat drinks

- Saved meal entries can be edited: change the number of servings later.
- Any logged entry can be saved as an ingredient or a meal.
- Favourites: star meals and ingredients to list them first when adding food.
- Cheaper syncing: devices ask whether anything changed and only download the data when it did; uploads and downloads are compressed.
- Fixed kcal left being 1 too high when the day's total ended in .5.
- Saved meals can be logged with a number of servings.
- One-off entries can use per-100 g or per-100 ml values with the amount eaten.
- The "Copy from day before" button now names the foods and shows kcal.
- The server logs successful logins, logouts and PIN changes. Added a security checklist and log guide.
- Ingredients can now be per 100 ml, for drinks, and logged in millilitres.

## 2026-12-05 – MattisMat accounts

- Users can change their own PIN in Settings.
- Added user accounts with name and PIN, lockouts and separate data per user.
- Added `manage_users.py` for managing accounts on the server.
- Documented public access through Tailscale Funnel.

## 2026-12-05 – MattisMat

### Applications
- Built MattisMat, a self-hosted calorie and macro tracker (first working name: Pantry Log).
- Runs as a Python systemd service, reached over Tailscale Serve and used from computer and phone.
- Syncs between devices and keeps daily data backups on the server.
- Added saved meals and ingredients, week and month goal views, and a desktop layout.
- Added Simple Calories CSV import and export.

### Repository
- Added the app source, deploy script, tests and documentation under `apps/mattismat/`.
- Prepared Docker files (not yet built or run) and a plan for public access with profiles and PINs (not yet built).

## 2026-11-25 – Initial Setup

### Hardware
- Set up Dell OptiPlex 5090 Micro as the primary homelab server.
- Intel Core i5-10500T CPU (6 cores / 12 threads).
- 32 GB RAM.
- Approximately 240 GB NVMe storage.

### Operating System
- Installed Ubuntu Server 26.04.1 LTS.
- Changed system hostname to optiplex-5090.
- Configured the machine for headless operation.

### Networking
- Configured Wi-Fi as the primary network connection.
- Identified Ethernet interface as enp0s31f6.
- Configured Ethernet as optional in Netplan to prevent unnecessary boot delays.
- Installed Tailscale for secure remote connectivity.
- Connected server and Ubuntu laptop to the same Tailnet.

### Remote Access
- Installed OpenSSH Server.
- Enabled SSH at boot.
- Enabled Tailscale at boot.
- Verified remote SSH access through Tailscale.
- Verified connectivity after reboot.

### System Administration
- Configured SSH and Tailscale to start automatically.
- Disabled sleep and hibernation.
- Investigated BIOS automatic power recovery settings.
- Resolved slow boot caused by network-online waiting for an unavailable Ethernet connection.

### Documentation
- Created initial homelab documentation structure.
- Documented hardware specifications.
- Documented operating system configuration.
