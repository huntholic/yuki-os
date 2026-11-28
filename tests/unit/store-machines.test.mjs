import test from 'node:test';
import assert from 'node:assert/strict';
import { APPS, CATS, FEATURED, search, byId, installCmd } from '../../shell-lab/src/core/catalog.js';
import { OSES, check, createCommand, slug } from '../../shell-lab/src/core/machines.js';

test('store: every app has a real source and a known category', () => {
  const cats = new Set(CATS.map(c => c[0]));
  for (const a of APPS) {
    assert.ok(a.fp || a.web, a.name);
    assert.ok(cats.has(a.cat), a.name);
    if (a.fp) assert.match(a.fp, /^[A-Za-z0-9_-]+(\.[A-Za-z0-9_-]+){2,}$/, a.name);
    if (a.web) assert.equal(new URL(a.web).protocol, 'https:', a.name);
  }
  assert.ok(new Set(APPS.map(a => a.id)).size >= 200);
  for (const id of FEATURED) assert.ok(byId(id), id);
});
test('store: search ranks name matches first and never shows an app twice', () => {
  assert.equal(search('disc')[0].name, 'Discord');
  const l = search('lutris'); assert.equal(l.length, 1);
  assert.ok(search('', 'Windows').every(a => a.cat === 'Windows'));
  assert.equal(installCmd(['a.b.C', 'd.e.F']), 'flatpak install -y flathub a.b.C d.e.F');
});
test('machines: checks requirements in plain words', () => {
  const ok = { name: 'Win', os: 'win11', ram: 8, cpu: 4, disk: 80, iso: '~/w.iso' };
  assert.deepEqual(check(ok, 16), []);
  assert.match(check({ ...ok, ram: 2 }, 16)[0], /at least 4 GB/);
  assert.match(check({ ...ok, ram: 15 }, 16)[0], /Leave at least 2 GB/);
  assert.match(check({ ...ok, iso: '' }, 16)[0], /installer/);
  assert.match(check({ ...ok, os: 'macos' })[0], /Apple hardware/);
});
test('machines: command is quoted safely and adds UEFI + TPM for Windows 11', () => {
  const c = createCommand({ name: "Bob's PC", os: 'win11', ram: 8, cpu: 4, disk: 80, iso: "/x/it's.iso" });
  assert.equal(c, `yuki-vm create 'bob-s-pc' --os win11 --ram 8 --cpus 4 --disk 80 --iso '/x/it'\\''s.iso' --uefi --tpm`);
  assert.ok(!createCommand({ name: 'f', os: 'freebsd', ram: 2, cpu: 2, disk: 20, iso: 'a' }).includes('--uefi'));
  assert.equal(slug('  !!  '), 'machine');
  assert.ok(OSES.some(o => o.id === 'yuki') && OSES.some(o => o.fam === 'Windows'));
});
