// Yuki Notes — Markdown notes stored as real files in /Notes (also editable from Files and Terminal).
import { $, esc } from '../core/dom.js';
import { ic } from '../core/icons.js';
import { announce } from '../core/a11y.js';
import { render, render as renderMd } from '../core/markdown.js';
import { basename, dirname, join, extOf } from '../core/vfs.js';
import { fmtDate } from './files.js';

export function notesApp(ctx) {
  return {
    name: 'Notes', icon: 'note', w: 880, h: 580,
    mount(body, { arg }) {
      const { vfs, toast } = ctx;
      let notes = [], cur = typeof arg === 'string' ? arg : null, mode = 'edit', q = '', saveT = null, dirty = false;
      body.innerHTML = `<div class="notes">
        <div class="nside">
          <div class="row" style="padding:10px;gap:6px"><input class="field sm" id="nq" placeholder="Search notes" aria-label="Search notes"><button class="ibtn" id="nNew" aria-label="New note" data-tip="New note">${ic('plus')}</button></div>
          <div class="list" id="nList" role="listbox" aria-label="Notes"></div>
        </div>
        <div class="nmain">
          <div class="toolbar"><input class="ttl" id="nTitle" aria-label="Note title"><span style="flex:1"></span><span class="faint mono" id="nSaved" aria-live="polite" style="font-size:var(--t-xs)"></span>
            <div class="seg" role="group" aria-label="Mode"><button data-mode="edit">Write</button><button data-mode="read">Read</button></div>
            <button class="ibtn" id="nPin" aria-label="Pin note" aria-pressed="false" data-tip="Pin to top">${ic('pin')}</button>
            <button class="ibtn" id="nSay" aria-label="Read aloud" data-tip="Read aloud">${ic('speaker')}</button>
            <button class="ibtn" id="nMore" aria-label="Export and more" data-tip="Export">${ic('more')}</button>
            <button class="ibtn" id="nDel" aria-label="Move note to Trash">${ic('trash')}</button></div>
          <textarea id="nText" aria-label="Note text" spellcheck="true"></textarea>
          <article class="md" id="nRead" hidden></article>
          <div class="fstatus faint mono" id="nCount"></div>
        </div></div>`;
      const list = $('#nList', body), ta = $('#nText', body), title = $('#nTitle', body), read = $('#nRead', body);
      const count = () => { const v = ta.value, w = (v.match(/\S+/g) || []).length; $('#nCount', body).textContent = `${w} words · ${v.length} characters · ${Math.max(1, Math.round(w / 220))} min read`; $('#nPin', body).setAttribute('aria-pressed', String(ctx.lists('pinnedNotes').some(x => x.p === cur))); };
      ta.addEventListener('input', count);
      $('#nPin', body).onclick = () => { if (!cur) return; const l = ctx.lists('pinnedNotes'), on = l.some(x => x.p === cur); ctx.setList('pinnedNotes', on ? l.filter(x => x.p !== cur) : [...l, { p: cur }]); announce(on ? 'Unpinned' : 'Pinned'); drawList(); count(); };
      $('#nSay', body).onclick = () => { const sel = ta.value.slice(ta.selectionStart, ta.selectionEnd); ctx.say?.(sel || ta.value.replace(/[#*_>`-]/g, ' ')); };
      $('#nMore', body).onclick = e => {
        const r = e.currentTarget.getBoundingClientRect(), name = (title.value || 'Note').replace(/[\\/:*?"<>|]/g, '_');
        const dl = (blob, fn) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = fn; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 3000); };
        ctx.menu.open([
          { label: 'Download as Markdown', icon: 'download', run: () => dl(new Blob([ta.value], { type: 'text/markdown' }), name + '.md') },
          { label: 'Download as web page', icon: 'globe', run: () => dl(new Blob([`<!doctype html><meta charset="utf-8"><title>${esc(name)}</title><style>body{font:16px/1.7 system-ui;max-width:720px;margin:40px auto;padding:0 20px}</style>${renderMd(ta.value)}`], { type: 'text/html' }), name + '.html') },
          { label: 'Print or save as PDF…', icon: 'file', run: () => { const w = window.open('', '_blank'); if (!w) { ctx.toast('The browser blocked the print window.', { icon: 'info' }); return; } w.document.write(`<!doctype html><meta charset="utf-8"><title>${esc(name)}</title><style>body{font:15px/1.7 system-ui;max-width:720px;margin:30px auto}</style>${renderMd(ta.value)}`); w.document.close(); w.focus(); w.print(); } },
          { label: 'Open in Text Editor', icon: 'code', run: () => cur && ctx.openApp('editor', cur) },
          { label: 'Copy all text', icon: 'copy', run: () => ctx.copyText(ta.value) },
        ], r.left, r.bottom + 4, { label: 'Note options' });
      };

      async function refresh() {
        await vfs.ensureHome();
        notes = (await vfs.walk('/Notes')).filter(f => ['md', 'txt'].includes(extOf(f.name))).sort((a, b) => b.modified - a.modified);
        if (cur && !notes.some(n => n.path === cur) && !(await vfs.exists(cur))) cur = null;
        if (!cur && notes[0]) cur = notes[0].path;
        drawList();
      }
      function drawList() {
        const pins = new Set(ctx.lists('pinnedNotes').map(x => x.p));
        const shown = notes.filter(n => !q || n.name.toLowerCase().includes(q)).sort((a, b) => pins.has(b.path) - pins.has(a.path));
        list.innerHTML = shown.length ? shown.map(n => `<button class="ni" role="option" data-p="${esc(n.path)}" aria-selected="${n.path === cur}"><b>${pins.has(n.path) ? ic('pin') + ' ' : ''}${esc(n.name.replace(/\.(md|txt)$/, ''))}</b><small>${fmtDate(n.modified)}</small></button>`).join('')
          : `<div class="faint" style="padding:12px;font-size:var(--t-sm)">${q ? 'No notes match.' : 'No notes yet.'}</div>`;
      }
      async function openNote(p) {
        await flush();
        cur = p; drawList();
        if (!p) { ta.value = ''; title.value = ''; ta.disabled = title.disabled = true; return; }
        ta.disabled = title.disabled = false;
        ta.value = await vfs.readText(p);
        title.value = basename(p).replace(/\.(md|txt)$/, '');
        $('#nSaved', body).textContent = 'Saved';
        if (mode === 'read') read.innerHTML = render(ta.value);
        count();
      }
      async function flush() {
        if (!dirty || !cur) return;
        clearTimeout(saveT); dirty = false;
        await vfs.write(cur, ta.value);
        $('#nSaved', body).textContent = 'Saved ' + new Date().toTimeString().slice(0, 5);
      }
      ta.addEventListener('input', () => { dirty = true; $('#nSaved', body).textContent = 'Editing…'; clearTimeout(saveT); saveT = setTimeout(flush, 500); });
      title.addEventListener('change', async () => {
        if (!cur) return;
        const ext = extOf(cur) || 'md', name = title.value.trim();
        if (!name) { title.value = basename(cur).replace(/\.(md|txt)$/, ''); return; }
        try { await flush(); cur = await vfs.rename(cur, `${name}.${ext}`); announce('Note renamed'); await refresh(); }
        catch (e) { toast(e.message, { icon: 'info' }); title.value = basename(cur).replace(/\.(md|txt)$/, ''); }
      });
      list.addEventListener('click', e => { const b = e.target.closest('[data-p]'); if (b) openNote(b.dataset.p); });
      list.addEventListener('keydown', e => {
        const items = [...list.querySelectorAll('[data-p]')], i = items.indexOf(document.activeElement);
        if (e.key === 'ArrowDown' && i < items.length - 1) { e.preventDefault(); items[i + 1].focus(); openNote(items[i + 1].dataset.p); }
        if (e.key === 'ArrowUp' && i > 0) { e.preventDefault(); items[i - 1].focus(); openNote(items[i - 1].dataset.p); }
      });
      $('#nq', body).oninput = e => { q = e.target.value.trim().toLowerCase(); drawList(); };
      $('#nNew', body).onclick = async () => { await flush(); const p = await vfs.write('/Notes/Untitled.md', '', { overwrite: false }); await refresh(); await openNote(p); title.select(); };
      $('#nDel', body).onclick = async () => { if (!cur) return; const name = basename(cur); dirty = false; await vfs.trash(cur); cur = null; toast(`Moved “${name}” to Trash — restore it from Files`, { icon: 'trash' }); await refresh(); await openNote(cur); };
      body.querySelectorAll('[data-mode]').forEach(b => (b.onclick = () => {
        mode = b.dataset.mode;
        body.querySelectorAll('[data-mode]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
        ta.hidden = mode === 'read'; read.hidden = mode !== 'read';
        if (mode === 'read') read.innerHTML = render(ta.value);
      }));
      body.querySelector('[data-mode=edit]').setAttribute('aria-pressed', 'true');
      body.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); flush(); } });
      refresh().then(() => openNote(cur));
      return { arg: a => { if (typeof a === 'string') refresh().then(() => openNote(a)); }, unmount: () => flush() };
    },
  };
}
