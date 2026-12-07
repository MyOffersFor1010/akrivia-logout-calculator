/**
 * Floating card (Shadow DOM). Display only: it never reads the Akrivia page
 * except to find primary buttons it should not cover.
 *
 * AkriviaCard.create(opts) -> { host, render(model), setDensity, reposition, resetPosition, destroy, toast }
 *
 * opts: {
 *   css: string, t: i18n function,
 *   onAction(action, value): 'position' | 'density' | 'theme' | 'settings' | 'copy' | 'retry' |
 *                            'open-attendance' | 'profile' | 'sections' | 'celebrated'
 *   position: null | {corner:'tl'|'tr'|'bl'|'br'} | {left, top}
 *   density: 'expanded' | 'compact' | 'pill', openSections: object,
 *   mount: Element (preview mode: render inline, no dragging)
 * }
 */
(function (root) {
  'use strict';

  const HOST_ID = 'akrivia-logout-calculator-root';
  const MARGIN = 16;
  const DENSITIES = ['expanded', 'compact', 'pill'];
  const CORNERS = ['br', 'bl', 'tr', 'tl'];
  const BUTTON_SELECTOR = 'button, [role="button"], input[type="submit"], input[type="button"], a[href]';

  function applyCss(shadow, css) {
    try {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(css || '');
      shadow.adoptedStyleSheets = [sheet];
    } catch (_) {
      const style = document.createElement('style');
      style.textContent = css || '';
      shadow.appendChild(style);
    }
  }

  function create(opts) {
    const D = root.AkriviaDom;
    const C = root.AkriviaCalc;
    const PL = root.AkriviaPlanner;
    const t = opts.t;
    const h = D.h;
    const preview = Boolean(opts.mount);
    const onAction = (a, v) => { try { return opts.onAction ? opts.onAction(a, v) : undefined; } catch (_) { return undefined; } };

    if (!preview) {
      const old = document.getElementById(HOST_ID);
      if (old) old.remove();
    }
    const host = document.createElement('div');
    if (!preview) host.id = HOST_ID;
    host.style.cssText = preview
      ? 'display:block;position:relative;'
      : 'position:fixed;z-index:2147483000;right:auto;bottom:auto;left:-9999px;top:-9999px;margin:0;padding:0;border:0;display:block;';
    const shadow = host.attachShadow({ mode: preview ? 'open' : 'closed' });
    applyCss(shadow, opts.css);

    const darkQuery = matchMedia('(prefers-color-scheme: dark)');
    const state = {
      density: DENSITIES.includes(opts.density) ? opts.density : 'expanded',
      lastFull: 'expanded',
      pos: opts.position || null,
      model: null,
      open: Object.assign({ plan: false, week: false, breaks: false, month: false }, opts.openSections || {}),
      planBreakMin: 15,
      planLeaveSec: null,
      announceKey: '',
      viewKey: '',
      tipTarget: null,
      toastTimer: null,
      obstacleCache: { at: 0, rects: [] },
      destroyed: false
    };
    if (state.density !== 'pill') state.lastFull = state.density;

    /* ------------------------------ build ------------------------------ */

    const iconBtn = (act, iconName, label) => h('button', { class: 'alc-icon-btn', type: 'button', 'data-act': act, 'aria-label': label, 'data-tip': label }, D.icon(iconName, 16));

    const dragBtn = h('button', { class: 'alc-icon-btn alc-drag', type: 'button', 'aria-label': t('action.move'), 'data-tip': t('action.move') }, D.icon('drag', 16));
    const chipIcon = h('span', { class: 'alc-chip-icon' });
    const chipDot = h('span', { class: 'alc-dot', hidden: true });
    const chipText = h('span');
    const chip = h('span', { class: 'alc-chip', 'data-tone': 'idle' }, chipDot, chipIcon, chipText);
    const densityBtn = iconBtn('density', 'densityExpanded', '');
    const themeBtn = iconBtn('theme', 'auto', '');
    const settingsBtn = iconBtn('settings', 'settings', t('action.settings'));
    const header = h('header', { class: 'alc-hdr' }, dragBtn, h('span', { class: 'alc-title', text: t('app.name') }), chip, h('span', { class: 'alc-hdr-spacer' }), densityBtn, themeBtn, settingsBtn);

    // Loading skeleton
    const skeleton = h('div', { class: 'alc-skeleton', 'aria-busy': 'true', 'aria-label': t('state.loading') },
      h('div', { class: 'row' }, h('div', { class: 'alc-skel', style: 'width:96px;height:96px;border-radius:50%' }),
        h('div', { style: 'flex:1;display:flex;flex-direction:column;gap:8px' },
          h('div', { class: 'alc-skel', style: 'width:60%;height:12px' }),
          h('div', { class: 'alc-skel', style: 'width:90%;height:36px' }),
          h('div', { class: 'alc-skel', style: 'width:75%;height:14px' }))),
      h('div', { class: 'alc-tiles' }, [0, 1, 2, 3].map(() => h('div', { class: 'alc-skel', style: 'height:56px;border-radius:12px' }))),
      h('span', { class: 'alc-sr-only', text: t('state.loading') }));

    // Empty / error / leave states
    const stateIco = h('div', { class: 'alc-state-ico' });
    const stateTitle = h('h3');
    const stateText = h('p');
    const retryBtn = h('button', { class: 'alc-btn', type: 'button', 'data-act': 'retry' }, D.icon('refresh', 16), t('action.retry'));
    const openBtn = h('button', { class: 'alc-btn is-ghost', type: 'button', 'data-act': 'open-attendance' }, D.icon('external', 16), t('action.openAttendance'));
    const stateBox = h('div', { class: 'alc-state', hidden: true }, stateIco, stateTitle, stateText, h('div', { class: 'alc-state-actions' }, retryBtn, openBtn));

    // Hero
    const ring = root.AkriviaRing.create({ size: 112 });
    const eyebrow = h('span', { class: 'alc-label' });
    const timeMain = h('span', { class: 'alc-time-main' });
    const timeSec = h('span', { class: 'alc-ampm alc-time-sec' });
    const timeAmpm = h('span', { class: 'alc-ampm' });
    const timeEl = h('span', { class: 'alc-time' }, timeMain, timeSec, timeAmpm);
    const sentence = h('div', { class: 'alc-sentence' });
    const badges = h('div', { class: 'alc-badges' });
    const hero = h('div', { class: 'alc-hero' }, ring.el, h('div', { class: 'alc-hero-text' }, eyebrow, timeEl, sentence, badges));

    // Tiles
    function tile(extra) {
      const k = h('div', { class: 'alc-tile-k' });
      const v = h('div', { class: 'alc-tile-v' });
      const s = h('div', { class: 'alc-tile-s' });
      return { el: h('div', { class: 'alc-tile' + (extra ? ' alc-x' : '') }, k, v, s), k, v, s };
    }
    const T = { first: tile(), worked: tile(), brk: tile(), left: tile(), rem: tile(true), shift: tile(true) };
    const tiles = h('div', { class: 'alc-tiles' }, T.first.el, T.worked.el, T.brk.el, T.left.el, T.rem.el, T.shift.el);

    const insightsList = h('ul', { class: 'alc-insights alc-x', 'aria-label': t('section.insights') });
    const timeline = root.AkriviaTimeline.create({ t });
    timeline.el.classList.add('alc-x');

    // Sections
    function section(id, title) {
      const bodyId = 'alc-sec-' + id;
      const meta = h('span', { class: 'alc-sec-meta' });
      const btn = h('button', { class: 'alc-sec-btn', type: 'button', 'aria-expanded': String(Boolean(state.open[id])), 'aria-controls': bodyId, 'data-sec': id },
        D.icon('chevron', 16, 'alc-chev'), h('span', { text: title }), meta);
      const body = h('div', { class: 'alc-sec-body', id: bodyId, hidden: !state.open[id] });
      return { id, el: h('div', { class: 'alc-sec' }, btn, body), btn, body, meta };
    }
    const S = {
      plan: section('plan', t('section.plan')),
      week: section('week', t('section.week')),
      breaks: section('breaks', t('section.breaks')),
      month: section('month', t('section.month'))
    };

    // Planner
    const planMin = h('input', { class: 'alc-input', type: 'number', min: '0', max: '180', step: '5', value: String(state.planBreakMin), 'aria-label': t('plan.breakMinutes') });
    const planRange = h('input', { class: 'alc-range', type: 'range', min: '0', max: '120', step: '5', value: String(state.planBreakMin), 'aria-label': t('plan.breakMinutes') });
    const planBreakAns = h('div', { class: 'alc-plan-a', 'aria-live': 'polite' });
    const planLeave = h('input', { class: 'alc-input', type: 'time', 'aria-label': t('plan.leaveLabel') });
    const planLeaveAns = h('div', { class: 'alc-plan-a', 'aria-live': 'polite' });
    S.plan.body.append(
      h('div', { class: 'alc-plan-row' }, h('div', { class: 'alc-plan-q' }, h('span', { text: t('plan.breakLabel') }), planMin, h('span', { text: t('plan.minNow') })), planRange, planBreakAns),
      h('div', { class: 'alc-plan-row' }, h('div', { class: 'alc-plan-q' }, h('span', { text: t('plan.leaveLabel') }), planLeave), planLeaveAns));

    // Week
    const weekText = h('strong');
    const weekCarry = h('span', { class: 'alc-carry' });
    const weekBar = h('div', { class: 'alc-bar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-label': t('section.week') }, h('span', { style: 'width:0%' }));
    const weekChart = h('div', { class: 'alc-week-chart' });
    const weekNote = h('div', { class: 'alc-note' });
    S.week.body.append(h('div', { class: 'alc-week-top' }, weekText, weekCarry), weekBar, weekChart, weekNote);

    // Breaks + month
    const brkList = h('ul', { class: 'alc-brk' });
    S.breaks.body.append(brkList);
    const monthGrid = h('div', { class: 'alc-month' });
    const monthNote = h('div', { class: 'alc-note' });
    S.month.body.append(monthGrid, monthNote);
    const sections = h('div', { class: 'alc-sections alc-x' }, S.plan.el, S.week.el, S.breaks.el, S.month.el);

    // Footer
    const profileSel = h('select', { class: 'alc-select', 'aria-label': t('footer.profile') });
    const copyBtn = h('button', { class: 'alc-btn is-secondary', type: 'button', 'data-act': 'copy', 'data-tip': t('action.copyHint') }, D.icon('copy', 16), t('action.copy'));
    const foot = h('div', { class: 'alc-foot alc-x' }, h('label', null, D.icon('user', 16), profileSel), copyBtn);

    const main = h('div', { class: 'alc-main', style: 'display:contents' }, hero, tiles, insightsList, timeline.el, sections, foot);
    const body = h('div', { class: 'alc-body' }, main, stateBox);
    const toastEl = h('div', { class: 'alc-toast', role: 'status' });
    const card = h('section', { class: 'alc-card', role: 'region', 'aria-label': t('app.fullName') }, header, skeleton, body, toastEl);

    // Pill
    const pillTime = h('span', { class: 'alc-pill-time' });
    const pillCount = h('span', { class: 'alc-pill-count' });
    const pillLine = h('span', { class: 'alc-pill-line', style: 'width:0%' });
    const pill = h('button', { class: 'alc-pill', type: 'button', hidden: true, 'data-tone': 'idle' }, h('span', { class: 'alc-dot' }), pillTime, pillCount, pillLine);

    const tip = h('div', { class: 'alc-tip', role: 'tooltip', hidden: true });
    const live = h('div', { class: 'alc-sr-only', 'aria-live': 'polite', 'aria-atomic': 'true' });
    const wrap = h('div', { class: 'alc-root' + (preview ? ' is-preview' : ''), 'data-theme': 'light', 'data-density': state.density }, card, pill, tip, live);
    shadow.appendChild(wrap);
    (preview ? opts.mount : document.documentElement).appendChild(host);

    /* ------------------------------ helpers ----------------------------- */

    const fmt = () => (state.model && state.model.settings.timeFormat === '24' ? '24' : '12');
    const clock = (s, seconds) => C.formatClock(s, { format: fmt(), seconds: Boolean(seconds) }) + C.dayOffsetLabel(s);
    const short = (s) => C.formatShort(s);
    const plural = (key, n, vars) => t(key + (n === 1 ? '.one' : '.other'), Object.assign({ n }, vars || {}));

    function toast(text) {
      D.setText(toastEl, text);
      toastEl.classList.add('is-on');
      clearTimeout(state.toastTimer);
      state.toastTimer = setTimeout(() => toastEl.classList.remove('is-on'), 1800);
    }

    function applyTheme() {
      const theme = state.model ? state.model.settings.theme : 'auto';
      const dark = theme === 'dark' || (theme === 'auto' && darkQuery.matches);
      wrap.dataset.theme = dark ? 'dark' : 'light';
      const label = t('action.theme', { name: t('theme.' + theme) });
      themeBtn.replaceChildren(D.icon(theme === 'auto' ? 'auto' : theme === 'dark' ? 'moon' : 'sun', 16));
      themeBtn.setAttribute('aria-label', label);
      themeBtn.dataset.tip = label;
    }
    darkQuery.addEventListener('change', applyTheme);

    function updateDensityButton() {
      const next = DENSITIES[(DENSITIES.indexOf(state.density) + 1) % DENSITIES.length];
      const label = t('action.density', { name: t('density.' + state.density), next: t('density.' + next) });
      densityBtn.replaceChildren(D.icon(state.density === 'expanded' ? 'densityExpanded' : 'densityCompact', 16));
      densityBtn.setAttribute('aria-label', label);
      densityBtn.dataset.tip = label;
    }

    /* ----------------------------- tooltips ----------------------------- */

    function showTip(target) {
      const text = target && target.dataset.tip;
      if (!text) return hideTip();
      state.tipTarget = target;
      D.setText(tip, text);
      tip.hidden = false;
      const r = target.getBoundingClientRect();
      const tr = tip.getBoundingClientRect();
      const left = Math.min(Math.max(8, r.left + r.width / 2 - tr.width / 2), innerWidth - tr.width - 8);
      const top = r.top - tr.height - 8 >= 8 ? r.top - tr.height - 8 : r.bottom + 8;
      tip.style.left = left + 'px';
      tip.style.top = top + 'px';
      tip.classList.add('is-on');
    }
    function hideTip() {
      state.tipTarget = null;
      tip.classList.remove('is-on');
      tip.hidden = true;
    }
    wrap.addEventListener('pointerover', (e) => {
      const target = e.target.closest('[data-tip]');
      if (target && target !== state.tipTarget) showTip(target);
    });
    wrap.addEventListener('pointerout', (e) => {
      if (state.tipTarget && !(e.relatedTarget && state.tipTarget.contains(e.relatedTarget))) hideTip();
    });
    wrap.addEventListener('focusin', (e) => {
      const target = e.target.closest('[data-tip]');
      if (target) showTip(target); else hideTip();
    });
    wrap.addEventListener('focusout', hideTip);
    wrap.addEventListener('keydown', (e) => { if (e.key === 'Escape') hideTip(); });

    /* ----------------------------- position ----------------------------- */

    function cornerXY(corner, w, hgt) {
      return {
        left: corner[1] === 'l' ? MARGIN : innerWidth - w - MARGIN,
        top: corner[0] === 't' ? MARGIN : innerHeight - hgt - MARGIN
      };
    }

    /** Akrivia's primary (filled, coloured) buttons visible in the viewport. */
    function obstacles() {
      const model = state.model;
      if (!model || !model.settings.avoidButtons) return [];
      const now = Date.now();
      if (now - state.obstacleCache.at < 1500) return state.obstacleCache.rects;
      const rects = [];
      const nodes = document.querySelectorAll(BUTTON_SELECTOR);
      const vw = innerWidth;
      const vh = innerHeight;
      for (let i = 0; i < nodes.length && i < 600; i++) {
        const n = nodes[i];
        if (host.contains(n)) continue;
        const r = n.getBoundingClientRect();
        if (r.width < 24 || r.height < 16 || r.right < 0 || r.bottom < 0 || r.left > vw || r.top > vh || r.width > vw * 0.6) continue;
        const cs = getComputedStyle(n);
        if (cs.visibility === 'hidden' || Number(cs.opacity) < 0.2) continue;
        const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/.exec(cs.backgroundColor);
        const filled = m && (m[4] === undefined || Number(m[4]) > 0.5) && (Math.max(+m[1], +m[2], +m[3]) - Math.min(+m[1], +m[2], +m[3]) > 40);
        if (filled || n.matches('[type="submit"]')) rects.push(r);
      }
      state.obstacleCache = { at: now, rects };
      return rects;
    }

    function overlapArea(a, list) {
      let area = 0;
      for (const b of list) {
        const x = Math.max(0, Math.min(a.left + a.width, b.right) - Math.max(a.left, b.left));
        const y = Math.max(0, Math.min(a.top + a.height, b.bottom) - Math.max(a.top, b.top));
        area += x * y;
      }
      return area;
    }

    function setHostXY(left, top, animate) {
      host.style.transition = animate && !D.reduceMotion() ? 'left 200ms cubic-bezier(0.2,0,0,1), top 200ms cubic-bezier(0.2,0,0,1)' : 'none';
      host.style.left = Math.round(left) + 'px';
      host.style.top = Math.round(top) + 'px';
    }

    function place(animate) {
      if (preview || state.destroyed) return;
      const r = host.getBoundingClientRect();
      const w = r.width;
      const hgt = r.height;
      if (state.pos && Number.isFinite(state.pos.left)) {
        const left = Math.min(Math.max(MARGIN / 2, state.pos.left), Math.max(MARGIN / 2, innerWidth - w - MARGIN / 2));
        const top = Math.min(Math.max(MARGIN / 2, state.pos.top), Math.max(MARGIN / 2, innerHeight - hgt - MARGIN / 2));
        setHostXY(left, top, animate);
        return;
      }
      const pref = (state.pos && state.pos.corner) || 'br';
      const order = [pref].concat(CORNERS.filter((c) => c !== pref));
      const obs = obstacles();
      let best = pref;
      let bestArea = Infinity;
      for (const c of order) {
        const xy = cornerXY(c, w, hgt);
        const area = obs.length ? overlapArea({ left: xy.left, top: xy.top, width: w, height: hgt }, obs) : 0;
        if (area === 0) { best = c; break; }
        if (area < bestArea) { bestArea = area; best = c; }
      }
      const xy = cornerXY(best, w, hgt);
      setHostXY(xy.left, xy.top, animate);
    }
    const onResize = () => { state.obstacleCache.at = 0; place(false); };
    if (!preview) window.addEventListener('resize', onResize);

    function nearestCorner() {
      const r = host.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      return (cy < innerHeight / 2 ? 't' : 'b') + (cx < innerWidth / 2 ? 'l' : 'r');
    }

    function savePosition() {
      onAction('position', state.pos);
    }

    function makeDraggable(handle, onClick) {
      let drag = null;
      handle.addEventListener('pointerdown', (e) => {
        if (preview || e.button !== 0) return;
        const ctl = e.target.closest('button, select, input');
        if (ctl && ctl !== dragBtn && ctl !== pill) return;
        const r = host.getBoundingClientRect();
        drag = { x: e.clientX, y: e.clientY, left: r.left, top: r.top, moved: false, id: e.pointerId };
        try { handle.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
      });
      handle.addEventListener('pointermove', (e) => {
        if (!drag) return;
        const dx = e.clientX - drag.x;
        const dy = e.clientY - drag.y;
        if (!drag.moved && Math.hypot(dx, dy) < 4) return;
        drag.moved = true;
        hideTip();
        handle.classList.add('is-dragging');
        const r = host.getBoundingClientRect();
        const left = Math.min(Math.max(0, drag.left + dx), innerWidth - r.width);
        const top = Math.min(Math.max(0, drag.top + dy), innerHeight - r.height);
        setHostXY(left, top, false);
      });
      const end = (e) => {
        if (!drag) return;
        const moved = drag.moved;
        drag = null;
        handle.classList.remove('is-dragging');
        try { handle.releasePointerCapture(e.pointerId); } catch (_) { /* ignore */ }
        if (moved) {
          const snap = !state.model || state.model.settings.snapToCorner;
          if (snap) {
            state.pos = { corner: nearestCorner() };
            place(true);
          } else {
            const r = host.getBoundingClientRect();
            state.pos = { left: Math.round(r.left), top: Math.round(r.top) };
          }
          savePosition();
        } else if (onClick && e.type === 'pointerup') {
          onClick();
        }
      };
      handle.addEventListener('pointerup', end);
      handle.addEventListener('pointercancel', end);
    }
    makeDraggable(header, null);
    makeDraggable(pill, () => setDensity(state.lastFull, true));

    function keyboardMove(e) {
      const keys = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      const k = keys[e.key];
      if (!k || preview) return;
      e.preventDefault();
      const snap = !state.model || state.model.settings.snapToCorner;
      if (snap) {
        const cur = (state.pos && state.pos.corner) || nearestCorner();
        let v = cur[0];
        let hz = cur[1];
        if (k[0] < 0) hz = 'l'; else if (k[0] > 0) hz = 'r';
        if (k[1] < 0) v = 't'; else if (k[1] > 0) v = 'b';
        state.pos = { corner: v + hz };
        place(true);
      } else {
        const step = e.shiftKey ? 64 : 16;
        const r = host.getBoundingClientRect();
        state.pos = { left: r.left + k[0] * step, top: r.top + k[1] * step };
        place(false);
        const r2 = host.getBoundingClientRect();
        state.pos = { left: Math.round(r2.left), top: Math.round(r2.top) };
      }
      savePosition();
    }
    dragBtn.addEventListener('keydown', keyboardMove);

    /* ------------------------------ density ----------------------------- */

    function setDensity(d, user) {
      if (!DENSITIES.includes(d)) return;
      state.density = d;
      if (d !== 'pill') state.lastFull = d;
      wrap.dataset.density = d;
      card.hidden = d === 'pill';
      pill.hidden = d !== 'pill';
      if (d !== 'pill') fitHeader();
      ring.el.style.width = ring.el.style.height = (d === 'compact' ? '92px' : '112px');
      hideTip();
      updateDensityButton();
      requestAnimationFrame(() => place(user));
      if (user) {
        onAction('density', d);
        (d === 'pill' ? pill : densityBtn).focus({ preventScroll: true });
      }
    }

    /* ------------------------------ actions ----------------------------- */

    wrap.addEventListener('click', (e) => {
      const secBtn = e.target.closest('[data-sec]');
      if (secBtn) {
        const id = secBtn.dataset.sec;
        state.open[id] = !state.open[id];
        secBtn.setAttribute('aria-expanded', String(state.open[id]));
        S[id].body.hidden = !state.open[id];
        onAction('sections', Object.assign({}, state.open));
        if (state.model) render(state.model);
        return;
      }
      const btn = e.target.closest('[data-act]');
      if (!btn) return;
      const act = btn.dataset.act;
      if (act === 'density') {
        setDensity(DENSITIES[(DENSITIES.indexOf(state.density) + 1) % DENSITIES.length], true);
      } else if (act === 'theme') {
        const order = ['auto', 'light', 'dark'];
        const cur = state.model ? state.model.settings.theme : 'auto';
        const next = order[(order.indexOf(cur) + 1) % order.length];
        if (state.model) state.model.settings.theme = next;
        applyTheme();
        toast(t('toast.theme', { name: t('theme.' + next) }));
        onAction('theme', next);
      } else if (act === 'copy') {
        Promise.resolve(onAction('copy')).then((ok) => toast(ok === false ? t('toast.copyFailed') : t('toast.copied')), () => toast(t('toast.copyFailed')));
      } else {
        onAction(act);
      }
    });
    profileSel.addEventListener('change', () => onAction('profile', profileSel.value));

    planMin.addEventListener('input', () => {
      state.planBreakMin = Math.max(0, Math.min(180, Number(planMin.value) || 0));
      planRange.value = String(Math.min(120, state.planBreakMin));
      renderPlanner();
    });
    planRange.addEventListener('input', () => {
      state.planBreakMin = Number(planRange.value) || 0;
      planMin.value = String(state.planBreakMin);
      renderPlanner();
    });
    planLeave.addEventListener('input', () => {
      const m = /^(\d{1,2}):(\d{2})/.exec(planLeave.value);
      state.planLeaveSec = m ? Number(m[1]) * 3600 + Number(m[2]) * 60 : null;
      renderPlanner();
    });

    /* ------------------------------- render ----------------------------- */

    function toneOf(r) {
      if (r.status === 'past') return 'past';
      if (r.status === 'done') return 'done';
      if (r.breakExceeded) return 'over';
      return r.status === 'break' ? 'break' : 'working';
    }

    function setChip(tone, text, iconName) {
      chip.dataset.tone = tone;
      chipDot.hidden = !(tone === 'working' || tone === 'break');
      chipIcon.hidden = !chipDot.hidden;
      if (!chipIcon.hidden && chipIcon.dataset.icon !== iconName) {
        chipIcon.dataset.icon = iconName;
        chipIcon.replaceChildren(D.icon(iconName, 14));
      }
      const lengthChanged = chipText.textContent.length !== String(text).length;
      D.setText(chipText, text);
      if (lengthChanged) fitHeader();
    }

    /** Hide the title (never the status chip or buttons) when the header would overflow. */
    function fitHeader() {
      header.classList.remove('is-tight');
      if (header.scrollWidth > header.clientWidth + 1) header.classList.add('is-tight');
    }

    function setBigTime(sec) {
      const full = C.formatClock(sec, { format: fmt(), seconds: true });
      const m = /^(\d{2}:\d{2})(:\d{2})(?:\s(AM|PM))?$/.exec(full);
      D.rollText(timeMain, m ? m[1] : full);
      D.setText(timeSec, m ? m[2] : '');
      D.setText(timeAmpm, (m && m[3] ? m[3] : '') + C.dayOffsetLabel(sec));
      timeEl.setAttribute('aria-label', full + C.dayOffsetLabel(sec));
    }

    function insightText(item, model) {
      const v = { dur: short(item.sec || 0), time: item.at != null ? clock(item.at, true) : '', sec: item.sec, grace: short(model.settings.lateGraceMinutes * 60) };
      return t('insight.' + item.type, v);
    }

    function renderStateBox(m) {
      const s = m.state;
      let tone = 'info';
      let iconName = 'calendar';
      let title;
      let text;
      if (s === 'notfound') {
        tone = 'error'; iconName = 'alert';
        title = t('state.notFound.title'); text = t('state.notFound.text');
      } else if (s === 'leave') {
        tone = 'leave'; iconName = 'calendar';
        title = t('state.' + m.dayStatus + '.title');
        text = t(m.dayStatus === 'absent' ? 'state.absent.text' : 'state.off.text');
      } else if (m.isToday) {
        iconName = 'clock';
        title = t('state.emptyToday.title'); text = t('state.emptyToday.text');
      } else {
        title = t('state.emptyPast.title'); text = t('state.emptyPast.text');
      }
      stateBox.dataset.tone = tone;
      if (stateIco.dataset.icon !== iconName) { stateIco.dataset.icon = iconName; stateIco.replaceChildren(D.icon(iconName, 20)); }
      D.setText(stateTitle, title);
      D.setText(stateText, text);
      retryBtn.hidden = s !== 'notfound';
      openBtn.hidden = s !== 'notfound';
    }

    function renderPlanner() {
      const m = state.model;
      if (!m || m.state !== 'ok' || !m.result.isLive) return;
      const r = m.result;
      const bn = PL.breakNow(r, state.planBreakMin, { shiftSec: m.config && m.config.shiftSec });
      if (bn.alreadyDone) {
        planBreakAns.dataset.tone = 'success';
        planBreakAns.replaceChildren(t('plan.alreadyDone'));
      } else {
        planBreakAns.dataset.tone = bn.overLimit ? 'danger' : 'success';
        planBreakAns.replaceChildren(
          t('plan.breakResult', { time: clock(bn.newLogoutSec, false) }),
          h('span', { class: 'alc-sub', text: bn.overLimit ? t('plan.overLimit', { over: short(bn.overBySec) }) : t('plan.withinLimit', { left: short(bn.breakLeftAfterSec) }) }));
      }
      if (state.planLeaveSec == null) {
        const def = Math.round(r.logoutSec / 60) * 60 % 86400;
        const v = String(Math.floor(def / 3600)).padStart(2, '0') + ':' + String(Math.floor((def % 3600) / 60)).padStart(2, '0');
        if (shadow.activeElement !== planLeave) planLeave.value = v;
      }
      const sec = state.planLeaveSec != null ? state.planLeaveSec : Math.round(r.logoutSec / 60) * 60 % 86400;
      const la = PL.leaveAt(r, sec);
      if (!la) return;
      let tone;
      let text;
      if (la.inPast) { tone = 'warning'; text = t('plan.inPast'); }
      else if (Math.abs(la.diffSec) < 60) { tone = 'success'; text = t('plan.exact'); }
      else if (la.overtimeSec > 0) { tone = 'success'; text = t('plan.overtime', { dur: short(la.overtimeSec) }); }
      else { tone = 'warning'; text = t('plan.shortfall', { dur: short(la.shortfallSec) }); }
      planLeaveAns.dataset.tone = tone;
      D.setText(planLeaveAns, text);
    }

    function renderWeek(m) {
      const w = m.week;
      if (!w) return;
      D.setText(weekText, t('week.progress', { worked: short(w.totalSec), target: short(w.weeklyTargetSec) }));
      const carry = w.carrySec;
      weekCarry.dataset.tone = carry >= 60 ? 'success' : carry <= -60 ? 'danger' : '';
      D.setText(weekCarry, carry >= 60 ? t('week.carrySurplus', { dur: short(carry) }) : carry <= -60 ? t('week.carryDeficit', { dur: short(-carry) }) : t('week.carryEven'));
      const pct = Math.round(w.progress * 100);
      weekBar.firstChild.style.width = pct + '%';
      weekBar.dataset.tone = pct >= 100 ? 'done' : '';
      weekBar.setAttribute('aria-valuenow', String(pct));
      weekBar.setAttribute('aria-valuetext', t('week.progress', { worked: short(w.totalSec), target: short(w.weeklyTargetSec) }));
      D.setText(S.week.meta, pct + '%');
      const key = w.days.map((d) => d.key + ':' + Math.round((d.workedSec || 0) / 60) + ':' + d.targetSec).join('|') + wrap.dataset.theme;
      if (weekChart.dataset.key !== key) {
        weekChart.dataset.key = key;
        root.AkriviaWeekChart.render(weekChart, w, { t, locale: m.locale || 'en' });
      }
      D.setText(weekNote, w.remainingSec > 0 ? t('week.left', { dur: short(w.remainingSec) }) + ' ' + t('week.note') : t('week.note'));
    }

    function renderBreaks(r) {
      D.setText(S.breaks.meta, String(r.breaks.length));
      const key = r.breaks.map((b) => b.start + '-' + Math.round(b.end)).join(',') + fmt();
      if (brkList.dataset.key === key) return;
      brkList.dataset.key = key;
      D.clear(brkList);
      if (!r.breaks.length) {
        brkList.appendChild(h('li', { class: 'alc-muted', text: t('breaks.none') }));
        return;
      }
      r.breaks.forEach((b, i) => {
        const range = (i + 1) + '. ' + clock(b.start, true) + ' → ' + (b.ongoing ? t('breaks.now') : clock(b.end, true));
        const label = h('span', null, range);
        if (b.longest) label.appendChild(h('span', { class: 'alc-tag', text: t('breaks.longest') }));
        if (b.ongoing) label.appendChild(h('span', { class: 'alc-tag', text: t('breaks.ongoing') }));
        brkList.appendChild(h('li', { class: b.longest ? 'is-longest' : '' }, label, h('span', { class: 'alc-dur', text: C.formatDuration(b.dur) })));
      });
    }

    function renderMonth(m) {
      const mo = m.month;
      const key = mo ? [mo.days, mo.totalSec, mo.belowTarget, mo.targetSec].join(',') : 'none';
      D.setText(S.month.meta, mo && mo.days ? C.formatDuration(mo.avgSec, false) : '');
      if (monthGrid.dataset.key === key) return;
      monthGrid.dataset.key = key;
      D.clear(monthGrid);
      if (!mo || !mo.days) {
        D.setText(monthNote, t('month.none'));
        return;
      }
      const cell = (k, v) => h('div', { class: 'alc-tile' }, h('div', { class: 'alc-tile-k', text: k }), h('div', { class: 'alc-tile-v', text: v }));
      monthGrid.append(
        cell(t('month.avg'), C.formatDuration(mo.avgSec, false)),
        cell(t('month.total'), C.formatDuration(mo.totalSec, false)),
        cell(t('month.days'), String(mo.days)),
        cell(t('month.below'), plural('month.belowDays', mo.belowTarget)));
      D.setText(monthNote, t('month.note', { target: short(mo.targetSec) }));
    }

    function renderProfiles(m) {
      const s = m.settings;
      const picked = m.config ? m.config.profile : s.profiles[0];
      const key = s.profiles.map((p) => p.id + p.name).join('|') + s.activeProfileId + picked.id;
      if (profileSel.dataset.key === key) return;
      profileSel.dataset.key = key;
      D.clear(profileSel);
      profileSel.appendChild(h('option', { value: 'auto', text: t('footer.auto', { name: picked.name }) }));
      s.profiles.forEach((p) => profileSel.appendChild(h('option', { value: p.id, text: p.name })));
      profileSel.value = s.activeProfileId;
    }

    function announce(m, r) {
      const tone = m.state === 'ok' ? toneOf(r) : m.state;
      const key = m.state + ':' + tone;
      if (key === state.announceKey) return;
      const first = state.announceKey === '';
      state.announceKey = key;
      if (first || m.state !== 'ok' || tone === 'past') return;
      const v = { time: clock(r.logoutSec, false), over: short(-r.breakLeftSec) };
      D.setText(live, t('announce.' + tone, v));
    }

    /**
     * @param {object} m model from content.js
     */
    function render(m) {
      if (state.destroyed) return;
      const prevView = state.viewKey;
      state.model = m;
      applyTheme();
      updateDensityButton();

      const loading = m.state === 'loading';
      skeleton.hidden = !loading;
      body.hidden = loading;
      const ok = m.state === 'ok';
      main.hidden = !ok;
      stateBox.hidden = ok || loading;

      if (!ok) {
        if (!loading) renderStateBox(m);
        const tone = 'idle';
        const label = loading ? t('status.loading') : m.state === 'leave' ? t('status.' + m.dayStatus) : m.state === 'notfound' ? t('status.unknown') : t('status.waiting');
        setChip(tone, label, m.state === 'notfound' ? 'alert' : 'calendar');
        pill.dataset.tone = 'idle';
        D.rollText(pillTime, '--:--');
        D.setText(pillCount, label);
        pillLine.style.width = '0%';
        pill.setAttribute('aria-label', t('action.expand') + '. ' + label);
        announce(m, null);
        state.viewKey = m.state + state.density;
        if (prevView !== state.viewKey) requestAnimationFrame(() => place(false));
        return;
      }

      const r = m.result;
      const tone = toneOf(r);
      const ins = m.insights || { items: [], lateSec: 0, needsRegularization: false };

      // Chip
      const chipText = tone === 'break' ? t('status.break') + ' · ' + short(r.currentBreakSec)
        : tone === 'over' ? (r.status === 'break' ? t('status.overBreak', { dur: short(r.currentBreakSec) }) : t('status.over'))
          : t('status.' + (tone === 'done' ? 'done' : tone === 'past' ? 'past' : 'working'));
      setChip(tone, chipText, tone === 'done' ? 'check' : tone === 'over' ? 'alert' : tone === 'past' ? 'calendar' : 'clock');

      // Ring
      const pct = Math.round(r.progress * 100);
      ring.update({
        progress: r.progress,
        breakRatio: r.allowedBreakSec > 0 ? r.breakSec / r.allowedBreakSec : (r.breakSec > 0 ? 1.01 : 0),
        tone,
        value: pct + '%',
        caption: t('ring.ofTarget'),
        label: t('ring.label', { pct, target: short(r.targetWorkSec), used: short(r.breakSec), allowed: short(r.allowedBreakSec) })
      });

      // Hero
      hero.dataset.tone = tone;
      let bigSec = r.logoutSec;
      let label;
      let line;
      if (r.status === 'past') {
        if (r.actualOutSec != null) { bigSec = r.actualOutSec; label = t('hero.label.pastOut'); } else label = t('hero.label.pastOpen');
        line = r.remainingSec > 0
          ? t('hero.pastShort', { worked: short(r.workedSec), short: short(r.remainingSec) })
          : t('hero.pastMet', { worked: short(r.workedSec) });
      } else if (r.status === 'done') {
        label = t('hero.label.done');
        line = r.overtimeSec >= 60 ? t('hero.doneOvertime', { ot: short(r.overtimeSec) }) : t('hero.done');
      } else if (r.status === 'break') {
        label = t('hero.label.break');
        line = t('hero.backFromBreak', { time: clock(r.logoutSec, false) });
      } else {
        label = t('hero.label.working');
        line = t('hero.toGo', { left: short(r.remainingSec) }) + ' · ' + (r.breakExceeded ? t('hero.breakOver', { over: short(-r.breakLeftSec) }) : t('hero.onTrack'));
      }
      D.setText(eyebrow, label);
      setBigTime(bigSec);
      D.setText(sentence, line);

      // Badges
      const badgeKey = [ins.lateSec, ins.needsRegularization].join('|');
      if (badges.dataset.key !== badgeKey) {
        badges.dataset.key = badgeKey;
        D.clear(badges);
        if (ins.lateSec > 0) {
          badges.appendChild(h('span', { class: 'alc-badge', 'data-tone': 'warning', tabindex: '0', 'data-tip': t('insight.late', { dur: short(ins.lateSec), grace: short(m.settings.lateGraceMinutes * 60) }) }, D.icon('clock', 14), t('badge.late', { dur: short(ins.lateSec) })));
        }
        if (ins.needsRegularization) {
          badges.appendChild(h('span', { class: 'alc-badge', 'data-tone': 'danger', tabindex: '0', 'data-tip': t('badge.regularizeHint') }, D.icon('alert', 14), t('badge.regularize')));
        }
      }

      // Tiles
      D.setText(T.first.k, t('tile.firstIn'));
      D.setText(T.first.v, clock(r.firstInSec, true));
      T.first.el.dataset.tone = ins.lateSec > 0 ? 'warning' : '';
      D.setText(T.first.s, ins.lateSec > 0 ? t('tile.late', { dur: short(ins.lateSec) }) : (m.config ? t('tile.onTime') : plural('tile.punches', r.punches.length)));
      D.setText(T.worked.k, t('tile.worked'));
      D.setText(T.worked.v, C.formatDuration(r.workedSec));
      D.setText(T.worked.s, t('tile.ofTarget', { target: short(r.targetWorkSec) }));
      D.setText(T.brk.k, t('tile.break'));
      D.setText(T.brk.v, C.formatDuration(r.breakSec));
      const longest = r.breaks.reduce((mx, b) => Math.max(mx, b.dur), 0);
      D.setText(T.brk.s, plural('tile.breaks', r.breaks.length) + (r.breaks.length > 1 ? ' · ' + t('tile.longest', { dur: short(longest) }) : ''));
      if (r.breakExceeded) {
        T.left.el.dataset.tone = 'danger';
        D.setText(T.left.k, t('tile.breakOver'));
        D.setText(T.left.v, C.formatDuration(-r.breakLeftSec));
        D.setText(T.left.s, t('tile.overAllowance', { allowed: short(r.allowedBreakSec) }));
      } else {
        T.left.el.dataset.tone = '';
        D.setText(T.left.k, t('tile.breakLeft'));
        D.setText(T.left.v, C.formatDuration(r.breakLeftSec));
        D.setText(T.left.s, t('tile.ofAllowed', { allowed: short(r.allowedBreakSec) }));
      }
      if (r.overtimeSec > 0) {
        T.rem.el.dataset.tone = 'success';
        D.setText(T.rem.k, t('tile.overtime'));
        D.setText(T.rem.v, C.formatDuration(r.overtimeSec));
        D.setText(T.rem.s, t('tile.since', { time: clock(r.logoutSec, false) }));
      } else {
        T.rem.el.dataset.tone = '';
        D.setText(T.rem.k, t(r.status === 'past' ? 'tile.shortBy' : 'tile.remaining'));
        D.setText(T.rem.v, C.formatDuration(r.remainingSec));
        D.setText(T.rem.s, r.status === 'past' ? t('tile.ofTarget', { target: short(r.targetWorkSec) }) : t('tile.until', { time: clock(r.logoutSec, false) }));
      }
      if (m.config) {
        D.setText(T.shift.k, t('tile.shift'));
        D.setText(T.shift.v, m.config.profile.name + (m.config.reason === 'manual' ? '' : ' · ' + t('tile.auto')));
        D.setText(T.shift.s, clock(m.config.shiftStartSec, false) + ' – ' + clock(m.config.shiftEndSec, false));
        T.shift.el.dataset.tip = m.config.profile.name + ': ' + t(r.mode === 'gross' ? 'mode.gross' : 'mode.net') + ', ' + short(r.targetWorkSec);
        T.shift.el.tabIndex = 0;
      }

      // Insights list (expanded)
      const insKey = ins.items.map((i) => i.type + i.at + Math.round((i.sec || 0) / 60)).join('|') + fmt();
      if (insightsList.dataset.key !== insKey) {
        insightsList.dataset.key = insKey;
        D.clear(insightsList);
        ins.items.forEach((item) => {
          const iconName = item.severity === 'danger' ? 'alert' : item.severity === 'warning' ? 'clock' : 'info';
          insightsList.appendChild(h('li', { 'data-tone': item.severity }, D.icon(iconName, 16), h('span', { text: insightText(item, m) })));
        });
      }
      insightsList.hidden = !ins.items.length;

      timeline.update(r, m.config, fmt());

      // Sections
      S.plan.el.hidden = !r.isLive;
      if (state.open.plan && r.isLive) renderPlanner();
      S.week.el.hidden = !m.week;
      if (state.open.week) renderWeek(m); else if (m.week) D.setText(S.week.meta, Math.round(m.week.progress * 100) + '%');
      renderBreaks(r);
      renderMonth(m);
      renderProfiles(m);

      // Pill
      pill.dataset.tone = tone;
      D.rollText(pillTime, clock(bigSec, false));
      const pc = tone === 'past' ? t('status.past')
        : r.status === 'done' ? t('pill.done')
          : r.status === 'break' ? t('pill.break', { dur: short(r.currentBreakSec) })
            : t('pill.left', { dur: short(r.remainingSec) });
      D.setText(pillCount, pc);
      pillLine.style.width = pct + '%';
      pill.setAttribute('aria-label', t('action.expand') + '. ' + label + ' ' + clock(bigSec, false) + '. ' + pc);

      // Tooltip refresh (timeline segments change every second)
      if (state.tipTarget && state.tipTarget.isConnected) showTip(state.tipTarget);

      announce(m, r);
      if (m.celebrate) {
        ring.celebrate();
        onAction('celebrated');
      }

      state.viewKey = 'ok' + state.density + tone;
      if (prevView !== state.viewKey) requestAnimationFrame(() => place(false));
    }

    function resetPosition() {
      state.pos = null;
      place(true);
    }

    function destroy() {
      state.destroyed = true;
      clearTimeout(state.toastTimer);
      if (!preview) window.removeEventListener('resize', onResize);
      darkQuery.removeEventListener('change', applyTheme);
      host.remove();
    }

    setDensity(state.density, false);
    applyTheme();

    return {
      host,
      render,
      setDensity: (d) => setDensity(d, false),
      reposition: () => { state.obstacleCache.at = 0; place(false); },
      resetPosition,
      destroy,
      toast
    };
  }

  root.AkriviaCard = { create, HOST_ID };
})(typeof globalThis !== 'undefined' ? globalThis : this);
