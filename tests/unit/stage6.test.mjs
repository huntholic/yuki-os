import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PREFS, prefDefaults, sanitizePrefs, coerce, sanitizeLists } from '../../shell-lab/src/core/prefs.js';
import * as A from '../../shell-lab/src/core/answers.js';
import { breakdown, largest, duplicates, oldTrash, oldScreenshots, health, size } from '../../shell-lab/src/core/care.js';
import { makePin, checkPin, validPin, sha256 } from '../../shell-lab/src/core/pin.js';
import { createStore, DEFAULTS, SCHEMA_VERSION } from '../../shell-lab/src/core/store.js';

const mem = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) }; };

test('prefs: defaults, coercion, unknown keys dropped', () => {
  assert.equal(prefDefaults()['taskbar.position'], 'bottom');
  assert.equal(coerce('taskbar.position', 'left'), 'bottom');
  assert.equal(coerce('wall.dim', 500), 70);
  assert.equal(coerce('wall.folder', '../etc'), '/Pictures');
  assert.equal(coerce('startup.apps', 'notes, files, EVIL<script>'), 'notes,files');
  const s = sanitizePrefs({ 'ui.sounds': 'yes', hacker: 1, 'clock.format': '12' });
  assert.equal(s['ui.sounds'], false); assert.equal(s['clock.format'], '12'); assert.ok(!('hacker' in s));
  assert.equal(Object.keys(s).length, Object.keys(PREFS).length);
});
test('lists: shape, caps and screen-time window', () => {
  const days = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`2026-11-${String(i + 1).padStart(2, '0')}`, { files: 60, BAD: 3 }]));
  const l = sanitizeLists({ habits: [{ name: 'Read', days: '2026-11-01,nope' }, 'junk'], screenTime: days, alarms: [{ t: '07:00', on: true, x: {} }] });
  assert.equal(l.habits.length, 1); assert.equal(l.habits[0].days, '2026-11-01');
  assert.equal(Object.keys(l.screenTime).length, 14); assert.deepEqual(l.screenTime['2026-11-20'], { files: 60 });
  assert.deepEqual(l.alarms[0], { t: '07:00', on: true });
});
test('store v5: migrates v4 and keeps prefs typed', () => {
  const st = mem(); st.setItem('k', JSON.stringify({ version: 4, prefs: { 'taskbar.position': 'top' }, pin: { salt: 'x', hash: 'y', iter: 1 } }));
  const s = createStore({ key: 'k', storage: st });
  assert.equal(SCHEMA_VERSION, 5); assert.equal(s.get('version'), 5);
  assert.equal(s.get('prefs')['taskbar.position'], 'top'); assert.equal(s.get('pin'), null);
  assert.ok(DEFAULTS.prefs && DEFAULTS.lists);
});
test('answers: colours', () => {
  assert.equal(A.colour('#1e90ff').copy, '#1e90ff');
  assert.match(A.colour('#fff').title, /rgb\(255, 255, 255\)/);
  assert.equal(A.colour('rgb(255, 0, 0)').copy, '#ff0000');
  assert.match(A.colour('rgb(255,0,0)').title, /hsl\(0, 100%, 50%\)/);
  assert.equal(A.colour('123'), null); assert.equal(A.colour('rgb(300,0,0)'), null);
});
test('answers: time zones and dates', () => {
  const now = new Date(Date.UTC(2026, 10, 28, 12, 0));
  assert.match(A.timeIn('time in tokyo', now).title, /Tokyo: .*21:00/);
  assert.equal(A.timeIn('time in atlantis', now), null);
  const local = new Date(2026, 10, 28, 10);
  assert.match(A.dateMath('days until 25 dec', local).title, /^27 days until Friday,? 25 December 2026/);
  assert.equal(A.dateMath('today + 3 days', local).copy, '2026-12-01');
  assert.equal(A.dateMath('in 2 weeks', local).copy, '2026-12-12');
  assert.match(A.dateMath('days until 1 jan', local).title, /2027/);
});
test('answers: password, random, percent, text, capture', () => {
  const p = A.password('password 24').copy; assert.equal(p.length, 24);
  assert.ok(/[a-z]/.test(p) && /[A-Z]/.test(p) && /\d/.test(p) && /[^a-zA-Z0-9]/.test(p));
  assert.notEqual(A.password('password').copy, A.password('password').copy);
  for (let i = 0; i < 50; i++) { const v = +A.random('random 3 to 5').copy; assert.ok(v >= 3 && v <= 5); }
  assert.match(A.random('roll dice').copy, /^[1-6]$/); assert.ok(['Heads', 'Tails'].includes(A.random('flip a coin').copy));
  assert.equal(A.percent('18% of 2500').copy, '450');
  assert.equal(A.percent('250 is what % of 1000').copy, '25');
  assert.equal(A.percent('1000 + 18%').copy, '1180'); assert.equal(A.percent('1000 - 10%').copy, '900');
  assert.equal(A.textTool('base64 héllo').copy, 'aMOpbGxv'); assert.equal(A.textTool('decode base64 aMOpbGxv').copy, 'héllo');
  assert.match(A.textTool('count the quick brown fox').title, /^4 words/);
  assert.equal(A.textTool('slug Hello, Wörld!').copy, 'hello-world');
  assert.deepEqual(A.capture('note buy milk'), { kind: 'note', text: 'buy milk' });
  assert.equal(A.capture('todo: call mom').kind, 'task'); assert.equal(A.capture('notes'), null);
});
test('care: breakdown, largest, duplicates, old items, health', () => {
  const files = [{ path: '/a.png', type: 'image', size: 300 }, { path: '/b.md', type: 'text', size: 10 }, { path: '/d', kind: 'dir' }, { path: '/Pictures/Screenshots/s.png', type: 'image', size: 50, modified: 0 }];
  assert.deepEqual(breakdown(files).map(c => c.name), ['Pictures', 'Documents']);
  assert.equal(largest(files, 1)[0].path, '/a.png');
  const d = duplicates([{ path: '/x', size: 5, hash: 'h', modified: 2 }, { path: '/y', size: 5, hash: 'h', modified: 1 }, { path: '/z', size: 5, hash: 'q' }]);
  assert.equal(d.length, 1); assert.equal(d[0].keep.path, '/y'); assert.equal(d[0].bytes, 5);
  assert.equal(oldTrash([{ deleted: 0 }, { deleted: Date.now() }], 30).length, 1);
  assert.equal(oldScreenshots(files, 30).length, 1);
  assert.equal(health({ used: 1, quota: 100, trashBytes: 0, dupBytes: 0, performanceMode: false }).score, 100);
  const h = health({ used: 95, quota: 100, trashBytes: 9e6, dupBytes: 3e6, fps: 20, longTasks: 9, battery: { level: .1, charging: false }, performanceMode: false });
  assert.ok(h.score < 40 && h.notes.length >= 5);
  assert.equal(size(1536), '1.5 KB');
});
test('pin: PBKDF2 round trip, wrong PIN fails, never stores the PIN', async () => {
  assert.ok(validPin('1234') && !validPin('12a4') && !validPin('123'));
  const rec = await makePin('2468', 1000);
  assert.ok(!JSON.stringify(rec).includes('2468'));
  assert.equal(await checkPin('2468', rec), true); assert.equal(await checkPin('2469', rec), false);
  assert.equal((await sha256(new TextEncoder().encode('abc').buffer)).slice(0, 8), 'ba7816bf');
});

import { tile } from '../../shell-lab/src/core/layout.js';
import { EMOJI, searchEmoji } from '../../shell-lab/src/core/emoji.js';
test('layout: tiles never overlap and stay inside the area', () => {
  const a = { x: 0, y: 0, w: 1440, h: 800 };
  for (const kind of ['grid', 'main']) for (let n = 1; n <= 9; n++) {
    const r = tile(n, a, kind); assert.equal(r.length, n);
    for (const x of r) assert.ok(x.x >= 0 && x.y >= 0 && x.x + x.w <= a.w + 1 && x.y + x.h <= a.h + 1 && x.w > 50 && x.h > 50, `${kind} ${n}`);
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const p = r[i], q = r[j]; assert.ok(p.x + p.w <= q.x || q.x + q.w <= p.x || p.y + p.h <= q.y || q.y + q.h <= p.y, `overlap ${kind} ${n}`); }
  }
  assert.equal(tile(3, a, 'main')[0].w > tile(3, a, 'main')[1].w, true);
});
test('emoji: searchable set', () => {
  assert.ok(EMOJI.length > 120); assert.equal(searchEmoji('fire')[0].e, '🔥'); assert.ok(searchEmoji('heart').length >= 3);
});

import { panels } from '../../shell-lab/src/shell/signature.js';
test('panel mode: manga page layouts never overlap and fill the page', () => {
  const a = { x: 0, y: 0, w: 1400, h: 800 };
  for (let n = 1; n <= 10; n++) {
    const r = panels(n, a); assert.equal(r.length, n);
    for (const x of r) assert.ok(x.x >= 0 && x.y >= 0 && x.x + x.w <= a.w && x.y + x.h <= a.h && x.w > 100 && x.h > 100, `n=${n}`);
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const p = r[i], q = r[j]; assert.ok(p.x + p.w <= q.x || q.x + q.w <= p.x || p.y + p.h <= q.y || q.y + q.h <= p.y, `overlap n=${n}`); }
  }
  const three = panels(3, a); assert.ok(three[0].w * three[0].h > three[1].w * three[1].h, 'first panel is the hero');
});
