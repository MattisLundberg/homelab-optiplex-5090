# MattisMat: notes for future changes

Read `README.md` and `docs/architecture.md` first; `docs/operations.md` covers running it. This folder is the only source of truth; earlier chat sessions and their files are not needed.

## Owner's preferences

- Simple, phone first, usable on a computer. Light blue colour scheme, not green (green and red are only for goal status).
- No app name at the top of the screen.
- Only the Today tab logs food, on whichever day is shown. The Foods tab (Meals and Ingredients views) only creates, edits and deletes.
- Meals can be typed in without saved ingredients. A named meal logs as one line.
- No third-party accounts, no analytics. Own accounts with name and PIN, kept simple.
- Keep CSV compatible with Simple Calories.
- The iOS 26 blur under the status bar of the installed iPhone app is accepted. Do not try to remove it again (see docs/architecture.md).

## Rules

- This repository is public. Never commit food data, exports, backups, PINs, hashes, `.env` or tailnet names.
- Keep existing data working: migrate old shapes, and extend `merge()` for new top-level keys.
- Standard library only on the server unless the owner agrees otherwise. No build step.
- Escape all user and imported text with `esc()`.
- Every data endpoint requires a session; the user comes from the session only. See `docs/security.md`.
- Keep security headers, lockouts and tests intact. Never log PINs, and only log names that passed `auth.NAME`. The CSP forbids external resources, inline scripts and eval.
- Update the root `CHANGELOG.md` and these docs with each change, and bump `VERSION` and `UPDATED` at the top of `app.js` (shown in Settings).
- `app.js` is formatted with Prettier (`npx prettier --single-quote --print-width 100 --arrow-parens avoid --no-bracket-spacing --trailing-comma none app.js`); keep to that style and the `/* ===== section ===== */` headings.
- Run `python3 tests/test_app.py` before handing over. The tests run in Chromium only; iPhone and Samsung Internet behaviour has to be checked on the devices.

## Possible next steps

Docker switch-over; running the tests automatically on every push; backups kept off the server; splitting the log by month when the data passes about 2 MB (see docs/architecture.md).
