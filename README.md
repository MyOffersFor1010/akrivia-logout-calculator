# Akrivia Logout & Break Calculator

A Chrome extension that reads your punch logs on the Akrivia HCM **Attendance Details** page and shows your **expected logout time**, **break time** and **worked time**, live. It also flags late punch-ins and punches that need regularization, plans breaks, tracks your week and reminds you when it's time to go.

Plain HTML, CSS and JavaScript (Manifest V3). No build step, no frameworks, no external requests, no analytics. **Everything runs locally in your browser.**

| Working, plan ahead (light) | On break, this week (dark) | Pill |
| --- | --- | --- |
| ![Card in light theme with the planner open](docs/screenshots/card-light.png) | ![Card in dark theme, on break, with the week chart](docs/screenshots/card-dark.png) | ![Pill](docs/screenshots/pill.png) |

| Past day: insights and break list | Couldn't read the page | On leave |
| --- | --- | --- |
| ![Past day](docs/screenshots/past-day.png) | ![Not found state](docs/screenshots/not-found.png) | ![Leave state](docs/screenshots/leave.png) |

> The screenshots were taken on a demo page. The past day is the sample day from `tests/calculator.test.js`.
>
> Screenshots still to add: `docs/screenshots/popup.png` (toolbar popup) and `docs/screenshots/options.png` (settings page).

---

## Features

### Floating card (on the attendance page)
- **One clear answer:** a big expected logout time and a sentence such as *"3h 43m to go · on track"* or *"Back from break? You'll leave at 07:53 PM"*.
- **Progress ring:** the inner ring shows work done against the target; the outer ring shows break used against the allowance.
- **Status chip:** Working · On break (pulsing, with a live break timer) · Over limit · Target met · Past day. A short celebration plays once when you reach the target.
- **Tiles**, each with a secondary line: First in (on time / late by …) · Worked · Break (number of breaks, longest) · Break left or Break over · Remaining or Overtime · Shift (profile and window).
- **Insights:** late punch-in (with a grace time), early-out risk, shortfall, missing Punch Out, duplicates and accidental punches (Out→In less than 30 s apart). Days with problems get a **Needs regularization** badge.
- **Day timeline:** the shift window, work and break segments, a "now" marker and a dashed projection of the rest of the day. Hover over or focus a segment to see its times.
- **Plan ahead:** *"If I take a 15-minute break now, when do I leave?"* and *"If I leave at 6:00 PM, how short or over am I?"*
- **This week:** hours against the weekly target, carry-over from earlier days and a Mon–Sun bar chart.
- **Breaks** (every break, the longest highlighted) and **This month** (from the calendar).
- **Three densities:** expanded, compact and a small pill. The card snaps to the nearest corner when you drag it, stays inside the window and **moves away from Akrivia's primary buttons** (for example *Regularize*).
- **States:** loading skeleton, no punches yet, past day, leave / holiday / week off, and *"Couldn't read punch logs"* with **Retry** and **Open Attendance Details**.
- Light, dark and auto themes; 12h/24h time; reduced-motion support; full keyboard and screen-reader support.

### Shift profiles
- Built-in profiles: **General** (09:00–18:30, 8h 30m net, 1h break), **Half day**, **Night** (21:00–06:30, crosses midnight) and **Saturday**. You can edit them, add your own, delete them or restore the defaults.
- Each profile has a window, a target, a break allowance, a calculation mode (**net** or **gross**), optional weekdays and optional page-text matching.
- **Auto-pick:** a profile whose match text appears on the page (for example "General Shift") wins, then the weekday, then the closest start time. You can override it from the card's footer or in Settings.

### Reminders (each can be turned off)
- *X* minutes before logout (default 10), with **Snooze 5 min / 10 min** buttons
- Target completed
- Break over the limit
- Break nudge after 20 minutes (configurable)
- Forgot to punch in: if you opened the attendance page today and it showed no punches, you are reminded when the shift start + grace time passes
- **Quiet hours** (for example 22:00–07:00) silence all of them

### Toolbar popup
- Today at a glance: ring, status, logout time, worked, break and time left
- Quick actions: show or hide the card, copy today's summary, open (or switch to) the attendance page
- This week's bar chart
- The last 60 days of history, with filters (all / below target / met / flags, meaning late or needs regularization) and **CSV / JSON export**

### Settings page
Sections: **General · Shift profiles · Breaks · Reminders · Appearance · Data · About**. Changes save automatically and show a live preview of the card. The Data section has settings backup and restore (JSON), history export, clear history and *Reset everything* (with confirmation). A three-step welcome tour runs on first install.

### Toolbar badge
Shows the time left (for example `2:41`, or `25m` in the last hour): purple while you're working, orange while you're on a break, and a green `✓` when you're done. It updates every minute.

## Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>L</kbd> | Show / hide the floating card (change it at `chrome://extensions/shortcuts`) |
| <kbd>Tab</kbd> / <kbd>Shift</kbd>+<kbd>Tab</kbd> | Move through the card's controls, tiles and timeline segments (tooltips appear on focus) |
| Arrow keys on the **move** handle | Move the card to another corner |
| <kbd>Esc</kbd> | Hide the current tooltip |
| <kbd>Enter</kbd> / <kbd>Space</kbd> | Open or close a section, press a button |

## Install (Load unpacked)

1. Get the code:
   - **Easiest:** open the repository's **Releases** page, download `akrivia-logout-calculator-vX.Y.Z.zip` and unzip it into a folder you will keep (for example `Documents\akrivia-logout-calculator`).
   - **Or** clone it: `git clone https://github.com/<your-account>/akrivia-logout-calculator.git`
2. Open `chrome://extensions` in Chrome (Edge: `edge://extensions`).
3. Turn on **Developer mode** (top-right switch).
4. Click **Load unpacked** and select the folder that contains `manifest.json`.
5. Pin the extension: click the puzzle icon in the toolbar, then the pin next to **Akrivia Logout & Break Calculator**.
6. The welcome tour opens. Pick your shift profile, then open **Attendance Details** in Akrivia.

> Chrome may ask you to allow notifications. On Windows, also check that Chrome notifications are on in *Settings → System → Notifications*.

## Update to a new version

- **Zip install:** download the new release zip, replace the files in the **same folder**, then click **↻ reload** on the extension's card in `chrome://extensions` and refresh the Akrivia tab.
- **Git install:** run `git pull` in the folder, then click **↻ reload** and refresh the Akrivia tab.

Your settings and history are kept because the extension ID stays the same while you use the same folder.

**Upgrading from 1.x:** your settings are migrated automatically (schema version 2). Your required hours, allowed break, mode and shift length become the *General* profile; the half-day switch selects the *Half day* profile; a minimized card becomes the pill. Nothing is lost, and the welcome tour is skipped.

## How the calculation works

1. Punches are read from the **Punch logs** list (ARIA `role="list"` named *Timeline*). If that list isn't found, the extension scans the page text after the "Punch logs" heading. It never relies on CSS class names.
2. Punches are put in chronological order (the page shows the newest first). When a time goes backwards, the shift crossed midnight and that punch moves to the next day.
3. Duplicate consecutive punches are collapsed (the first In and the last Out of each run are kept). A Punch Out before the first Punch In is ignored.
4. **Worked** = the sum of In→Out intervals (+ now − last In while you are punched in today).
5. **Break** = the sum of Out→In gaps (+ now − last Out while you are on a break today).
6. **Expected logout**
   - **Net** mode: first In + target work + total break.
   - **Gross** mode: first In + shift length + any break beyond the allowance.

Example (the sample day in the tests): first In 08:49:48 AM and 6 breaks totalling **00h 50m 59s**, so with an 8h 30m net target the expected logout is **06:10:47 PM**.

## Privacy

- The extension only runs on `https://*.akriviahcm.com/*`.
- It reads the attendance page in your browser and **never sends data anywhere**: no servers, no analytics, no external fonts or CDNs.
- Settings are stored in `chrome.storage.sync`, which Chrome syncs with your profile. Daily summaries (the last 60 days), the card position and the current status are stored in `chrome.storage.local` on your computer. You can export or delete them at any time in Settings → Data.
- Debug logging (prefixed `[ALC]`) is off by default and only writes to your own browser console.

### Permissions, and why each is needed

| Permission | Why |
| --- | --- |
| `storage` | Save your settings, shift profiles, card position and the 60-day history. |
| `alarms` | Update the toolbar badge every minute and schedule reminders, even when the Akrivia tab is in the background. |
| `notifications` | Show reminders (logout soon, target met, break over, break nudge, forgot to punch in). |
| Host access to `https://*.akriviahcm.com/*` | Run the content script that reads your punch logs on the attendance page. No other site is accessed. |

The keyboard shortcut is declared with `commands`, which needs no permission. The extension does **not** request `tabs`, `scripting`, `clipboardRead`, `<all_urls>` or any remote access.

## Development

```
akrivia-logout-calculator/
  manifest.json
  DESIGN.md                        design system: tokens, components, rules
  src/shared/tokens.css            design tokens (colour roles, type, spacing, motion)
  src/shared/storage.js            settings schema v2, migration, profiles, history helpers
  src/shared/i18n.js               every user-facing string
  src/shared/icons.js              inline SVG icon set
  src/content/parser.js            pure text parsing (punches, day status, calendar)
  src/content/calculator.js        pure calculation and formatting
  src/content/insights.js          late / early-out / regularization rules, week summary
  src/content/planner.js           what-if planner
  src/content/content.js           page reading, observer, the 1-second tick, wiring
  src/ui/                          card (Shadow DOM), ring, timeline, week chart, CSS
  src/background/service-worker.js badge, alarms, notifications, history, shortcut
  src/popup/                       toolbar popup dashboard
  src/options/                     settings page and welcome tour
  icons/                           16/32/48/128 px icons
  tests/                           Node unit tests (no dependencies)
```

Run the tests (Node 18 or newer, no dependencies):

```bash
node --test tests/
# or
npm test
```

The test files cover the parser, calculator, planner, insights, storage migration, WCAG contrast of the colour tokens, i18n keys and manifest/packaging integrity.

After editing the code, click **↻ reload** in `chrome://extensions` and refresh the Akrivia tab. To see what the extension reads, turn on **Debug logging** in Settings → Data and open DevTools on the Akrivia tab.

### Releasing

1. Bump `version` in `manifest.json` **and** `package.json` (a test checks that they match) and add an entry to `CHANGELOG.md`.
2. Commit, then tag and push:
   ```bash
   git tag v2.0.0
   git push origin main --tags
   ```
3. The **Release** workflow:
   - runs the tests;
   - checks that the tag matches the manifest version;
   - zips `manifest.json src icons LICENSE README.md`;
   - verifies that every file the manifest references is in the zip;
   - attaches the zip to a new GitHub Release.

## Disclaimer

This is an unofficial helper and is not affiliated with Akrivia. Always treat Akrivia's own records as the source of truth.

## License

[MIT](LICENSE)
