/**
 * Day timeline: shift window as a background track, work and break segments
 * on top, a "now" marker and the projected remaining work (dashed).
 * Segments are focusable and carry data-tip text for the shared tooltip.
 * AkriviaTimeline.create({ t }) -> { el, update(result, config, fmt) }
 */
(function (root) {
  'use strict';

  function create(opts) {
    const D = root.AkriviaDom;
    const C = root.AkriviaCalc;
    const t = opts.t;

    const legend = D.h('div', { class: 'alc-tl-legend', 'aria-hidden': 'true' },
      D.h('span', null, D.h('i', { class: 'alc-sw alc-sw-work' }), t('timeline.work')),
      D.h('span', null, D.h('i', { class: 'alc-sw alc-sw-break' }), t('timeline.break')),
      D.h('span', { class: 'alc-tl-legend-proj' }, D.h('i', { class: 'alc-sw alc-sw-proj' }), t('timeline.projected')),
      D.h('span', { class: 'alc-tl-legend-shift' }, D.h('i', { class: 'alc-sw alc-sw-shift' }), t('timeline.shift')));
    const head = D.h('div', { class: 'alc-tl-head' }, D.h('span', { class: 'alc-label', text: t('timeline.title') }), legend);
    const track = D.h('div', { class: 'alc-tl-track', role: 'group' });
    const shiftBand = D.h('div', { class: 'alc-tl-shift', 'aria-hidden': 'true' });
    const segLayer = D.h('div', { class: 'alc-tl-segs' });
    const nowMark = D.h('div', { class: 'alc-tl-now', 'aria-hidden': 'true' });
    track.append(shiftBand, segLayer, nowMark);
    const axisStart = D.h('span');
    const axisEnd = D.h('span');
    const axis = D.h('div', { class: 'alc-tl-axis', 'aria-hidden': 'true' }, axisStart, axisEnd);
    const el = D.h('div', { class: 'alc-tl' }, head, track, axis);

    function update(r, config, fmt) {
      const clock = (s) => C.formatClock(s, { format: fmt, seconds: false }) + C.dayOffsetLabel(s);
      const projecting = r.isLive && r.remainingSec > 0;
      const projEnd = r.nowSec + r.remainingSec;
      const actualEnd = r.isLive ? r.nowSec : r.lastPunch.t;
      const hasShift = config && Number.isFinite(config.shiftStartSec) && Number.isFinite(config.shiftEndSec);
      // Align the shift window with the day of the first punch (night shifts).
      let sStart = hasShift ? config.shiftStartSec : null;
      let sEnd = hasShift ? config.shiftEndSec : null;
      if (hasShift && r.firstInSec - sStart > 43200) { sStart += 86400; sEnd += 86400; }

      const start = Math.min(r.firstInSec, hasShift ? sStart : Infinity);
      const end = Math.max(start + 600, projecting ? projEnd : actualEnd, hasShift ? sEnd : 0, actualEnd);
      const span = end - start;
      const pct = (s) => ((s - start) / span * 100).toFixed(3) + '%';
      const width = (a, b) => (Math.max(0, b - a) / span * 100).toFixed(3) + '%';

      shiftBand.hidden = !hasShift;
      legend.querySelector('.alc-tl-legend-shift').hidden = !hasShift;
      if (hasShift) {
        shiftBand.style.left = pct(sStart);
        shiftBand.style.width = width(sStart, sEnd);
      }

      const segs = [];
      r.workSegments.forEach((s) => segs.push({ kind: 'work', start: s.start, end: s.end, ongoing: s.ongoing }));
      r.breaks.forEach((s) => segs.push({ kind: 'break', start: s.start, end: s.end, ongoing: s.ongoing }));
      if (projecting) segs.push({ kind: 'proj', start: r.nowSec, end: projEnd, ongoing: false });
      segs.sort((a, b) => a.start - b.start);

      // Reuse nodes so focus/hover survive the per-second refresh.
      while (segLayer.children.length > segs.length) segLayer.lastElementChild.remove();
      segs.forEach((s, i) => {
        let node = segLayer.children[i];
        if (!node) {
          node = D.h('div', { class: 'alc-seg', tabindex: '0', role: 'img' });
          segLayer.appendChild(node);
        }
        node.dataset.kind = s.kind;
        node.style.left = pct(s.start);
        node.style.width = width(s.start, s.end);
        const kind = t(s.kind === 'work' ? 'timeline.work' : s.kind === 'break' ? 'timeline.break' : 'timeline.projected');
        const text = t('timeline.segment', {
          kind,
          start: clock(s.start),
          end: s.ongoing ? t('timeline.now') : clock(s.end),
          dur: C.formatShort(s.end - s.start)
        }) + (s.ongoing ? ' ' + t('timeline.ongoing') : '');
        if (node.dataset.tip !== text) {
          node.dataset.tip = text;
          node.setAttribute('aria-label', text);
        }
      });

      nowMark.hidden = !r.isLive;
      if (r.isLive) nowMark.style.left = 'calc(' + pct(r.nowSec) + ' - 1px)';
      legend.querySelector('.alc-tl-legend-proj').hidden = !projecting;
      track.setAttribute('aria-label', t('timeline.label', { start: clock(start), end: clock(end) }));
      D.setText(axisStart, clock(start));
      D.setText(axisEnd, clock(end));
    }

    return { el, update };
  }

  root.AkriviaTimeline = { create };
})(typeof globalThis !== 'undefined' ? globalThis : this);
