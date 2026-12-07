/**
 * Progress ring: inner ring = worked vs target, thin outer ring = break used vs allowed.
 * AkriviaRing.create({ size }) -> { el, update(state) }
 */
(function (root) {
  'use strict';

  const NS = 'http://www.w3.org/2000/svg';
  const R_IN = 44;
  const R_OUT = 55;
  const C_IN = 2 * Math.PI * R_IN;
  const C_OUT = 2 * Math.PI * R_OUT;

  function svgEl(tag, attrs) {
    const el = document.createElementNS(NS, tag);
    for (const k of Object.keys(attrs)) el.setAttribute(k, attrs[k]);
    return el;
  }

  function create(opts) {
    const D = root.AkriviaDom;
    const size = (opts && opts.size) || 112;
    const el = D.h('div', { class: 'alc-ring', role: 'img', style: 'width:' + size + 'px;height:' + size + 'px' });
    const svg = svgEl('svg', { viewBox: '0 0 120 120', 'aria-hidden': 'true', focusable: 'false' });
    const outTrack = svgEl('circle', { class: 'alc-ring-otrack', cx: 60, cy: 60, r: R_OUT, fill: 'none', 'stroke-width': 3 });
    const outBar = svgEl('circle', { class: 'alc-ring-obar', cx: 60, cy: 60, r: R_OUT, fill: 'none', 'stroke-width': 3, 'stroke-dasharray': C_OUT.toFixed(2), 'stroke-dashoffset': C_OUT.toFixed(2) });
    const inTrack = svgEl('circle', { class: 'alc-ring-track', cx: 60, cy: 60, r: R_IN, fill: 'none', 'stroke-width': 10 });
    const inBar = svgEl('circle', { class: 'alc-ring-bar', cx: 60, cy: 60, r: R_IN, fill: 'none', 'stroke-width': 10, 'stroke-dasharray': C_IN.toFixed(2), 'stroke-dashoffset': C_IN.toFixed(2) });
    svg.append(outTrack, outBar, inTrack, inBar);
    const center = D.h('div', { class: 'alc-ring-center', 'aria-hidden': 'true' });
    const top = D.h('strong', { class: 'alc-ring-value' });
    const bottom = D.h('span', { class: 'alc-ring-caption' });
    center.append(top, bottom);
    const burst = D.h('div', { class: 'alc-burst', 'aria-hidden': 'true' });
    for (let i = 0; i < 10; i++) burst.appendChild(D.h('i', { style: '--a:' + (i * 36) + 'deg' }));
    el.append(svg, center, burst);

    /**
     * @param {object} s
     * @param {number} s.progress 0..1 worked / target
     * @param {number} s.breakRatio 0..1+ break used / allowed
     * @param {string} s.tone working|break|over|done|past|idle
     * @param {string} s.value center text
     * @param {string} s.caption center caption
     * @param {string} s.label accessible description
     */
    function update(s) {
      el.dataset.tone = s.tone || 'idle';
      const p = Math.max(0, Math.min(1, s.progress || 0));
      inBar.style.strokeDashoffset = String(C_IN * (1 - p));
      const b = Math.max(0, Math.min(1, s.breakRatio || 0));
      outBar.style.strokeDashoffset = String(C_OUT * (1 - b));
      el.dataset.breakOver = String((s.breakRatio || 0) > 1);
      D.setText(top, s.value || '');
      D.setText(bottom, s.caption || '');
      if (s.label) el.setAttribute('aria-label', s.label);
    }

    /** One-time celebration burst. */
    function celebrate() {
      if (D.reduceMotion()) return;
      el.classList.remove('alc-celebrate');
      void el.offsetWidth;
      el.classList.add('alc-celebrate');
      setTimeout(() => el.classList.remove('alc-celebrate'), 1400);
    }

    return { el, update, celebrate };
  }

  root.AkriviaRing = { create };
})(typeof globalThis !== 'undefined' ? globalThis : this);
