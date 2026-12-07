# Akrivia Logout & Break Calculator

A Chrome extension that reads your punch logs on the Akrivia HCM attendance page and shows your **break time**, **worked time** and **expected logout time**, live.

Plain HTML, CSS and JavaScript. No build step, no frameworks, no external requests, no analytics. **Everything runs locally in your browser.**

| Working (light) | Working (dark) | Minimized |
| --- | --- | --- |
| ![Card, light theme](docs/screenshots/card-light.png) | ![Card, dark theme](docs/screenshots/card-dark.png) | ![Minimized pill](docs/screenshots/pill.png) |

<details>
<summary>Past day with break details and month summary</summary>

![Past day](docs/screenshots/past-day.png)

</details>

> The screenshots were taken on a demo page that contains the sample day from `tests/calculator.test.js`.

---

## Features

- **Floating card** on `https://caliber.akriviahcm.com/time-attendance/UserAttendance`
  - Big expected logout time, a live countdown and a progress ring (worked vs. target)
  - Tiles: First In · Worked · Total Break · Break Left (red when exceeded) · Overtime
  - Day timeline: green = work, orange = breaks, dashed = projected remaining work. Hover or focus a segment to see its start, end and duration.
  - Collapsible **Break details** list, with the longest break highlighted
  - Collapsible **Month summary**: average daily hours, days below target and total hours, read from the calendar
  - **Copy summary** button (first in, worked, break, logout)
  - Drag it anywhere (position is remembered) or minimize it to a small pill
  - Light and dark theme (auto + manual toggle); respects *reduced motion*
  - Built with Shadow DOM, so it cannot break Akrivia's styles and Akrivia cannot break it
- **Status:** 🟢 Working · 🟠 On break (with a live break timer and "Logout if you return now") · ✅ Done · 📅 Past day
- **Modes**
  - **Net** (default): logout = first In + required work (8h 30m) + total break
  - **Gross shift:** logout = first In + shift length (read from the page, e.g. "09hrs 30mins") + any break beyond the allowance (1h)
  - **Half-day:** uses the half-day target (4h 30m, net)
- **Robust parsing:** handles reverse (newest-first) order, duplicate punches, odd punch counts and night shifts that cross midnight. It does not rely on CSS class names. If the punch logs can't be found, the card says so instead of failing.
- **Toolbar badge:** remaining time (e.g. `2:41`), or `✓` when done. Updated every minute.
- **Notifications** (each can be turned off): reminder X minutes before logout (default 10), target completed, break limit reached.
- **Popup:** today's summary and the last 7 days of history.
- **Settings page:** required hours, allowed break, half-day hours, net/gross mode, shift length fallback, reminder minutes, theme, 12h/24h format, show/hide card, reset position.

## Install (Load unpacked)

1. Download the code:
   - **Easiest:** open the repository's **Releases** page, download `akrivia-logout-calculator-vX.Y.Z.zip` and unzip it to a folder you will keep (for example `Documents\akrivia-logout-calculator`).
   - **Or** clone it: `git clone https://github.com/<your-account>/akrivia-logout-calculator.git`
2. Open `chrome://extensions` in Chrome (Edge: `edge://extensions`).
3. Turn on **Developer mode** (top-right switch).
4. Click **Load unpacked** and select the folder that contains `manifest.json`.
5. Pin the extension: click the puzzle icon in the toolbar, then the pin next to **Akrivia Logout & Break Calculator**.
6. Open your attendance page. The card appears in the bottom-right corner.

> Chrome may ask you to allow notifications. On Windows, also check that Chrome notifications are enabled in *Settings → System → Notifications*.

## Update to a new version

- **Zip install:** download the new release zip, replace the files in the **same folder**, then click the **↻ reload** button on the extension's card in `chrome://extensions`.
- **Git install:** run `git pull` in the folder, then click **↻ reload** in `chrome://extensions`.

Your settings and history are kept, because the extension ID stays the same as long as you use the same folder.

## How the calculation works

1. Punches are read from the **Punch logs** list (ARIA `role="list"` named *Timeline*). If that list isn't found, the extension scans the page text after the "Punch logs" heading.
2. Punches are put in chronological order. When a time goes backwards, the shift crossed midnight and that punch is placed on the next day.
3. Duplicate consecutive punches are collapsed (the first In and the last Out of each run are kept). A Punch Out before the first Punch In is ignored.
4. **Worked** = sum of In→Out intervals (+ now − last In while you are punched in today).
5. **Break** = sum of Out→In gaps (+ now − last Out while you are on a break today).
6. **Expected logout** depends on the mode (see above).

Example (the sample day in the tests): first In 08:49:48 AM and 6 breaks totalling **00h 50m 59s**, so with an 8h 30m net target the expected logout is **06:10:47 PM**.

## Development

```
akrivia-logout-calculator/
  manifest.json
  src/shared/defaults.js          default settings (used everywhere)
  src/content/parser.js           pure text parsing (no DOM)
  src/content/calculator.js       pure calculation and formatting (no DOM)
  src/content/ui.js               Shadow DOM card
  src/content/content.js          page reading, MutationObserver, wiring
  src/content/styles.css          card styles (loaded into the shadow root)
  src/background/service-worker.js badge, alarms, notifications, history
  src/popup/                      toolbar popup
  src/options/                    settings page
  icons/                          16/32/48/128 px icons
  tests/calculator.test.js        unit tests (Node 18+)
```

Run the tests (Node 18 or newer, no dependencies):

```bash
node --test tests/
# or
npm test
```

After editing the code, click **↻ reload** in `chrome://extensions` and refresh the Akrivia tab.

### Releasing

1. Bump `version` in `manifest.json` (and `package.json`) and add an entry to `CHANGELOG.md`.
2. Commit, then tag and push:
   ```bash
   git tag v1.0.1
   git push origin main --tags
   ```
3. The **Release** workflow runs the tests, checks that the tag matches the manifest version, zips the extension and attaches it to a new GitHub Release.

## Privacy

- The extension only runs on `https://*.akriviahcm.com/*`.
- It reads the attendance page in your browser and **never sends data anywhere**: no servers, no analytics, no external CDNs.
- Permissions: `storage` (settings and history), `alarms` (badge and reminders), `notifications`.
- Settings are stored in `chrome.storage.sync` (synced by Chrome with your profile). Daily summaries are stored in `chrome.storage.local` on your computer (last 45 days). You can clear them in Settings → Data.

## Disclaimer

This is an unofficial helper and is not affiliated with Akrivia. Always treat Akrivia's own records as the source of truth.

## License

[MIT](LICENSE)
