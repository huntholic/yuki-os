// 0.6 shell features: prefs → look, overview, show desktop, tile, hot corner, focus sessions, alarms, auto-lock,
// screen time, breaks, wallpaper slideshow, desktop icons, startup apps, emoji + clipboard pickers, read aloud,
// sounds, low battery, auto-clean, live performance overlay and Boost. Everything is opt-in where it watches you.
import { $, $$, esc, setClockFormat } from '../core/dom.js';
import { ic } from '../core/icons.js';
import { announce, trapFocus } from '../core/a11y.js';
import { tile } from '../core/layout.js';
import { searchEmoji } from '../core/emoji.js';
import { oldTrash } from '../core/care.js';
import { basename, typeOf } from '../core/vfs.js';

const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export function createPower(ctx) {
  const { store, wm, flow, notifications, toast } = ctx;
  const root = document.documentElement;
  const P = k => store.get('prefs')[k];

  // ---------- prefs → look ----------
  let layoutKey = '';
  function applyPrefs() {
    const map = { tbpos: 'taskbar.position', tbhide: 'taskbar.autohide', tbalign: 'taskbar.align', corners: 'window.corners', font: 'ui.font', perf: 'ui.performance',
      cursor: 'a11y.cursor', spacing: 'a11y.spacing', ring: 'a11y.focusRing', filter: 'a11y.filter', focusdim: 'desktop.focusDim', icons: 'desktop.icons', bubbles: 'notify.bubbles' };
    for (const [attr, k] of Object.entries(map)) root.dataset[attr] = String(P(k));
    root.style.setProperty('--wall-dim', String(P('wall.dim') / 100));
    root.style.setProperty('--wall-blur', P('wall.blur') + 'px');
    setClockFormat(P('clock.format'), P('clock.seconds'));
    if (boosted && !P('ui.performance')) boosted = false;
    const key = `${P('taskbar.position')}|${P('taskbar.autohide')}`; if (key !== layoutKey) { layoutKey = key; requestAnimationFrame(() => wm.relayout()); }
  }

  // ---------- sounds (tiny, generated, off by default) ----------
  let actx = null;
  function sound(kind = 'note') {
    if (!P('ui.sounds')) return;
    try {
      actx ??= new AudioContext();
      const t = actx.currentTime, o = actx.createOscillator(), g = actx.createGain();
      const f = { note: [880, 1320], alarm: [660, 990], error: [220, 180], done: [523, 784] }[kind] ?? [880, 1320];
      o.frequency.setValueAtTime(f[0], t); o.frequency.exponentialRampToValueAtTime(f[1], t + .12);
      g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.06 * (store.get('notifications.volume') / 60), t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + .35);
      o.connect(g).connect(actx.destination); o.start(t); o.stop(t + .4);
    } catch { /* audio blocked */ }
  }
  const post = notifications.post;
  notifications.post = n => { const r = post(n); if (n.priority !== 'low') sound(n.priority === 'urgent' ? 'alarm' : 'note'); return r; };

  // ---------- read aloud ----------
  function say(text) {
    if (!('speechSynthesis' in window)) { toast('Read aloud isn’t available in this browser.', { icon: 'info' }); return; }
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(String(text).slice(0, 4000));
    const v = speechSynthesis.getVoices().find(x => x.name === P('a11y.voice')); if (v) u.voice = v;
    u.rate = P('a11y.rate'); speechSynthesis.speak(u);
  }

  // ---------- overview (Alt+O, hot corner) ----------
  const ov = document.createElement('div'); ov.id = 'overview'; ov.hidden = true; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'Overview'); document.body.append(ov);
  let release = null;
  function overview(open = ov.hidden) {
    if (!open) { ov.hidden = true; release?.(); release = null; return; }
    const spaces = flow.spaces(), all = wm.list();
    ov.innerHTML = `<div class="ovtop"><input id="ovQ" class="field" placeholder="Type to find a window" aria-label="Find a window"><span class="faint">Enter opens · Esc closes</span></div>
      <div class="ovgrid" id="ovG"></div>
      <div class="ovspaces">${spaces.map((s, i) => `<button class="ovsp ${s.id === flow.current().id ? 'on' : ''}" data-sp="${s.id}">${ic(s.icon || 'layers')}<span>${esc(s.name)}</span><small>${all.filter(w => w.space === s.id).length}</small><kbd>Alt ${i + 1}</kbd></button>`).join('')}</div>`;
    const draw = q => {
      const t = q.trim().toLowerCase();
      const list = all.filter(w => (t ? ctx.apps[w.app].name.toLowerCase().includes(t) || (w.el.querySelector('.wt')?.textContent ?? '').toLowerCase().includes(t) : w.space === flow.current().id));
      $('#ovG', ov).innerHTML = list.length ? list.map(w => `<button class="ovwin" data-w="${w.id}"><span class="ovico">${ic(ctx.apps[w.app].icon)}</span><b>${esc(ctx.apps[w.app].name)}</b><small>${esc(spaces.find(s => s.id === w.space)?.name ?? '')}${w.min ? ' · minimised' : ''}</small></button>`).join('')
        : `<div class="empty"><b>${t ? 'No window matches.' : 'No windows in this space.'}</b><span>Press Ctrl K to open an app.</span></div>`;
      $$('[data-w]', ov).forEach(b => (b.onclick = () => { const w = all.find(x => x.id === b.dataset.w); overview(false); if (w.space !== flow.current().id) flow.switchTo(w.space); wm.focus(w); }));
    };
    $('#ovQ', ov).oninput = e => draw(e.target.value);
    $('#ovQ', ov).onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('[data-w]', ov)?.click(); } if (e.key === 'Escape') { e.preventDefault(); overview(false); } if (e.key === 'ArrowDown') { e.preventDefault(); $('[data-w]', ov)?.focus(); } };
    $$('[data-sp]', ov).forEach(b => (b.onclick = () => { flow.switchTo(b.dataset.sp); overview(false); }));
    ov.onclick = e => { if (e.target === ov) overview(false); };
    ov.onkeydown = e => { if (e.key === 'Escape') overview(false); };
    draw(''); ov.hidden = false; release = trapFocus(ov, document.activeElement); $('#ovQ', ov).focus();
  }
  // hot corner: rest the pointer in the top-left corner
  let hc = 0;
  addEventListener('pointermove', e => {
    if (!P('desktop.hotCorner') || e.pointerType !== 'mouse' || e.buttons) { clearTimeout(hc); hc = 0; return; }   // never while dragging
    if (e.clientX <= 2 && e.clientY <= 2) { if (!hc) hc = setTimeout(() => { if (ov.hidden && !ctx.locked()) overview(true); }, 220); } else { clearTimeout(hc); hc = 0; }
  }, { passive: true });

  // ---------- show desktop / tile ----------
  let hidden = [];
  function showDesktop() {
    const vis = wm.visible().filter(w => !w.min);
    if (vis.length) { hidden = vis; vis.forEach(w => wm.minimize(w)); announce('Desktop shown'); }
    else if (hidden.length) { hidden.forEach(w => wm.focus(w, { moveFocus: false })); announce('Windows back'); hidden = []; }
  }
  function tileAll(kind = 'grid') {
    if (wm.compact()) { toast('Tiling needs a wider screen.', { icon: 'info' }); return; }
    const vis = wm.visible().filter(w => !w.min && w.mode !== 'full');
    if (!vis.length) return;
    const f = wm.front(), order = [f, ...vis.filter(w => w !== f)].filter(Boolean);
    tile(order.length, wm.area(), kind).forEach((r, i) => wm.place(order[i], r));
    announce(`${order.length} windows tiled`);
  }

  // ---------- focus sessions (shared with the Focus app) ----------
  const F = { running: false, paused: false, phase: 'work', round: 1, left: 0, end: 0, tm: 0, prevSilent: false };
  const focus = {
    state: () => ({ ...F, left: F.running ? Math.max(0, F.end - Date.now()) : F.left }),
    start() { F.round = 1; begin('work'); },
    pause() { if (!F.running) return; F.left = F.end - Date.now(); F.running = false; F.paused = true; clearTimeout(F.tm); },
    resume() { if (!F.paused) return; F.end = Date.now() + F.left; F.running = true; F.paused = false; F.tm = setTimeout(phaseDone, F.left); },
    skip() { clearTimeout(F.tm); phaseDone(true); },
    stop() { clearTimeout(F.tm); if (F.phase === 'work' && (F.running || F.paused)) log(); Object.assign(F, { running: false, paused: false, phase: 'work', left: 0 }); if (P('focus.silent')) store.set('notifications.silent', F.prevSilent); document.body.classList.remove('focusing'); announce('Focus stopped'); },
  };
  let started = 0;
  function begin(phase) {
    F.phase = phase; const ms = (phase === 'work' ? P('focus.work') : P('focus.rest')) * 60000;
    F.end = Date.now() + ms; F.running = true; F.paused = false; clearTimeout(F.tm); F.tm = setTimeout(phaseDone, ms);
    if (phase === 'work') { started = Date.now(); if (P('focus.silent')) { F.prevSilent = store.get('notifications.silent'); store.set('notifications.silent', true); } }
    else if (P('focus.silent')) store.set('notifications.silent', F.prevSilent);
    document.body.classList.toggle('focusing', phase === 'work');
  }
  function log() { const m = Math.round((Date.now() - started) / 60000); if (m > 0) ctx.setList('focusLog', [...ctx.lists('focusLog'), { d: today(), m }].slice(-200)); }
  function phaseDone(skipped = false) {
    if (F.phase === 'work') { if (!skipped) log(); notifications.post({ app: 'system', title: 'Focus round done', body: `Take ${P('focus.rest')} minutes.`, priority: 'urgent' }); begin('rest'); }
    else { F.round++; notifications.post({ app: 'system', title: 'Break over', body: `Round ${F.round} — back to it.`, priority: 'normal' }); begin('work'); }
    sound('done');
  }

  // ---------- alarms, auto-lock, screen time, breaks, slideshow (one calm 5-second heartbeat) ----------
  let lastInput = Date.now(), activeSince = Date.now(), lastBreak = Date.now(), firedAlarms = new Set(), stBuf = {}, stFlush = Date.now(), wallNext = Date.now() + P('wall.every') * 60000;
  ['pointerdown', 'keydown', 'wheel', 'pointermove'].forEach(t => addEventListener(t, () => { if (Date.now() - lastInput > 5 * 60000) { activeSince = Date.now(); lastBreak = Date.now(); } lastInput = Date.now(); }, { passive: true, capture: true }));
  setInterval(() => {
    if (ctx.locked()) return;
    const now = new Date(), hm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    for (const a of ctx.lists('alarms')) {
      const key = a.id + today() + a.t;
      if (a.on && a.t === hm && !firedAlarms.has(key)) { firedAlarms.add(key); notifications.post({ app: 'system', title: '⏰ ' + (a.label || 'Alarm'), body: a.t, priority: 'urgent' }); sound('alarm'); setTimeout(() => sound('alarm'), 700); }
    }
    const idle = (Date.now() - lastInput) / 60000;
    if (P('security.autolock') > 0 && idle >= P('security.autolock')) { ctx.lock(); return; }
    if (P('wellbeing.screenTime') && document.visibilityState === 'visible' && idle < 2) { const f = wm.front(); if (f) stBuf[f.app] = (stBuf[f.app] ?? 0) + 5; }
    if (Date.now() - stFlush > 60000 && Object.keys(stBuf).length) {
      const all = store.get('lists').screenTime ?? {}, d = { ...(all[today()] ?? {}) };
      for (const [a, s] of Object.entries(stBuf)) d[a] = (d[a] ?? 0) + s;
      store.set('lists', { ...store.get('lists'), screenTime: { ...all, [today()]: d } }); stBuf = {}; stFlush = Date.now();
    }
    if (P('wellbeing.breaks') && idle < 2 && Date.now() - lastBreak > P('wellbeing.breakEvery') * 60000) {
      lastBreak = Date.now(); notifications.post({ app: 'system', title: 'Rest your eyes', body: 'Look at something far away for 20 seconds.', priority: 'normal' });
    }
    if (P('wall.slideshow') && Date.now() >= wallNext) { wallNext = Date.now() + P('wall.every') * 60000; nextWallpaper(); }
  }, 5000);
  async function nextWallpaper() {
    try {
      const pics = (await ctx.vfs.list(P('wall.folder'))).filter(f => f.kind !== 'dir' && f.type === 'image');
      if (!pics.length) return;
      const cur = store.get('appearance.customWall'), i = pics.findIndex(p => p.path === cur);
      await ctx.setWallpaper(pics[(i + 1) % pics.length].path, null, { quiet: true });
    } catch { /* folder gone */ }
  }

  // ---------- desktop icons (the Desktop folder) ----------
  const icons = document.createElement('div'); icons.id = 'deskicons'; icons.setAttribute('role', 'list'); icons.setAttribute('aria-label', 'Desktop files');
  $('#desk').insertBefore(icons, $('#widgets'));
  async function drawIcons() {
    if (!P('desktop.icons')) { icons.innerHTML = ''; return; }
    const files = await ctx.vfs.list('/Desktop').catch(() => []);
    icons.innerHTML = files.slice(0, 40).map(f => `<button class="dicon" role="listitem" data-p="${esc(f.path)}" aria-label="${esc(f.name)}"><span>${ic(f.kind === 'dir' ? 'folder' : { image: 'image', audio: 'music', video: 'film', text: 'fileText', code: 'code', pdf: 'file' }[f.type] ?? 'file')}</span><small>${esc(f.name)}</small></button>`).join('');
    $$('[data-p]', icons).forEach(b => { b.ondblclick = () => ctx.openFile(b.dataset.p); b.onkeydown = e => { if (e.key === 'Enter') ctx.openFile(b.dataset.p); }; });
  }
  // the Desktop folder is made once; redraw only when something inside it changes (debounced)
  ctx.vfs.exists('/Desktop').then(ok => ok || ctx.vfs.mkdir('/Desktop')).catch(() => {});
  let iconT = 0;
  ctx.vfs.onChange((w, p) => { if (p && (p.startsWith('/Desktop/') || w === 'trash' || w === 'restore' || w === 'empty')) { clearTimeout(iconT); iconT = setTimeout(drawIcons, 80); } });

  // ---------- emoji + clipboard pickers (insert into the field you were typing in) ----------
  let lastField = null;
  addEventListener('focusin', e => { if (e.target.matches?.('input:not([type=checkbox]):not([type=range]),textarea') && !e.target.closest('#picker')) lastField = e.target; });
  const pk = document.createElement('div'); pk.id = 'picker'; pk.hidden = true; pk.setAttribute('role', 'dialog'); document.body.append(pk);
  let pkRelease = null;
  function insert(text) {
    const f = lastField;
    closePicker();
    if (f && f.isConnected && !f.disabled && !f.readOnly) { f.focus(); f.setRangeText(text, f.selectionStart ?? f.value.length, f.selectionEnd ?? f.value.length, 'end'); f.dispatchEvent(new Event('input', { bubbles: true })); announce('Inserted'); }
    else ctx.copyText(text, 'Copied — paste it anywhere');
  }
  function closePicker() { pk.hidden = true; pkRelease?.(); pkRelease = null; }
  function picker(kind) {
    pk.setAttribute('aria-label', kind === 'emoji' ? 'Emoji and symbols' : 'Clipboard history');
    pk.innerHTML = `<input class="field" id="pkQ" placeholder="${kind === 'emoji' ? 'Search emoji and symbols' : 'Search clipboard'}" aria-label="Search"><div id="pkL" class="${kind === 'emoji' ? 'emogrid' : 'cliplist'}"></div><small class="faint">${kind === 'emoji' ? 'Alt + .' : 'Ctrl + Shift + V'} · Enter inserts · Esc closes</small>`;
    const draw = q => {
      if (kind === 'emoji') $('#pkL', pk).innerHTML = searchEmoji(q).slice(0, 96).map(x => `<button data-t="${esc(x.e)}" aria-label="${esc(x.k)}" title="${esc(x.k)}">${x.e}</button>`).join('') || '<p class="faint">No match.</p>';
      else { const t = q.toLowerCase(), items = store.get('clipboard').filter(c => c.text.toLowerCase().includes(t)); $('#pkL', pk).innerHTML = items.map(c => `<button data-t="${esc(c.text)}">${esc(c.text.length > 120 ? c.text.slice(0, 120) + '…' : c.text)}</button>`).join('') || '<p class="faint">Nothing copied yet. Copy text in YUKI and it appears here.</p>'; }
      $$('[data-t]', pk).forEach(b => (b.onclick = () => insert(b.dataset.t)));
    };
    $('#pkQ', pk).oninput = e => draw(e.target.value);
    $('#pkQ', pk).onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('[data-t]', pk)?.click(); } if (e.key === 'ArrowDown') { e.preventDefault(); $('[data-t]', pk)?.focus(); } };
    pk.onkeydown = e => { if (e.key === 'Escape') { e.preventDefault(); closePicker(); lastField?.focus(); } };
    draw(''); pk.hidden = false; pkRelease = trapFocus(pk, lastField); $('#pkQ', pk).focus();
  }
  addEventListener('pointerdown', e => { if (!pk.hidden && !pk.contains(e.target)) closePicker(); });

  // ---------- live performance overlay (Ctrl+Shift+F) ----------
  const hud = document.createElement('div'); hud.id = 'perfhud'; hud.hidden = true; hud.setAttribute('aria-hidden', 'true'); document.body.append(hud);
  let longTasks = 0, frames = [], hudRaf = 0;
  try { new PerformanceObserver(l => (longTasks += l.getEntries().length)).observe({ type: 'longtask', buffered: true }); } catch { /* not supported */ }
  function hudLoop(t) {
    frames.push(t); while (frames.length && t - frames[0] > 3000) frames.shift();
    const last = frames.slice(-60), fps = Math.round((last.length - 1) * 1000 / Math.max(1, last.at(-1) - last[0]));
    const dts = frames.slice(1).map((x, i) => x - frames[i]), worst = Math.max(0, ...dts.slice(-60));
    const W = 160, H = 34, pts = dts.slice(-80).map((d, i, a) => `${(i / Math.max(1, a.length - 1) * W).toFixed(1)},${(H - Math.min(H, d / 50 * H)).toFixed(1)}`).join(' ');
    hud.innerHTML = `<b class="mono">${fps}</b><span>fps</span><small class="mono">worst ${worst.toFixed(0)} ms${performance.memory ? ` · ${(performance.memory.usedJSHeapSize / 1048576).toFixed(0)} MB` : ''} · ${wm.list().length} win</small><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><line x1="0" x2="${W}" y1="${H - 16.7 / 50 * H}" y2="${H - 16.7 / 50 * H}" class="ref"/><polyline points="${pts}"/></svg>`;
    hudRaf = requestAnimationFrame(hudLoop);
  }
  function perfHud(on = hud.hidden) { hud.hidden = !on; cancelAnimationFrame(hudRaf); frames = []; if (on) hudRaf = requestAnimationFrame(hudLoop); announce(on ? 'Performance overlay on' : 'Performance overlay off'); }

  // ---------- Boost: everything off that costs frames, one click to undo ----------
  let boosted = false, before = null;
  function boost(on = !boosted) {
    if (on) {
      before = { perf: P('ui.performance'), silent: store.get('notifications.silent'), slideshow: P('wall.slideshow') };
      ctx.setPrefs({ 'ui.performance': true, 'wall.slideshow': false }); store.set('notifications.silent', true);
      document.body.classList.add('boost'); boosted = true; toast('Boost on — effects, slideshow and notifications paused', { icon: 'spark' });
    } else if (before) {
      ctx.setPrefs({ 'ui.performance': before.perf, 'wall.slideshow': before.slideshow }); store.set('notifications.silent', before.silent);
      document.body.classList.remove('boost'); boosted = false; toast('Boost off — back to how it was', { icon: 'spark' });
    }
  }

  // ---------- startup: auto-clean, startup apps, morning digest, low battery ----------
  async function afterUnlock(first) {
    if (first && P('care.autoTrash')) {
      try { const old = oldTrash(await ctx.vfs.trashList(), P('care.trashDays')); for (const t of old) await ctx.vfs.deleteForever(t.name); if (old.length) toast(`Yuki Care removed ${old.length} old Trash item${old.length === 1 ? '' : 's'}`, { icon: 'gauge' }); } catch { /* ignore */ }
    }
    if (first && P('startup.apps') && !wm.list().length) P('startup.apps').split(',').filter(a => ctx.apps[a]).forEach(a => wm.open(a));
    const unread = notifications.unread?.() ?? 0;
    if (!first && unread >= 3) toast(`While you were away: ${unread} notifications are waiting — Alt N`, { icon: 'bell', ms: 6000 });
  }
  navigator.getBattery?.().then(b => {
    let warned = false;
    const chk = () => { if (!P('power.lowAlert')) return; if (!b.charging && b.level <= .15 && !warned) { warned = true; notifications.post({ app: 'system', title: `Battery at ${Math.round(b.level * 100)}%`, body: 'Turn on Performance mode in Yuki Care to save power.', priority: 'urgent' }); } if (b.charging) warned = false; };
    b.addEventListener('levelchange', chk); b.addEventListener('chargingchange', chk); chk();
  }).catch(() => {});

  store.subscribe(p => { if (p === '*' || p === 'prefs') { applyPrefs(); drawIcons(); } });
  applyPrefs(); drawIcons();
  return {
    applyPrefs, sound, say, overview, showDesktop, tileAll, focus, picker, perfHud, boost, boosted: () => boosted,
    longTasks: () => longTasks, afterUnlock, overviewOpen: () => !ov.hidden, pickerOpen: () => !pk.hidden, closeOverlays() { if (!ov.hidden) { overview(false); return true; } if (!pk.hidden) { closePicker(); return true; } return false; },
  };
}
