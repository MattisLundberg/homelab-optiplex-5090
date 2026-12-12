# MattisMotors: notes for future changes

Read `README.md` and `docs/architecture.md` first; `docs/operations.md` covers running it.

## Owner's preferences

- Simple and good looking: a dark photo Showroom and a light typographic Index.
- Cars have several photos and basic specs on their own page.

## Rules

- This repository is public. Never commit photos, `.env`, email addresses or tailnet names.
- `catalog/cars.csv` is the only CSV here that is committed (see the root `.gitignore`).
- Standard library only on the server. No build step.
- Put car and photo text on the page as text nodes, never as HTML.
- Update the root `CHANGELOG.md` and these docs with each change.
