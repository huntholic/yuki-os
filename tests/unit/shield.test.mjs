import test from 'node:test';
import assert from 'node:assert/strict';
import { inspect, score, EICAR } from '../../shell-lab/src/core/shield.js';
import { cleanDeck, newDeck, LAYOUTS } from '../../shell-lab/src/apps/slides.js';
const enc = s => new TextEncoder().encode(s), MZ = new Uint8Array([0x4d, 0x5a, 0x90, 0]);

test('shield: catches the tricks', () => {
  assert.equal(inspect('/Downloads/eicar.com.txt', enc(EICAR))[0].kind, 'Test virus (EICAR)');
  assert.equal(inspect('/Downloads/invoice.pdf.exe', MZ)[0].level, 'danger');
  assert.equal(inspect('/Downloads/photo‮gpj.exe', MZ)[0].kind, 'Name reversed on purpose');
  assert.match(inspect('/Documents/report.pdf', MZ)[0].kind, /Pretends to be a PDF/);
  assert.equal(inspect('/Documents/budget.xlsm', enc('PK'))[0].level, 'warn');
  assert.equal(inspect('/Downloads/setup.exe', MZ, { downloads: true })[0].kind, 'Downloaded program');
});
test('shield: leaves normal files alone', () => {
  for (const p of ['/Documents/notes.md', '/Pictures/cat.jpg', '/Documents/report.pdf', '/Documents/v1.2.final.docx', '/Code/app.js']) assert.deepEqual(inspect(p, enc('%PDF-1.7 hello')), [], p);
  assert.deepEqual(inspect('/Code/setup.exe', MZ, { downloads: false }), []);
});
test('shield: score adds up and lists the biggest fix first', () => {
  const all = { pin: true, autolock: 5, live: true, threats: 0, backupDays: 2, persisted: true, secure: true };
  assert.equal(score(all).score, 100); assert.deepEqual(score(all).fix, []);
  const s = score({ ...all, threats: 2, pin: false });
  assert.equal(s.score, 55); assert.equal(s.fix[0].id, 'threats');
});
test('slides: untrusted files are cleaned', () => {
  assert.throws(() => cleanDeck({}), /YUKI Slides/);
  const d = cleanDeck({ theme: 'evil', slides: [{ layout: 'x', title: '<b>t</b>', body: 1 }] });
  assert.equal(d.theme, 'ink'); assert.equal(d.slides[0].layout, 'content'); assert.equal(d.slides[0].body, '1');
  assert.ok(LAYOUTS[newDeck().slides[0].layout]);
});
