import { rank } from './fuzzy.js';

export const GROUP_ORDER = ['Answer', 'Recent', 'Workflows', 'Apps', 'Files', 'Web', 'Spaces', 'Actions', 'Settings', 'Clipboard', 'Help'];

export function search(q, providers, { limit = 14 } = {}) {
  const query = q.trim();
  let out = [];
  for (const p of providers.query) { try { out.push(...p(query)); } catch {} }
  const pool = providers.static.flatMap(p => { try { return p(); } catch { return []; } });
  if (!query) {
    const recent = providers.recent ? providers.recent() : [];
    out.push(...recent.map(r => ({ ...r, group: 'Recent' })));
    out.push(...pool.filter(i => i.suggest && !recent.some(r => r.id === i.id)));
  } else {
    out.push(...rank(query, pool, i => [i.title, i.keywords ?? '', i.subtitle ?? '']));
  }
  const seen = new Set();
  out = out.filter(i => (i.id && seen.has(i.id) ? false : (i.id && seen.add(i.id), true)));
  out = [...out.filter(i => !i.fallback), ...out.filter(i => i.fallback)];
  if (!query) out.sort((a, b) => GROUP_ORDER.indexOf(a.group) - GROUP_ORDER.indexOf(b.group));
  else out.sort((a, b) => (a.group === 'Answer' ? 0 : 1) - (b.group === 'Answer' ? 0 : 1));
  const order = [...new Set(out.map(i => i.group))];
  out.sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group));
  return out.slice(0, limit);
}

export function parseTimer(q) {
  const s = q.trim().toLowerCase();
  let m = s.match(/^(?:timer|countdown)\s+(\d+(?:\.\d+)?)\s*(s|sec|secs|seconds?|m|min|mins|minutes?|h|hr|hours?)?$/);
  let label = 'Timer';
  if (!m) {
    m = s.match(/^remind me in\s+(\d+(?:\.\d+)?)\s*(s|sec|secs|seconds?|m|min|mins|minutes?|h|hr|hours?)\s*(?:to\s+(.+))?$/);
    if (!m) return null;
    label = m[3] ? m[3].replace(/^\w/, c => c.toUpperCase()) : 'Reminder';
  }
  const n = parseFloat(m[1]), u = (m[2] ?? 'm')[0];
  const ms = n * (u === 's' ? 1000 : u === 'h' ? 3600000 : 60000);
  if (!(ms > 0) || ms > 24 * 3600000) return null;
  return { ms, label };
}

export const fmtDuration = ms => { const s = Math.round(ms / 1000); return s < 60 ? `${s} s` : s < 3600 ? `${+(s / 60).toFixed(1)} min` : `${+(s / 3600).toFixed(1)} h`; };
