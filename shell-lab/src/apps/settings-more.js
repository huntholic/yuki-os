// Settings pages for 0.6: built from a small declarative list so every control is real, named and keyboard-usable.
import { $, $$, esc } from '../core/dom.js';
import { ic } from '../core/icons.js';
import { announce } from '../core/a11y.js';
import { PREFS } from '../core/prefs.js';
import { makePin, checkPin, validPin } from '../core/pin.js';

export const MORE_PAGES = [
  ['desktop', 'Desktop & windows', 'grid', 'taskbar position autohide align clock 12 24 hour seconds desktop icons hot corner overview focus dim corners font tile sounds'],
  ['security', 'Security & lock', 'lock', 'pin password lock auto lock idle privacy'],
  ['wellbeing', 'Wellbeing', 'target', 'screen time usage break reminders eyes focus pomodoro'],
  ['apps', 'Default & startup apps', 'grid', 'default apps open with startup login launch'],
  ['windows', 'Windows apps', 'monitor', 'windows exe msi wine bottles proton steam games discord vm virtual machine compatibility'],
  ['snippets', 'Text snippets', 'edit', 'snippets text expander shortcut abbreviation autocomplete'],
  ['backup', 'Backup & restore', 'download', 'backup export restore import move computer'],
];

const R = {
  desktop: [
    ['h', 'Taskbar'],
    ['seg', 'taskbar.position', 'Position', 'Where the taskbar sits.', [['bottom', 'Bottom'], ['top', 'Top']]],
    ['seg', 'taskbar.align', 'App alignment', '', [['center', 'Centre'], ['left', 'Left']]],
    ['tog', 'taskbar.autohide', 'Hide automatically', 'Slides away until you move the pointer to the edge or press F6.'],
    ['seg', 'clock.format', 'Clock', '', [['24', '24-hour'], ['12', '12-hour']]],
    ['tog', 'clock.seconds', 'Show seconds', ''],
    ['h', 'Desktop'],
    ['tog', 'desktop.icons', 'Desktop icons', 'Files in your Desktop folder appear on the desktop.'],
    ['tog', 'desktop.hotCorner', 'Hot corner', 'Rest the pointer in the top-left corner to open Overview (also Alt O).'],
    ['h', 'Windows'],
    ['tog', 'desktop.focusDim', 'Dim other windows', 'The window you are using stays bright; the rest step back.'],
    ['seg', 'window.corners', 'Corners', 'Square corners look like manga panels.', [['rounded', 'Rounded'], ['square', 'Square']]],
    ['seg', 'ui.font', 'Interface font', '', [['inter', 'Inter'], ['system', 'System'], ['serif', 'Serif'], ['mono', 'Mono']]],
    ['tog', 'ui.sounds', 'Interface sounds', 'Soft tones for notifications, alarms and timers. Generated on this device.'],
    ['tog', 'ui.performance', 'Performance mode', 'No blur, no animations. Smoother on older computers.'],
    ['h', 'Wallpaper extras'],
    ['tog', 'wall.slideshow', 'Wallpaper slideshow', 'Cycle through the pictures in a folder.'],
    ['text', 'wall.folder', 'Slideshow folder', 'For example /Pictures or /Pictures/Wallpapers.'],
    ['num', 'wall.every', 'Change every (minutes)', ''],
    ['range', 'wall.dim', 'Dim wallpaper', 'Makes windows and widgets easier to read.', '%'],
    ['range', 'wall.blur', 'Blur wallpaper', '', 'px'],
  ],
  a11yMore: [
    ['h', 'More ways to read and see'],
    ['seg', 'a11y.cursor', 'Pointer size', '', [['normal', 'Normal'], ['large', 'Large']]],
    ['seg', 'a11y.spacing', 'Text spacing', 'Wider letter and line spacing can help with dyslexia.', [['normal', 'Normal'], ['wide', 'Wide']]],
    ['seg', 'a11y.focusRing', 'Focus outline', 'How strongly the keyboard focus is drawn.', [['normal', 'Normal'], ['bold', 'Bold']]],
    ['seg', 'a11y.filter', 'Colour filter', 'Invert swaps light and dark; Warm reduces blue light.', [['none', 'None'], ['invert', 'Invert'], ['warm', 'Warm']]],
    ['voice', 'a11y.voice', 'Read-aloud voice', 'Used by “Read aloud” in Notes and “say …” in Command.'],
    ['range', 'a11y.rate', 'Reading speed', '', '×', 0.1],
  ],
};

function row(r, ctx) {
  const [t, k, label, help, opts, step] = r, v = ctx.pref(k), id = 'pr-' + k.replace(/\W/g, '');
  if (t === 'h') return `<h3 class="label" style="margin:20px 0 4px">${esc(k)}</h3>`;
  const head = `<div><b id="${id}">${esc(label)}</b>${help ? `<small>${esc(help)}</small>` : ''}</div>`;
  if (t === 'tog') return `<div class="setrow">${head}<button class="tog" role="switch" data-pref="${k}" aria-checked="${v}" aria-labelledby="${id}"></button></div>`;
  if (t === 'seg') return `<div class="setrow">${head}<div class="seg" role="group" aria-labelledby="${id}" data-prefseg="${k}">${opts.map(([val, l]) => `<button data-v="${val}" aria-pressed="${String(v) === val}">${esc(l)}</button>`).join('')}</div></div>`;
  if (t === 'num') { const [, { min, max }] = PREFS[k]; return `<div class="setrow">${head}<input class="field mono" type="number" min="${min}" max="${max}" value="${v}" data-prefin="${k}" aria-labelledby="${id}" style="width:90px"></div>`; }
  if (t === 'range') { const [, { min, max }] = PREFS[k]; return `<div class="setrow">${head}<span class="row" style="gap:8px;min-height:0"><input type="range" min="${min}" max="${max}" step="${step ?? 1}" value="${v}" data-prefin="${k}" aria-labelledby="${id}"><span class="mono faint" data-out="${k}">${v}${opts}</span></span></div>`; }
  if (t === 'text') return `<div class="setrow">${head}<input class="field" value="${esc(v)}" data-prefin="${k}" aria-labelledby="${id}" style="width:220px"></div>`;
  if (t === 'voice') { const voices = ('speechSynthesis' in window ? speechSynthesis.getVoices() : []); return `<div class="setrow">${head}<span class="row" style="gap:6px;min-height:0"><select class="field" data-prefin="${k}" aria-labelledby="${id}" style="max-width:220px"><option value="">System default</option>${voices.map(x => `<option ${x.name === v ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select><button class="btn sm" data-try>${ic('speaker')}Try</button></span></div>`; }
  return '';
}

/** Render a list of rows and wire them. */
export function prefRows(host, ctx, rows) {
  host.insertAdjacentHTML('beforeend', rows.map(r => row(r, ctx)).join(''));
  $$('[data-pref]', host).forEach(b => (b.onclick = () => { const on = b.getAttribute('aria-checked') !== 'true'; ctx.setPref(b.dataset.pref, on); b.setAttribute('aria-checked', String(on)); announce(`${b.closest('.setrow').querySelector('b').textContent} ${on ? 'on' : 'off'}`); }));
  $$('[data-prefseg]', host).forEach(g => g.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (!b) return; const k = g.dataset.prefseg; ctx.setPref(k, typeof PREFS[k][0] === 'number' ? +b.dataset.v : b.dataset.v); $$('[data-v]', g).forEach(x => x.setAttribute('aria-pressed', String(x === b))); announce(b.textContent + ' selected'); }));
  $$('[data-prefin]', host).forEach(i => { const k = i.dataset.prefin; const set = () => { ctx.setPref(k, typeof PREFS[k][0] === 'number' ? +i.value : i.value); const o = host.querySelector(`[data-out="${k}"]`); if (o) o.textContent = ctx.pref(k) + o.textContent.replace(/^[\d.]+/, ''); }; i.addEventListener(i.type === 'range' ? 'input' : 'change', set); });
  $('[data-try]', host)?.addEventListener('click', () => ctx.say('Silence is a feature. This is how YUKI reads to you.'));
}

const page = (title, sub) => `<h2>${esc(title)}</h2>${sub ? `<p class="lede">${sub}</p>` : ''}`;

export function renderMore(id, main, ctx) {
  if (id === 'desktop') { main.innerHTML = page('Desktop & windows', 'How the taskbar, desktop and windows look and behave.'); prefRows(main, ctx, R.desktop); return true; }
  if (id === 'security') { security(main, ctx); return true; }
  if (id === 'wellbeing') { wellbeing(main, ctx); return true; }
  if (id === 'apps') { appsPage(main, ctx); return true; }
  if (id === 'backup') { backup(main, ctx); return true; }
  if (id === 'snippets') { snippets(main, ctx); return true; }
  if (id === 'windows') { windowsApps(main, ctx); return true; }
  return false;
}
export const a11yMoreRows = R.a11yMore;

function security(main, ctx) {
  const has = !!ctx.store.get('pin');
  main.innerHTML = page('Security & lock', 'Keep your screen private when you step away.') + `
    <div class="card" style="margin-bottom:12px"><div class="row" style="gap:10px;align-items:flex-start">${ic('info')}<span class="muted" style="font-size:var(--t-sm)">In this shell lab the PIN keeps the screen private from a quick look. It is stored only as a salted PBKDF2 hash, never as the PIN. A browser can’t make it a true security boundary — in YUKI OS, sign-in uses your system account, disk encryption and the kernel keyring.</span></div></div>
    <div class="setrow"><div><b>Lock-screen PIN</b><small>${has ? 'A PIN is set.' : 'No PIN — Unlock opens YUKI straight away.'}</small></div><span class="row" style="gap:6px;min-height:0">${has ? '<button class="btn sm" id="pChange">Change…</button><button class="btn sm" id="pRemove">Remove…</button>' : '<button class="btn sm pri" id="pSet">Set a PIN…</button>'}</span></div>`;
  prefRows(main, ctx, [['num', 'security.autolock', 'Lock automatically after (minutes)', '0 means never. Counts only time with no keyboard or pointer use.'], ['text', 'lock.message', 'Lock-screen message', 'For example “If found, call …”. Shown under the clock.']]);
  const ask = async (title) => { const v = await ctx.promptText(title, ''); return v && v.trim(); };
  const setNew = async () => {
    const a = await ask('New PIN (4–8 digits)'); if (!a) return;
    if (!validPin(a)) { ctx.toast('Use 4 to 8 digits.', { icon: 'info' }); return; }
    const b = await ask('Type the PIN again'); if (a !== b) { ctx.toast('The PINs didn’t match. Nothing changed.', { icon: 'info' }); return; }
    ctx.store.set('pin', await makePin(a)); ctx.toast('PIN set. You’ll need it to unlock.', { icon: 'lock' }); security(main, ctx);
  };
  const verify = async () => { const c = await ask('Current PIN'); if (!c) return false; if (await checkPin(c, ctx.store.get('pin'))) return true; ctx.toast('Wrong PIN.', { icon: 'info' }); return false; };
  $('#pSet', main)?.addEventListener('click', setNew);
  $('#pChange', main)?.addEventListener('click', async () => { if (await verify()) setNew(); });
  $('#pRemove', main)?.addEventListener('click', async () => { if (await verify()) { ctx.store.set('pin', null); ctx.toast('PIN removed.', { icon: 'lock' }); security(main, ctx); } });
}

function wellbeing(main, ctx) {
  const st = ctx.store.get('lists').screenTime ?? {}, d = new Date(), key = x => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
  const today = st[key(d)] ?? {}, rows = Object.entries(today).sort((a, b) => b[1] - a[1]), max = Math.max(1, ...rows.map(r => r[1]));
  const week = Array.from({ length: 7 }, (_, i) => { const x = new Date(d); x.setDate(d.getDate() - 6 + i); const t = Object.values(st[key(x)] ?? {}).reduce((a, b) => a + b, 0); return [x.toLocaleDateString(undefined, { weekday: 'short' }), t]; });
  const wmax = Math.max(1, ...week.map(w => w[1])), fmt = s => s >= 3600 ? `${Math.floor(s / 3600)} h ${Math.round(s % 3600 / 60)} min` : `${Math.round(s / 60)} min`;
  const focus = ctx.lists('focusLog').filter(x => x.d === key(d)).reduce((a, x) => a + x.m, 0);
  main.innerHTML = page('Wellbeing', 'See where your time goes and take breaks. Everything stays on this device.');
  prefRows(main, ctx, [['tog', 'wellbeing.screenTime', 'Screen time', 'Counts how long each app is in front while you are active. Off by default.'], ['tog', 'wellbeing.breaks', 'Break reminders', 'A quiet nudge to rest your eyes.'], ['num', 'wellbeing.breakEvery', 'Remind me every (minutes)', '']]);
  main.insertAdjacentHTML('beforeend', `<h3 class="label" style="margin:20px 0 8px">Today${focus ? ` · ${focus} min in Focus` : ''}</h3>
    ${rows.length ? rows.map(([a, s]) => `<div class="bar"><span>${esc(ctx.apps[a]?.name ?? a)}</span><i style="--w:${(s / max * 100).toFixed(1)}%"></i><b class="mono">${fmt(s)}</b></div>`).join('') : `<p class="faint">${ctx.pref('wellbeing.screenTime') ? 'Nothing counted yet today.' : 'Screen time is off.'}</p>`}
    <h3 class="label" style="margin:20px 0 8px">Last 7 days</h3><div class="week">${week.map(([l, t]) => `<div><i style="--h:${(t / wmax * 100).toFixed(1)}%" title="${fmt(t)}"></i><small>${l}</small></div>`).join('')}</div>
    <div class="row" style="gap:8px;margin-top:14px"><button class="btn sm" id="wbFocus">${ic('target')}Open Focus</button><button class="btn sm" id="wbClear">Clear screen time…</button></div>`);
  $('#wbFocus', main).onclick = () => ctx.openApp('focus');
  $('#wbClear', main).onclick = async () => { if (await ctx.confirm('Clear screen time?', 'All recorded app times will be removed.', 'Clear')) { ctx.store.set('lists', { ...ctx.store.get('lists'), screenTime: {} }); wellbeing(main, ctx); } };
}

function appsPage(main, ctx) {
  const startup = new Set((ctx.pref('startup.apps') || '').split(',').filter(Boolean));
  const candidates = Object.entries(ctx.apps).filter(([id]) => !['welcome', 'about', 'viewer'].includes(id));
  main.innerHTML = page('Default & startup apps', 'Which app opens each kind of file, and what opens when you sign in.');
  prefRows(main, ctx, [['h', 'Open files with'], ['seg', 'defaults.image', 'Pictures', '', [['photos', 'Photos'], ['media', 'Media']]], ['seg', 'defaults.text', 'Text and Markdown', '', [['notes', 'Notes'], ['editor', 'Text Editor']]], ['seg', 'defaults.code', 'Code', '', [['editor', 'Text Editor'], ['notes', 'Notes']]]]);
  main.insertAdjacentHTML('beforeend', `<h3 class="label" style="margin:20px 0 4px">Open when YUKI starts</h3><p class="faint" style="margin:0 0 8px;font-size:var(--t-sm)">Used when there is no saved session to restore. Up to 8 apps.</p>
    <div class="appchecks">${candidates.map(([id, a]) => `<label class="chk"><input type="checkbox" data-st="${id}" ${startup.has(id) ? 'checked' : ''}><span>${ic(a.icon)} ${esc(a.name)}</span></label>`).join('')}</div>`);
  $$('[data-st]', main).forEach(c => (c.onchange = () => { const s = $$('[data-st]:checked', main).map(x => x.dataset.st).slice(0, 8); ctx.setPref('startup.apps', s.join(',')); announce(`${s.length} startup apps`); }));
}

function b64(buf) { let s = ''; const b = new Uint8Array(buf); for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); }
function backup(main, ctx) {
  main.innerHTML = page('Backup & restore', 'Move YUKI to another browser or computer, or keep a safety copy.') + `
    <div class="card"><b>${ic('download')} Make a backup</b><p class="muted" style="font-size:var(--t-sm)">One file with your settings, spaces, events, notes and every file in YUKI (Trash not included). It isn’t encrypted — keep it somewhere private.</p><button class="btn pri" id="bkGo">Download backup</button> <span class="faint mono" id="bkInfo"></span></div>
    <div class="card" style="margin-top:12px"><b>${ic('upload')} Restore a backup</b><p class="muted" style="font-size:var(--t-sm)">Replaces your settings and adds the backup’s files (files with the same name are replaced). YUKI restarts afterwards.</p><label class="btn" tabindex="0">Choose backup file…<input type="file" id="bkIn" accept=".yuki,application/json" hidden></label></div>`;
  $('#bkGo', main).onclick = async () => {
    const info = $('#bkInfo', main); info.textContent = 'Collecting…';
    const files = (await ctx.vfs.walk('/')).filter(f => f.kind !== 'dir');
    const out = { yuki: 'backup', version: 1, made: new Date().toISOString(), settings: ctx.store.get(), files: [] };
    for (const f of files) out.files.push({ path: f.path, data: b64(await (await ctx.vfs.readBlob(f.path)).arrayBuffer()) });
    const blob = new Blob([JSON.stringify(out)], { type: 'application/json' }), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `YUKI backup ${new Date().toISOString().slice(0, 10)}.yuki`; a.click(); ctx.setPref('backup.last', Date.now()); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    info.textContent = `${files.length} files · ${(blob.size / 1048576).toFixed(1)} MB`; announce('Backup ready');
  };
  $('#bkIn', main).onchange = async e => {
    const f = e.target.files?.[0]; if (!f) return;
    let data; try { data = JSON.parse(await f.text()); if (data.yuki !== 'backup' || !Array.isArray(data.files) || typeof data.settings !== 'object') throw 0; } catch { ctx.toast('That isn’t a YUKI backup file.', { icon: 'info' }); return; }
    if (!(await ctx.confirm('Restore this backup?', `Made ${new Date(data.made).toLocaleString()}: ${data.files.length} files. Your current settings will be replaced.`, 'Restore'))) return;
    for (const x of data.files) {
      if (typeof x.path !== 'string' || !x.path.startsWith('/') || x.path.includes('..') || x.path.startsWith('/.Trash')) continue;
      const parts = x.path.split('/').slice(1, -1); let p = '';
      for (const part of parts) { p += '/' + part; await ctx.vfs.mkdir(p).catch(() => {}); }
      await ctx.vfs.write(x.path, new Blob([Uint8Array.from(atob(x.data), c => c.charCodeAt(0))]), { overwrite: true }).catch(() => {});
    }
    try { localStorage.setItem('yuki.shell-lab', JSON.stringify({ ...data.settings, vfsSeeded: true })); } catch { /* storage blocked */ }
    ctx.toast('Restored — restarting…', { icon: 'check' }); setTimeout(() => location.reload(), 900);
  };
}

function snippets(main, ctx) {
  const list = ctx.lists('snippets');
  main.innerHTML = page('Text snippets', 'Type a short key that starts with “;” and press Space — it turns into the full text, in any app.') + `
    <div class="list" id="snL">${list.length ? list.map((s, i) => `<div class="item"><code class="mono" style="min-width:90px">${esc(s.k)}</code><span style="flex:1;white-space:pre-wrap;overflow-wrap:anywhere">${esc(s.v)}</span><button class="ibtn" data-del="${i}" aria-label="Delete snippet ${esc(s.k)}">${ic('trash')}</button></div>`).join('') : '<div class="empty"><b>No snippets yet.</b><span>Try ;addr for your address or ;sig for your email signature.</span></div>'}</div>
    <form id="snF" class="row" style="gap:8px;margin-top:12px;align-items:flex-start"><input class="field mono" name="k" placeholder=";addr" aria-label="Key, starts with ;" style="width:110px" required pattern=";[A-Za-z0-9_-]{1,24}"><textarea class="field" name="v" placeholder="The full text" aria-label="Full text" rows="2" style="flex:1;min-height:38px" required maxlength="400"></textarea><button class="btn pri">${ic('plus')}Add</button></form>`;
  $('#snF', main).onsubmit = e => {
    e.preventDefault(); const f = new FormData(e.target), k = String(f.get('k')).trim(), v = String(f.get('v'));
    ctx.setList('snippets', [...ctx.lists('snippets').filter(s => s.k !== k), { k, v }]); announce(`Snippet ${k} added`); snippets(main, ctx);
  };
  $$('[data-del]', main).forEach(b => (b.onclick = () => { ctx.setList('snippets', ctx.lists('snippets').filter((_, i) => i !== +b.dataset.del)); snippets(main, ctx); }));
}

function windowsApps(main, ctx) {
  const rows = [
    ['Native Linux apps', 'Discord, Spotify, Chrome, VS Code, OBS, Zoom, Telegram, Steam', 'Install from YUKI Store (Flathub). Best speed, no tricks.', 'Works'],
    ['Windows programs (.exe / .msi)', 'Most everyday tools and older apps', 'Double-click the file — YUKI opens it with Bottles (Wine). Asks once before installing Bottles.', 'Most work'],
    ['Windows games', 'Elden Ring, Cyberpunk, GTA V single-player, CS2, Marvel Rivals', 'Steam with Proton. Check protondb.com for a game first.', 'Most work'],
    ['Games with kernel anti-cheat', 'Valorant, League of Legends, Fortnite, Warzone, Apex', 'Blocked by the game makers, not by YUKI. Use Windows on another drive.', 'Don’t run'],
    ['Pro apps with tight Windows ties', 'Adobe Creative Cloud, MS Office desktop, some CAD/ERP', 'Use the web versions, a Linux alternative, or a Windows virtual machine.', 'Usually not'],
  ];
  main.innerHTML = page('Windows apps', 'No OS except Windows runs every Windows app. YUKI runs most of them. Here is what works and what doesn’t.') + `
    <div class="list">${rows.map(([k, eg, how, st]) => `<div class="item" style="align-items:flex-start;gap:12px"><span style="flex:1"><b>${esc(k)}</b><br><span class="faint small">${esc(eg)}</span><br><span class="small">${esc(how)}</span></span><span class="ychip">${esc(st)}</span></div>`).join('')}</div>
    <div class="row" style="gap:8px;flex-wrap:wrap;margin-top:14px"><button class="btn pri" id="waCopy">${ic('copy')}Copy setup command</button><button class="btn" id="waSoft">${ic('bag')}Open YUKI Store</button></div>
    <p class="faint small" style="margin-top:10px">In YUKI OS, “Copy setup command” gives <code class="mono">yuki-windows-apps</code> — it sets up Bottles, Steam, Heroic or a Windows VM, each only if you tick it. This browser lab can’t run .exe files.</p>`;
  $('#waCopy', main).onclick = () => navigator.clipboard?.writeText('yuki-windows-apps').then(() => ctx.toast('Copied — run it in YUKI OS', { icon: 'copy' }), () => ctx.toast('Copy blocked by the browser', { icon: 'info' }));
  $('#waSoft', main).onclick = () => ctx.openApp ? ctx.openApp('software') : null;
}
