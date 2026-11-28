// YUKI Shield — protection you can see. Scans YUKI files for disguised programs and test viruses,
// quarantines them (always restorable), watches new files live, and gives a plain checkup.
import { $, $$, esc } from '../core/dom.js';
import { ic } from '../core/icons.js';
import { announce } from '../core/a11y.js';
import { basename, dirname } from '../core/vfs.js';
import { inspect, score } from '../core/shield.js';

const QDIR = '/.Quarantine';
async function head(vfs, p) { try { return new Uint8Array(await (await vfs.readBlob(p)).slice(0, 4096).arrayBuffer()); } catch { return new Uint8Array(); } }
const allowed = (ctx, f) => ctx.lists('shieldAllow').some(a => a.path === f.path && a.size === f.size);

export async function scanAll(ctx, onProgress = () => {}) {
  const files = (await ctx.vfs.walk('/')).filter(f => !f.path.startsWith(QDIR) && !f.path.startsWith('/.Trash')), found = [];
  let i = 0;
  for (const f of files) {
    const hits = inspect(f.path, await head(ctx.vfs, f.path), { downloads: f.path.startsWith('/Downloads/') });
    if (hits.length && !allowed(ctx, f)) found.push({ ...f, hits, level: hits.some(h => h.level === 'danger') ? 'danger' : 'warn' });
    if (++i % 20 === 0) onProgress(i, files.length);
  }
  return { files: files.length, found: found.sort((a, b) => (a.level === 'danger' ? -1 : 1) - (b.level === 'danger' ? -1 : 1)) };
}

/** Live protection: check every file written or moved into YUKI. */
export function startLive(ctx) {
  let busy = new Set();
  return ctx.vfs.onChange(async (what, p) => {
    if (!ctx.pref('shield.live') || !['write', 'move', 'rename', 'copy', 'restore'].includes(what) || !p || p.startsWith(QDIR) || p.startsWith('/.') || busy.has(p)) return;
    busy.add(p); setTimeout(() => busy.delete(p), 2000);
    let st; try { st = await ctx.vfs.stat(p); } catch { return; } if (!st || st.kind === 'dir') return;
    const hits = inspect(p, await head(ctx.vfs, p), { downloads: p.startsWith('/Downloads/') });
    if (hits.some(h => h.level === 'danger') && !allowed(ctx, { path: p, size: st.size })) {
      ctx.notifications.post({ app: 'shield', priority: 'urgent', title: `Shield stopped “${basename(p)}”`, body: `${hits[0].kind}. Open Shield to quarantine or allow it.` });
      ctx.sound?.('alarm');
    }
  });
}

export async function quarantine(ctx, f, why) {
  if (!(await ctx.vfs.stat(QDIR).catch(() => null))) await ctx.vfs.mkdir(QDIR);
  const to = await ctx.vfs.move(f.path, QDIR);
  ctx.setList('quarantine', [...ctx.lists('quarantine'), { q: to, from: f.path, why, at: Date.now() }]);
  return to;
}

export function shieldApp(ctx) {
  return {
    name: 'Shield', icon: 'shield', w: 980, h: 680,
    mount(body) {
      let tab = 'home', last = null, scanning = false;
      body.innerHTML = `<div class="split yshield"><nav class="side" aria-label="Shield"><div class="list">
          <button class="item" data-t="home">${ic('shield')}Protection</button><button class="item" data-t="scan">${ic('search')}Scan</button>
          <button class="item" data-t="quar">${ic('archive')}Quarantine <span class="badge" id="qb"></span></button><button class="item" data-t="check">${ic('check')}Checkup</button></div></nav>
        <div class="main" id="shM" style="overflow:auto;padding:var(--pad)"></div></div>`;
      const M = $('#shM', body);
      async function facts() {
        let persisted = false; try { persisted = await navigator.storage?.persisted?.(); } catch {}
        const lb = ctx.pref('backup.last');
        return { pin: !!ctx.store.get('pin'), autolock: ctx.pref('security.autolock'), live: ctx.pref('shield.live'), threats: last ? last.found.filter(f => f.level === 'danger').length : 0,
          backupDays: lb ? (Date.now() - lb) / 864e5 : null, persisted, secure: isSecureContext };
      }
      async function draw() {
        $$('[data-t]', body).forEach(b => b.setAttribute('aria-current', String(b.dataset.t === tab)));
        $('#qb', body).textContent = ctx.lists('quarantine').length || '';
        if (tab === 'home') return home(); if (tab === 'scan') return scanView(); if (tab === 'quar') return quar(); return checkup();
      }
      async function home() {
        const f = await facts(), s = score(f), ok = s.score >= 85;
        M.innerHTML = `<section class="shhero ${ok ? 'ok' : 'todo'}"><div class="ring" style="--p:${s.score}" role="img" aria-label="Protection ${s.score} out of 100"><b>${s.score}</b><span>/100</span></div>
            <div><h1>${ok ? 'You’re protected' : s.fix.length === 1 ? 'One thing to fix' : `${s.fix.length} things to fix`}</h1><p class="faint">${last ? `Last scan: ${last.files} files, ${last.found.length ? last.found.length + ' need a look' : 'all clear'}.` : 'No scan yet in this session.'}</p>
            <div class="row" style="gap:8px;margin-top:10px"><button class="btn pri" id="shScan">${ic('search')}Scan now</button>
            <label class="switch"><input type="checkbox" id="shLive" ${f.live ? 'checked' : ''}><span>Live protection</span></label></div></div></section>
          ${s.fix.length ? `<h2 class="label" style="margin:18px 0 8px">To do</h2><div class="list">${s.fix.map(x => `<button class="item" data-fix="${x.id}" data-page="${x.page || ''}">${ic('info')}<span style="flex:1">${esc(x.text)}</span><span class="ychip">+${x.w}</span></button>`).join('')}</div>` : ''}
          <div class="shcards">
            <div class="card"><b>${ic('search')} Scans</b><span>Disguised programs, reversed names, macro documents and the EICAR test virus.</span></div>
            <div class="card"><b>${ic('eye')} Live protection</b><span>Checks every new file the moment it lands in YUKI.</span></div>
            <div class="card"><b>${ic('archive')} Quarantine</b><span>Locks a file away. You can always restore it.</span></div>
            <div class="card"><b>${ic('shield')} In YUKI OS</b><span>Also ClamAV virus scans, the firewall, SELinux and signed system updates.</span></div></div>`;
        $('#shScan', M).onclick = () => { tab = 'scan'; draw().then(run); };
        $('#shLive', M).onchange = e => { ctx.setPref('shield.live', e.target.checked); announce(e.target.checked ? 'Live protection on' : 'Live protection off'); home(); };
        $$('[data-fix]', M).forEach(b => (b.onclick = async () => {
          const id = b.dataset.fix;
          if (id === 'live') { ctx.setPref('shield.live', true); home(); }
          else if (id === 'threats') { tab = 'scan'; draw(); }
          else if (id === 'persist') { const g = await navigator.storage?.persist?.().catch(() => false); ctx.toast(g ? 'The browser will keep YUKI’s files' : 'The browser said no — install YUKI as an app, or use it more often, and try again', { icon: g ? 'check' : 'info' }); home(); }
          else if (id === 'secure') ctx.toast('Open YUKI from an https:// address', { icon: 'info' });
          else if (b.dataset.page) ctx.openApp('settings', b.dataset.page);
        }));
      }
      function scanView() {
        M.innerHTML = `<div class="row" style="justify-content:space-between;align-items:center"><h1 style="margin:0">Scan</h1><button class="btn pri" id="shGo" ${scanning ? 'disabled' : ''}>${ic('search')}${last ? 'Scan again' : 'Scan all files'}</button></div>
          <p class="faint" id="shProg" role="status">${scanning ? 'Scanning…' : last ? `${last.files} files checked.` : 'Checks every file in YUKI. Nothing leaves your device.'}</p><div id="shRes"></div>`;
        $('#shGo', M).onclick = run; results();
      }
      function results() {
        const R = $('#shRes', M); if (!R || !last) return;
        R.innerHTML = last.found.length ? `<div class="list">${last.found.map((f, i) => `<div class="item shf ${f.level}"><span class="sev">${ic(f.level === 'danger' ? 'shield' : 'info')}</span>
            <span style="flex:1;min-width:0"><b>${esc(f.hits[0].kind)}</b> — <span class="mono small">${esc(f.path)}</span><br><span class="small faint">${esc(f.hits[0].why)}</span></span>
            <button class="btn sm pri" data-qi="${i}">Quarantine</button><button class="btn sm" data-al="${i}">Allow</button></div>`).join('')}</div>`
          : `<div class="empty"><b>${ic('check')} All clear.</b><span>No threats in ${last.files} files.</span></div>`;
        $$('[data-qi]', R).forEach(b => (b.onclick = async () => { const f = last.found[+b.dataset.qi]; try { await quarantine(ctx, f, f.hits[0].kind); last.found.splice(+b.dataset.qi, 1); ctx.toast(`“${f.name || basename(f.path)}” is in quarantine`, { icon: 'shield' }); draw(); } catch (e) { ctx.toast('Couldn’t quarantine: ' + e.message, { icon: 'info' }); } }));
        $$('[data-al]', R).forEach(b => (b.onclick = async () => { const f = last.found[+b.dataset.al];
          if (!(await ctx.confirm(`Allow “${basename(f.path)}”?`, `Shield will stop warning about this exact file. ${f.hits[0].why}`, 'Allow'))) return;
          ctx.setList('shieldAllow', [...ctx.lists('shieldAllow'), { path: f.path, size: f.size }]); last.found.splice(+b.dataset.al, 1); draw(); }));
      }
      async function run() {
        if (scanning) return; scanning = true; scanView();
        try { last = await scanAll(ctx, (i, n) => { const p = $('#shProg', M); if (p) p.textContent = `Scanning… ${i} of ${n}`; }); }
        catch (e) { ctx.toast('Scan stopped: ' + e.message, { icon: 'info' }); }
        scanning = false; if (tab === 'scan') { scanView(); announce(last?.found.length ? `${last.found.length} files need a look` : 'All clear'); }
      }
      function quar() {
        const q = ctx.lists('quarantine');
        M.innerHTML = `<h1 style="margin:0 0 4px">Quarantine</h1><p class="faint">Files here can’t be opened from YUKI. Restore puts a file back where it was.</p>
          ${q.length ? `<div class="list">${q.map((x, i) => `<div class="item"><span style="flex:1;min-width:0"><b>${esc(basename(x.from))}</b> <span class="faint small">· ${esc(x.why)} · ${new Date(x.at).toLocaleDateString()}</span><br><span class="mono small faint">was in ${esc(dirname(x.from))}</span></span>
            <button class="btn sm" data-rs="${i}">Restore</button><button class="btn sm" data-dl="${i}">Delete forever</button></div>`).join('')}</div>` : '<div class="empty"><b>Nothing in quarantine.</b></div>'}`;
        $$('[data-rs]', M).forEach(b => (b.onclick = async () => { const x = q[+b.dataset.rs];
          if (!(await ctx.confirm(`Restore “${basename(x.from)}”?`, `Shield flagged it as: ${x.why}. Restore only if you trust it.`, 'Restore'))) return;
          try { const to = await ctx.vfs.move(x.q, dirname(x.from)); ctx.setList('shieldAllow', [...ctx.lists('shieldAllow'), { path: to, size: (await ctx.vfs.stat(to))?.size }]); ctx.setList('quarantine', q.filter((_, j) => j !== +b.dataset.rs)); ctx.toast('Restored', { icon: 'refresh' }); draw(); } catch (e) { ctx.toast('Couldn’t restore: ' + e.message, { icon: 'info' }); } }));
        $$('[data-dl]', M).forEach(b => (b.onclick = async () => { const x = q[+b.dataset.dl];
          if (!(await ctx.confirm(`Delete “${basename(x.from)}” forever?`, 'It can’t be brought back.', 'Delete forever'))) return;
          try { await ctx.vfs.trash(x.q); const t = (await ctx.vfs.trashList()).find(e => e.from === x.q || e.original === x.q); if (t) await ctx.vfs.deleteForever(t.name); } catch {}
          ctx.setList('quarantine', q.filter((_, j) => j !== +b.dataset.dl)); draw(); }));
      }
      async function checkup() {
        const perms = ['camera', 'microphone', 'geolocation', 'notifications'], st = {};
        for (const p of perms) { try { st[p] = (await navigator.permissions.query({ name: p })).state; } catch { st[p] = 'unknown'; } }
        const f = await facts(), web = ctx.store.get('webapps'), insecure = web.filter(w => !/^https:/i.test(w.url));
        const row = (ok, t, d, page) => `<div class="item"><span class="sev ${ok ? 'ok' : 'warn'}">${ic(ok ? 'check' : 'info')}</span><span style="flex:1"><b>${esc(t)}</b><br><span class="small faint">${esc(d)}</span></span>${page ? `<button class="btn sm" data-page="${page}">Open</button>` : ''}</div>`;
        M.innerHTML = `<h1 style="margin:0 0 12px">Checkup</h1><div class="list">
          ${row(f.pin, f.pin ? 'Lock screen PIN is on' : 'No lock screen PIN', 'A PIN keeps your desktop private when you step away.', 'security')}
          ${row(f.autolock > 0 && f.autolock <= 15, f.autolock ? `Locks after ${f.autolock} min` : 'Never locks by itself', 'Set it to 15 minutes or less.', 'security')}
          ${row(f.live, f.live ? 'Live protection is on' : 'Live protection is off', 'Checks every new file as it arrives.')}
          ${row(f.backupDays != null && f.backupDays <= 30, f.backupDays == null ? 'No backup yet' : `Last backup ${Math.floor(f.backupDays)} days ago`, 'One file with everything — keep it somewhere else.', 'backup')}
          ${row(f.persisted, f.persisted ? 'Files are kept safe by the browser' : 'The browser may clear YUKI’s files when space runs low', 'Fix it from Protection.')}
          ${row(!insecure.length, insecure.length ? `${insecure.length} web app${insecure.length > 1 ? 's' : ''} without HTTPS` : 'All web apps use HTTPS', insecure.map(w => w.name).join(', ') || 'Connections to them are encrypted.')}
          ${perms.map(p => row(st[p] !== 'granted', `${p[0].toUpperCase() + p.slice(1)}: ${st[p] === 'granted' ? 'allowed' : st[p] === 'denied' ? 'blocked' : 'asks first'}`, st[p] === 'granted' ? 'YUKI can use this without asking. Change it in the browser’s site settings if you didn’t mean to.' : 'Good — YUKI has to ask first.')).join('')}
        </div>`;
        $$('[data-page]', M).forEach(b => (b.onclick = () => ctx.openApp('settings', b.dataset.page)));
      }
      $$('[data-t]', body).forEach(b => (b.onclick = () => { tab = b.dataset.t; draw(); }));
      draw();
      return {};
    },
  };
}
