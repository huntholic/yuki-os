// Live layer: Yuki Pill (live activities), Scratchpad, Undo, text Snippets, ink theme transition, lock-screen glance.
import { $, $$, esc } from '../core/dom.js';
import { ic } from '../core/icons.js';
import { announce } from '../core/a11y.js';
import { basename, dirname } from '../core/vfs.js';

const fmt = ms => { const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };

/** Expand a snippet if the word before the caret is a known key. Pure; unit-tested. */
export function expandAt(text, caret, snippets) {
  const before = text.slice(0, caret), m = before.match(/(^|\s)(;[a-z0-9_-]{1,24})$/i);
  if (!m) return null;
  const sn = snippets.find(s => s.k.toLowerCase() === m[2].toLowerCase()); if (!sn) return null;
  const start = caret - m[2].length;
  return { text: text.slice(0, start) + sn.v + text.slice(caret), caret: start + sn.v.length };
}

export function createLive(ctx) {
  const { store, toast, notifications, vfs } = ctx;

  // ---------- timers are now live activities ----------
  const timers = new Map(); let tid = 0;
  function startTimer({ ms, label }) {
    const id = ++tid, end = Date.now() + ms;
    const t = setTimeout(() => { timers.delete(id); notifications.post({ app: 'timers', priority: 'urgent', title: `${label} — time's up`, body: 'Timer finished.' }); ctx.sound?.('alarm'); draw(); }, ms);
    timers.set(id, { id, label, end, ms, t }); toast(`${label} set — it's in the Pill at the top`, { icon: 'clock' }); draw();
  }
  const cancelTimer = id => { const x = timers.get(id); if (!x) return; clearTimeout(x.t); timers.delete(id); announce(x.label + ' cancelled'); draw(); };

  // ---------- Yuki Pill ----------
  const pill = document.createElement('div'); pill.id = 'pill'; pill.setAttribute('role', 'status'); pill.setAttribute('aria-live', 'off'); pill.hidden = true;
  document.body.append(pill);
  function activities() {
    const out = [], f = ctx.focus?.state?.();
    if (f && (f.running || f.paused)) out.push({ k: 'focus', icon: 'target', title: f.phase === 'rest' ? 'Break' : 'Focus', time: fmt(f.left), sub: `Round ${f.round}${f.paused ? ' · paused' : ''}`, p: f.left / ((f.phase === 'rest' ? ctx.pref('focus.rest') : ctx.pref('focus.work')) * 60000),
      acts: [[f.paused ? 'Resume' : 'Pause', () => (f.paused ? ctx.focus.resume() : ctx.focus.pause())], ['Stop', () => ctx.focus.stop()]] });
    for (const t of [...timers.values()].sort((a, b) => a.end - b.end)) out.push({ k: 't' + t.id, icon: 'clock', title: t.label, time: fmt(t.end - Date.now()), p: (t.end - Date.now()) / t.ms, acts: [['Cancel', () => cancelTimer(t.id)]] });
    if (document.body.classList.contains('recording')) out.push({ k: 'rec', icon: 'dot', title: 'Recording', time: '●', sub: 'Recorder', acts: [['Open', () => ctx.openApp('recorder')]] });
    const media = [...document.querySelectorAll('#wins audio, #wins video')].find(m => !m.paused);
    if (media) out.push({ k: 'media', icon: 'music', title: 'Playing', time: fmt((media.duration - media.currentTime) * 1000), sub: decodeURIComponent((media.closest('.win')?.querySelector('.np h2, .wt')?.textContent || 'Media')).slice(0, 40), p: 1 - media.currentTime / (media.duration || 1), acts: [['Pause', () => media.pause()]] });
    if (document.body.classList.contains('boost')) out.push({ k: 'boost', icon: 'spark', title: 'Boost', time: 'on', acts: [['Turn off', () => ctx.boost?.(false)]] });
    return out;
  }
  let open = false;
  function draw() {
    const a = activities();
    pill.hidden = !a.length || document.body.classList.contains('zen');
    if (!a.length) { open = false; return; }
    const top = a[0];
    pill.classList.toggle('open', open);
    pill.innerHTML = open
      ? `<div class="pillx">${a.map((x, i) => `<div class="pa"><span class="pic">${ic(x.icon)}</span><span class="pt"><b>${esc(x.title)}</b>${x.sub ? `<small>${esc(x.sub)}</small>` : ''}</span><b class="mono">${esc(x.time)}</b>${x.acts.map(([l], j) => `<button class="btn sm" data-a="${i}:${j}">${esc(l)}</button>`).join('')}</div>`).join('')}</div>`
      : `<button class="pillmin" aria-expanded="false" aria-label="${esc(`${top.title} ${top.time}. ${a.length > 1 ? a.length + ' activities. ' : ''}Show controls`)}"><span class="pic">${ic(top.icon)}</span><b class="mono">${esc(top.time)}</b>${a.length > 1 ? `<i>+${a.length - 1}</i>` : ''}${top.p != null ? `<span class="pbar"><span style="width:${Math.max(0, Math.min(100, top.p * 100)).toFixed(1)}%"></span></span>` : ''}</button>`;
    $$('[data-a]', pill).forEach(b => (b.onclick = e => { e.stopPropagation(); const [i, j] = b.dataset.a.split(':').map(Number); a[i].acts[j][1](); draw(); }));
    $('.pillmin', pill)?.addEventListener('click', () => { open = true; draw(); $('[data-a]', pill)?.focus(); });
  }
  pill.addEventListener('mouseleave', () => { if (open) { open = false; draw(); } });
  pill.addEventListener('keydown', e => { if (e.key === 'Escape' && open) { e.stopPropagation(); open = false; draw(); $('.pillmin', pill)?.focus(); } });
  setInterval(() => { if (!open || document.activeElement?.closest('#pill') == null) draw(); }, 500);

  // ---------- Scratchpad (Alt X): a note that is always one key away ----------
  const sp = document.createElement('div'); sp.id = 'scratch'; sp.hidden = true; sp.setAttribute('role', 'dialog'); sp.setAttribute('aria-label', 'Scratchpad');
  sp.innerHTML = `<div class="sph"><b>${ic('edit')} Scratchpad</b><span class="faint" id="spSaved"></span><button class="ibtn" id="spNote" aria-label="Save as a new note" data-tip="Save as note">${ic('note')}</button><button class="ibtn" id="spX" aria-label="Close Scratchpad">${ic('x')}</button></div><textarea id="spT" aria-label="Scratchpad text" placeholder="Jot anything. It saves itself — Notes › Scratchpad.md"></textarea>`;
  document.body.append(sp);
  const SP = '/Notes/Scratchpad.md'; let spT = 0;
  async function scratch(show = sp.hidden) {
    sp.hidden = !show;
    if (show) { try { $('#spT', sp).value = await vfs.readText(SP); } catch { $('#spT', sp).value = ''; } $('#spT', sp).focus(); }
  }
  $('#spT', sp).addEventListener('input', () => { clearTimeout(spT); $('#spSaved', sp).textContent = '…'; spT = setTimeout(() => vfs.write(SP, $('#spT', sp).value, { overwrite: true }).then(() => ($('#spSaved', sp).textContent = 'Saved'), e => ($('#spSaved', sp).textContent = 'Not saved: ' + e.message)), 400); });
  $('#spX', sp).onclick = () => scratch(false);
  $('#spNote', sp).onclick = async () => { const v = $('#spT', sp).value.trim(); if (!v) return; const name = (v.split('\n')[0].replace(/^#+\s*/, '').slice(0, 40) || 'Note').replace(/[\\/:*?"<>|]/g, '_'); await vfs.write(`/Notes/${name}.md`, v, { overwrite: false }).then(() => toast(`Saved as “${name}”`, { icon: 'note' })).catch(e => toast(e.message, { icon: 'info' })); };
  sp.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); scratch(false); } });

  // ---------- Undo for file actions (Ctrl Z outside text fields) ----------
  const undo = [];
  const wrap = (name, inverse) => { const f = vfs[name].bind(vfs); vfs[name] = async (...a) => { const r = await f(...a); if (!wrap.silent) { undo.push({ label: inverse.label(a, r), run: () => inverse.run(a, r) }); if (undo.length > 30) undo.shift(); } return r; }; };
  wrap('trash', { label: a => `Trash “${basename(a[0])}”`, run: (a, r) => vfs.restore(basename(r)) });
  wrap('rename', { label: (a, r) => `Rename to “${basename(r)}”`, run: (a, r) => vfs.rename(r, basename(a[0])) });
  wrap('move', { label: (a, r) => `Move “${basename(r)}”`, run: (a, r) => vfs.move(r, dirname(a[0])) });
  async function undoLast() {
    const u = undo.pop(); if (!u) { toast('Nothing to undo', { icon: 'info' }); return; }
    wrap.silent = true; try { await u.run(); toast(`Undone: ${u.label}`, { icon: 'refresh' }); announce('Undone ' + u.label); } catch (e) { toast('Couldn’t undo: ' + e.message, { icon: 'info' }); } finally { wrap.silent = false; }
  }

  // ---------- Snippets: ";addr" + space becomes your full address, in any text field ----------
  addEventListener('keydown', e => {
    if (![' ', 'Enter', 'Tab'].includes(e.key) || e.ctrlKey || e.metaKey || e.altKey) return;
    const el = e.target; if (!el.matches?.('textarea, input[type=text], input:not([type]), input[type=search]')) return;
    const sn = ctx.lists('snippets'); if (!sn.length) return;
    const r = expandAt(el.value, el.selectionStart ?? 0, sn); if (!r) return;
    e.preventDefault(); el.value = r.text; el.setSelectionRange(r.caret, r.caret);
    if (e.key === ' ') el.setRangeText(' ', r.caret, r.caret, 'end'); else if (e.key === 'Enter' && el.tagName === 'TEXTAREA') el.setRangeText('\n', r.caret, r.caret, 'end');
    el.dispatchEvent(new Event('input', { bubbles: true })); announce('Snippet expanded');
  }, true);

  // ---------- ink transition when the theme changes ----------
  const set = store.set.bind(store);
  store.set = (p, v) => {
    if (p === 'appearance.theme' && v !== store.get('appearance.theme') && document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches && store.get('accessibility.motion') !== 'reduced' && !store.get('prefs')['ui.performance']) {
      document.startViewTransition(() => set(p, v)); return true;
    }
    return set(p, v);
  };

  // ---------- lock-screen glance ----------
  function glance() {
    const d = new Date(), ymd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    const next = store.get('events').filter(e => e.date === ymd && (!e.time || e.time >= hm)).sort((a, b) => (a.time || '').localeCompare(b.time || ''))[0];
    const unread = notifications.unread?.() ?? 0, t = [...timers.values()].sort((a, b) => a.end - b.end)[0];
    const items = [next && `${ic('calendar')} ${esc(next.time || 'Today')} · ${esc(next.title)}`, t && `${ic('clock')} ${esc(t.label)} · ${fmt(t.end - Date.now())}`, unread && `${ic('bell')} ${unread} notification${unread === 1 ? '' : 's'}`].filter(Boolean);
    return items.length ? items.map(x => `<span>${x}</span>`).join('') : '';
  }

  return { startTimer, scratch, undoLast, glance, undoCount: () => undo.length, timers: () => [...timers.values()].map(({ id, label, end }) => ({ id, label, end })) };
}
