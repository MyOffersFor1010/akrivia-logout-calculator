# Design system

This document describes the visual language of the Akrivia Logout & Break Calculator (v2): the tokens, the components and the rules for using them. Every surface uses it: the floating card on the attendance page, the toolbar popup and the options page.

- **Tokens:** [`src/shared/tokens.css`](src/shared/tokens.css)
- **Components:** [`src/ui/components.css`](src/ui/components.css)
- **Card layout:** [`src/ui/card.css`](src/ui/card.css)
- **Icons:** [`src/shared/icons.js`](src/shared/icons.js)

Everything ships as plain CSS and JS. There are no web fonts, no CDNs and no build step.

---

## 1. Principles

1. **One number first.** The card answers "when can I leave?" before anything else. The logout time is the largest element on the card. Everything else supports it.
2. **Calm by default, loud when it matters.** Neutral surfaces with one accent colour. Status colours (warning, danger, success) appear only when the status needs attention.
3. **Never get in the way.** The card snaps to a corner, stays inside the viewport and moves away from Akrivia's primary buttons. It can be collapsed to a pill or hidden with <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>L</kbd>.
4. **Readable for everyone.** WCAG 2.2 AA contrast in both themes (checked by a test), visible focus rings, hit targets of at least 32 px, motion that respects *reduced motion*, and screen-reader announcements when the status changes.
5. **Isolated.** The card lives in a closed Shadow DOM, so Akrivia's CSS cannot reach it and its CSS cannot leak out. All styles are applied through CSSOM, so a strict page CSP cannot block them.

## 2. Tokens

All tokens are CSS custom properties prefixed with `--alc-`. They are defined on `:root, :host` so the same file works in pages and in the shadow root. Set `data-theme="dark"` on any ancestor to switch theme. The *auto* setting follows `prefers-color-scheme`.

### Spacing (4/8 pt grid)

| Token | Value | Typical use |
| --- | --- | --- |
| `--alc-space-1` | 4px | icon-to-label gap, header gaps |
| `--alc-space-2` | 8px | chip padding, gaps between tiles |
| `--alc-space-3` | 12px | tile padding |
| `--alc-space-4` | 16px | card padding, gaps between sections |
| `--alc-space-5` | 20px | options page cards |
| `--alc-space-6` | 24px | options page sections |
| `--alc-space-8` | 32px | page gutters |

### Radius

| Token | Value | Use |
| --- | --- | --- |
| `--alc-radius-sm` | 8px | buttons, inputs, icon buttons |
| `--alc-radius-md` | 12px | tiles, insight rows, sections |
| `--alc-radius-lg` | 16px | the card, the popup, dialogs |
| `--alc-radius-pill` | 999px | chips, the pill, toggles |

### Type

The font stack is the system UI stack (`Segoe UI Variable` on Windows, `-apple-system` on macOS). Inter is used only if it is already installed. No font is downloaded.

| Token | Size | Use |
| --- | --- | --- |
| `--alc-text-11` | 11px | eyebrow labels (uppercase, +0.06em tracking), axis labels |
| `--alc-text-12` | 12px | chips, tile secondary lines, captions |
| `--alc-text-13` | 13px | body text in the card, the title |
| `--alc-text-14` | 14px | popup and options body text |
| `--alc-text-16` | 16px | tile values, section headings |
| `--alc-text-20` | 20px | popup hero time, options page headings |
| `--alc-text-28` | 28px | ring percentage (expanded) |
| `--alc-text-40` | 40px | the hero logout time |

Weights: `regular 400`, `medium 500`, `semibold 600`, `bold 700`. Numbers that change over time use `font-variant-numeric: tabular-nums`, so the digits don't jump around.

### Colour

**Primary scale** `--alc-primary-50` … `--alc-primary-900`; 600 is the brand colour `#5B4FCF`.
**Neutral scale** `--alc-gray-0` … `--alc-gray-950`.

Components never use the scales directly. They use **roles**, which change with the theme:

| Role | Light | Dark | Use |
| --- | --- | --- | --- |
| `--alc-bg` | `#ffffff` | `#1a1826` | card / page background |
| `--alc-surface` | `#f6f6fa` | `#221f30` | tiles, sections |
| `--alc-surface-raised` | `#ffffff` | `#2c2a3b` | menus, tooltips, dialogs |
| `--alc-border` / `-strong` | `#dedce8` / `#c4c1d3` | `#3a374d` / `#4d4a63` | dividers / input borders |
| `--alc-text` | `#1a1826` | `#f2f1f8` | primary text |
| `--alc-text-muted` | `#5a5770` | `#b3b0c9` | labels, secondary lines |
| `--alc-accent` (+ `-hover`, `-soft`, `on-accent`) | `#5b4fcf` | `#ada4ef` | primary actions, the working status, progress |
| `--alc-success` (+ `-soft`) | `#157347` | `#5fd39b` | target met, overtime, on time |
| `--alc-warning` (+ `-soft`) | `#9a4d00` | `#f5b85c` | on break, late, close to the limit |
| `--alc-danger` (+ `-soft`) | `#c0283a` | `#ff8f99` | break over limit, needs regularization |
| `--alc-info` (+ `-soft`) | `#1d5bbf` | `#8bb8ff` | neutral hints (accidental punches) |
| `--alc-work-fill` | `#5b4fcf` | `#8c80e5` | timeline / chart work segments |
| `--alc-break-fill` | `#c2700a` | `#f0a142` | timeline break segments, the outer ring |
| `--alc-shift-fill` | `#e6e3fb` | `#2f2a55` | the shift window band |
| `--alc-track` | `#edecf3` | `#2c2a3b` | empty ring / bar tracks |

**Contrast rules** (enforced by [`tests/contrast.test.js`](tests/contrast.test.js), which parses `tokens.css`):

- Text roles (`text`, `text-muted`, `accent`, `success`, `warning`, `danger`, `info`) reach **≥ 4.5:1** on `bg`, `surface` and their own `-soft` background, in both themes.
- `on-accent` reaches 4.5:1 on `accent`.
- Graphic fills (`work-fill`, `break-fill`) reach **≥ 3:1** against `bg` (WCAG 1.4.11, non-text contrast).

Colour is never the only signal. Every status also has an icon and text (for example ⚠ "Over limit · 20m"), and the dashed projection on the timeline differs from real work by its pattern as well as its colour.

### Elevation

| Token | Use |
| --- | --- |
| `--alc-shadow-1` | tiles on hover, small controls |
| `--alc-shadow-2` | the pill, tooltips, the toast, popovers |
| `--alc-shadow-3` | the floating card and dialogs |
| `--alc-inner-border` | a hairline inside a shadowed surface, so its edge stays crisp on any page background |

In dark mode the shadows are darker and the card adds a 1px `--alc-border` inset, because shadows are hard to see on dark pages.

### Motion

| Token | Value | Use |
| --- | --- | --- |
| `--alc-dur-1` | 120ms | hover, press, focus |
| `--alc-dur-2` | 200ms | expand/collapse, ring and bar progress, the number roll |
| `--alc-dur-3` | 320ms | card enter, snapping to a corner, the celebration |
| `--alc-ease` | `cubic-bezier(0.2, 0, 0, 1)` | everything (a standard "emphasized decelerate") |

With `prefers-reduced-motion: reduce`, all durations become `0ms` and the infinite animations (break pulse, skeleton shimmer) are turned off. JS checks `AkriviaDom.reduceMotion()` before it rolls numbers or runs the celebration.

### Focus

`--alc-focus` is a 2px gap ring plus a 2px accent ring, applied with `:focus-visible` to every interactive element. It is never removed without a replacement.

## 3. Icons

[`src/shared/icons.js`](src/shared/icons.js) is a small inline SVG set:

- 24×24 grid, **1.5px stroke**, round caps and joins, `currentColor`, no fills except `play` and `drag`.
- `AkriviaIcons.svg(name, size)` returns static markup with `aria-hidden="true"` and `focusable="false"`. The accessible name always comes from the button's `aria-label`, never from the icon.
- Default sizes: 16px in buttons and chips, 14px inside chips and insight rows, 20px in empty states.
- No emoji anywhere in the UI. Emoji render differently on every OS and can't be themed.

Available names: `clock, coffee, play, pause, check, alert, info, settings, chevron, chevronDown, copy, bell, moon, sun, auto, drag, calendar, refresh, external, densityExpanded, densityCompact, densityPill, download, upload, plus, trash, close, sparkle, eye, eyeOff, keyboard, shield, user`.

## 4. Components

All component classes are prefixed with `alc-`.

### Button (`.alc-btn`)
- Variants: default (accent fill, primary), `.is-secondary` (accent-soft fill), `.is-ghost` (transparent), `.is-danger`; `.is-block` stretches to full width.
- Minimum height 32px, radius `sm`, label 13px semibold, optional leading 16px icon.
- One primary button per view, at most.

### Icon button (`.alc-icon-btn`)
- 32×32 hit target and a 16px icon.
- It **must** have `aria-label` and `data-tip`. The card's tooltip layer shows `data-tip` on hover and on keyboard focus, and <kbd>Esc</kbd> hides it.

### Chip (`.alc-chip`)
- Height 24px with pill radius. It shows one status: `data-tone="working | break | over | done | past | idle"`.
- The working and break tones show a dot (the break dot pulses). The others show an icon.
- In the card header the chip has priority. If the header would overflow, the title is hidden first (`.alc-hdr.is-tight`), and only then is the chip text truncated.

### Tile (`.alc-tile`)
- A label `.alc-tile-k` (12px muted), a value `.alc-tile-v` (16px semibold, tabular) and an optional secondary line `.alc-tile-s` (12px muted).
- `data-tone` tints the background with the role's `-soft` colour and the value with the role colour. It is used for *Break over* (danger), *Overtime* (success) and *Late* (warning).
- Tiles marked `.alc-x` appear only in the expanded density.

### Progress ring (`ui/ring.js`)
- Inner ring (r=44): progress towards the work target, coloured by status tone.
- Outer ring (r=55): break used out of the allowance, in `break-fill`. It turns `danger` above 100%.
- The centre shows the percentage and the caption "of target". It has `role="img"` with a full `aria-label`.
- When the target is reached, a single celebration runs (a sparkle burst plus the ring scaling up) **once per day** (stored as `celebratedDate`), and never with reduced motion.

### Timeline (`ui/timeline.js`)
- Shift window band (`shift-fill`), work segments (`work-fill`), break segments (`break-fill`), a dashed projection of the remaining work, and a 2px "now" marker.
- Every segment is focusable and has a `data-tip` with start → end and duration. A legend sits above the bar.

### Week chart (`ui/weekchart.js`)
- Seven bars (Mon–Sun) built as hand-made SVG. Each has a dashed target marker and a `<title>` for assistive tech. Today is shown in bold.

### Insight row (`.alc-insights li`)
- An icon plus one sentence, radius `sm`, toned with `data-tone="info | warning | danger"`.
- If any row is `danger`, the hero shows the **Needs regularization** badge.

### Section (`.alc-sec`)
- A disclosure (`.alc-sec-btn[aria-expanded]` + `.alc-sec-body`) with a chevron and an optional count or value on the right.
- Open/closed state is remembered for each section (`openSections`).

### States
| State | Pattern |
| --- | --- |
| Loading | skeleton blocks with a shimmer (static with reduced motion), shown for at most 4 s |
| No punches today | a calm empty state with a clock icon and the shift window |
| Couldn't read the page (`.alc-state`) | a warning icon, an explanation, a **Retry** primary button and an **Open Attendance Details** secondary button |
| Past day | a calendar chip, final totals, no live timers |
| Leave / holiday / week off | a calendar icon in success-soft and "No work is expected on this day." |

### Densities
| Density | Width | Contents |
| --- | --- | --- |
| Expanded | 360px | header, hero, 6 tiles, insights, timeline, sections, footer |
| Compact | 320px | header (no title), hero, 4 tiles |
| Pill | auto | status dot, logout time, time left, a thin progress line |

## 5. Layout and behaviour of the card

- **Placement:** the card snaps to the nearest viewport corner when you drop it (with a 16px inset). Arrow keys on the drag handle move it between corners.
- **Viewport:** max height `100vh − 24px`; the body scrolls with `overscroll-behavior: contain`.
- **Obstacle avoidance:** filled, saturated buttons that are visible on the page (such as Akrivia's *Regularize* or *Apply* buttons) are detected. If the chosen corner would cover one, the card tries the other corners. This can be turned off in Settings → Appearance.
- **Live updates:** one 1-second tick runs, and only while the page is visible and a live day is shown. Numbers roll (200ms) only when their text changes.
- **Announcements:** an `aria-live="polite"` region announces status changes (for example "On break", "Target met") once per change, never every second.

## 6. Writing

- Sentence case everywhere. Write numbers as `3h 43m` in prose and `03h 43m 00s` in tiles.
- Times follow the user's 12h/24h setting.
- Say what to do, not what went wrong: "Open Attendance Details and select a day" instead of "Parse error".
- Every string lives in [`src/shared/i18n.js`](src/shared/i18n.js). A test fails if the source uses a key that doesn't exist.

## 7. Adding something new

1. Use role tokens, never raw hex values or scale steps, in component CSS.
2. If you add a role colour, add it to both themes and to `tests/contrast.test.js`.
3. Give every interactive element a visible label or an `aria-label`, plus `data-tip` if it is icon-only.
4. Keep hit targets at least 32×32.
5. Add the strings to `i18n.js`.
6. Check the light, dark, compact and reduced-motion versions.
