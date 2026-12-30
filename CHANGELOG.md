# Changelog

Significant changes to the homelab and its apps, newest first.

## 2026-12-30 – MattisMat: cheatsheet

- New [cheatsheet](apps/mattismat/docs/cheatsheet.md) with the everyday commands (update, status, accounts, backups, rollback) and a few things worth knowing, linking to the full docs.

## 2026-12-30 – MattisMat 3.6.0: Shared meals

- New **Shared** view in the Foods tab, next to Meals and Ingredients. Tap **Share with everyone** in one of your meals to publish its name, kcal, protein, carbs and fat for one portion. Everyone with an account can search the list, see who shared each meal, and tap **Save to my meals** to copy it into their own meals. Copies are independent: later changes to either side do not affect the other.
- You can remove your own shared meals; the server owner can list and remove any with `manage_users.py shared list` and `shared remove ID`.
- The list needs the server and is not kept offline. New endpoints `/api/shared` and `/api/shared/delete` need a session; limits are in [security.md](apps/mattismat/docs/security.md#limits). The list is stored in `data/shared.json`, so the nightly backup covers it. No change to the data format of existing accounts.
- Includes the usage overview below, which needs the container rebuilt to appear.

## 2026-12-30 – MattisMat: usage overview for the owner

- New `manage_users.py usage` command (run through the container like the other account commands, see [operations.md](apps/mattismat/docs/operations.md#accounts)). It lists each account with its last saved change, the number of days with a change in the last 30, the devices logged in and the latest login. It works from file dates and sessions only, so it shows who uses the app without reading anyone's food data, weight or numbers.
- Server-side tool only: the app itself (3.5.1) is unchanged, but the container needs a rebuild to get the command.

## 2026-12-19 – MattisMat 3.5.1: shorter labels under the week bars

- Under each bar there are now three short lines: kcal, `P 125` (grams of protein) and `W 2000` (ml of water, when water is tracked). The metric the bars currently show is in bold. The long explanation under the graph is replaced by one short line. Grams are rounded to whole numbers; the exact kcal and goal are in the tip text of each bar.
- No change to the data format.

## 2026-12-19 – MattisMat 3.5.0: other metrics in the week bars

- The week bars in Progress can show protein or water as well as calories. Chips above the bars switch between them (Protein appears when the Protein goal is on, Water when the Water goal is on); the app remembers the choice. The big number, the days on goal and the comparison with the week before follow the chosen metric, and the dashed tick is that day's goal for it. Protein and water are minimums: green when reached, red when missed (the day still in progress stays neutral).
- Each bar now shows two numbers underneath: the day's value for the chosen metric, and under it the other one (kcal with the protein grams, or protein or water with the kcal), so you see both without switching.
- iPhone start screen: the images are now plain RGB PNGs, the server sends PNGs as they are (it used to gzip them) and lets them be cached for a day. These are attempts to make iOS use them, as it did not on a first try; see [architecture.md](apps/mattismat/docs/architecture.md).
- No change to the data format.

## 2026-12-18 – MattisMat 3.4.0: iPhone start screen

- Opening the installed app on an iPhone now shows the icon (the ring and the M) on the navy background while the page loads, like Android does, instead of a blank screen. iPhone needs a separate image for each screen size, so `apps/mattismat/splash/` holds 11 of them, from the SE and 8 up to the 16 and 17 Pro Max, listed in `index.html`. They are static; only Android animates its own start screen. Details are in [architecture.md](apps/mattismat/docs/architecture.md).
- iOS reads the images when the app is added to the Home Screen, so remove the app and add it again to see the change. iPad and landscape are not covered.
- `server.py`, the `Dockerfile` and `deploy.sh` now include the new folder. No change to the data format.

## 2026-12-17 – MattisMat 3.3.1: update date

- The "Updated" date under the version in Settings said 14 December in 3.3.0; it now shows the real date. Nothing else changed.

## 2026-12-17 – MattisMat 3.3.0: goal periods in the calendar, averages on finished days

- The week and month views now show where the goal changed. Days under a different goal period are tinted in alternating bands, and a note under the calendar lists each period with its dates and goal (kcal, and protein or water when those goals are on). The note only appears when the days shown contain more than one period.
- The week summary in Progress (calories, macros, protein goal count and water) now counts finished days only. Today is no longer included until it is over, so the averages do not look too low during the day; a note says when today is left out.
- No change to the data format.

## 2026-12-15

- Added MattisMedia, an *arr media stack, in `apps/mattismedia/`: Prowlarr, Sonarr, Radarr, Lidarr, Bindery (ebooks), qBittorrent behind a gluetun VPN container, Jellyfin and Seerr. Prepared but not deployed yet, pending a VPN subscription.
- Media and downloads use the second disk at `/mnt/storage` (new `torrents/` folder next to `media/` and `backups/`).

## 2026-12-14 – MattisMinecraft documentation

- New [README](apps/mattisminecraft/README.md) for `apps/mattisminecraft/`: setup, pinning the version, a short `mcc` alias for the console, whitelist and game commands, mods, manual backups and how friends join. `compose.yaml` now pins `VERSION: "26.4"`, the version the server already runs (the pin had been made on the server only, so the repo still said `LATEST`).
- [network-and-remote-access.md](infrastructure/network-and-remote-access.md) has a new section on sharing the server with Tailscale machine sharing and the access policy that limits shared friends to port 25565.
- The Playit agent is added to `compose.yaml` as a second container, so friends can also join through a public Playit address without installing Tailscale. It needs `PLAYIT_SECRET` in `.env`, and the README explains the setup and the trade-offs. Tailscale sharing keeps working next to it.
- Minecraft backups go to `/mnt/storage/backups/mattisminecraft/` ([storage.md](infrastructure/storage.md)). They are made by hand; there is no automatic backup yet.
- Added a `CLAUDE.md` for the app and a row in the root README.

## 2026-12-13 – MattisMusic removed

- Removed `apps/mattismusic/`; the music is kept on a music player instead. HTTPS port 8443 is free again.

## 2026-12-13 – Second drive and nightly MattisMat backups

- The SATA drive (`sda`) is mounted at `/mnt/storage` and now has a purpose: backups and, later, media. New [storage.md](infrastructure/storage.md) describes the drives, the folder layout, the mount options and how to make a folder for a container. The hardware, operating system and README pages link to it.
- New `apps/mattismat/backup.sh` saves the whole data folder as a `.tar.gz` in `/mnt/storage/backups/mattismat/` and deletes backups older than 30 days. Cron runs it every night at 03:15; the setup is in [operations.md](apps/mattismat/docs/operations.md#backups-and-restore). It refuses to run when the second drive is not mounted, deletes old files only after a new one is saved, and logs to the journal (`journalctl -t mattismat-backup`). Restoring is described there too.
- The update steps now run `backup.sh` instead of copying the data folder by hand.
- MattisMusic and MattisMotors are not backed up: the music exists elsewhere and the photos can be downloaded again.

## 2026-12-13 – MattisMotors documentation

- [operations.md](apps/mattismotors/docs/operations.md) now covers adding cars, settings, keeping your own photos, security limits and optional public access with Funnel on port 10000.
- The MattisMat security notes mention that resetting Funnel also removes the MattisMotors address. No code changes.

## 2026-12-12 – MattisMotors car showcase

- Added [apps/mattismotors/](apps/mattismotors/): a self-hosted site showing 134 favourite cars, with specs and photos from Wikimedia Commons, on 127.0.0.1:8090 and served to the tailnet only, on HTTPS port 8444.

## 2026-12-12 – MattisMusic music server

- Added `apps/mattismusic/`: Docker Compose setup for a self-hosted music server, pinned to Navidrome 0.65.0, on 127.0.0.1:4533 and served to the tailnet only, on HTTPS port 8443.

## 2026-12-12 – MattisMat 3.2.4: remove old storage fallbacks

- Removed the code that moved data from the app's first name (`pantrylog.*`) and from the time before accounts (unsuffixed `mattismat.*`) into the owner's account at login. Both phones have long since moved over. A device that still held data under the old keys and was never opened since would no longer pick it up; the server copy is unaffected.
- No change to the data format, the server or the CSV export (the ID prefix stays).

## 2026-12-12 – MattisMat runs in Docker

- MattisMat moved from a systemd service to a Docker container. The data folder (`~/mattismat/data`), the port (127.0.0.1:8080) and the Tailscale Serve address are the same, so accounts, sessions and the installed phone apps were not affected. The app itself did not change (still 3.2.3).
- `compose.yaml` sends the container's logs to the system journal (read them with `journalctl -t mattismat`, as before, and they survive updates) and shares the server's time zone, so the daily `backup-YYYY-MM-DD.json` names use the local date.
- Docker Engine and Compose are installed from Docker's own package source, with container logs capped at 10 MB by 3 files.
- Updating, accounts and logs now go through Docker; the commands are in [operations.md](apps/mattismat/docs/operations.md). The systemd setup (`deploy.sh`, `install.sh`) is kept as the way back and is described there. The security checklist item about running in a container is done.

## 2026-12-10 – MattisMat 3.2.3: back to the simple top of the page

- The blur under the status bar on the iPhone app is drawn by iOS 26 and cannot be removed or shortened from the page, so it is accepted. The three attempts (3.1.0, 3.2.1, 3.2.2) are removed: the `#topcover` element and its test, and the viewport meta has `viewport-fit=cover` again. The page looks as it did before them.
- The architecture notes and the app's `CLAUDE.md` say the blur is accepted, so it is not tried again.

## 2026-12-10 – MattisMat 3.2.2: iPhone blur, third attempt

- The viewport meta no longer has `viewport-fit=cover`. The page is then laid out below the status bar instead of under it, so nothing scrolls under the clock and battery for iOS to blur. This is an experiment based on reports from other developers, not confirmed on a device. If the blur remains or the tab bar looks wrong, restore `viewport-fit=cover` (the notes are in the architecture doc, "iPhone status bar").

## 2026-12-10 – MattisMat 3.2.1: A to Z order, "Water goal", another try at the iPhone blur

- **Order of meals and ingredients**: until now the lists were favourites first, then in the order you created them, which is why two similar meals could be far apart. They are now favourites first, then **A to Z by name** (case ignored, numbers in order), in the Food tab and in the add screen, so "Chicken rice" and "Chicken rice big" sit together. There is no manual order.
- The water switch in Settings, Goals is now called **Water goal**, like **Protein goal**.
- **iPhone blur at the top, second attempt.** The blur is a system effect of iOS 26 and later on home-screen web apps. WebKit hides it only if, 4 px below the top centre, it finds a real, opaque, fixed box at least 90% as wide as the screen. The 3.1.0 strip was a `::before` with `pointer-events:none`, which that check most likely skips. It is now a real element, `#topcover`, in `index.html` with no `pointer-events:none`. It still has no height without a notch. Only an iPhone can show whether it works; see "iPhone status bar" in the architecture notes. The sources are third-party write-ups of WebKit, not Apple documentation.

## 2026-12-09 – MattisMat 3.2.0: water and protein switches, water goal in the history

- **Track water** is now a master switch for the whole app, stored with your data and synced. When it is on, the water card shows on every day, including days before you turned it on.
- The **water goal** is a normal goal field, like protein: **Water ml** sits next to kcal and protein in Settings, Goals and in every row of Goal history, and you can add it to earlier periods. A period without a water goal is left blank and shows no progress bar. Existing water settings carry over.
- New **Protein goal** switch (on by default). Off hides the Protein field in Settings and Goal history and the protein goal on Today and in the week summary. The protein totals from your food are unchanged and the goals you set are kept.
- Data format: a new `prefs` key (`water`, `protein`). Older data is migrated when it is loaded, and the sync merge handles `prefs`, so old and new devices can sync with each other.

## 2026-12-09 – MattisMat 3.1.1: simpler Settings text and buttons

- The water switch in Settings, Goals is now called **Track water**, the water goal field is **Water goal, ml**, and the extra sentence under the Goals card is gone.
- Settings, Your data: **Back up everything** now comes first, followed by **Export CSV** (the old *Export for Simple Calories*, shortened so both buttons fit on one row on a phone). The text above them says the CSV uses the Simple Calories layout.

## 2026-12-09 – MattisMat 3.1.0: Foods tab, water switch, clear status bar on iPhone

- **Foods tab** replaces the Meals and Ingredients tabs. Like Progress, it has two views at the top, **Meals** and **Ingredients**, and remembers the last one. The tab bar now has four tabs.
- The water setting moved into the **Goals** card in Settings and is a switch instead of a checkbox. The separate Water card is gone. Behaviour is unchanged.
- On an iPhone installed on the home screen, content that scrolled up under the clock and battery was blurred by iOS. A solid strip in the page colour now covers the status-bar area, so nothing scrolls under it. It has no height where there is no notch or status bar, so Android and the browser are unaffected. This is the iOS status-bar blur, not a bug in the page content; the strip could only be tested in Chromium, so check it on the iPhone.

## 2026-12-09 – MattisMat 3.0.0: water, Progress tab with a week summary, goal weight

- **Progress tab** replaces the Weight tab (the tab bar was full). It has two views, **Week** and **Weight**, chosen at the top. **Week** summarises any week: average kcal a day, days logged and on goal, a bar per day against that day's goal (tap to open the day), average macros, water, and the weight change over the week. **Weight** is the old Weight tab.
- Weight graph: a **7-day average** line (from three weigh-ins) and a dashed **goal weight** line; weigh-ins are now small grey dots. The Now card shows the 7-day average and how far you are from the goal weight. The goal weight is set in Settings, Goals and is part of the goal period (`tw`).
- **Water**, optional and off by default: Settings, Water turns on a slim card on Today (+250, +500, Edit total) with an optional daily goal in ml (`w` in the goal period, so earlier days keep their setting). Water is stored in a new `water` list, one total per date, and is included in sync, backup and restore, but not in the Simple Calories CSV.
- **Recent** in the add screen: the last five saved meals and ingredients you logged, below Favourites.
- **Last synced** in Settings, Your data, kept on the device so it also shows when you start the app offline.
- Version 3.0.0 because the data format grew a new list: the server now refuses saves without `water`, so reload every open device after deploying (older pages get an error instead of wiping water).

## 2026-12-09 – MattisMat 2.4.1: app.js reformatted

- `app.js` was one dense block of long lines; it is now formatted with Prettier (about 1,800 short lines) and split with section headings (helpers, goals, weight, food maths, calendar, rendering, add and edit screens, actions, import and export, events, sync, accounts). No behaviour change: the code before and after compiles to identical minified output, and all tests pass. The Prettier command is in `apps/mattismat/CLAUDE.md`.

## 2026-12-09 – Cleanup and documentation

- Removed `apps/mattismat/CHANGELOG.md`, an old duplicate of this file that stopped at 1.0.0. This file is the only changelog.
- The MattisMat README now has **Install on a phone** (iPhone, Android Chrome, the Samsung Internet colour problem, offline use). The architecture notes have one **Offline and install** section instead of two paragraphs under unrelated headings, and no longer say three files or four tabs.
- No change to the app itself, so no version bump.

## 2026-12-09 – MattisMat 2.4.0: installable app and new icon

- Android (Chrome, Samsung Internet and similar) can now install MattisMat: a web app manifest, the existing service worker and new icons make "Install app" appear. It opens in its own window without the browser bar. On iPhone the home-screen icon is the same artwork (`apple-touch-icon`).
- New icon: a white M inside a soft light-blue progress ring on the app's dark navy. `icon.svg` is the source; the PNGs are rendered from it.
- Browser tab and phone status bar take the app's light or dark colour.
- The server serves the manifest and icons from the fixed file list; the Dockerfile, `deploy.sh` and the tests copy them.
- Tried on an iPhone 13 Pro (Safari) and a Samsung phone: both open full screen with the new icon. Installed from **Samsung Internet** the colours look wrong (grey cards, dark blue buttons) because that browser forces its own dark mode on websites; installed from **Chrome** they are correct. See "Install on a phone" in the MattisMat README.

## 2026-12-08 – MattisMat 2.3.0: starts without the server

- The app now opens when the server cannot be reached (no Wi-Fi, server down, Tailscale off). A small service worker, `sw.js`, keeps the three app files on the device. Visits stay network first, so updates still arrive as before; the kept copy is only used when the network fails or takes more than 4 seconds.
- Offline, the app runs on the data stored on the device, shows the existing "Cannot reach your server" note, and syncs by itself when the connection returns. Logging in, logging out and changing the PIN still need the server.
- The server serves `sw.js`; the Dockerfile, `deploy.sh` and the tests copy it. The first visit after updating installs the worker, so it works offline from the second load.

## 2026-12-08 – MattisMat 2.2.2: tab bar clearance made robust

- The measured bar height is now also re-measured when only the bar's padding changes (the iPhone home-indicator inset), and the CSS fallback used before the first measurement was invalid (`var(--bar,68px + env(...))` needs `calc()`), which would have dropped the bottom padding to zero. The tests now fake a taller bar and check that the end of every long page clears it.

## 2026-12-08 – MattisMat 2.2.1: bottom tab bar no longer covers the end of a page

- On a phone, the last part of Settings, Meals and the other tabs was hidden behind the fixed tab bar until you kept pulling the page up. The page now reserves exactly the height of the bar, including the iPhone home-indicator area, which the old fixed 84 px did not. The same height positions the undo toast above the bar. The bar height is measured in `app.js` and exposed to `style.css` as `--bar`; computer layouts are unchanged.

## 2026-12-07 – MattisMat 2.2.0: bulking goal type and tab icons

- **Goal type** in Settings, Goals: *Stay under (cutting)* or *Reach at least (bulking)*. For bulking, days below the goal are red and days at or above it are green, and the summary says "kcal to go" and "Goal at least N kcal". The type is stored in the goal period (`bulk`), is set from today, and can be set per period in the goal history, so earlier days keep their colours.
- The bottom tab bar uses icons on narrow screens (up to 560 px); only the open tab shows its name. Computer screens keep the words.
- The calendar day classes are now `met` and `missed` instead of `under` and `above`.

## 2026-12-07 – MattisMat 2.1.0: goals for the past, phone date field

- **Settings, Goals, History** now has **Add a goal period**: pick a start date (past or future), kcal and protein. Use it for a goal you had before, for example 2400 kcal until a date and 2000 since: set the oldest period ("The start") to 2400 and add 2000 from that date.
- Date fields no longer stick out of their card on iPhone (the Weight tab and the goal history), and the goal history stacks the date above kcal and protein.

## 2026-12-07 – MattisMat 2.0.0: weight tab and goal periods

- New **Weight** tab: log your weight on any date, see now / 7 days / 30 days / since the first weigh-in, a trend graph (1 month, 3 months, 1 year, all; hover or touch for a value) and a history you can edit or remove. One page without scrolling on computer screens.
- **Goals are periods.** A goal change starts today and earlier days keep their goal, so their green and red borders stay as they were. **Settings, Goals, History** edits periods. The summary shows "Goal N kcal", and calendar days show the goal in a hover tip.
- Weigh-ins are imported from and exported to Simple Calories CSV `weight` rows.
- Settings is no longer squeezed on short laptop screens; it looks like Meals and Ingredients and may scroll a little.
- Data format change (`goal` and `pgoal` became `goals`, new `weights`), hence 2.0.0. Existing data is migrated on first load. The server now refuses saves that lack `goals` and `weights`, so reload every open device after deploying.

## 2026-12-07 – MattisMat 1.2.0: Add meal button moved

- The **Add meal to today** button now sits under the kcal summary on the Today tab instead of in the bottom bar, so the bottom tabs stay in the same place on every tab.

## 2026-12-07 – MattisMat 1.1.0: Today on one page

- On computer screens the Today tab is one page with no scroll bar: summary and week on the left, the four meals in a 2×2 grid on the right, and the add button and tabs in one slim bar at the bottom. A meal with many entries scrolls inside its own card. Phones are unchanged.
- The version in Settings has its own line with more room.

## 2026-12-07 – MattisMat 1.0.0: settings layout and version

- Settings stays in one column like on the phone. On short desktop windows the cards are slightly tighter, so it fits a 13-inch laptop without a scroll bar (checked at 1280×600, 1536×730 and 1920×950). Less empty space is reserved at the bottom of Settings, Meals and Ingredients.
- Settings shows the app version at the bottom of the Account card. `VERSION` and `UPDATED` are at the top of `app.js`; bump them with each change.

## 2026-12-07 – MattisMat split into three files

- `index.html` is now only the page structure; the styles are in `style.css` and the code in `app.js`. No behaviour change. The server serves the three files, scripts are no longer allowed inline by the CSP, and `deploy.sh`, the Dockerfile and the tests copy all three.

## 2026-12-06 – MattisMat favourites, meal servings and Copy previous

- Saved meal entries can be edited: change the number of servings later.
- Any logged entry can be saved as an ingredient or a meal.
- Favourites: star meals and ingredients to list them first when adding food.
- Cheaper syncing: devices ask whether anything changed and only download the data when it did; uploads and downloads are compressed.
- Servings for a meal are set with − and + buttons and ½, 1, 2, 3, 4 shortcuts instead of a text field.
- Tab bar spacing tuned so "Ingredients" fits on a 390 px wide iPhone.
- Restored the compact **Copy previous** menu, which the previous update had overwritten.
- Replaced the long "Copy from day before" button with a compact **Copy previous** button next to Add. It opens a list of the day before's entries to tick, with a choice of which meal to copy from and to.

## 2026-12-06 – Repository cleanup

- Merged the networking, remote access and OS network notes into `infrastructure/network-and-remote-access.md`, and renamed `infrastructure.md` to `hardware.md`.
- Renamed `notes/troubleshooting1.md` to `troubleshooting/slow-boot.md`.
- MattisMat docs are now the README (using the app), `docs/operations.md` (running it, including Docker), `docs/security.md` and `docs/architecture.md`.
- Removed the one-time Pantry Log migration from `install.sh`.

## 2026-12-06 – MattisMat drinks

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
