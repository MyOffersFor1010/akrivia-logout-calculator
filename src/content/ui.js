/**
 * Floating card UI rendered inside a closed Shadow DOM.
 *
 * AkriviaUI.create(options) builds the card once. content.js then calls
 * render(model) whenever data changes (every second for live days).
 * The UI never reads the page; it only displays the model it is given.
 */
(function (root) {
  'use strict';

  const C = root.AkriviaCalc;
  const HOST_ID = 'akrivia-logout-calculator-root';
  const MARGIN = 12;

  const ICONS = {
    clock: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><path d="M12 7v5l3.2 2"/></svg>',
    auto: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v17" /><path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor"/></svg>',
    light: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
    dark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z"/></svg>',
    min: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 12h12"/></svg>',
    gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
    copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2.5"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/></svg>',
    search: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>'
  };

  const STATUS = {
    working: { chip: '\u{1F7E2} Working' },
    break: { chip: '\u{1F7E0} On break' },
    done: { chip: '✅ Done' },
    past: { chip: '\u{1F4C5} Past day' },
    none: { chip: '⏳ Waiting' }
  };

  const TEMPLATE = `
    <div class="wrap" data-theme="light">
      <section class="card" role="region" aria-label="Akrivia logout and break calculator" data-ref="card">
        <header class="hdr" data-ref="hdr">
          <div class="title" tabindex="0" data-ref="handle" aria-label="Logout Calculator. Drag, or use arrow keys, to move the card.">${ICONS.clock}<span>Logout Calculator</span></div>
          <span class="chip" data-ref="chip" role="status" aria-live="polite"></span>
          <div class="actions">
            <button class="icon-btn" type="button" data-act="theme" data-ref="themeBtn" aria-label="Theme: auto. Click to change." title="Theme"></button>
            <button class="icon-btn" type="button" data-act="minimize" aria-label="Minimize" title="Minimize">${ICONS.min}</button>
            <button class="icon-btn" type="button" data-act="settings" aria-label="Open settings" title="Settings">${ICONS.gear}</button>
          </div>
        </header>

        <div class="body" data-ref="body">
          <div class="hero">
            <div class="ring" data-ref="ring" role="img" aria-label="Progress">
              <svg viewBox="0 0 120 120" aria-hidden="true">
                <defs>
                  <linearGradient id="lc-grad" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0" stop-color="#5b4fcf"/><stop offset="1" stop-color="#9b8cff"/>
                  </linearGradient>
                </defs>
                <circle class="track" cx="60" cy="60" r="52" fill="none" stroke-width="11"/>
                <circle class="bar" data-ref="ringBar" cx="60" cy="60" r="52" fill="none" stroke-width="11"
                        stroke-dasharray="326.73" stroke-dashoffset="326.73"/>
              </svg>
              <div class="ring-center"><strong data-ref="pct">0%</strong><small>of target</small></div>
            </div>
            <div class="hero-text">
              <div class="eyebrow" data-ref="heroLabel">Expected logout</div>
              <div class="big" data-ref="logout" aria-live="off">--:--</div>
              <div class="countdown" data-ref="countdown"></div>
              <div class="sub" data-ref="heroSub"></div>
            </div>
          </div>

          <div class="tiles">
            <div class="tile"><div class="k">First In</div><div class="v" data-ref="tFirst">--</div><div class="s" data-ref="tFirstSub"></div></div>
            <div class="tile"><div class="k">Worked</div><div class="v" data-ref="tWorked">--</div><div class="s" data-ref="tWorkedSub"></div></div>
            <div class="tile"><div class="k">Total Break</div><div class="v" data-ref="tBreak">--</div><div class="s" data-ref="tBreakSub"></div></div>
            <div class="tile" data-ref="tLeftTile"><div class="k" data-ref="tLeftKey">Break Left</div><div class="v" data-ref="tLeft">--</div><div class="s" data-ref="tLeftSub"></div></div>
            <div class="tile" data-ref="tOverTile" data-tone="good" hidden><div class="k">Overtime</div><div class="v" data-ref="tOver">--</div></div>
          </div>

          <div class="tl">
            <div class="tl-head">
              <span>Day timeline</span>
              <span class="legend" aria-hidden="true"><span><i class="lw"></i>Work</span><span><i class="lb"></i>Break</span><span data-ref="legendProj"><i class="lp"></i>Left</span></span>
            </div>
            <div class="tl-bar" data-ref="bar" role="group" aria-label="Day timeline"></div>
            <div class="tl-axis"><span data-ref="axisStart"></span><span data-ref="axisEnd"></span></div>
          </div>

          <details data-ref="brkDetails">
            <summary>Break details <span class="count" data-ref="brkCount">0</span></summary>
            <ol class="brk-list" data-ref="brkList"></ol>
          </details>

          <details data-ref="monthDetails">
            <summary>Month summary</summary>
            <div class="month" data-ref="month"></div>
          </details>

          <div class="notes" data-ref="notes" hidden></div>

          <div class="foot">
            <label class="switch" title="Use the half-day target">
              <input type="checkbox" data-act="halfday" data-ref="halfDay" aria-label="Half-day mode">
              <span class="track" aria-hidden="true"></span>Half-day
            </label>
            <button class="btn" type="button" data-act="copy">${ICONS.copy}Copy summary</button>
          </div>
        </div>

        <div class="empty" data-ref="empty" hidden>
          <div class="ico">${ICONS.search}</div>
          <h3 data-ref="emptyTitle">Couldn't find punch logs</h3>
          <p data-ref="emptyText"></p>
        </div>

        <div class="toast" data-ref="toast" role="status" aria-live="polite"></div>
      </section>

      <button class="pill" type="button" data-ref="pill" hidden aria-label="Expand logout calculator">
        <span class="dot"></span><span class="pt" data-ref="pillTime">--:--</span><span class="pc" data-ref="pillCount"></span>
      </button>

      <div class="tip" data-ref="tip" role="tooltip" hidden></div>
    </div>`;

  /**
   * @param {object} opts
   * @param {string} opts.css stylesheet text
   * @param {(action:string, value?:any)=>void} opts.onAction
   * @param {{left:number, top:number}|null} opts.position saved position
   * @param {boolean} opts.minimized
   */
  function create(opts) {
    const existing = document.getElementById(HOST_ID);
    if (existing) existing.remove();

    const host = document.createElement('div');
    host.id = HOST_ID;
    host.setAttribute('style', 'position:fixed;z-index:2147483000;right:20px;bottom:20px;left:auto;top:auto;margin:0;padding:0;border:0;display:block;');
    const shadow = host.attachShadow({ mode: 'closed' });

    const style = document.createElement('style');
    style.textContent = opts.css || '';
    shadow.appendChild(style);
    const holder = document.createElement('div');
    holder.innerHTML = TEMPLATE;
    const wrap = holder.firstElementChild;
    shadow.appendChild(wrap);

    const ref = {};
    wrap.querySelectorAll('[data-ref]').forEach((el) => { ref[el.dataset.ref] = el; });

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');

    const state = {
      minimized: Boolean(opts.minimized),
      position: opts.position || null,
      theme: 'auto',
      model: null,
      segments: [],      // timeline segment data, index-aligned with DOM nodes
      hoverIndex: -1,
      toastTimer: null
    };

    document.documentElement.appendChild(host);

    /* ----------------------------- helpers ----------------------------- */

    const fmtClock = (sec, format, seconds) => C.formatClock(sec, { format, seconds: seconds !== false }) + C.dayOffsetLabel(sec);

    function setText(el, text, animate) {
      if (el.textContent === text) return;
      el.textContent = text;
      if (animate && !reduceMotion.matches) {
        el.classList.remove('bump');
        void el.offsetWidth; // restart the animation
        el.classList.add('bump');
      }
    }

    /** Big clock with smaller seconds and AM/PM, built with DOM nodes. */
    function setBigClock(el, sec, format) {
      const key = String(Math.round(sec)) + format;
      if (el.dataset.key === key) return;
      el.dataset.key = key;
      const full = C.formatClock(sec, { format, seconds: true });
      const m = /^(\d{2}:\d{2})(:\d{2})(?:\s(AM|PM))?$/.exec(full);
      el.textContent = '';
      if (!m) { el.textContent = full; return; }
      el.append(m[1]);
      const s = document.createElement('span'); s.className = 'sec'; s.textContent = m[2]; el.append(s);
      if (m[3]) { const a = document.createElement('span'); a.className = 'ampm'; a.textContent = m[3]; el.append(a); }
      const plus = C.dayOffsetLabel(sec).trim();
      if (plus) { const p = document.createElement('span'); p.className = 'plus'; p.textContent = plus; el.append(p); }
      el.setAttribute('aria-label', full + (plus ? ' ' + plus : ''));
      if (!reduceMotion.matches) {
        el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
      }
    }

    function applyTheme() {
      const dark = state.theme === 'dark' || (state.theme === 'auto' && darkQuery.matches);
      wrap.dataset.theme = dark ? 'dark' : 'light';
      ref.themeBtn.innerHTML = ICONS[state.theme] || ICONS.auto;
      ref.themeBtn.setAttribute('aria-label', 'Theme: ' + state.theme + '. Click to change.');
      ref.themeBtn.title = 'Theme: ' + state.theme;
    }
    darkQuery.addEventListener('change', applyTheme);

    function toast(text) {
      ref.toast.textContent = text;
      ref.toast.classList.add('show');
      clearTimeout(state.toastTimer);
      state.toastTimer = setTimeout(() => ref.toast.classList.remove('show'), 1800);
    }

    /* ----------------------------- position ---------------------------- */

    function clampPosition() {
      if (!state.position) {
        host.style.left = 'auto'; host.style.top = 'auto';
        host.style.right = '20px'; host.style.bottom = '20px';
        return;
      }
      const rect = host.getBoundingClientRect();
      const maxLeft = Math.max(MARGIN, window.innerWidth - rect.width - MARGIN);
      const maxTop = Math.max(MARGIN, window.innerHeight - rect.height - MARGIN);
      const left = Math.min(Math.max(MARGIN, state.position.left), maxLeft);
      const top = Math.min(Math.max(MARGIN, state.position.top), maxTop);
      host.style.right = 'auto'; host.style.bottom = 'auto';
      host.style.left = left + 'px'; host.style.top = top + 'px';
    }

    function moveBy(dx, dy) {
      const rect = host.getBoundingClientRect();
      state.position = { left: rect.left + dx, top: rect.top + dy };
      clampPosition();
      const r = host.getBoundingClientRect();
      state.position = { left: Math.round(r.left), top: Math.round(r.top) };
      opts.onAction('position', state.position);
    }

    /** Pointer dragging for the header and the pill. Returns true if it was a drag. */
    function makeDraggable(handleEl, onClick) {
      let start = null;
      handleEl.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || e.target.closest('button:not(.pill)')) return;
        const rect = host.getBoundingClientRect();
        start = { x: e.clientX, y: e.clientY, left: rect.left, top: rect.top, moved: false };
        handleEl.setPointerCapture(e.pointerId);
      });
      handleEl.addEventListener('pointermove', (e) => {
        if (!start) return;
        const dx = e.clientX - start.x;
        const dy = e.clientY - start.y;
        if (!start.moved && Math.hypot(dx, dy) < 4) return;
        start.moved = true;
        handleEl.classList.add('dragging');
        state.position = { left: start.left + dx, top: start.top + dy };
        clampPosition();
      });
      const end = (e) => {
        if (!start) return;
        const wasDrag = start.moved;
        start = null;
        handleEl.classList.remove('dragging');
        try { handleEl.releasePointerCapture(e.pointerId); } catch (_) { /* already released */ }
        if (wasDrag) {
          const r = host.getBoundingClientRect();
          state.position = { left: Math.round(r.left), top: Math.round(r.top) };
          opts.onAction('position', state.position);
        } else if (onClick && e.type === 'pointerup') {
          onClick();
        }
      };
      handleEl.addEventListener('pointerup', end);
      handleEl.addEventListener('pointercancel', end);
    }

    makeDraggable(ref.hdr, null);
    makeDraggable(ref.pill, () => setMinimized(false, true));
    ref.pill.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setMinimized(false, true); }
    });
    ref.handle.addEventListener('keydown', (e) => {
      const step = e.shiftKey ? 50 : 10;
      const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
      if (moves[e.key]) { e.preventDefault(); moveBy(moves[e.key][0], moves[e.key][1]); }
    });
    window.addEventListener('resize', clampPosition);

    function setMinimized(min, user) {
      state.minimized = Boolean(min);
      ref.card.hidden = state.minimized;
      ref.pill.hidden = !state.minimized;
      ref.tip.hidden = true;
      clampPosition();
      if (user) {
        opts.onAction('minimized', state.minimized);
        (state.minimized ? ref.pill : ref.themeBtn).focus({ preventScroll: true });
      }
    }

    /* ------------------------------ actions ----------------------------- */

    wrap.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-act]');
      if (!btn) return;
      const act = btn.dataset.act;
      if (act === 'minimize') setMinimized(true, true);
      else if (act === 'theme') {
        const order = ['auto', 'light', 'dark'];
        state.theme = order[(order.indexOf(state.theme) + 1) % order.length];
        applyTheme();
        toast('Theme: ' + state.theme);
        opts.onAction('theme', state.theme);
      } else if (act === 'settings') opts.onAction('settings');
      else if (act === 'copy') {
        Promise.resolve(opts.onAction('copy'))
          .then((ok) => toast(ok === false ? 'Copy failed' : 'Summary copied'))
          .catch(() => toast('Copy failed'));
      }
    });
    ref.halfDay.addEventListener('change', () => opts.onAction('halfDay', ref.halfDay.checked));

    /* ------------------------------ timeline ----------------------------- */

    function showTip(i) {
      const seg = state.segments[i];
      const node = ref.bar.children[i];
      if (!seg || !node) { ref.tip.hidden = true; return; }
      state.hoverIndex = i;
      const fmt = state.model ? state.model.settings.timeFormat : '12';
      const title = seg.kind === 'work' ? 'Work' : seg.kind === 'break' ? 'Break' : 'Remaining (projected)';
      ref.tip.textContent = '';
      const b = document.createElement('b');
      b.textContent = title + (seg.ongoing ? ' (ongoing)' : '');
      ref.tip.append(b, fmtClock(seg.start, fmt, false) + ' → ' + fmtClock(seg.end, fmt, false) + ' · ' + C.formatDuration(seg.end - seg.start));
      ref.tip.hidden = false;
      const r = node.getBoundingClientRect();
      const t = ref.tip.getBoundingClientRect();
      const left = Math.min(Math.max(8, r.left + r.width / 2 - t.width / 2), window.innerWidth - t.width - 8);
      const top = r.top - t.height - 8 < 8 ? r.bottom + 8 : r.top - t.height - 8;
      ref.tip.style.left = left + 'px';
      ref.tip.style.top = top + 'px';
    }
    function hideTip() { state.hoverIndex = -1; ref.tip.hidden = true; }
    ref.bar.addEventListener('pointerover', (e) => {
      const node = e.target.closest('.seg');
      if (node) showTip(Number(node.dataset.i));
    });
    ref.bar.addEventListener('pointerleave', hideTip);
    ref.bar.addEventListener('focusin', (e) => {
      const node = e.target.closest('.seg');
      if (node) showTip(Number(node.dataset.i));
    });
    ref.bar.addEventListener('focusout', hideTip);

    function renderTimeline(r, fmt) {
      const segs = [];
      r.workSegments.forEach((s) => segs.push({ kind: 'work', start: s.start, end: s.end, ongoing: s.ongoing }));
      r.breaks.forEach((s) => segs.push({ kind: 'break', start: s.start, end: s.end, ongoing: s.ongoing }));
      const projecting = r.isLive && r.remainingSec > 0;
      if (projecting) segs.push({ kind: 'proj', start: r.nowSec, end: r.nowSec + r.remainingSec, ongoing: false });
      segs.sort((a, b) => a.start - b.start);

      const start = r.firstInSec;
      const end = Math.max(start + 60, projecting ? r.nowSec + r.remainingSec : (r.isLive ? r.nowSec : r.lastPunch.t));
      const span = end - start;

      // Reuse nodes so hover state survives the per-second refresh.
      while (ref.bar.children.length > segs.length) ref.bar.lastElementChild.remove();
      segs.forEach((s, i) => {
        let node = ref.bar.children[i];
        if (!node || !node.classList.contains('seg')) {
          node = document.createElement('div');
          node.className = 'seg';
          node.tabIndex = 0;
          node.setAttribute('role', 'img');
          ref.bar.insertBefore(node, ref.bar.children[i] || null);
        }
        node.dataset.i = String(i);
        node.dataset.kind = s.kind;
        node.style.left = ((s.start - start) / span * 100).toFixed(3) + '%';
        node.style.width = ((s.end - s.start) / span * 100).toFixed(3) + '%';
        const label = (s.kind === 'work' ? 'Work' : s.kind === 'break' ? 'Break' : 'Projected remaining work') + ' from ' +
          fmtClock(s.start, fmt, false) + ' to ' + fmtClock(s.end, fmt, false) + ', ' + C.formatDuration(s.end - s.start);
        node.setAttribute('aria-label', label);
      });
      state.segments = segs;

      let mark = ref.barNow;
      if (r.isLive) {
        if (!mark) {
          mark = document.createElement('div');
          mark.className = 'now-mark';
          ref.barNow = mark;
        }
        if (mark.parentNode !== ref.bar || mark !== ref.bar.lastElementChild) ref.bar.appendChild(mark);
        mark.style.left = 'calc(' + ((r.nowSec - start) / span * 100).toFixed(3) + '% - 1px)';
      } else if (mark && mark.parentNode) {
        mark.remove();
      }

      ref.legendProj.hidden = !projecting;
      setText(ref.axisStart, fmtClock(start, fmt, false));
      setText(ref.axisEnd, (projecting ? '' : r.isLive ? 'Now ' : 'Last ') + fmtClock(end, fmt, false));
      if (state.hoverIndex >= 0) showTip(state.hoverIndex);
    }

    function renderBreaks(r, fmt) {
      setText(ref.brkCount, String(r.breaks.length));
      const key = r.breaks.map((b) => b.start + '-' + b.end).join(',') + fmt;
      if (ref.brkList.dataset.key === key) return;
      ref.brkList.dataset.key = key;
      ref.brkList.textContent = '';
      if (!r.breaks.length) {
        const li = document.createElement('li');
        li.className = 'muted';
        li.textContent = 'No breaks yet';
        ref.brkList.appendChild(li);
        return;
      }
      r.breaks.forEach((b, i) => {
        const li = document.createElement('li');
        if (b.longest) li.classList.add('longest');
        if (b.ongoing) li.classList.add('ongoing');
        const span = document.createElement('span');
        span.textContent = (i + 1) + '. ' + fmtClock(b.start, fmt, true) + ' → ' + (b.ongoing ? 'now' : fmtClock(b.end, fmt, true));
        if (b.longest || b.ongoing) {
          const tag = document.createElement('span');
          tag.className = 'tag';
          tag.textContent = b.ongoing ? 'ONGOING' : 'LONGEST';
          span.appendChild(tag);
        }
        const d = document.createElement('span');
        d.className = 'd';
        d.textContent = C.formatDuration(b.dur);
        li.append(span, d);
        ref.brkList.appendChild(li);
      });
    }

    function renderMonth(month) {
      const key = month ? [month.days, month.totalSec, month.belowTarget, month.targetSec].join(',') : 'none';
      if (ref.month.dataset.key === key) return;
      ref.month.dataset.key = key;
      ref.month.textContent = '';
      if (!month || !month.days) {
        const hint = document.createElement('div');
        hint.className = 'hint';
        hint.textContent = 'No daily hours found in the calendar for this month yet.';
        ref.month.appendChild(hint);
        return;
      }
      const items = [
        ['Average / day', C.formatDuration(month.avgSec, false)],
        ['Total hours', C.formatDuration(month.totalSec, false)],
        ['Days counted', String(month.days)],
        ['Below target', month.belowTarget + ' day' + (month.belowTarget === 1 ? '' : 's')]
      ];
      for (const [k, v] of items) {
        const box = document.createElement('div');
        const kk = document.createElement('div'); kk.className = 'k'; kk.textContent = k;
        const vv = document.createElement('div'); vv.className = 'v'; vv.textContent = v;
        box.append(kk, vv);
        ref.month.appendChild(box);
      }
      const hint = document.createElement('div');
      hint.className = 'hint';
      hint.textContent = 'From the calendar\'s daily hours. Target: ' + C.formatDuration(month.targetSec, false) + '.';
      ref.month.appendChild(hint);
    }

    /* ------------------------------- render ------------------------------ */

    /**
     * @param {object} model
     * @param {'ok'|'notfound'|'empty'} model.state
     * @param {object} [model.result] calculator output
     * @param {object} model.settings
     * @param {object} [model.month]
     * @param {object} [model.shift]
     */
    function render(model) {
      state.model = model;
      const s = model.settings;
      const fmt = s.timeFormat === '24' ? '24' : '12';
      if (state.theme !== s.theme) { state.theme = s.theme || 'auto'; applyTheme(); }
      ref.halfDay.checked = Boolean(s.halfDay);

      if (model.state !== 'ok') {
        ref.body.hidden = true;
        ref.empty.hidden = false;
        ref.chip.dataset.status = 'none';
        setText(ref.chip, model.state === 'empty' ? STATUS.none.chip : 'No data');
        if (model.state === 'empty') {
          setText(ref.emptyTitle, model.isToday ? 'No punches yet today' : 'No punches for this day');
          setText(ref.emptyText, model.isToday ? 'Your first Punch In will show up here automatically.' : 'Pick another date on the calendar to see its totals.');
        } else {
          setText(ref.emptyTitle, 'Couldn\'t find punch logs');
          setText(ref.emptyText, 'Open the attendance page and select a day. If Akrivia changed its layout, the card will pick the logs up again as soon as they are visible.');
        }
        ref.pill.dataset.status = 'none';
        setText(ref.pillTime, '--:--');
        setText(ref.pillCount, model.state === 'empty' ? 'No punches' : 'No data');
        return;
      }
      ref.body.hidden = false;
      ref.empty.hidden = true;

      const r = model.result;
      const status = r.status;

      // Header chip
      ref.chip.dataset.status = status;
      setText(ref.chip, STATUS[status].chip);

      // Ring
      const C_LEN = 326.73;
      const pct = Math.round(r.progress * 100);
      ref.ringBar.style.strokeDashoffset = String(C_LEN * (1 - r.progress));
      ref.ring.dataset.done = String(r.remainingSec <= 0);
      setText(ref.pct, pct + '%');
      ref.ring.setAttribute('aria-label', 'Worked ' + pct + ' percent of the ' + C.formatShort(r.targetWorkSec) + ' target');

      // Hero
      let label;
      let countdown;
      let tone = '';
      let bigSec = r.logoutSec;
      if (status === 'working') {
        label = 'Expected logout';
        countdown = C.formatShort(r.remainingSec) + ' left';
      } else if (status === 'break') {
        label = 'Logout if you return now';
        countdown = 'Currently on break · ' + C.formatDuration(r.currentBreakSec);
        tone = r.breakExceeded ? 'danger' : 'break';
      } else if (status === 'done') {
        label = 'Target completed';
        countdown = r.overtimeSec > 0 ? 'You can log out · +' + C.formatShort(r.overtimeSec) : 'You can log out';
        tone = 'done';
      } else {
        // Past day
        if (r.actualOutSec != null) { label = 'Logged out'; bigSec = r.actualOutSec; } else { label = 'Expected logout'; }
        countdown = r.remainingSec > 0 ? 'Short by ' + C.formatShort(r.remainingSec) : 'Target met' + (r.overtimeSec > 0 ? ' · +' + C.formatShort(r.overtimeSec) : '');
        tone = r.remainingSec > 0 ? 'danger' : 'done';
      }
      setText(ref.heroLabel, label);
      setBigClock(ref.logout, bigSec, fmt);
      setText(ref.countdown, countdown, true);
      ref.countdown.dataset.tone = tone;

      const modeText = r.mode === 'gross'
        ? 'Gross · ' + C.formatShort(model.shiftSec || 0) + ' shift'
        : (s.halfDay ? 'Half-day · ' : 'Net · ') + C.formatShort(r.requiredSec) + ' target';
      const subParts = [modeText];
      if (status === 'past' && r.actualOutSec != null) subParts.push('target ' + fmtClock(r.logoutSec, fmt, false));
      else if (model.shift && model.shift.name) subParts.push(model.shift.name);
      setText(ref.heroSub, subParts.join(' · '));

      // Tiles
      setText(ref.tFirst, fmtClock(r.firstInSec, fmt, true));
      setText(ref.tFirstSub, r.punches.length + ' punch' + (r.punches.length === 1 ? '' : 'es'));
      setText(ref.tWorked, C.formatDuration(r.workedSec));
      setText(ref.tWorkedSub, 'of ' + C.formatShort(r.targetWorkSec));
      setText(ref.tBreak, C.formatDuration(r.breakSec));
      setText(ref.tBreakSub, r.breaks.length + ' break' + (r.breaks.length === 1 ? '' : 's'));
      if (r.breakExceeded) {
        ref.tLeftTile.dataset.tone = 'danger';
        setText(ref.tLeftKey, 'Break Exceeded');
        setText(ref.tLeft, C.formatDuration(-r.breakLeftSec));
        setText(ref.tLeftSub, 'over the ' + C.formatShort(r.allowedBreakSec) + ' allowance');
      } else {
        delete ref.tLeftTile.dataset.tone;
        setText(ref.tLeftKey, 'Break Left');
        setText(ref.tLeft, C.formatDuration(r.breakLeftSec));
        setText(ref.tLeftSub, 'of ' + C.formatShort(r.allowedBreakSec) + ' allowed');
      }
      ref.tOverTile.hidden = !(r.overtimeSec > 0);
      if (r.overtimeSec > 0) setText(ref.tOver, C.formatDuration(r.overtimeSec));

      renderTimeline(r, fmt);
      renderBreaks(r, fmt);
      renderMonth(model.month);

      const notes = [];
      if (r.notes.length) notes.push(r.notes.length + ' irregular punch' + (r.notes.length === 1 ? '' : 'es') + ' adjusted (duplicates merged).');
      if (status === 'past' && r.lastPunch.type === 'in') notes.push('No final Punch Out recorded for this day.');
      ref.notes.hidden = !notes.length;
      setText(ref.notes, notes.join(' '));

      // Pill
      ref.pill.dataset.status = status;
      setText(ref.pillTime, fmtClock(bigSec, fmt, false));
      const pillCount = status === 'working' ? C.formatShort(r.remainingSec) + ' left'
        : status === 'break' ? 'Break ' + C.formatShort(r.currentBreakSec)
          : status === 'done' ? 'Done ✓' : 'Past day';
      setText(ref.pillCount, pillCount);
      ref.pill.setAttribute('aria-label', 'Expand logout calculator. ' + label + ' ' + fmtClock(bigSec, fmt, false) + ', ' + pillCount);
    }

    function resetPosition() {
      state.position = null;
      clampPosition();
    }

    function destroy() {
      window.removeEventListener('resize', clampPosition);
      darkQuery.removeEventListener('change', applyTheme);
      host.remove();
    }

    setMinimized(state.minimized, false);
    applyTheme();
    // Wait a frame for layout before clamping a saved position.
    requestAnimationFrame(clampPosition);

    return { host, render, setMinimized, resetPosition, destroy, toast };
  }

  root.AkriviaUI = { create, HOST_ID };
})(typeof globalThis !== 'undefined' ? globalThis : this);
