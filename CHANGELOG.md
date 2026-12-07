# Changelog

All notable changes to this project are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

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
