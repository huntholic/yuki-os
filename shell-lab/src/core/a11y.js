const live = () => document.getElementById('sr-live');

export function announce(msg, { assertive = false } = {}) {
  const node = live();
  if (!node) return;
  node.setAttribute('aria-live', assertive ? 'assertive' : 'polite');
  node.textContent = '';
  requestAnimationFrame(() => { node.textContent = msg; });
}

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

export function focusables(root) {
  return [...root.querySelectorAll(FOCUSABLE)].filter(n => n.offsetParent !== null || n === document.activeElement);
}

export function trapFocus(root, opener = document.activeElement) {
  const onKey = e => {
    if (e.key !== 'Tab') return;
    const f = focusables(root);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };
  root.addEventListener('keydown', onKey);
  return () => {
    root.removeEventListener('keydown', onKey);
    if (opener && document.contains(opener)) opener.focus();
  };
}
