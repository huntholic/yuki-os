export const PRIORITIES = ['low', 'normal', 'high', 'urgent'];
export const PERMS = ['allow', 'center', 'off'];

export const toMin = hm => { const [h, m] = String(hm).split(':').map(Number); return ((h || 0) % 24) * 60 + ((m || 0) % 60); };

export function inQuietHours(date, quiet) {
  if (!quiet?.enabled) return false;
  const now = date.getHours() * 60 + date.getMinutes();
  const s = toMin(quiet.start), e = toMin(quiet.end);
  if (s === e) return false;
  return s < e ? now >= s && now < e : now >= s || now < e;
}

export function decide(n, ctx) {
  const perm = ctx.perms?.[n.app] ?? 'allow';
  if (perm === 'off') return 'drop';
  if (perm === 'center') return 'center';
  const hushed = ctx.silent || inQuietHours(ctx.now, ctx.quiet);
  if (!hushed) return n.priority === 'low' ? 'center' : 'banner';
  return n.priority === 'urgent' && ctx.allowUrgent ? 'banner' : 'center';
}

export function group(list) {
  const map = new Map();
  for (const n of [...list].sort((a, b) => b.time - a.time)) {
    if (!map.has(n.app)) map.set(n.app, []);
    map.get(n.app).push(n);
  }
  return [...map.entries()].map(([app, items]) => ({ app, items, unread: items.filter(i => !i.read).length }));
}

export function validate(n) {
  if (!n || typeof n.title !== 'string' || !n.title.trim()) throw new TypeError('notification needs a title');
  return {
    app: String(n.app || 'system'),
    title: n.title.trim().slice(0, 120),
    body: String(n.body ?? '').slice(0, 400),
    priority: PRIORITIES.includes(n.priority) ? n.priority : 'normal',
  };
}
