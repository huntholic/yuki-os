// Text Editor: tabs, line numbers, find & replace, go to line, word count, autosave indicator. Works on real YUKI files.
import { $, $$, esc } from '../core/dom.js';
import { ic } from '../core/icons.js';
import { announce } from '../core/a11y.js';
import { basename, dirname } from '../core/vfs.js';

export function editorApp(ctx) {
  return {
    name: 'Text Editor', icon: 'code', w: 860, h: 600,
    mount(body, { arg }) {
      /** @type {{path:string|null, text:string, saved:string}[]} */
      let docs = [], cur = 0;
      body.innerHTML = `<div class="ed">
        <div class="toolbar sub"><div class="edtabs" role="tablist" aria-label="Open files" id="eTabs"></div>
          <span style="flex:1"></span>
          <button class="ibtn" id="eNew" data-tip="New (Ctrl N)" aria-label="New file">${ic('plus')}</button>
          <button class="ibtn" id="eOpen" data-tip="Open (Ctrl O)" aria-label="Open file">${ic('folder')}</button>
          <button class="ibtn" id="eSave" data-tip="Save (Ctrl S)" aria-label="Save">${ic('download')}</button>
          <button class="ibtn" id="eFind" data-tip="Find & replace (Ctrl F)" aria-label="Find and replace">${ic('search')}</button>
          <button class="ibtn" id="eWrap" data-tip="Word wrap" aria-label="Word wrap" aria-pressed="true">${ic('listView')}</button></div>
        <div class="efind" id="eFbar" hidden><input class="field sm" id="eQ" placeholder="Find" aria-label="Find"><input class="field sm" id="eR" placeholder="Replace with" aria-label="Replace with"><label class="faint row" style="gap:4px;min-height:0"><input type="checkbox" id="eCase"> Aa</label><button class="btn sm" id="eNext">Next</button><button class="btn sm" id="eRep">Replace</button><button class="btn sm" id="eAll">All</button><span class="faint mono" id="eCount"></span></div>
        <div class="ebody"><pre class="egutter mono" id="eG" aria-hidden="true"></pre><textarea id="eT" class="mono" spellcheck="false" aria-label="File contents" wrap="soft"></textarea></div>
        <div class="fstatus mono faint"><span id="ePath"></span><span style="flex:1"></span><span id="ePos"></span><span id="eWords"></span></div></div>`;
      const ta = $('#eT', body), gut = $('#eG', body);
      const doc = () => docs[cur];
      function drawTabs() {
        $('#eTabs', body).innerHTML = docs.map((d, i) => `<div class="ftab"><button role="tab" data-i="${i}" aria-selected="${i === cur}">${d.text !== d.saved ? '● ' : ''}${esc(d.path ? basename(d.path) : 'Untitled')}</button><button class="ibtn" data-x="${i}" aria-label="Close ${esc(d.path ? basename(d.path) : 'Untitled')}">${ic('x')}</button></div>`).join('');
        $$('[data-i]', body).forEach(b => (b.onclick = () => { stash(); cur = +b.dataset.i; show(); }));
        $$('[data-x]', body).forEach(b => (b.onclick = () => closeTab(+b.dataset.x)));
      }
      const stash = () => { if (doc()) doc().text = ta.value; };
      function show() {
        ta.value = doc().text; gutter(); status(); drawTabs();
        $('#ePath', body).textContent = doc().path ?? 'Not saved yet';
      }
      function gutter() { const n = ta.value.split('\n').length; gut.textContent = Array.from({ length: n }, (_, i) => i + 1).join('\n'); gut.scrollTop = ta.scrollTop; }
      function status() {
        const v = ta.value, pos = ta.selectionStart, line = v.slice(0, pos).split('\n').length, col = pos - v.lastIndexOf('\n', pos - 1);
        $('#ePos', body).textContent = `Ln ${line}, Col ${col}`;
        $('#eWords', body).textContent = `${(v.match(/\S+/g) || []).length} words · ${v.length} chars`;
      }
      async function open(path) {
        stash();
        const i = docs.findIndex(d => d.path === path); if (i >= 0) { cur = i; show(); return; }
        try { const text = await ctx.vfs.readText(path); docs.push({ path, text, saved: text }); cur = docs.length - 1; show(); }
        catch { ctx.toast('Could not open that file', { icon: 'info' }); }
      }
      function newDoc() { stash(); docs.push({ path: null, text: '', saved: '' }); cur = docs.length - 1; show(); ta.focus(); }
      async function save(as = false) {
        stash(); const d = doc();
        let path = d.path;
        if (!path || as) {
          const name = await ctx.promptText('Save as', path ? basename(path) : 'Untitled.txt'); if (!name) return;
          path = (path ? dirname(path) : '/Documents') + '/' + name.replace(/[\\/:*?"<>|]/g, '_');
        }
        await ctx.vfs.write(path, d.text, { overwrite: true });
        d.path = path; d.saved = d.text; show(); ctx.toast('Saved', { icon: 'check' }); announce('Saved');
      }
      async function closeTab(i) {
        stash();
        const d = docs[i];
        if (d.text !== d.saved && !(await ctx.confirm('Close without saving?', `Changes to ${d.path ? basename(d.path) : 'Untitled'} will be lost.`, 'Close'))) return;
        docs.splice(i, 1); if (!docs.length) docs.push({ path: null, text: '', saved: '' });
        cur = Math.min(cur, docs.length - 1); show();
      }
      // find & replace
      const flags = () => ($('#eCase', body).checked ? 'g' : 'gi');
      const rx = () => { const q = $('#eQ', body).value; return q ? new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), flags()) : null; };
      function count() { const r = rx(); $('#eCount', body).textContent = r ? `${(ta.value.match(r) || []).length} found` : ''; }
      function next() {
        const r = rx(); if (!r) return; r.lastIndex = ta.selectionEnd;
        let m = r.exec(ta.value); if (!m) { r.lastIndex = 0; m = r.exec(ta.value); }
        if (m) { ta.focus(); ta.setSelectionRange(m.index, m.index + m[0].length); status(); } else announce('Not found');
      }
      $('#eQ', body).oninput = count;
      $('#eNext', body).onclick = next;
      $('#eRep', body).onclick = () => { const r = rx(); if (!r) return; const sel = ta.value.slice(ta.selectionStart, ta.selectionEnd); if (sel && new RegExp('^' + r.source + '$', r.flags.replace('g', '')).test(sel)) ta.setRangeText($('#eR', body).value, ta.selectionStart, ta.selectionEnd, 'end'); next(); count(); drawTabs(); };
      $('#eAll', body).onclick = () => { const r = rx(); if (!r) return; const n = (ta.value.match(r) || []).length; ta.value = ta.value.replace(r, $('#eR', body).value); stash(); gutter(); count(); drawTabs(); announce(`${n} replaced`); };
      $('#eFind', body).onclick = () => { const f = $('#eFbar', body); f.hidden = !f.hidden; if (!f.hidden) $('#eQ', body).focus(); };
      $('#eWrap', body).onclick = e => { const on = ta.getAttribute('wrap') !== 'soft'; ta.setAttribute('wrap', on ? 'soft' : 'off'); e.currentTarget.setAttribute('aria-pressed', String(on)); };
      $('#eNew', body).onclick = newDoc;
      $('#eSave', body).onclick = () => save();
      $('#eOpen', body).onclick = async () => { const p = await ctx.promptText('Open file (path)', '/Documents/'); if (p) open(p.trim()); };
      ta.addEventListener('input', () => { gutter(); status(); if (doc().text === doc().saved) { stash(); drawTabs(); } else stash(); });
      ta.addEventListener('scroll', () => (gut.scrollTop = ta.scrollTop));
      ta.addEventListener('click', status); ta.addEventListener('keyup', status);
      ta.addEventListener('keydown', e => {
        if (e.key === 'Tab' && !e.ctrlKey && !e.altKey) { e.preventDefault(); ta.setRangeText('  ', ta.selectionStart, ta.selectionEnd, 'end'); stash(); }
      });
      body.addEventListener('keydown', e => {
        if (!(e.ctrlKey || e.metaKey)) return;
        const k = e.key.toLowerCase();
        if (k === 's') { e.preventDefault(); save(e.shiftKey); }
        if (k === 'f') { e.preventDefault(); $('#eFbar', body).hidden = false; $('#eQ', body).focus(); }
        if (k === 'g') { e.preventDefault(); ctx.promptText('Go to line', '1').then(v => { const n = +v; if (!n) return; const lines = ta.value.split('\n'); const pos = lines.slice(0, n - 1).join('\n').length + (n > 1 ? 1 : 0); ta.focus(); ta.setSelectionRange(pos, pos); const lh = ta.scrollHeight / lines.length; ta.scrollTop = Math.max(0, (n - 5) * lh); status(); }); }
        if (k === 'n' && e.altKey === false) { e.preventDefault(); newDoc(); }
      });
      if (typeof arg === 'string') open(arg); else newDoc();
      return { arg: a => typeof a === 'string' && open(a) };
    },
  };
}

/** Document viewer for PDFs (the browser's own PDF engine). */
export function viewerApp(ctx) {
  return {
    name: 'Document Viewer', icon: 'file', w: 820, h: 640,
    mount(body, { arg }) {
      let url = '';
      body.innerHTML = `<div class="viewer"><div class="toolbar sub"><b id="vName" style="font-weight:500"></b><span style="flex:1"></span><button class="btn sm" id="vDl">${ic('download')}Download</button></div><iframe id="vF" title="Document" sandbox="allow-scripts allow-same-origin allow-downloads"></iframe></div>`;
      async function open(p) {
        if (url) URL.revokeObjectURL(url);
        const b = await ctx.vfs.readBlob(p); url = URL.createObjectURL(new Blob([b], { type: 'application/pdf' }));
        $('#vF', body).src = url; $('#vName', body).textContent = basename(p);
        $('#vDl', body).onclick = () => { const a = document.createElement('a'); a.href = url; a.download = basename(p); a.click(); };
      }
      if (typeof arg === 'string') open(arg).catch(() => ctx.toast('Could not open that document', { icon: 'info' }));
      return { arg: a => typeof a === 'string' && open(a), unmount: () => url && URL.revokeObjectURL(url) };
    },
  };
}
