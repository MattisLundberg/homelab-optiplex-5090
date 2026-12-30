# MattisMat

A small self-hosted calorie and macro tracker, built mainly for the phone. *Mat* is Norwegian for food.

## Features

- Daily calorie goal and protein goal, with carbs and fat totals. The goal is shown on the summary ("Goal 2000 kcal") and in a hover tip on each calendar day.
- **Goals are periods.** Changing the goal in Settings starts a new period today; earlier days keep the goal they had, so their green and red borders do not change. **Settings, Goals, History** adds a period for a goal you had in the past (or a future one) and lets you correct or remove periods. For example, 2400 kcal until a date and 2000 since: set "The start" to 2400, then add 2000 from that date.
- **Goal type** (Settings, Goals): *Stay under* (cutting) is green at or under the goal and red over it. *Reach at least* (bulking) is the opposite: red below the goal, green at or above it, and the summary reads "kcal to go". The type belongs to the goal period, so switching later never recolours earlier days.
- Week and month views: a coloured border on each logged day, by that day's goal and goal type. When the goal changes inside the days shown, the days of each goal period are tinted in alternating bands and a note under the calendar lists the periods with their dates and goals.
- **Progress tab**, with two views you switch between at the top (the app remembers the last one):
  - **Week**: a summary of any week, Monday to Sunday (use ‹ and › to go back): average kcal a day, days logged and days on goal, a bar for each day against that day's goal (tap a bar to open the day; under each bar are that day's kcal, `P` for grams of protein and `W` for ml of water when water is tracked, with the metric shown by the bars in bold; with the Protein or Water goal switched on you can switch the bars to protein or water), average protein, carbs and fat, average water (when tracked) and how your weight changed over the week.
  - **Weight**: log your weight (kg) on any date, see the current weight with its 7-day average, the change over 7 and 30 days and since the first weigh-in, and a trend graph (1 month, 3 months, 1 year, all) with a hover or touch tip. The graph shows each weigh-in as a dot, a **7-day average** line (from three weigh-ins on) that smooths out daily ups and downs, and a dashed **goal weight** line. One weigh-in per date; tap one in the history to change it.
- **Goal weight** (Settings, Goals): optional. Shown on the weight graph and in the Now card ("2.5 kg to lose"). If it is more than 5 kg from your weigh-ins it is left off the graph so it does not flatten the trend.
- **Water** (Settings, Goals): optional and off by default. Switch on *Water goal* and a slim card appears on Today, on every day, with +250 and +500 buttons and **Edit total** for an exact number. A **Water ml** goal then appears next to kcal and protein, in Settings and in **Goal history**, and works like them: it belongs to a goal period, so you can add or change it for earlier periods, and a period without one just shows no progress bar. Turning the switch off hides the card and the water numbers but keeps what you logged and your goals. Water is not part of the Simple Calories CSV.
- **Protein goal** (Settings, Goals): a switch, on by default. Turn it off and the Protein field leaves Settings and Goal history and Today no longer shows a protein goal. The protein totals from your food stay, and the goals you set are kept for when you turn it back on.
- Log into Breakfast, Lunch, Dinner or Snacks on any day.
- **Favourites**: star a meal or ingredient to list it first, in the Food tab and when adding food. Everything else is sorted A to Z by name, so variations of one meal ("Chicken rice", "Chicken rice big") sit together. Below them the add screen lists the last five meals and ingredients you logged under **Recent** (while you are not searching).
- Tap a logged entry to change its amount or, for a saved meal, its number of servings. Any entry can be saved as an ingredient or a meal.
- Saved **ingredients**: values per 100 g, per 100 ml (drinks) or per serving, with an optional unit such as a slice or a can.
- Saved **meals**: built from saved ingredients, typed-in lines, or both.
- **Shared meals**: tap Share on one of your meals and every account on the server can find it under Foods, Shared, and save a copy to their own meals. See [architecture.md](docs/architecture.md#shared-meals).
- One-off entries, either as totals or from per-100 g or per-100 ml values plus the amount eaten (the amount can be a sum such as `350/2`). Saved meals can be logged with a number of servings. **Copy previous** brings over chosen items from the day before, and any change can be undone.
- Accounts with a name and PIN; each user has separate data.
- Sync between devices through your own server. **Settings, Your data** shows when this device last synced.
- CSV import and export in the Simple Calories layout, plus full JSON backup.
- Light and dark theme, wider layout on computers.
- Installs on a phone like an app and opens without the server (see below); changes made offline sync when the connection returns.

## Using it

| Tab | Purpose |
|---|---|
| Today | View a day and log food. This is the only tab that adds entries. Each meal has **Add** and, when the day before has entries, **Copy previous**, which lets you tick what to copy and pick the meal to copy it to. |
| Foods | Three views you switch between at the top (the app remembers the last one). **Meals**: create, edit and delete saved meals. **Ingredients**: create, edit and delete saved ingredients, or turn one into a meal. **Shared**: meals other accounts have shared, with search. |
| Progress | **Week**: summary of a week. **Weight**: log your weight, see the trend graph and the history. |
| Settings | Goals and goal history, export, backup, import, account. |

When the meal section is not chosen by you, it follows the device clock: Breakfast before 11:00, Lunch before 15:00, Dinner before 21:00, then Snacks.

## Install on a phone

The app must be opened at your server's https address. Open it once or twice first so the offline copy is stored, then:

**iPhone (Safari)**: tap Share, then **Add to Home Screen**. It opens full screen with the MattisMat icon. The home-screen app has its own storage, separate from Safari, so log in once and your data syncs from the server. The icon and the start screen (the icon on a navy background while it opens) are read when the shortcut is made: to change them after an update, remove the shortcut and add it again (first check Settings shows nothing unsynced).

On iOS 26 and later, the installed iPhone app shows a system blur under the clock and battery that reaches a little lower than the notch. It is drawn by iOS and cannot be changed from the page.

**Android (Chrome)**: open the menu and tap **Install app** (or **Add to Home screen**, then **Install**). It opens full screen without the browser bar and shows the right colours.

**Android: avoid Samsung Internet.** Its "dark mode for websites" setting re-colours pages that already have a dark theme, so an app installed from Samsung Internet shows grey cards and dark blue buttons instead of the real colours. This is the browser, not the app: the same install from Chrome looks right. If you want to keep Samsung Internet, switch that dark-mode setting off, or install from Chrome instead. Firefox on Android only creates a plain shortcut.

**Offline**: with no connection the installed app (and the browser) opens on the data stored on the device, shows "Cannot reach your server", and syncs by itself when the connection returns. Logging in, logging out and changing the PIN need the server.

## Simple Calories compatibility

Export: **Settings, Your data, Export CSV** (Simple Calories layout). Import: **Settings, Import a CSV or backup file**.

- Columns: `type,id,date,title,calories,protein,carbohydrates,fat,weight,settingKey,settingValue`
- Dates are UTC; macros use decimal commas.
- Importing adds new entries and weigh-ins, skips known ones and, if the file's daily goal differs, starts a new goal period today.
- Weigh-ins are imported and exported as `weight` rows (kg, decimal point, one per date). Exporting weights into Simple Calories is untested. Saved meals and ingredients are not exported.
- Settings other than the daily goal are exported as fixed values.
- Deletions and edits do not carry over between the apps.
- Importing a MattisMat export **into Simple Calories has not been tested**. Back up Simple Calories first.

## Running it

The everyday commands are on one page: [docs/cheatsheet.md](docs/cheatsheet.md). Installing the server, updating, accounts, backups and logs are in [docs/operations.md](docs/operations.md). Public access and security are in [docs/security.md](docs/security.md). How the app is built is in [docs/architecture.md](docs/architecture.md).
