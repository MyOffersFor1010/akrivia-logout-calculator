/**
 * Tiny DOM helpers shared by the card, popup and options page.
 */
(function (root) {
  'use strict';

  const reduceMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  /**
   * Create an element.
   * h('button', { class: 'x', type: 'button', 'aria-label': 'Close', onclick: fn }, 'text', childEl)
   * Special props: class, text, html (trusted static markup only), dataset (object), on<event>.
   */
  function h(tag, props) {
    const el = document.createElement(tag);
    const p = props || {};
    for (const key of Object.keys(p)) {
      const v = p[key];
      if (v === undefined || v === null || v === false) continue;
      if (key === 'class') el.className = v;
      else if (key === 'style') el.style.cssText = v; // CSSOM: allowed under strict page CSP
      else if (key === 'text') el.textContent = v;
      else if (key === 'html') el.innerHTML = v;
      else if (key === 'dataset') Object.assign(el.dataset, v);
      else if (key.startsWith('on') && typeof v === 'function') el.addEventListener(key.slice(2), v);
      else if (v === true) el.setAttribute(key, '');
      else el.setAttribute(key, String(v));
    }
    for (let i = 2; i < arguments.length; i++) append(el, arguments[i]);
    return el;
  }

  function append(el, child) {
    if (child === null || child === undefined || child === false) return;
    if (Array.isArray(child)) child.forEach((c) => append(el, c));
    else el.appendChild(child instanceof Node ? child : document.createTextNode(String(child)));
  }

  /** Inline SVG icon element. */
  function icon(name, size, cls) {
    const span = document.createElement('span');
    span.innerHTML = root.AkriviaIcons.svg(name, size, cls);
    return span.firstChild;
  }

  function setText(el, text) {
    const s = String(text);
    if (el.textContent !== s) el.textContent = s;
  }

  function clear(el) {
    while (el.firstChild) el.removeChild(el.firstChild);
  }

  /**
   * Set text with a per-character "roll" for characters that changed
   * (used for clock values). Falls back to plain text with reduced motion.
   */
  function rollText(el, text) {
    const next = String(text);
    const prev = el.__rollPrev;
    if (prev === next) return;
    el.__rollPrev = next;
    el.setAttribute('aria-label', next);
    if (prev === undefined || reduceMotion() || prev.length !== next.length) {
      clear(el);
      for (const ch of next) el.appendChild(h('span', { class: 'alc-ch', 'aria-hidden': 'true', text: ch }));
      return;
    }
    const spans = el.children;
    for (let i = 0; i < next.length; i++) {
      if (prev[i] === next[i] || !spans[i]) continue;
      const s = spans[i];
      s.textContent = next[i];
      s.classList.remove('alc-roll');
      void s.offsetWidth; // restart animation
      s.classList.add('alc-roll');
    }
  }

  root.AkriviaDom = { h, icon, setText, clear, rollText, reduceMotion };
})(typeof globalThis !== 'undefined' ? globalThis : this);
