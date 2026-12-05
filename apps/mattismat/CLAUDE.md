# MattisMat: notes for future changes

Read `README.md` and `docs/architecture.md` first. This folder is the only source of truth; earlier chat sessions and their files are not needed.

## Owner's preferences

- Simple, phone first, usable on a computer. Light blue colour scheme, not green (green and red are only for goal status).
- No app name at the top of the screen.
- Only the Today tab logs food, on whichever day is shown. Meals and Ingredients tabs only create, edit and delete.
- Meals can be typed in without saved ingredients. A named meal logs as one line.
- No accounts with third parties, no analytics.
- Keep CSV compatible with Simple Calories.

## Rules

- This repository is public. Never commit food data, exports, backups, PINs, hashes, `.env` or tailnet names.
- Keep existing data working: migrate old shapes, and extend `merge()` for new top-level keys.
- Standard library only on the server unless the owner agrees otherwise. No build step.
- Escape all user and imported text with `esc()`.
- Do not enable public access without `docs/public-access-plan.md` being implemented.
- Update the root `CHANGELOG.md` and these docs with each change.
- Run `python3 tests/test_app.py` before handing over.

## Possible next steps

Profiles and PINs; Docker switch-over; splitting and formatting `index.html` (it is compact and dense); saving past entries as ingredients or meals; weight tracking; service worker for offline loading.
