// Yuki Care — pure analysis used by the optimiser UI. Nothing here deletes anything; the UI asks first.

export const CATEGORY = { image: 'Pictures', video: 'Videos', audio: 'Music', text: 'Documents', code: 'Documents', sheet: 'Documents', pdf: 'Documents', archive: 'Other', other: 'Other' };

/** Group files by category → {name, bytes, count}[] sorted by size. */
export function breakdown(files) {
  const m = new Map();
  for (const f of files) {
    if (f.kind === 'dir') continue;
    const c = CATEGORY[f.type] ?? 'Other';
    const e = m.get(c) ?? { name: c, bytes: 0, count: 0 }; e.bytes += f.size || 0; e.count++; m.set(c, e);
  }
  return [...m.values()].sort((a, b) => b.bytes - a.bytes);
}

export const largest = (files, n = 8) => files.filter(f => f.kind !== 'dir' && f.size > 0).sort((a, b) => b.size - a.size).slice(0, n);

/** Duplicate groups from {path,size,hash}[] — same size AND same SHA-256. Keeps the oldest as "original". */
export function duplicates(hashed) {
  const m = new Map();
  for (const f of hashed) { if (!f.hash || !f.size) continue; const k = f.size + ':' + f.hash; (m.get(k) ?? m.set(k, []).get(k)).push(f); }
  return [...m.values()].filter(g => g.length > 1).map(g => g.sort((a, b) => (a.modified ?? 0) - (b.modified ?? 0)))
    .map(g => ({ keep: g[0], extra: g.slice(1), bytes: g[0].size * (g.length - 1) })).sort((a, b) => b.bytes - a.bytes);
}

/** Trash items older than `days` days. */
export const oldTrash = (trash, days, now = Date.now()) => trash.filter(t => now - (t.deleted ?? now) > days * 86400000);

/** Screenshots older than `days` in /Pictures/Screenshots. */
export const oldScreenshots = (files, days, now = Date.now()) => files.filter(f => f.path?.startsWith('/Pictures/Screenshots/') && now - (f.modified ?? now) > days * 86400000);

/**
 * Health score 0–100 from simple, explainable signals. Returns {score, notes[]}.
 * @param {{used:number, quota:number, trashBytes:number, dupBytes:number, fps?:number, longTasks?:number, battery?:{level:number,charging:boolean}|null, performanceMode:boolean}} s
 */
export function health(s) {
  let score = 100; const notes = [];
  const pct = s.quota ? s.used / s.quota : 0;
  if (pct > 0.9) { score -= 30; notes.push(['Storage almost full', 'warn']); } else if (pct > 0.7) { score -= 12; notes.push(['Storage getting full', 'info']); }
  if (s.trashBytes > 5 * 2 ** 20) { score -= 8; notes.push(['Trash has files you could clear', 'info']); }
  if (s.dupBytes > 0) { score -= Math.min(12, 4 + Math.round(s.dupBytes / 2 ** 20)); notes.push(['Duplicate files found', 'info']); }
  if (s.fps && s.fps < 40) { score -= s.performanceMode ? 5 : 15; notes.push([s.performanceMode ? 'Animations are slow even in Performance mode' : 'Animations are slow — try Performance mode', 'warn']); }
  if (s.longTasks > 5) { score -= 8; notes.push(['The page was busy for long stretches recently', 'info']); }
  if (s.battery && !s.battery.charging && s.battery.level < 0.2) { score -= 6; notes.push(['Battery low — Performance mode saves power', 'warn']); }
  if (!notes.length) notes.push(['Everything looks good', 'ok']);
  return { score: Math.max(0, Math.min(100, Math.round(score))), notes };
}

/** Human size. */
export function size(b) {
  if (b < 1024) return b + ' B';
  const u = ['KB', 'MB', 'GB', 'TB']; let i = -1; do { b /= 1024; i++; } while (b >= 1024 && i < u.length - 1);
  return (b < 10 ? b.toFixed(1) : Math.round(b)) + ' ' + u[i];
}
