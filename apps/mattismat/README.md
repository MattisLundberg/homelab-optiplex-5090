# MattisMat

A small self-hosted calorie and macro tracker, built mainly for the phone. *Mat* is Norwegian for food.

## Features

- Daily calorie goal and protein goal, with carbs and fat totals.
- Week and month views: green border at or under goal, red over. Goals are not stored per day, so past days are judged against the current goal.
- Log into Breakfast, Lunch, Dinner or Snacks on any day.
- **Favourites**: star a meal or ingredient to list it first when adding food.
- Tap a logged entry to change its amount or, for a saved meal, its number of servings. Any entry can be saved as an ingredient or a meal.
- Saved **ingredients**: values per 100 g, per 100 ml (drinks) or per serving, with an optional unit such as a slice or a can.
- Saved **meals**: built from saved ingredients, typed-in lines, or both.
- One-off entries, either as totals or from per-100 g or per-100 ml values plus the amount eaten (the amount can be a sum such as `350/2`). Saved meals can be logged with a number of servings. **Copy previous** brings over chosen items from the day before, and any change can be undone.
- Accounts with a name and PIN; each user has separate data.
- Sync between devices through your own server.
- CSV import and export in the Simple Calories layout, plus full JSON backup.
- Light and dark theme, wider layout on computers.

## Using it

| Tab | Purpose |
|---|---|
| Today | View a day and log food. This is the only tab that adds entries. Each meal has **Add** and, when the day before has entries, **Copy previous**, which lets you tick what to copy and pick the meal to copy it to. |
| Meals | Create, edit and delete saved meals. |
| Ingredients | Create, edit and delete saved ingredients, or turn one into a meal. |
| Settings | Goals, export, backup and import. |

When the meal section is not chosen by you, it follows the device clock: Breakfast before 11:00, Lunch before 15:00, Dinner before 21:00, then Snacks.

## Simple Calories compatibility

Export: **Settings, Export for Simple Calories**. Import: **Settings, Import a CSV or backup file**.

- Columns: `type,id,date,title,calories,protein,carbohydrates,fat,weight,settingKey,settingValue`
- Dates are UTC; macros use decimal commas.
- Importing adds new entries, skips known ones and sets the daily goal from the file.
- Weight records are not imported or exported. Saved meals and ingredients are not exported.
- Settings other than the daily goal are exported as fixed values.
- Deletions and edits do not carry over between the apps.
- Importing a MattisMat export **into Simple Calories has not been tested**. Back up Simple Calories first.

## Running it

Installing, updating, accounts, backups, logs and Docker are in [docs/operations.md](docs/operations.md). Public access and security are in [docs/security.md](docs/security.md). How the app is built is in [docs/architecture.md](docs/architecture.md).
