// Typed preferences for the 0.6 feature set. One schema → defaults + validation, so a bad value can't break the UI.
// [default, choices[] | {min,max} | null(boolean/string)]

export const PREFS = {
  // desktop & windows
  'taskbar.position': ['bottom', ['bottom', 'top']],
  'taskbar.autohide': [false],
  'taskbar.align': ['center', ['center', 'left']],
  'clock.format': ['24', ['24', '12']],
  'clock.seconds': [false],
  'desktop.icons': [true],
  'desktop.hotCorner': [true],
  'desktop.focusDim': [false],
  'window.corners': ['rounded', ['rounded', 'square']],
  'ui.font': ['inter', ['inter', 'system', 'serif', 'mono']],
  'ui.sounds': [false],
  'ui.performance': [false],
  'notify.bubbles': [true],
  // personalise
  'wall.slideshow': [false],
  'wall.folder': ['/Pictures', 'path'],
  'wall.every': [10, { min: 1, max: 240 }],
  'wall.dim': [0, { min: 0, max: 70 }],
  'wall.blur': [0, { min: 0, max: 20 }],
  'lock.message': ['', 'text'],
  // accessibility extras
  'a11y.cursor': ['normal', ['normal', 'large']],
  'a11y.spacing': ['normal', ['normal', 'wide']],
  'a11y.focusRing': ['normal', ['normal', 'bold']],
  'a11y.filter': ['none', ['none', 'invert', 'warm']],
  'a11y.voice': ['', 'text'],
  'a11y.rate': [1, { min: 0.5, max: 2 }],
  // security & wellbeing
  'security.autolock': [0, { min: 0, max: 120 }],
  'shield.live': [true],
  'backup.last': [0, { min: 0, max: 9e12 }],
  'wellbeing.screenTime': [false],
  'wellbeing.breaks': [false],
  'wellbeing.breakEvery': [20, { min: 10, max: 120 }],
  'focus.work': [25, { min: 5, max: 120 }],
  'focus.rest': [5, { min: 1, max: 60 }],
  'focus.silent': [true],
  // system
  'care.autoTrash': [false],
  'care.trashDays': [30, { min: 1, max: 365 }],
  'power.lowAlert': [true],
  'startup.apps': ['', 'list'],
  'defaults.image': ['photos', ['photos', 'media']],
  'defaults.text': ['notes', ['notes', 'editor']],
  'defaults.code': ['editor', ['editor', 'notes']],
};

export function prefDefaults() { return Object.fromEntries(Object.entries(PREFS).map(([k, [d]]) => [k, d])); }

/** Coerce one value against its schema entry. */
export function coerce(key, v) {
  const spec = PREFS[key]; if (!spec) return undefined;
  const [d, rule] = spec;
  if (typeof d === 'boolean') return typeof v === 'boolean' ? v : d;
  if (typeof d === 'number') {
    const n = Number(v); if (!Number.isFinite(n)) return d;
    return rule ? Math.min(rule.max, Math.max(rule.min, n)) : n;
  }
  if (Array.isArray(rule)) return rule.includes(v) ? v : d;
  if (typeof v !== 'string') return d;
  if (rule === 'path') return v.startsWith('/') && !v.includes('..') ? v.slice(0, 300) : d;
  if (rule === 'list') return v.split(',').map(s => s.trim()).filter(s => /^[a-z]+$/.test(s)).slice(0, 8).join(',');
  return v.slice(0, 200);
}

export function sanitizePrefs(p) {
  const src = p && typeof p === 'object' && !Array.isArray(p) ? p : {};
  return Object.fromEntries(Object.keys(PREFS).map(k => [k, coerce(k, src[k])]));
}

// Small typed lists (bookmarks-free): habits, alarms, world clocks, screen time, starred files, labels, pinned notes.
const LIST_CAP = 200;
const cleanObj = o => Object.fromEntries(Object.entries(o).filter(([k, v]) => /^[a-zA-Z0-9_]{1,24}$/.test(k) && ['string', 'number', 'boolean'].includes(typeof v))
  .map(([k, v]) => [k, typeof v === 'string' ? v.slice(0, 400) : v]));
export const LISTS = ['habits', 'alarms', 'clocks', 'starred', 'labels', 'pinnedNotes', 'calcHistory', 'focusLog', 'shelf', 'snippets', 'storeQueue', 'machines', 'quarantine', 'shieldAllow'];
export function sanitizeLists(l) {
  const src = l && typeof l === 'object' && !Array.isArray(l) ? l : {};
  const out = Object.fromEntries(LISTS.map(k => [k, (Array.isArray(src[k]) ? src[k] : []).filter(x => x && typeof x === 'object' && !Array.isArray(x)).slice(0, LIST_CAP).map(cleanObj)]));
  // screen time: { 'YYYY-MM-DD': { app: seconds } } — keep 14 days
  const st = src.screenTime && typeof src.screenTime === 'object' ? src.screenTime : {};
  out.screenTime = Object.fromEntries(Object.entries(st).filter(([d, v]) => /^\d{4}-\d{2}-\d{2}$/.test(d) && v && typeof v === 'object').sort().slice(-14)
    .map(([d, v]) => [d, Object.fromEntries(Object.entries(v).filter(([a, s]) => /^[a-z]+$/.test(a) && Number.isFinite(s)).map(([a, s]) => [a, Math.max(0, Math.round(s))]))]));
  // habits keep a set of done days as a string "2026-11-01,2026-11-02"
  out.habits = out.habits.map(h => ({ id: String(h.id || Math.random()), name: String(h.name || 'Habit').slice(0, 60), days: String(h.days || '').split(',').filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)).slice(-400).join(',') }));
  return out;
}
