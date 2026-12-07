/**
 * All user-facing strings, in one object per language.
 *
 * AkriviaI18n.t('hero.toGo', { left: '2h 41m' }) -> "2h 41m to go"
 * Placeholders use {name}. Plurals use separate ".one" / ".other" keys.
 * To add a language (e.g. Hindi 'hi', Marathi 'mr'), add an entry to STRINGS
 * with the same keys and a name in LOCALES. Missing keys fall back to English.
 */
(function (root) {
  'use strict';

  const LOCALES = [{ code: 'en', name: 'English' }];

  const en = {
    'app.name': 'Logout Calculator',
    'app.fullName': 'Akrivia Logout & Break Calculator',

    // Status
    'status.working': 'Working',
    'status.break': 'On break',
    'status.over': 'Break over limit',
    'status.overBreak': 'Over limit · {dur}',
    'status.done': 'Target met',
    'status.past': 'Past day',
    'status.waiting': 'Not started',
    'status.loading': 'Loading',
    'status.unknown': 'No data',
    'status.leave': 'On leave',
    'status.holiday': 'Holiday',
    'status.weekoff': 'Weekly off',
    'status.absent': 'Absent',

    // Actions
    'action.move': 'Move card (drag, or arrow keys)',
    'action.settings': 'Settings',
    'action.theme': 'Theme: {name}',
    'action.density': 'View: {name} — switch to {next}',
    'action.expand': 'Expand logout calculator',
    'action.copy': 'Copy summary',
    'action.copyHint': 'Copy first in, worked, break and logout',
    'action.retry': 'Retry',
    'action.openAttendance': 'Open Attendance Details',
    'action.attendance': 'Attendance',
    'action.showCard': 'Show card',
    'action.hideCard': 'Hide card',
    'theme.auto': 'Auto',
    'theme.light': 'Light',
    'theme.dark': 'Dark',
    'density.expanded': 'Expanded',
    'density.compact': 'Compact',
    'density.pill': 'Pill',
    'mode.net': 'Net (excl. breaks)',
    'mode.gross': 'Gross shift',

    // Toasts
    'toast.copied': 'Summary copied',
    'toast.copyFailed': 'Couldn\'t copy',
    'toast.theme': 'Theme: {name}',
    'toast.saved': 'Saved',
    'toast.added': 'Profile added',
    'toast.deleted': 'Profile deleted',
    'toast.restored': 'Restored',
    'toast.restoreFailed': 'That file isn\'t a valid settings backup',
    'toast.cleared': 'History cleared',
    'toast.positionReset': 'Card moved to the bottom-right',

    // Hero
    'hero.label.working': 'Expected logout',
    'hero.label.break': 'Logout if you return now',
    'hero.label.done': 'Target met at',
    'hero.label.pastOut': 'Logged out at',
    'hero.label.pastOpen': 'Expected logout',
    'hero.toGo': '{left} to go',
    'hero.onTrack': 'on track',
    'hero.breakOver': 'break over by {over}',
    'hero.backFromBreak': 'Back from break? You\'ll leave at {time}',
    'hero.done': 'Done — you can log out',
    'hero.doneOvertime': 'Done — {ot} overtime',
    'hero.pastMet': 'Target met · worked {worked}',
    'hero.pastShort': 'Worked {worked} · {short} below target',
    'ring.ofTarget': 'of target',
    'ring.label': '{pct}% of the {target} target worked. Break used: {used} of {allowed}.',

    // Tiles
    'tile.firstIn': 'First in',
    'tile.worked': 'Worked',
    'tile.break': 'Break',
    'tile.breakLeft': 'Break left',
    'tile.breakOver': 'Break over',
    'tile.remaining': 'Remaining',
    'tile.shortBy': 'Below target by',
    'tile.overtime': 'Overtime',
    'tile.shift': 'Shift',
    'tile.auto': 'auto',
    'tile.onTime': 'On time',
    'tile.late': 'Late by {dur}',
    'tile.ofTarget': 'of {target}',
    'tile.ofAllowed': 'of {allowed} allowed',
    'tile.overAllowance': 'over the {allowed} allowance',
    'tile.until': 'until {time}',
    'tile.since': 'since {time}',
    'tile.longest': 'longest {dur}',
    'tile.breaks.one': '1 break',
    'tile.breaks.other': '{n} breaks',
    'tile.punches.one': '1 punch',
    'tile.punches.other': '{n} punches',
    'pill.left': '{dur} left',
    'pill.break': 'Break {dur}',
    'pill.done': 'Done',

    // Timeline
    'timeline.title': 'Day timeline',
    'timeline.work': 'Work',
    'timeline.break': 'Break',
    'timeline.projected': 'Remaining',
    'timeline.shift': 'Shift',
    'timeline.now': 'now',
    'timeline.ongoing': '(ongoing)',
    'timeline.segment': '{kind}: {start} – {end} · {dur}',
    'timeline.label': 'Timeline of your day from {start} to {end}. Focus a segment for details.',

    // Sections
    'section.plan': 'Plan ahead',
    'section.week': 'This week',
    'section.breaks': 'Breaks',
    'section.month': 'This month',
    'section.insights': 'Insights',

    // Planner
    'plan.breakLabel': 'Take a break of',
    'plan.breakMinutes': 'Break length in minutes',
    'plan.minNow': 'min now',
    'plan.breakResult': 'You\'d leave at {time}',
    'plan.withinLimit': '{left} of break allowance left after it',
    'plan.overLimit': 'Goes over the break limit by {over}',
    'plan.alreadyDone': 'Target already met — a break won\'t change anything.',
    'plan.leaveLabel': 'If I leave at',
    'plan.shortfall': '{dur} short of target',
    'plan.overtime': '{dur} overtime',
    'plan.exact': 'Exactly on target',
    'plan.inPast': 'That time has already passed.',

    // Week
    'week.progress': '{worked} of {target}',
    'week.carrySurplus': '+{dur} ahead',
    'week.carryDeficit': '{dur} behind',
    'week.carryEven': 'On pace',
    'week.noData': 'no data',
    'week.chartLabel': 'Worked hours per day this week compared with the daily target',
    'week.bar': '{day}: {worked} of {target}',
    'week.left': '{dur} left this week.',
    'week.note': 'Carry-over counts finished days with data.',

    // Breaks / month
    'breaks.none': 'No breaks yet',
    'breaks.longest': 'Longest',
    'breaks.ongoing': 'Ongoing',
    'breaks.now': 'now',
    'month.avg': 'Average / day',
    'month.total': 'Total hours',
    'month.days': 'Days counted',
    'month.below': 'Below target',
    'month.belowDays.one': '1 day',
    'month.belowDays.other': '{n} days',
    'month.none': 'No daily hours found in the calendar yet.',
    'month.note': 'From the calendar\'s daily hours (target {target}).',

    // Insights
    'insight.late': 'Punched in {dur} late (after {grace} grace).',
    'insight.shortfall': 'Worked {dur} less than the target.',
    'insight.earlyOut': 'Left {dur} before the shift ended.',
    'insight.earlyOutRisk': 'If that was your last Punch Out, you\'re {dur} short.',
    'insight.leadingOut': 'Punch Out at {time} came before the first Punch In.',
    'insight.duplicateIn': 'Two Punch Ins in a row ({time}).',
    'insight.duplicateOut': 'Two Punch Outs in a row ({time}).',
    'insight.accidental': 'Punches {sec}s apart at {time} look accidental.',
    'insight.missingOut': 'No Punch Out after {time}.',
    'badge.late': 'Late by {dur}',
    'badge.regularize': 'Needs regularization',
    'badge.regularizeHint': 'Some punches look irregular (see Insights). Check them and apply for regularization if needed.',

    // Footer / states
    'footer.profile': 'Shift profile',
    'footer.auto': 'Auto ({name})',
    'state.loading': 'Reading your punch logs…',
    'state.emptyToday.title': 'No punches yet today',
    'state.emptyToday.text': 'Your first Punch In will show up here automatically.',
    'state.emptyPast.title': 'No punches on this day',
    'state.emptyPast.text': 'Pick another date on the calendar to see its totals.',
    'state.notFound.title': 'Couldn\'t read punch logs',
    'state.notFound.text': 'Open Attendance Details and select a day. If Akrivia changed its layout, press Retry once the punch logs are visible.',
    'state.leave.title': 'On leave',
    'state.holiday.title': 'Holiday',
    'state.weekoff.title': 'Weekly off',
    'state.absent.title': 'Marked absent',
    'state.off.text': 'No work is expected on this day.',
    'state.absent.text': 'No punches were recorded on this day.',

    // Live announcements (status changes only)
    'announce.working': 'Working. Expected logout {time}.',
    'announce.break': 'On break. Logout if you return now: {time}.',
    'announce.over': 'Break limit exceeded by {over}.',
    'announce.done': 'Target met. You can log out.',

    // Copy summary
    'summary.title': 'Attendance summary – {date}',
    'summary.firstIn': 'First In:        {v}',
    'summary.worked': 'Worked:          {v}',
    'summary.break': 'Total break:     {v} ({n})',
    'summary.logout': 'Expected logout: {v}',
    'summary.loggedOut': 'Logged out:      {v}',
    'summary.profile': 'Profile:         {v} ({target} target)',
    'summary.overtime': 'Overtime:        {v}',
    'summary.remaining': 'Remaining:       {v}',
    'summary.regularize': 'Note: some punches may need regularization.',
    'summary.none': 'No punch data available.',

    // Popup
    'popup.noLive.title': 'No live data for today',
    'popup.noLive.text': 'Open your Akrivia attendance page to see today\'s logout time.',
    'popup.workLeft': '{dur} of work left when you\'re back',
    'popup.history': 'History',
    'popup.filter': 'Filter history',
    'popup.filter.all': 'All',
    'popup.filter.below': 'Below',
    'popup.filter.met': 'Met',
    'popup.filter.irregular': 'Flags',
    'popup.flag.late': 'Late',
    'popup.flag.reg': 'Check',
    'popup.exportCsv': 'Export history as CSV',
    'popup.exportJson': 'Export history as JSON',
    'popup.historyEmpty': 'History builds up as you use the extension.',
    'popup.noMatch': 'No days match this filter.',
    'popup.fromCalendar': 'From calendar',
    'popup.breakShort': 'break {dur}',
    'popup.settings': 'All settings',
    'popup.version': 'v{v}',

    // Notifications + badge
    'notify.reminder.title': '{mins} min to logout',
    'notify.reminder.body': 'Your expected logout is {time}.',
    'notify.snooze5': 'Snooze 5 min',
    'notify.snooze10': 'Snooze 10 min',
    'notify.done.title': 'Target completed — you can log out',
    'notify.done.body': 'You reached your {profile} target at {time}.',
    'notify.breakOver.title': 'Break limit reached',
    'notify.breakOver.body': 'You\'ve used your {allowed} break allowance.',
    'notify.nudge.title': 'You\'ve been on break {mins} min',
    'notify.nudge.body': 'Logout if you return now: {time}.',
    'notify.forgot.title': 'Forgot to punch in?',
    'notify.forgot.body': 'Your {profile} shift started at {time} and there\'s no punch yet today.',
    'badge.title.done': 'Target completed — you can log out',
    'badge.title.remaining': 'Logout at {time}',
    'badge.title.break': 'Logout at {time} if you return now',

    // Options
    'options.title': 'Settings – Akrivia Logout & Break Calculator',
    'options.skip': 'Skip to settings',
    'options.lead': 'Changes save automatically and sync with your Chrome profile.',
    'options.nav.general': 'General',
    'options.nav.profiles': 'Shift profiles',
    'options.nav.breaks': 'Breaks',
    'options.nav.reminders': 'Reminders',
    'options.nav.appearance': 'Appearance',
    'options.nav.data': 'Data',
    'options.nav.about': 'About',
    'options.activeProfile': 'Shift profile',
    'options.activeProfileHint': 'Auto picks a profile from the shift shown on the page, then by weekday.',
    'options.auto': 'Auto (recommended)',
    'options.workingDays': 'Working days',
    'options.workingDaysHint': 'Used for the weekly target and the week chart.',
    'options.weeklyTarget': 'Weekly target',
    'options.weeklyHint': '0h 0m = automatic: {auto} ({days} working days × daily target).',
    'options.lateGrace': 'Late-in grace time (minutes)',
    'options.lateGraceHint': 'Punching in later than shift start + grace shows "Late by …".',
    'options.showCard': 'Show the floating card on Akrivia',
    'options.showCardHint': 'Badge and reminders keep working when it is hidden.',
    'options.shortcut': 'Keyboard shortcut',
    'options.shortcutHint': 'Toggle the card:',
    'options.changeShortcut': 'Change shortcut',
    'options.noShortcut': 'not set',
    'options.language': 'Language',
    'options.languageHint': 'More languages (Hindi, Marathi) can be added in i18n.js.',
    'options.addProfile': 'Add profile',
    'options.resetProfiles': 'Restore built-in profiles',
    'options.resetProfilesText': 'Replaces your profiles with General, Half Day, Night Shift and Saturday.',
    'options.profilesHint': 'The first profile sets the daily target used for the weekly target. "Match" is a word from the page\'s shift name (e.g. "night").',
    'options.profileName': 'Profile name',
    'options.deleteProfile': 'Delete {name}',
    'options.deleteProfileText': 'This profile will be removed. Days already in history are not affected.',
    'options.delete': 'Delete',
    'options.primary': 'Primary',
    'options.start': 'Shift start',
    'options.end': 'Shift end',
    'options.required': 'Work needed (net)',
    'options.allowedBreak': 'Allowed break (min)',
    'options.mode': 'Calculation',
    'options.match': 'Match page text',
    'options.autoDays': 'Auto-pick on',
    'options.newProfile': 'New profile',
    'options.hours': 'Hours',
    'options.minutes': 'Minutes',
    'options.allowedBreaks': 'Allowed break per profile (minutes)',
    'options.allowedBreaksHint': 'Break Left turns red once you go past it.',
    'options.accidental': 'Accidental punch threshold (seconds)',
    'options.accidentalHint': 'Punches closer than this are flagged as possibly accidental. 0 turns the check off.',
    'options.notifyReminder': 'Before logout',
    'options.notifyReminderHint': 'Includes Snooze 5 / 10 min buttons.',
    'options.minBefore': 'min before',
    'options.min': 'min',
    'options.notifyDone': 'Target completed',
    'options.notifyDoneHint': '"Target completed — you can log out".',
    'options.notifyBreak': 'Break over limit',
    'options.notifyBreakHint': 'While you are on a break past the allowance.',
    'options.notifyNudge': 'Long break nudge',
    'options.notifyNudgeHint': '"You\'ve been on break 20 min".',
    'options.notifyForgot': 'Forgot to punch in',
    'options.notifyForgotHint': 'When you open Akrivia after shift start + grace with no punch today.',
    'options.quiet': 'Quiet hours',
    'options.quietHint': 'No notifications in this window.',
    'options.theme': 'Theme',
    'options.timeFormat': 'Time format',
    'options.12h': '12-hour',
    'options.24h': '24-hour',
    'options.density': 'Card density',
    'options.snap': 'Snap to corners',
    'options.snapHint': 'Dragging drops the card into the nearest corner.',
    'options.avoid': 'Don\'t cover Akrivia\'s buttons',
    'options.avoidHint': 'Moves to a free corner if a primary button is underneath.',
    'options.position': 'Card position',
    'options.positionHint': 'Move the card back to the bottom-right corner.',
    'options.resetPosition': 'Reset position',
    'options.preview': 'Live preview',
    'options.exportHistory': 'Export history',
    'options.historyCount': '{n} days stored (keeps the last {max}).',
    'options.backup': 'Back up settings',
    'options.backupHint': 'Save all settings and profiles as a JSON file, or restore one.',
    'options.backupBtn': 'Back up',
    'options.restoreBtn': 'Restore',
    'options.restoreTitle': 'Restore settings?',
    'options.restoreText': 'Your current settings and profiles will be replaced by the ones in the file.',
    'options.clearHistory': 'Clear history',
    'options.clearHistoryHint': 'Deletes stored daily summaries on this computer.',
    'options.clearHistoryText': 'All stored daily summaries will be deleted. This can\'t be undone.',
    'options.clear': 'Clear',
    'options.reset': 'Reset to defaults',
    'options.resetHint': 'Restores every setting and the built-in profiles.',
    'options.resetText': 'Every setting and profile goes back to its default. Your history is kept.',
    'options.resetBtn': 'Reset',
    'options.cancel': 'Cancel',
    'options.debug': 'Debug logging',
    'options.debugHint': 'Writes [ALC] messages to the page console. Leave off normally.',
    'options.privacy': 'Everything runs locally in your browser. No servers, no analytics, no external fonts or CDNs. Your data never leaves this computer (settings sync through your own Chrome profile).',
    'options.permissions': 'Permissions',
    'options.perm.storage': 'settings, card position and your history.',
    'options.perm.alarms': 'the badge countdown and scheduled reminders.',
    'options.perm.notifications': 'reminder pop-ups.',
    'options.perm.host': 'read your punch logs on the attendance page. No other site.',
    'options.replayWelcome': 'Show welcome tour',

    // Onboarding
    'welcome.1.title': 'Know exactly when you can leave',
    'welcome.1.text': 'The calculator reads your punch logs on Akrivia and shows your break time, worked time and expected logout, live. Everything stays on your computer.',
    'welcome.1.a': 'Live logout time and countdown',
    'welcome.1.b': 'Break tracking with limits and reminders',
    'welcome.1.c': 'Week progress, insights and history',
    'welcome.2.title': 'Set your shift',
    'welcome.2.text': 'These are the defaults for your General shift. You can add more profiles later.',
    'welcome.2.start': 'Shift starts',
    'welcome.2.end': 'Shift ends',
    'welcome.2.required': 'Work needed (h:mm)',
    'welcome.2.break': 'Allowed break (min)',
    'welcome.3.title': 'Where the card lives',
    'welcome.3.text': 'On the Attendance page a card appears in the bottom-right corner. Drag it to any corner, switch between Expanded, Compact and Pill, or press Alt+Shift+L to hide it.',
    'welcome.back': 'Back',
    'welcome.next': 'Next',
    'welcome.skip': 'Skip',
    'welcome.done': 'Get started'
  };

  const STRINGS = { en };
  let current = 'en';

  function setLocale(code) {
    current = STRINGS[code] ? code : 'en';
  }

  function locale() {
    return current;
  }

  /**
   * Translate a key, replacing {placeholders}. Unknown keys return the key
   * itself so a missing string is visible but never breaks the UI.
   */
  function t(key, vars) {
    const table = STRINGS[current] || en;
    let s = table[key];
    if (s === undefined) s = en[key];
    if (s === undefined) return key;
    if (vars) s = s.replace(/\{(\w+)\}/g, (m, name) => (vars[name] !== undefined ? String(vars[name]) : m));
    return s;
  }

  /** Fill [data-i18n], [data-i18n-title], [data-i18n-aria] inside a root. */
  function apply(rootEl) {
    const r = rootEl || document;
    r.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
    r.querySelectorAll('[data-i18n-title]').forEach((el) => { el.title = t(el.dataset.i18nTitle); });
    r.querySelectorAll('[data-i18n-aria]').forEach((el) => { el.setAttribute('aria-label', t(el.dataset.i18nAria)); });
  }

  const api = { t, setLocale, locale, apply, locales: () => LOCALES.slice(), STRINGS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.AkriviaI18n = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
