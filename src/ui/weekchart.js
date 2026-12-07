/**
 * Hand-built inline SVG bar chart: worked hours per day (Mon-Sun) vs the daily target.
 * AkriviaWeekChart.render(container, week, { t, locale }) - replaces container content.
 */
(function (root) {
  'use strict';

  const NS = 'http://www.w3.org/2000/svg';
  const W = 280;
  const H = 104;
  const PLOT_TOP = 8;
  const PLOT_H = 72;
  const LABEL_Y = 98;

  function el(tag, attrs, text) {
    const n = document.createElementNS(NS, tag);
    for (const k of Object.keys(attrs || {})) n.setAttribute(k, attrs[k]);
    if (text !== undefined) n.textContent = text;
    return n;
  }

  function render(container, week, opts) {
    const C = root.AkriviaCalc;
    const t = opts.t;
    const locale = opts.locale || 'en';
    const dayName = (key) => {
      const [y, m, d] = key.split('-').map(Number);
      return new Date(y, m - 1, d).toLocaleDateString(locale, { weekday: 'short' });
    };
    const target = week.days.reduce((m, d) => Math.max(m, d.targetSec), 0);
    const maxVal = Math.max(target * 1.15, ...week.days.map((d) => d.workedSec || 0), 3600);
    const y = (sec) => PLOT_TOP + PLOT_H - (sec / maxVal) * PLOT_H;
    const slot = W / 7;
    const barW = 22;

    const summary = week.days.map((d) => t('week.bar', {
      day: dayName(d.key),
      worked: d.workedSec == null ? t('week.noData') : C.formatShort(d.workedSec),
      target: d.targetSec ? C.formatShort(d.targetSec) : '-'
    })).join('; ');
    const svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'alc-week-svg', role: 'img', 'aria-label': t('week.chartLabel') + '. ' + summary, focusable: 'false' });

    // Baseline
    svg.appendChild(el('line', { x1: 0, x2: W, y1: PLOT_TOP + PLOT_H + 0.5, y2: PLOT_TOP + PLOT_H + 0.5, class: 'alc-week-base' }));

    week.days.forEach((d, i) => {
      const cx = slot * i + slot / 2;
      const x = cx - barW / 2;
      const g = el('g', { class: 'alc-week-day' + (d.isToday ? ' is-today' : '') + (d.working ? '' : ' is-off') });
      const worked = d.workedSec || 0;
      let cls = 'alc-week-bar';
      if (d.workedSec == null) cls += ' is-empty';
      else if (d.targetSec && worked >= d.targetSec) cls += ' is-met';
      else if (d.isToday) cls += ' is-today';
      const top = d.workedSec == null ? y(0) - 3 : Math.min(y(worked), y(0) - 3);
      const rect = el('rect', { x: x.toFixed(1), y: top.toFixed(1), width: barW, height: (y(0) - top).toFixed(1), rx: 4, class: cls });
      rect.appendChild(el('title', {}, t('week.bar', {
        day: dayName(d.key),
        worked: d.workedSec == null ? t('week.noData') : C.formatShort(worked),
        target: d.targetSec ? C.formatShort(d.targetSec) : '-'
      })));
      g.appendChild(rect);
      if (d.targetSec) {
        const ty = y(d.targetSec).toFixed(1);
        g.appendChild(el('line', { x1: (x - 4).toFixed(1), x2: (x + barW + 4).toFixed(1), y1: ty, y2: ty, class: 'alc-week-target' }));
      }
      g.appendChild(el('text', { x: cx.toFixed(1), y: LABEL_Y, 'text-anchor': 'middle', class: 'alc-week-label' }, dayName(d.key)));
      svg.appendChild(g);
    });

    while (container.firstChild) container.removeChild(container.firstChild);
    container.appendChild(svg);
  }

  root.AkriviaWeekChart = { render };
})(typeof globalThis !== 'undefined' ? globalThis : this);
