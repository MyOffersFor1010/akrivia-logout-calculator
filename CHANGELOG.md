# Changelog

All notable changes to this project are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [2.0.0] - 2026-12-07

A redesign with a new design system, plus insights, planning, week tracking and smarter reminders. Settings from 1.x migrate automatically.

### Added
- **Design system:** `tokens.css` (spacing, radius, type scale, primary 50–900, neutrals, semantic colour roles for light and dark, 3 elevations plus an inner border, 120/200/320 ms motion), an inline SVG icon set (no emoji) and `DESIGN.md`.
- **Card densities:** expanded, compact and pill. The choice is remembered.
- **Hero:** a plain-language sentence ("3h 43m to go · on track"), a progress ring with an outer break ring, status colours, a pulsing break chip and a once-per-day celebration when the target is met.
- **Timeline:** shift window band, "now" marker and a dashed projection, with tooltips on hover and keyboard focus.
- **Tiles with secondary lines:** on time / late by, number of breaks and the longest, allowance, "until 07:22 PM", shift window.
- **Insights:** late punch-in with a grace time, early-out risk, shortfall, missing Punch Out, duplicate punches and accidental punches (< 30 s apart), plus a **Needs regularization** badge.
- **What-if planner:** "break of N minutes now" and "if I leave at …".
- **Week view:** weekly target, carry-over from finished days and an SVG bar chart (Mon–Sun).
- **Shift profiles** (General, Half day, Night, Saturday, or your own) with auto-pick from the page text, weekday or start time, and a manual override from the card.
- **Reminders:** snooze 5/10 min on the logout reminder, a break nudge after N minutes, a forgot-to-punch-in reminder and quiet hours. Each can be toggled.
- **States:** loading skeleton, no punches yet, leave / holiday / week off, and "Couldn't read punch logs" with Retry and Open Attendance Details.
- **Card placement:** the card snaps to the nearest corner when you drop it, stays inside the viewport and moves away from Akrivia's primary buttons. Arrow keys on the move handle change the corner.
- **Keyboard shortcut** <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>L</kbd> to show or hide the card (`chrome.commands`).
- **Popup dashboard:** ring and stats, quick actions (toggle card, copy summary, open attendance), this week's chart, 60-day history with filters and CSV/JSON export.
- **Options page:** sections General, Shift profiles, Breaks, Reminders, Appearance, Data and About, with a live preview, settings backup/restore, reset with confirmation and a three-step welcome tour.
- **Accessibility:** ARIA live announcements when the status changes, focus rings on every control, 32 px minimum hit targets, tooltips on every icon button and reduced-motion support throughout.
- **i18n:** all strings in `src/shared/i18n.js`.
- **Tests:** planner, insights, storage migration, WCAG contrast of the tokens, i18n keys and manifest/packaging integrity. 48 tests in total.
- **Release workflow:** now verifies that every file the manifest references is inside the zip.

### Changed
- **Code structure:** modules for parser, calculator, insights, planner, storage and `ui/` (dom, ring, timeline, week chart, card), with pure calculation functions.
- **Settings schema 2:** shift profiles replace the single required-hours, half-day and mode settings. 1.x settings migrate automatically, and obsolete keys are removed.
- **History:** kept for 60 days (was 45), with late and regularization flags. Days never opened live are filled in from the calendar.
- **Update loop:** one 1-second tick that runs only while the page is visible and the day is live, and a debounced re-parse (400 ms, 2 s max wait) instead of re-parsing on every DOM mutation.
- **Badge:** orange while you're on a break, green ✓ when you're done.
- **Shadow DOM styles:** applied with constructable stylesheets and CSSOM, so a strict page CSP can't block them.
- **Debug logging:** `[ALC]` debug logs appear only when *Debug logging* is turned on.

### Fixed
- The card could cover Akrivia's *Regularize* / *Apply* buttons in the bottom-right corner.
- The card could end up off-screen after the window was resized.
- The status was announced on every tick. Screen readers now hear only real changes.
- A "Today" button in the calendar far above the punch logs could be mistaken for the selected day.
- Leave, holiday and week-off days showed "no punches" instead of a calm "no work expected" state.
- Long status chips no longer push the header buttons out of the card.

## [1.0.0] - 2026-12-07

### Added
- Floating card on the Akrivia attendance page (Shadow DOM, draggable, position saved, minimizes to a pill).
- Live expected logout time, countdown and progress ring.
- Stat tiles: First In, Worked, Total Break, Break Left (red when exceeded), Overtime.
- Day timeline bar with work, break and projected segments, plus hover/focus tooltips.
- Break details list with the longest break highlighted.
- Net and Gross shift calculation modes, half-day target, night-shift (midnight) handling.
- "Past day" mode with final totals and no live timers.
- Month summary from the calendar's daily hours.
- "Copy summary" to the clipboard.
- Toolbar badge with the remaining time, updated every minute.
- Notifications: reminder before logout, target completed, break limit reached (each can be turned off).
- Popup with today's summary and the last 7 days of history.
- Options page (synced with chrome.storage.sync).
- Light and dark themes (auto + manual), 12h/24h time format, reduced-motion support.
- Unit tests for the parser and calculator, and a GitHub Actions release workflow.
