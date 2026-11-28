// YUKI Sheets — a spreadsheet that saves real Excel (.xlsx) files, with formulas.
import { $, $$, esc } from '../core/dom.js';
import { ic } from '../core/icons.js';
import { announce } from '../core/a11y.js';
import { basename } from '../core/vfs.js';
import { evaluate, colName, refName, parseRef, toCSV, fromCSV, cellsToXlsx, xlsxToCells } from '../core/office.js';
import { unzip } from '../core/zip.js';
import { dl } from './write.js';

const COLS = 26, ROWS = 200;
const FMT = { general: v => v, num: v => typeof v === 'number' ? v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : v,
  pct: v => typeof v === 'number' ? (v * 100).toFixed(1) + '%' : v, inr: v => typeof v === 'number' ? '₹' + v.toLocaleString('en-IN', { maximumFractionDigits: 2 }) : v,
  usd: v => typeof v === 'number' ? '$' + v.toLocaleString('en-US', { maximumFractionDigits: 2 }) : v };

export function sheetsApp(ctx) {
  return {
    name: 'Sheets', icon: 'grid', w: 1080, h: 720,
    mount(body, { arg } = {}) {
      let cells = {}, style = {}, values = {}, sel = { c: 0, r: 0 }, anchor = null, path = null, dirty = false, timer = 0, editing = false, sheetName = 'Sheet1';
      body.innerHTML = `<div class="office sheets">
        <div class="otbar" role="toolbar" aria-label="Sheets tools">
          <button class="ibtn" id="sNew" aria-label="New sheet" data-tip="New">${ic('plus')}</button><button class="ibtn" id="sOpen" aria-label="Open" data-tip="Open .xlsx or .csv">${ic('folder')}</button><button class="ibtn" id="sSave" aria-label="Save as Excel (.xlsx)" data-tip="Save · Ctrl S">${ic('download')}</button>
          <span class="osep"></span>
          <button class="ibtn fmt" id="sBold" aria-label="Bold" data-tip="Bold · Ctrl B"><span class="fx"><b>B</b></span></button>
          <select class="field sm" id="sFmt" aria-label="Number format"><option value="general">General</option><option value="num">Number 0.00</option><option value="pct">Percent</option><option value="inr">Rupees ₹</option><option value="usd">Dollars $</option></select>
          <select class="field sm" id="sAlign" aria-label="Alignment"><option value="">Auto align</option><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option></select>
          <span class="osep"></span>
          <button class="btn sm" id="sSum" data-tip="Sum the column above">Σ Sum</button>
          <button class="ibtn" id="sSortA" aria-label="Sort rows A to Z by this column" data-tip="Sort A→Z">${ic('up')}</button><button class="ibtn" id="sSortZ" aria-label="Sort rows Z to A by this column" data-tip="Sort Z→A"><span style="display:inline-flex;transform:rotate(180deg)">${ic('up')}</span></button>
          <button class="ibtn" id="sChart" aria-label="Chart the selection" data-tip="Quick chart">${ic('activity')}</button>
          <span style="flex:1"></span>
          <button class="ibtn" id="sExport" aria-label="Export" data-tip="Export">${ic('more')}</button>
        </div>
        <div class="fbar"><span class="cname mono" id="sRef">A1</span><span class="fx-i">fx</span><input class="field mono" id="sF" aria-label="Formula or value" spellcheck="false" autocomplete="off"></div>
        <div class="gridwrap" id="sWrap" tabindex="0" role="grid" aria-label="Spreadsheet" aria-rowcount="${ROWS}" aria-colcount="${COLS}">
          <table class="sgridt"><thead><tr><th class="corner"></th>${Array.from({ length: COLS }, (_, c) => `<th scope="col">${colName(c)}</th>`).join('')}</tr></thead>
          <tbody>${Array.from({ length: ROWS }, (_, r) => `<tr><th scope="row">${r + 1}</th>${Array.from({ length: COLS }, (_, c) => `<td data-k="${refName(c, r)}" role="gridcell"></td>`).join('')}</tr>`).join('')}</tbody></table></div>
        <div class="ostatus"><span id="sName">Untitled — not saved yet</span><span style="flex:1"></span><span id="sStat" role="status"></span></div>
        <div class="schart" id="sChartBox" hidden role="dialog" aria-label="Chart"></div></div>`;
      const wrap = $('#sWrap', body), fx = $('#sF', body), td = k => wrap.querySelector(`td[data-k="${k}"]`);
      const cur = () => refName(sel.c, sel.r);
      const range = () => { const a = anchor || sel; return { c0: Math.min(a.c, sel.c), c1: Math.max(a.c, sel.c), r0: Math.min(a.r, sel.r), r1: Math.max(a.r, sel.r) }; };

      function recalc() {
        values = evaluate(cells);
        for (const el of wrap.querySelectorAll('td[data-k]')) {
          const k = el.dataset.k, v = values[k] ?? '', st = style[k] || {}, shown = FMT[st.fmt || 'general'](v);
          const s = typeof shown === 'boolean' ? (shown ? 'TRUE' : 'FALSE') : String(shown);
          if (el.textContent !== s) el.textContent = s;
          el.classList.toggle('b', !!st.b); el.classList.toggle('num', typeof v === 'number'); el.classList.toggle('err', typeof v === 'string' && v.startsWith('#'));
          el.style.textAlign = st.al || '';
        }
      }
      function paint() {
        wrap.querySelectorAll('.sel,.inrange').forEach(e => e.classList.remove('sel', 'inrange'));
        const R = range();
        if (anchor) for (let r = R.r0; r <= R.r1; r++) for (let c = R.c0; c <= R.c1; c++) td(refName(c, r))?.classList.add('inrange');
        const el = td(cur()); el.classList.add('sel'); wrap.setAttribute('aria-activedescendant', ''); el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        $('#sRef', body).textContent = anchor ? `${refName(R.c0, R.r0)}:${refName(R.c1, R.r1)}` : cur();
        if (!editing) fx.value = cells[cur()] ?? '';
        const st = style[cur()] || {}; $('#sFmt', body).value = st.fmt || 'general'; $('#sAlign', body).value = st.al || ''; $('#sBold', body).setAttribute('aria-pressed', String(!!st.b));
        const nums = []; for (let r = R.r0; r <= R.r1; r++) for (let c = R.c0; c <= R.c1; c++) { const v = values[refName(c, r)]; if (typeof v === 'number') nums.push(v); }
        $('#sStat', body).textContent = nums.length > 1 ? `Sum ${+nums.reduce((a, b) => a + b, 0).toFixed(4)} · Average ${+(nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(4)} · Count ${nums.length}` : `${cur()} ${typeof values[cur()] === 'number' ? '· number' : ''}`;
        $('#sName', body).textContent = path ? `${basename(path)}${dirty ? ' — saving…' : ' — saved'}` : 'Untitled — not saved yet';
      }
      function set(k, raw) { if (raw === '' || raw == null) delete cells[k]; else cells[k] = raw; changed(); }
      function changed() { dirty = true; recalc(); paint(); clearTimeout(timer); if (path) timer = setTimeout(() => save(), 1500); }
      function move(dc, dr, extend = false) { if (extend) anchor ||= { ...sel }; else anchor = null; sel = { c: Math.max(0, Math.min(COLS - 1, sel.c + dc)), r: Math.max(0, Math.min(ROWS - 1, sel.r + dr)) }; paint(); }
      function commit() { if (!editing) return; editing = false; set(cur(), fx.value); wrap.querySelector('td.editing')?.classList.remove('editing'); }
      function startEdit(initial) { editing = true; fx.value = initial ?? (cells[cur()] ?? ''); td(cur()).classList.add('editing'); fx.focus(); fx.setSelectionRange(fx.value.length, fx.value.length); }

      wrap.addEventListener('mousedown', e => { const el = e.target.closest('td[data-k]'); if (!el) return; commit(); const p = parseRef(el.dataset.k);
        if (e.shiftKey) { anchor ||= { ...sel }; sel = p; } else { anchor = null; sel = p; } paint(); wrap.focus(); e.preventDefault();
        const mv = ev => { const t = document.elementFromPoint(ev.clientX, ev.clientY)?.closest?.('td[data-k]'); if (t && t.dataset.k !== cur()) { anchor ||= p; sel = parseRef(t.dataset.k); paint(); } };
        addEventListener('mousemove', mv); addEventListener('mouseup', () => removeEventListener('mousemove', mv), { once: true }); });
      wrap.addEventListener('dblclick', e => { if (e.target.closest('td[data-k]')) startEdit(); });
      wrap.addEventListener('keydown', e => {
        const k = e.key, mod = e.ctrlKey || e.metaKey;
        if (mod && k.toLowerCase() === 'b') { e.preventDefault(); $('#sBold', body).click(); return; }
        if (mod && k.toLowerCase() === 'c') { e.preventDefault(); const R = range(), rows = []; for (let r = R.r0; r <= R.r1; r++) { const row = []; for (let c = R.c0; c <= R.c1; c++) row.push(values[refName(c, r)] ?? ''); rows.push(row.join('\t')); } ctx.copyText(rows.join('\n'), 'Cells copied'); return; }
        if (mod && k.toLowerCase() === 'v') { e.preventDefault(); navigator.clipboard?.readText().then(t => { t.replace(/\r/g, '').split('\n').forEach((line, dr) => line.split('\t').forEach((v, dc) => { if (sel.c + dc < COLS && sel.r + dr < ROWS) { const kk = refName(sel.c + dc, sel.r + dr); if (v === '') delete cells[kk]; else cells[kk] = v; } })); changed(); }, () => ctx.toast('Paste needs clipboard permission — use Ctrl V in the formula bar', { icon: 'info' })); return; }
        if (k === 'ArrowUp') { e.preventDefault(); move(0, -1, e.shiftKey); } else if (k === 'ArrowDown') { e.preventDefault(); move(0, 1, e.shiftKey); }
        else if (k === 'ArrowLeft') { e.preventDefault(); move(-1, 0, e.shiftKey); } else if (k === 'ArrowRight') { e.preventDefault(); move(1, 0, e.shiftKey); }
        else if (k === 'Tab') { e.preventDefault(); move(e.shiftKey ? -1 : 1, 0); } else if (k === 'Enter' || k === 'F2') { e.preventDefault(); startEdit(); }
        else if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); const R = range(); for (let r = R.r0; r <= R.r1; r++) for (let c = R.c0; c <= R.c1; c++) delete cells[refName(c, r)]; changed(); }
        else if (k.length === 1 && !mod && !e.altKey) { e.preventDefault(); startEdit(k); }
      });
      fx.addEventListener('focus', () => { if (!editing) { editing = true; td(cur()).classList.add('editing'); } });
      fx.addEventListener('keydown', e => {
        if (e.key === 'Enter') { e.preventDefault(); commit(); move(0, e.shiftKey ? -1 : 1); wrap.focus(); }
        else if (e.key === 'Tab') { e.preventDefault(); commit(); move(e.shiftKey ? -1 : 1, 0); wrap.focus(); }
        else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); editing = false; td(cur()).classList.remove('editing'); fx.value = cells[cur()] ?? ''; wrap.focus(); }
      });
      fx.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== fx) commit(); }, 0));

      const eachSel = f => { const R = range(); for (let r = R.r0; r <= R.r1; r++) for (let c = R.c0; c <= R.c1; c++) { const k = refName(c, r); style[k] = f({ ...(style[k] || {}) }); } changed(); };
      $('#sBold', body).onclick = () => { const on = !(style[cur()] || {}).b; eachSel(s => ({ ...s, b: on })); wrap.focus(); };
      $('#sFmt', body).onchange = e => { eachSel(s => ({ ...s, fmt: e.target.value })); wrap.focus(); };
      $('#sAlign', body).onchange = e => { eachSel(s => ({ ...s, al: e.target.value })); wrap.focus(); };
      $('#sSum', body).onclick = () => { let r0 = sel.r - 1; while (r0 >= 0 && typeof values[refName(sel.c, r0)] === 'number') r0--; if (r0 === sel.r - 1) { ctx.toast('Put the cursor under a column of numbers', { icon: 'info' }); return; } set(cur(), `=SUM(${refName(sel.c, r0 + 1)}:${refName(sel.c, sel.r - 1)})`); wrap.focus(); };
      const sort = dir => { const used = Object.keys(cells).map(parseRef); if (!used.length) return; const maxR = Math.max(...used.map(p => p.r)), hdr = typeof values[refName(sel.c, 0)] === 'string' && values[refName(sel.c, 1)] !== undefined && typeof values[refName(sel.c, 1)] !== typeof values[refName(sel.c, 0)] ? 1 : 0;
        if (Object.values(cells).some(v => String(v).startsWith('='))) { ctx.toast('Sorting is off for sheets with formulas, so references don’t break', { icon: 'info' }); return; }
        const rows = []; for (let r = hdr; r <= maxR; r++) rows.push(Array.from({ length: COLS }, (_, c) => [cells[refName(c, r)], style[refName(c, r)]]));
        rows.sort((a, b) => { const x = a[sel.c][0] ?? '', y = b[sel.c][0] ?? ''; const nx = +x, ny = +y; const cmp = x === '' ? 1 : y === '' ? -1 : !isNaN(nx) && !isNaN(ny) ? nx - ny : String(x).localeCompare(String(y)); return dir * cmp; });
        rows.forEach((row, i) => row.forEach(([v, s], c) => { const k = refName(c, i + hdr); if (v == null) delete cells[k]; else cells[k] = v; if (s) style[k] = s; else delete style[k]; }));
        changed(); announce('Sorted'); };
      $('#sSortA', body).onclick = () => sort(1); $('#sSortZ', body).onclick = () => sort(-1);
      $('#sChart', body).onclick = () => {
        const box = $('#sChartBox', body), R = range(), pts = [];
        for (let r = R.r0; r <= R.r1; r++) for (let c = R.c0; c <= R.c1; c++) { const v = values[refName(c, r)]; if (typeof v === 'number') pts.push({ v, l: R.c1 > R.c0 && c === R.c1 ? String(values[refName(R.c0, r)] ?? refName(c, r)) : refName(c, r) }); }
        if (!pts.length) { ctx.toast('Select some numbers first (drag across cells)', { icon: 'info' }); return; }
        const max = Math.max(...pts.map(p => Math.abs(p.v)), 1), W = 460, H = 220, bw = Math.max(6, Math.min(48, (W - 40) / pts.length - 6));
        box.innerHTML = `<div class="row" style="justify-content:space-between"><b>Chart of ${esc($('#sRef', body).textContent)}</b><button class="ibtn" id="sChX" aria-label="Close chart">${ic('x')}</button></div>
          <svg viewBox="0 0 ${W} ${H + 30}" width="100%" role="img" aria-label="Bar chart">${pts.map((p, i) => { const h = Math.abs(p.v) / max * (H - 20), x = 30 + i * ((W - 40) / pts.length); return `<rect x="${x}" y="${H - h}" width="${bw}" height="${h}" fill="currentColor" opacity=".85"><title>${esc(p.l)}: ${p.v}</title></rect><text x="${x + bw / 2}" y="${H + 14}" font-size="10" text-anchor="middle" fill="currentColor" opacity=".7">${esc(p.l.slice(0, 8))}</text>`; }).join('')}<line x1="26" y1="${H}" x2="${W}" y2="${H}" stroke="currentColor" opacity=".4"/></svg>`;
        box.hidden = false; $('#sChX', box).onclick = () => { box.hidden = true; wrap.focus(); }; $('#sChX', box).focus();
      };
      async function save(as = false) {
        if (!path || as) { const n = await ctx.promptText('Save as', 'Budget.xlsx'); if (!n) return; path = (n.includes('/') ? n : `/Documents/${n}`).replace(/(\.xlsx)?$/i, '.xlsx'); }
        try { await ctx.vfs.write(path, new Blob([cellsToXlsx(cells, values, sheetName)])); dirty = false; paint(); announce('Saved'); } catch (e) { ctx.toast('Couldn’t save: ' + e.message, { icon: 'info' }); }
      }
      async function open(p) {
        try {
          const ext = p.split('.').pop().toLowerCase(), blob = await ctx.vfs.readBlob(p);
          if (ext === 'xlsx') { const r = xlsxToCells(await unzip(await blob.arrayBuffer())); cells = r.cells; sheetName = r.name; path = p; }
          else if (ext === 'csv' || ext === 'tsv') { cells = {}; const t = await blob.text(); (ext === 'tsv' ? t.split('\n').map(l => l.split('\t')) : fromCSV(t)).forEach((row, r) => row.forEach((v, c) => { if (v !== '' && c < COLS && r < ROWS) cells[refName(c, r)] = v; })); path = null; ctx.toast('Opened a copy — Save keeps it as an Excel file', { icon: 'grid' }); }
          else throw new Error('Sheets opens .xlsx, .csv and .tsv files.');
          style = {}; dirty = false; sel = { c: 0, r: 0 }; anchor = null; recalc(); paint();
        } catch (e) { ctx.toast('Couldn’t open: ' + e.message, { icon: 'info' }); }
      }
      $('#sNew', body).onclick = async () => { if (dirty && !path && Object.keys(cells).length && !(await ctx.confirm('Start a new sheet?', 'This one isn’t saved yet.', 'Discard'))) return; cells = {}; style = {}; path = null; dirty = false; recalc(); paint(); };
      $('#sOpen', body).onclick = async () => { const p = await ctx.promptText('Open (path) — .xlsx or .csv', '/Documents/'); if (p) open(p.trim()); };
      $('#sSave', body).onclick = () => save(!path);
      $('#sExport', body).onclick = e => { const r = e.currentTarget.getBoundingClientRect(); const grid = () => { const used = Object.keys(cells).map(parseRef); const mr = Math.max(0, ...used.map(p => p.r)), mc = Math.max(0, ...used.map(p => p.c)); return Array.from({ length: mr + 1 }, (_, r) => Array.from({ length: mc + 1 }, (_, c) => values[refName(c, r)] ?? '')); };
        ctx.menu.open([
          { label: 'Save a copy as Excel (.xlsx)', icon: 'download', run: () => save(true) },
          { label: 'Download .xlsx to this computer', icon: 'download', run: () => dl(new Blob([cellsToXlsx(cells, values, sheetName)]), (path ? basename(path) : 'Sheet.xlsx')) },
          { label: 'Save values as CSV', icon: 'file', run: async () => { const n = await ctx.promptText('Save as', 'Sheet.csv'); if (n) { const p = await ctx.vfs.write(n.includes('/') ? n : `/Documents/${n}`, toCSV(grid()), { overwrite: false }); ctx.toast(`Saved ${basename(p)}`, { icon: 'download' }); } } },
        ], r.right - 240, r.bottom + 4, { label: 'Export' }); };
      body.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); commit(); save(e.shiftKey || !path); } if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'o') { e.preventDefault(); $('#sOpen', body).click(); } });
      if (typeof arg === 'string' && arg) open(arg); else { recalc(); paint(); }
      setTimeout(() => wrap.focus(), 50);
      return { arg: p => typeof p === 'string' && open(p), unmount: () => { clearTimeout(timer); if (dirty && path) save(); } };
    },
  };
}
