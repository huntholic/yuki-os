// Yuki Care — the optimiser. Measures real things (storage, duplicates, frame rate, battery), explains them,
// and fixes them only after you see the plan. Cleanups move files to Trash (undoable); emptying Trash asks first.
import { $, $$, esc } from '../core/dom.js';
import { ic } from '../core/icons.js';
import { announce } from '../core/a11y.js';
import { breakdown, largest, duplicates, oldTrash, oldScreenshots, health, size } from '../core/care.js';
import { sha256 } from '../core/pin.js';
import { dirname } from '../core/vfs.js';

async function measureFps(ms = 1000) {
  return new Promise(res => { let n = 0; const t0 = performance.now(); const f = t => { n++; if (t - t0 < ms) requestAnimationFrame(f); else res(Math.round(n * 1000 / (t - t0))); }; requestAnimationFrame(f); });
}

// ---- benchmarks: real work, timed on this device ----
async function benchGraphics(ms = 1200) {
  const c = new OffscreenCanvas(800, 600), g = c.getContext('2d'); let n = 0; const t0 = performance.now();
  while (performance.now() - t0 < ms) {
    for (let i = 0; i < 200; i++) { g.beginPath(); g.lineWidth = 1 + (i % 9); g.strokeStyle = i % 2 ? '#000' : '#fff'; g.arc(400 + Math.sin(n + i) * 300, 300 + Math.cos(n * 1.3 + i) * 200, 20 + (i % 60), 0, 5.6); g.stroke(); }
    n++; await new Promise(r => setTimeout(r, 0));
  }
  return Math.round(n * 200 / (ms / 1000));   // strokes per second
}
async function benchCpu(mb = 32) {
  const buf = crypto.getRandomValues(new Uint8Array(65536)), big = new Uint8Array(mb * 1048576);
  for (let o = 0; o < big.length; o += buf.length) big.set(buf, o);
  const t0 = performance.now(); await crypto.subtle.digest('SHA-256', big); return Math.round(mb / ((performance.now() - t0) / 1000));
}
async function benchDisk(mb = 16) {
  const root = await navigator.storage.getDirectory(), name = '.yuki-bench.tmp';
  const data = new Blob([crypto.getRandomValues(new Uint8Array(65536))]); const parts = Array.from({ length: mb * 16 }, () => data);
  const fh = await root.getFileHandle(name, { create: true });
  let t0 = performance.now(); const w = await fh.createWritable(); await w.write(new Blob(parts)); await w.close(); const write = mb / ((performance.now() - t0) / 1000);
  t0 = performance.now(); await (await fh.getFile()).arrayBuffer(); const read = mb / ((performance.now() - t0) / 1000);
  await root.removeEntry(name);
  return { write: Math.round(write), read: Math.round(read) };
}
const startup = () => { const n = performance.getEntriesByType('navigation')[0]; return n ? Math.round(n.domContentLoadedEventEnd) : null; };

export function careApp(ctx) {
  return {
    name: 'Yuki Care', icon: 'gauge', w: 900, h: 640,
    mount(body) {
      let S = null, busy = false;
      body.innerHTML = `<div class="care" id="care"><div class="empty"><b>Checking your system…</b><span>Storage, duplicates, speed and battery. Nothing is changed.</span></div></div>`;
      const root = $('#care', body);

      async function scan() {
        busy = true;
        const files = (await ctx.vfs.walk('/')).filter(f => f.kind !== 'dir');
        const trash = await ctx.vfs.trashList();
        const est = await navigator.storage?.estimate?.().catch(() => null) ?? null;
        const persisted = await navigator.storage?.persisted?.().catch(() => false) ?? false;
        // hash only files that share a size with another file — fast, and enough to be sure
        const bySize = new Map(); files.forEach(f => f.size && bySize.set(f.size, [...(bySize.get(f.size) ?? []), f]));
        const cands = [...bySize.values()].filter(g => g.length > 1).flat();
        const hashed = await Promise.all(cands.map(async f => ({ ...f, hash: await sha256(await ctx.vfs.readBlob(f.path)).catch(() => null) })));
        const dups = duplicates(hashed);
        const fps = await measureFps(700);
        let battery = null; try { const b = await navigator.getBattery?.(); if (b) battery = { level: b.level, charging: b.charging }; } catch { /* not offered */ }
        const heap = performance.memory ? performance.memory.usedJSHeapSize : null;
        const days = ctx.pref('care.trashDays');
        S = {
          files, trash, est, persisted, dups, fps, battery, heap, longTasks: ctx.longTasks?.() ?? 0,
          used: files.reduce((a, f) => a + f.size, 0), trashBytes: trash.reduce((a, f) => a + (f.size || 0), 0),
          oldTrash: oldTrash(trash, days), oldShots: oldScreenshots(files, 30),
        };
        S.h = health({ used: est?.usage ?? S.used, quota: est?.quota ?? 0, trashBytes: S.trashBytes, dupBytes: dups.reduce((a, d) => a + d.bytes, 0), fps, longTasks: S.longTasks, battery, performanceMode: ctx.pref('ui.performance') });
        busy = false; draw();
      }

      function draw() {
        const s = S, perf = ctx.pref('ui.performance'), cats = breakdown(s.files), max = Math.max(1, ...cats.map(c => c.bytes));
        const dupBytes = s.dups.reduce((a, d) => a + d.bytes, 0), big = largest(s.files, 6);
        root.innerHTML = `
          <div class="carehead">
            <div class="score" style="--p:${s.h.score}" role="img" aria-label="Health ${s.h.score} out of 100"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="44" class="trk"/><circle cx="50" cy="50" r="44" class="arc" pathLength="100" style="stroke-dashoffset:${100 - s.h.score}"/></svg><b>${s.h.score}</b><small>health</small></div>
            <div style="flex:1"><h2>${s.h.score >= 90 ? 'Your system is in great shape.' : s.h.score >= 70 ? 'A little tidying would help.' : 'Some things need attention.'}</h2>
              <ul class="notes">${s.h.notes.map(([t, k]) => `<li class="${k}">${ic(k === 'ok' ? 'check' : k === 'warn' ? 'alert' : 'info')}${esc(t)}</li>`).join('')}</ul>
              <div class="row" style="gap:8px;margin-top:10px"><button class="btn pri" id="cOpt">${ic('spark')}Optimise…</button><button class="btn" id="cRe">${ic('refresh')}Scan again</button></div></div>
          </div>
          <div class="cgrid">
            <section class="card"><h3>${ic('folder')}Storage</h3>
              <p class="big mono">${size(s.used)}<small class="faint"> in ${s.files.length} files</small></p>
              ${cats.map(c => `<div class="bar"><span>${c.name}</span><i style="--w:${(c.bytes / max * 100).toFixed(1)}%"></i><b class="mono">${size(c.bytes)}</b></div>`).join('') || '<p class="faint">No files yet.</p>'}
              <p class="faint small">${s.est ? `This browser lets YUKI use up to ${size(s.est.quota)}.` : ''} ${s.persisted ? 'Storage is protected from automatic clean-up.' : ''}</p>
              ${s.persisted ? '' : `<button class="btn sm" id="cPersist">${ic('shield')}Protect my files from browser clean-up</button>`}
            </section>
            <section class="card"><h3>${ic('gauge')}Speed</h3>
              <p class="big mono">${s.fps}<small class="faint"> fps</small></p>
              <p class="faint small">${s.longTasks} busy moment${s.longTasks === 1 ? '' : 's'} since start${s.heap ? ` · ${size(s.heap)} memory in use` : ''}</p>
              <div class="setrow"><div><b>Performance mode</b><small>Turns off blur and animations. Smoother on older computers and saves battery.</small></div><button class="tog" role="switch" id="cPerf" aria-checked="${perf}" aria-label="Performance mode"></button></div>
            </section>
            <section class="card wide"><h3>${ic('spark')}Speed lab <small class="faint">live</small></h3>
              <div class="lab"><canvas id="cLive" height="90" aria-label="Frame rate over the last 15 seconds"></canvas>
                <div class="labstats"><div><b class="mono" id="lFps">–</b><small>fps now</small></div><div><b class="mono" id="lWorst">–</b><small>worst frame</small></div><div><b class="mono">${startup() ?? '–'}${startup() ? '<small> ms</small>' : ''}</b><small>start-up</small></div></div></div>
              <div class="row" style="gap:8px;flex-wrap:wrap;margin-top:10px"><button class="btn sm pri" id="cBoost">${ic('spark')}${ctx.boost && document.body.classList.contains('boost') ? 'Turn off Boost' : 'Boost'}</button><button class="btn sm" id="cHud">${ic('gauge')}FPS overlay</button><button class="btn sm" id="cBench">${ic('target')}Run benchmarks</button><span class="faint small" id="cBenchOut" role="status"></span></div>
              <p class="faint small">Boost turns on Performance mode, pauses the wallpaper slideshow and holds notifications — one click puts everything back. The overlay (Ctrl Shift F) shows frame rate everywhere.</p>
            </section>
            <section class="card"><h3>${ic('battery')}Battery</h3>
              ${s.battery ? `<p class="big mono">${Math.round(s.battery.level * 100)}%<small class="faint"> ${s.battery.charging ? 'charging' : 'on battery'}</small></p><div class="setrow"><div><b>Low battery alert</b><small>A quiet notice at 15%, with a one-tap Performance mode.</small></div><button class="tog" role="switch" id="cLow" aria-checked="${ctx.pref('power.lowAlert')}" aria-label="Low battery alert"></button></div>` : '<p class="faint">This browser doesn’t share battery status. In YUKI OS this comes from UPower.</p>'}
            </section>
            <section class="card"><h3>${ic('trash')}Trash</h3>
              <p class="big mono">${size(s.trashBytes)}<small class="faint"> in ${s.trash.length} item${s.trash.length === 1 ? '' : 's'}</small></p>
              <div class="setrow"><div><b>Empty old items automatically</b><small>When YUKI starts, permanently delete Trash items older than <input class="field sm mono" id="cDays" type="number" min="1" max="365" value="${ctx.pref('care.trashDays')}" aria-label="Days" style="width:58px;display:inline-block"> days.</small></div><button class="tog" role="switch" id="cAuto" aria-checked="${ctx.pref('care.autoTrash')}" aria-label="Empty old Trash items automatically"></button></div>
              <button class="btn sm" id="cEmpty" ${s.trash.length ? '' : 'disabled'}>Empty Trash…</button>
            </section>
            <section class="card wide"><h3>${ic('copy')}Duplicates <small class="faint">${s.dups.length ? `${size(dupBytes)} could be freed` : ''}</small></h3>
              ${s.dups.length ? `<div class="list">${s.dups.slice(0, 6).map(d => `<div class="item"><span style="flex:1;min-width:0"><b>${esc(d.keep.name)}</b><small class="faint" style="display:block">kept: ${esc(d.keep.path)} · copies: ${d.extra.map(e => esc(e.path)).join(', ')}</small></span><b class="mono">${size(d.bytes)}</b></div>`).join('')}</div>` : '<p class="faint">No duplicate files. Checked by content (SHA-256), not just by name.</p>'}
            </section>
            <section class="card wide"><h3>${ic('file')}Largest files</h3>
              ${big.length ? `<div class="list">${big.map(f => `<div class="item"><span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(f.path)}</span><b class="mono">${size(f.size)}</b><button class="ibtn" data-show="${esc(f.path)}" aria-label="Show ${esc(f.name)} in Files">${ic('folder')}</button><button class="ibtn" data-tr="${esc(f.path)}" aria-label="Move ${esc(f.name)} to Trash">${ic('trash')}</button></div>`).join('')}</div>` : '<p class="faint">No files yet.</p>'}
            </section>
          </div>`;
        $('#cRe', root).onclick = () => { root.innerHTML = '<div class="empty"><b>Scanning…</b></div>'; scan(); };
        $('#cPerf', root).onclick = () => { ctx.setPref('ui.performance', !perf); announce(!perf ? 'Performance mode on' : 'Performance mode off'); draw(); };
        $('#cLow', root)?.addEventListener('click', () => { ctx.setPref('power.lowAlert', !ctx.pref('power.lowAlert')); draw(); });
        $('#cAuto', root).onclick = async () => {
          const on = !ctx.pref('care.autoTrash');
          if (on && !(await ctx.confirm('Empty old Trash items automatically?', `Every time YUKI starts, items in Trash older than ${ctx.pref('care.trashDays')} days will be deleted permanently.`, 'Turn on'))) return;
          ctx.setPref('care.autoTrash', on); draw();
        };
        $('#cDays', root).onchange = e => ctx.setPref('care.trashDays', +e.target.value);
        $('#cEmpty', root).onclick = async () => { if (await ctx.confirm('Empty Trash?', `${s.trash.length} item(s), ${size(s.trashBytes)}, will be deleted permanently. This can’t be undone.`, 'Empty Trash')) { await ctx.vfs.emptyTrash(); ctx.toast('Trash emptied', { icon: 'trash' }); scan(); } };
        $('#cPersist', root)?.addEventListener('click', async () => { const ok = await navigator.storage.persist?.(); ctx.toast(ok ? 'Your files are now protected from browser clean-up.' : 'The browser declined — it decides based on how often you use this site.', { icon: 'shield' }); scan(); });
        $$('[data-show]', root).forEach(b => (b.onclick = () => ctx.openApp('files', dirname(b.dataset.show))));
        $$('[data-tr]', root).forEach(b => (b.onclick = async () => { await ctx.vfs.trash(b.dataset.tr); ctx.toast('Moved to Trash', { icon: 'trash' }); scan(); }));
        $('#cOpt', root).onclick = optimise;
        $('#cBoost', root).onclick = () => { ctx.boost(); setTimeout(draw, 50); };
        $('#cHud', root).onclick = () => ctx.perfHud();
        $('#cBench', root).onclick = async e => {
          const out = $('#cBenchOut', root), btn = e.currentTarget; btn.disabled = true; out.textContent = 'Graphics…';
          const gfx = await benchGraphics(); out.textContent = 'Processor…';
          const cpu = await benchCpu().catch(() => null); out.textContent = 'Storage…';
          const disk = await benchDisk().catch(() => null);
          const res = `Graphics ${gfx.toLocaleString()} strokes/s · Processor ${cpu ?? '–'} MB/s hashing · Storage ${disk ? `${disk.write} MB/s write, ${disk.read} MB/s read` : 'not available'}`;
          out.textContent = res; announce('Benchmarks done. ' + res);
          btn.disabled = false;
        };
        live();
      }

      // live frame-rate graph while Care is open
      let liveRaf = 0;
      function live() {
        cancelAnimationFrame(liveRaf);
        const cv = $('#cLive', root); if (!cv) return;
        cv.width = cv.clientWidth * devicePixelRatio; cv.height = 90 * devicePixelRatio;
        const g = cv.getContext('2d'), pts = [], times = [];
        const loop = t => {
          if (!cv.isConnected) return;
          times.push(t); while (times.length && t - times[0] > 1000) times.shift();
          const dt = times.length > 1 ? t - times[times.length - 2] : 16.7;
          pts.push({ t, fps: times.length, dt }); while (pts.length && t - pts[0].t > 15000) pts.shift();
          if (pts.length % 4 === 0) {
            const W = cv.width, H = cv.height, col = getComputedStyle(root).color;
            g.clearRect(0, 0, W, H); g.globalAlpha = .25; g.strokeStyle = col; g.setLineDash([4, 6]);
            const y60 = H - (60 / 75) * H; g.beginPath(); g.moveTo(0, y60); g.lineTo(W, y60); g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
            g.lineWidth = 2 * devicePixelRatio; g.beginPath();
            pts.forEach((p, i) => { const x = (p.t - (t - 15000)) / 15000 * W, y = H - Math.min(75, p.fps) / 75 * H; i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke();
            $('#lFps', root).textContent = times.length; $('#lWorst', root).textContent = Math.round(Math.max(...pts.slice(-60).map(p => p.dt))) + ' ms';
          }
          liveRaf = requestAnimationFrame(loop);
        };
        liveRaf = requestAnimationFrame(loop);
      }
      async function optimise() {
        const s = S, clip = ctx.store.get('clipboard').length, notes = ctx.store.get('notifications.history').length, rec = ctx.store.get('recent').length;
        const plan = [
          ['dups', s.dups.length > 0, `Move ${s.dups.reduce((a, d) => a + d.extra.length, 0)} duplicate copies to Trash (${size(s.dups.reduce((a, d) => a + d.bytes, 0))})`],
          ['shots', s.oldShots.length > 0, `Move ${s.oldShots.length} screenshots older than 30 days to Trash`],
          ['trash', s.oldTrash.length > 0, `Permanently delete ${s.oldTrash.length} Trash items older than ${ctx.pref('care.trashDays')} days`],
          ['clip', clip > 0, `Clear clipboard history (${clip})`],
          ['notes', notes > 0, `Clear notification history (${notes})`],
          ['recent', rec > 0, `Forget recent Command items (${rec})`],
          ['perf', !ctx.pref('ui.performance') && s.fps < 45, 'Turn on Performance mode (animations are slow)'],
        ].filter(p => p[1]);
        if (!plan.length) { ctx.toast('Nothing to optimise — all clean.', { icon: 'check' }); return; }
        const dlg = document.createElement('div'); dlg.className = 'careplan';
        dlg.innerHTML = `<p class="faint" style="margin:0 0 8px">Choose what to do. Things moved to Trash can be restored.</p>${plan.map(([k, , t]) => `<label class="chk"><input type="checkbox" data-k="${k}" ${k === 'trash' ? '' : 'checked'}><span>${esc(t)}</span></label>`).join('')}`;
        if (!(await ctx.confirm('Optimise YUKI', dlg, 'Do it'))) return;
        const on = new Set($$('input:checked', dlg).map(i => i.dataset.k));
        let moved = 0;
        if (on.has('dups')) for (const d of s.dups) for (const e of d.extra) { await ctx.vfs.trash(e.path).catch(() => {}); moved++; }
        if (on.has('shots')) for (const f of s.oldShots) { await ctx.vfs.trash(f.path).catch(() => {}); moved++; }
        if (on.has('trash')) for (const t of s.oldTrash) await ctx.vfs.deleteForever(t.name).catch(() => {});
        if (on.has('clip')) ctx.store.set('clipboard', []);
        if (on.has('notes')) ctx.store.set('notifications.history', []);
        if (on.has('recent')) ctx.store.set('recent', []);
        if (on.has('perf')) ctx.setPref('ui.performance', true);
        ctx.toast(`Done${moved ? ` — ${moved} file${moved === 1 ? '' : 's'} moved to Trash` : ''}.`, { icon: 'spark' }); announce('Optimised');
        scan();
      }
      scan();
      const off = ctx.vfs.onChange(() => { if (!busy && S) { /* rescans are manual to keep the page calm */ } });
      return { unmount: () => { off(); cancelAnimationFrame(liveRaf); } };
    },
  };
}
