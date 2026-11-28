// YUKI Write — a word processor that saves real Word (.docx) files.
import { $, $$, esc } from '../core/dom.js';
import { ic } from '../core/icons.js';
import { announce } from '../core/a11y.js';
import { basename, dirname } from '../core/vfs.js';
import { blocksToDocx, docxToBlocks } from '../core/office.js';
import { unzip, text } from '../core/zip.js';

export const dl = (blob, fn) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = fn; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 3000); };
const TAG = { H1: 'h1', H2: 'h2', H3: 'h3', BLOCKQUOTE: 'quote', P: 'p', DIV: 'p' };
/** Editor DOM → blocks (the model behind .docx). */
export function domToBlocks(root) {
  const out = [];
  const runs = (node, f = {}, acc = []) => {
    for (const n of node.childNodes) {
      if (n.nodeType === 3) { if (n.data) acc.push({ t: n.data, ...f }); continue; }
      if (n.nodeType !== 1) continue;
      if (n.tagName === 'BR') { acc.push({ t: '\n', ...f }); continue; }
      const st = n.style || {}, g = { ...f,
        b: f.b || /^(B|STRONG)$/.test(n.tagName) || +st.fontWeight >= 600 || st.fontWeight === 'bold',
        i: f.i || /^(I|EM)$/.test(n.tagName) || st.fontStyle === 'italic',
        u: f.u || n.tagName === 'U' || /underline/.test(st.textDecoration || ''),
        s: f.s || /^(S|STRIKE|DEL)$/.test(n.tagName) || /line-through/.test(st.textDecoration || '') };
      runs(n, Object.fromEntries(Object.entries(g).filter(([, v]) => v)), acc);
    }
    return acc;
  };
  for (const el of root.children) {
    const align = el.style?.textAlign || (el.getAttribute?.('align') || '');
    if (el.tagName === 'UL' || el.tagName === 'OL') { for (const li of el.querySelectorAll(':scope > li')) out.push({ type: el.tagName === 'UL' ? 'li' : 'oli', runs: runs(li) }); continue; }
    if (el.tagName === 'TABLE') { out.push({ type: 'table', rows: [...el.rows].map(r => [...r.cells].map(c => c.innerText.trim())) }); continue; }
    if (el.tagName === 'IMG' || el.querySelector?.('img')) { out.push({ type: 'p', runs: [{ t: '[picture]', i: true }] }); continue; }
    const b = { type: TAG[el.tagName] || 'p', runs: runs(el) }; if (align && align !== 'left' && align !== 'start') b.align = align;
    out.push(b);
  }
  return out;
}
export function blocksToHtml(blocks) {
  const r = rs => (rs || []).map(x => { let h = esc(x.t).replace(/\n/g, '<br>').replace(/\t/g, '&emsp;'); if (x.b) h = `<b>${h}</b>`; if (x.i) h = `<i>${h}</i>`; if (x.u) h = `<u>${h}</u>`; if (x.s) h = `<s>${h}</s>`; return h; }).join('') || '<br>';
  let html = '', list = null;
  for (const b of blocks) {
    const lt = b.type === 'li' ? 'ul' : b.type === 'oli' ? 'ol' : null;
    if (list && lt !== list) { html += `</${list}>`; list = null; }
    if (lt) { if (!list) { html += `<${lt}>`; list = lt; } html += `<li>${r(b.runs)}</li>`; continue; }
    const st = b.align ? ` style="text-align:${b.align}"` : '';
    if (b.type === 'table') html += `<table>${b.rows.map(row => `<tr>${row.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</table>`;
    else html += `<${b.type === 'quote' ? 'blockquote' : b.type}${st}>${r(b.runs)}</${b.type === 'quote' ? 'blockquote' : b.type}>`;
  }
  return html + (list ? `</${list}>` : '');
}
const toMd = blocks => blocks.map(b => { const t = (b.runs || []).map(r => { let s = r.t; if (r.b) s = `**${s}**`; if (r.i) s = `*${s}*`; return s; }).join('');
  return b.type === 'h1' ? `# ${t}` : b.type === 'h2' ? `## ${t}` : b.type === 'h3' ? `### ${t}` : b.type === 'li' ? `- ${t}` : b.type === 'oli' ? `1. ${t}` : b.type === 'quote' ? `> ${t}` : b.type === 'table' ? b.rows.map((r, i) => `| ${r.join(' | ')} |` + (i ? '' : `\n|${r.map(() => ' --- ').join('|')}|`)).join('\n') : t; }).join('\n\n');
const fromMd = md => md.split(/\n{2,}|\n(?=[-*#>] |\d+\. )/).map(l => l.replace(/\n/g, ' ').trim()).filter(Boolean).map(l => {
  const m = /^(#{1,3}) (.*)/.exec(l); const runs = t => t.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/).filter(Boolean).map(s => s.startsWith('**') ? { t: s.slice(2, -2), b: true } : s.startsWith('*') && s.length > 2 ? { t: s.slice(1, -1), i: true } : { t: s });
  if (m) return { type: 'h' + m[1].length, runs: runs(m[2]) };
  if (/^[-*] /.test(l)) return { type: 'li', runs: runs(l.slice(2)) }; if (/^\d+\. /.test(l)) return { type: 'oli', runs: runs(l.replace(/^\d+\. /, '')) };
  if (l.startsWith('> ')) return { type: 'quote', runs: runs(l.slice(2)) }; return { type: 'p', runs: runs(l) }; });

export function writeApp(ctx) {
  return {
    name: 'Write', icon: 'note', w: 1000, h: 720,
    mount(body, { arg } = {}) {
      let path = null, dirty = false, timer = 0, focus = false;
      const B = (id, icon, label, key = '') => `<button class="ibtn" id="${id}" aria-label="${label}" data-tip="${label}${key ? ' · ' + key : ''}">${ic(icon)}</button>`;
      const F = (cmd, label, txt, key = '') => `<button class="ibtn fmt" data-cmd="${cmd}" aria-label="${label}" data-tip="${label}${key ? ' · ' + key : ''}"><span class="fx">${txt}</span></button>`;
      body.innerHTML = `<div class="office write">
        <div class="otbar" role="toolbar" aria-label="Write tools">
          ${B('wNew', 'plus', 'New document', 'Ctrl N')}${B('wOpen', 'folder', 'Open', 'Ctrl O')}${B('wSave', 'download', 'Save as Word (.docx)', 'Ctrl S')}
          <span class="osep"></span>
          <select class="field sm" id="wStyle" aria-label="Paragraph style"><option value="p">Normal</option><option value="h1">Title</option><option value="h2">Heading</option><option value="h3">Subheading</option><option value="blockquote">Quote</option></select>
          ${F('bold', 'Bold', '<b>B</b>', 'Ctrl B')}${F('italic', 'Italic', '<i>I</i>', 'Ctrl I')}${F('underline', 'Underline', '<u>U</u>', 'Ctrl U')}${F('strikeThrough', 'Strikethrough', '<s>S</s>')}
          <span class="osep"></span>
          ${F('insertUnorderedList', 'Bulleted list', '•≡')}${F('insertOrderedList', 'Numbered list', '1≡')}
          ${F('justifyLeft', 'Align left', '⇤')}${F('justifyCenter', 'Center', '↔')}${F('justifyRight', 'Align right', '⇥')}${F('justifyFull', 'Justify', '☰')}
          <span class="osep"></span>
          ${B('wTable', 'grid', 'Insert table')}${B('wLink', 'link', 'Insert link', 'Ctrl Shift K')}${B('wFind', 'search', 'Find and replace', 'Ctrl F')}
          <span style="flex:1"></span>
          ${B('wOutline', 'layers', 'Outline')}${B('wFocus', 'eye', 'Focus mode')}${B('wExport', 'more', 'Export')}
        </div>
        <div class="ofind" id="wFindBar" hidden><input class="field sm" id="wQ" placeholder="Find" aria-label="Find"><input class="field sm" id="wR" placeholder="Replace with" aria-label="Replace with"><button class="btn sm" id="wRAll">Replace all</button><span class="faint small" id="wHits" role="status"></span><button class="ibtn" id="wFindX" aria-label="Close find">${ic('x')}</button></div>
        <div class="obody"><nav class="ooutline" id="wOut" aria-label="Outline" hidden></nav>
          <div class="odesk" id="wDesk"><article class="wpage" id="wPage" contenteditable="true" spellcheck="true" role="textbox" aria-multiline="true" aria-label="Document"><h1>Untitled</h1><p><br></p></article></div></div>
        <div class="ostatus"><span id="wName">Untitled — not saved yet</span><span style="flex:1"></span><span id="wCount" role="status"></span></div></div>`;
      const page = $('#wPage', body);
      const blocks = () => domToBlocks(page);
      const title = () => (page.querySelector('h1,h2,p')?.innerText.trim() || 'Untitled').slice(0, 60).replace(/[\\/:*?"<>|]/g, '_');
      function status() {
        const t = page.innerText.trim(), words = t ? t.split(/\s+/).length : 0;
        $('#wCount', body).textContent = `${words} word${words === 1 ? '' : 's'} · ${t.length} characters · ${Math.max(1, Math.round(words / 230))} min read`;
        $('#wName', body).textContent = path ? `${basename(path)}${dirty ? ' — saving…' : ' — saved'}` : 'Untitled — not saved yet';
        outline();
      }
      function outline() {
        const o = $('#wOut', body); if (o.hidden) return;
        const hs = [...page.querySelectorAll('h1,h2,h3')];
        o.innerHTML = `<h3 class="label">Outline</h3>${hs.length ? hs.map((h, i) => `<button class="item lv${h.tagName[1]}" data-h="${i}">${esc(h.innerText.trim() || '(empty heading)')}</button>`).join('') : '<p class="faint small">Headings show up here.</p>'}`;
        $$('[data-h]', o).forEach(b => (b.onclick = () => hs[+b.dataset.h].scrollIntoView({ behavior: 'smooth', block: 'start' })));
      }
      async function save(as = false) {
        if (!path || as) { const n = await ctx.promptText('Save as', `${title()}.docx`); if (!n) return; path = (n.includes('/') ? n : `/Documents/${n}`).replace(/(\.docx)?$/i, '.docx'); }
        try { await ctx.vfs.write(path, new Blob([blocksToDocx(blocks(), title())], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })); dirty = false; status(); announce('Saved'); }
        catch (e) { ctx.toast('Couldn’t save: ' + e.message, { icon: 'info' }); }
      }
      async function open(p) {
        try {
          const ext = p.split('.').pop().toLowerCase(), blob = await ctx.vfs.readBlob(p);
          if (ext === 'docx') { const z = await unzip(await blob.arrayBuffer()), d = z.get('word/document.xml'); if (!d) throw new Error('This isn’t a Word document.'); page.innerHTML = blocksToHtml(docxToBlocks(text(d))) || '<p><br></p>'; }
          else if (ext === 'md') page.innerHTML = blocksToHtml(fromMd(await blob.text()));
          else if (ext === 'html' || ext === 'htm') { const doc = new DOMParser().parseFromString(await blob.text(), 'text/html'); doc.querySelectorAll('script,style,iframe,object,embed').forEach(n => n.remove()); doc.querySelectorAll('*').forEach(n => [...n.attributes].forEach(a => /^on|^src$|^href$/i.test(a.name) && !/^https?:/i.test(a.value) && n.removeAttribute(a.name))); page.innerHTML = doc.body.innerHTML; }
          else page.innerHTML = (await blob.text()).split(/\n{2,}/).map(p => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('');
          path = ext === 'docx' ? p : null; dirty = false; if (!path) ctx.toast('Opened a copy — Save keeps it as a Word file', { icon: 'note' }); status();
        } catch (e) { ctx.toast('Couldn’t open: ' + e.message, { icon: 'info' }); }
      }
      const exec = (c, v = null) => { page.focus(); document.execCommand(c, false, v); changed(); };
      function changed() { dirty = true; status(); clearTimeout(timer); if (path) timer = setTimeout(() => save(), 1500); }
      page.addEventListener('input', changed);
      page.addEventListener('paste', e => { const h = e.clipboardData?.getData('text/html'); if (!h) return; e.preventDefault();
        const doc = new DOMParser().parseFromString(h, 'text/html'); doc.querySelectorAll('script,style,meta,link,iframe,object').forEach(n => n.remove());
        doc.querySelectorAll('*').forEach(n => [...n.attributes].forEach(a => !['href', 'colspan', 'rowspan'].includes(a.name) && n.removeAttribute(a.name)));
        document.execCommand('insertHTML', false, doc.body.innerHTML); });
      $$('[data-cmd]', body).forEach(b => (b.onclick = () => exec(b.dataset.cmd)));
      $('#wStyle', body).onchange = e => { exec('formatBlock', e.target.value); e.target.value = 'p'; };
      $('#wNew', body).onclick = async () => { if (dirty && !path && !(await ctx.confirm('Start a new document?', 'This one isn’t saved yet.', 'Discard'))) return; path = null; page.innerHTML = '<h1>Untitled</h1><p><br></p>'; dirty = false; status(); page.focus(); };
      $('#wOpen', body).onclick = async () => { const p = await ctx.promptText('Open (path) — .docx, .md, .txt or .html', '/Documents/'); if (p) open(p.trim()); };
      $('#wSave', body).onclick = () => save(!path);
      $('#wTable', body).onclick = () => exec('insertHTML', `<table>${'<tr>' + '<td><br></td>'.repeat(3) + '</tr>'}${('<tr>' + '<td><br></td>'.repeat(3) + '</tr>').repeat(2)}</table><p><br></p>`);
      $('#wLink', body).onclick = async () => { const u = await ctx.promptText('Link address', 'https://'); if (u && /^https?:\/\//i.test(u)) exec('createLink', u); };
      $('#wOutline', body).onclick = () => { const o = $('#wOut', body); o.hidden = !o.hidden; outline(); };
      $('#wFocus', body).onclick = () => { focus = !focus; body.querySelector('.office').classList.toggle('focus', focus); announce(focus ? 'Focus mode on' : 'Focus mode off'); };
      $('#wFind', body).onclick = () => { const f = $('#wFindBar', body); f.hidden = !f.hidden; if (!f.hidden) $('#wQ', body).focus(); };
      $('#wFindX', body).onclick = () => ($('#wFindBar', body).hidden = true);
      $('#wQ', body).oninput = e => { const q = e.target.value; $('#wHits', body).textContent = q ? `${page.innerText.split(q).length - 1} found` : ''; if (q) window.find?.(q, false, false, true); };
      $('#wRAll', body).onclick = () => { const q = $('#wQ', body).value, r = $('#wR', body).value; if (!q) return; let n = 0;
        const w = document.createTreeWalker(page, NodeFilter.SHOW_TEXT); for (let t; (t = w.nextNode());) if (t.data.includes(q)) { n += t.data.split(q).length - 1; t.data = t.data.split(q).join(r); }
        $('#wHits', body).textContent = `Replaced ${n}`; changed(); };
      $('#wExport', body).onclick = e => { const r = e.currentTarget.getBoundingClientRect(); ctx.menu.open([
        { label: 'Save a copy as Word (.docx)', icon: 'download', run: () => save(true) },
        { label: 'Download .docx to this computer', icon: 'download', run: () => dl(new Blob([blocksToDocx(blocks(), title())]), `${title()}.docx`) },
        { label: 'Markdown (.md)', icon: 'code', run: async () => { const n = await ctx.promptText('Save as', `${title()}.md`); if (n) { const p = await ctx.vfs.write(n.includes('/') ? n : `/Documents/${n}`, toMd(blocks()), { overwrite: false }); ctx.toast(`Saved ${basename(p)}`, { icon: 'download' }); } } },
        { label: 'Web page (.html)', icon: 'globe', run: async () => { const n = await ctx.promptText('Save as', `${title()}.html`); if (n) { const p = await ctx.vfs.write(n.includes('/') ? n : `/Documents/${n}`, `<!doctype html><meta charset="utf-8"><title>${esc(title())}</title><body style="font:16px/1.6 system-ui;max-width:720px;margin:40px auto">${page.innerHTML}`, { overwrite: false }); ctx.toast(`Saved ${basename(p)}`, { icon: 'download' }); } } },
        { label: 'PDF or print…', icon: 'file', run: () => { const w = window.open('', '_blank'); if (!w) return ctx.toast('Your browser blocked the print window', { icon: 'info' }); w.document.write(`<!doctype html><title>${esc(title())}</title><body style="font:12pt/1.6 Georgia,serif;margin:2cm">${page.innerHTML}<script>onload=()=>print()<\/script>`); w.document.close(); } },
      ], r.right - 220, r.bottom + 4, { label: 'Export' }); };
      body.addEventListener('keydown', e => {
        if (!(e.ctrlKey || e.metaKey)) return; const k = e.key.toLowerCase();
        if (k === 's') { e.preventDefault(); save(e.shiftKey || !path); } else if (k === 'o') { e.preventDefault(); $('#wOpen', body).click(); } else if (k === 'f') { e.preventDefault(); $('#wFind', body).click(); } else if (k === 'k' && e.shiftKey) { e.preventDefault(); e.stopPropagation(); $('#wLink', body).click(); }   // plain Ctrl K stays Yuki Command
        else if (k === 'n') { e.preventDefault(); $('#wNew', body).click(); }
      });
      if (typeof arg === 'string' && arg) open(arg);
      status(); setTimeout(() => page.focus(), 50);
      return { arg: p => typeof p === 'string' && open(p), unmount: () => { clearTimeout(timer); if (dirty && path) save(); } };
    },
  };
}
