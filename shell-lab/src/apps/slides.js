// YUKI Slides — presentations with manga-panel themes, a real presenter view, and PDF export.
import { $, $$, esc } from '../core/dom.js';
import { ic } from '../core/icons.js';
import { announce } from '../core/a11y.js';
import { basename } from '../core/vfs.js';

export const LAYOUTS = { title: 'Title', content: 'Title + points', two: 'Two columns', section: 'Section', quote: 'Quote', big: 'Big number' };
export const THEMES = { ink: 'Ink (white on black)', paper: 'Paper (black on white)', tone: 'Screentone', speed: 'Speed lines' };
export const newDeck = () => ({ v: 1, theme: 'ink', slides: [{ layout: 'title', title: 'Your big idea', body: 'One line that says why it matters', notes: '' }] });
/** Validate untrusted deck JSON. */
export function cleanDeck(d) {
  if (!d || !Array.isArray(d.slides)) throw new Error('This isn’t a YUKI Slides file.');
  const s = v => String(v ?? '').slice(0, 5000);
  return { v: 1, theme: THEMES[d.theme] ? d.theme : 'ink', slides: d.slides.slice(0, 300).map(x => ({ layout: LAYOUTS[x.layout] ? x.layout : 'content', title: s(x.title), body: s(x.body), body2: s(x.body2), notes: s(x.notes) })) };
}
/** One slide → HTML (shared by editor, thumbnails, presenter and PDF). */
export function slideHtml(sl, theme, edit = false) {
  const ce = f => edit ? ` contenteditable="true" data-f="${f}" spellcheck="true" role="textbox" aria-label="${f === 'title' ? 'Slide title' : f === 'body2' ? 'Right column' : 'Slide text'}"` : '';
  const pts = t => esc(t).split('\n').filter(l => l.trim()).map(l => `<li>${l}</li>`).join('');
  const L = sl.layout, inner =
    L === 'title' ? `<h1${ce('title')}>${esc(sl.title)}</h1><p class="sub"${ce('body')}>${esc(sl.body)}</p>` :
    L === 'section' ? `<span class="kick">Part</span><h1${ce('title')}>${esc(sl.title)}</h1>` :
    L === 'quote' ? `<blockquote${ce('body')}>${esc(sl.body)}</blockquote><p class="sub"${ce('title')}>${esc(sl.title)}</p>` :
    L === 'big' ? `<div class="bign"${ce('title')}>${esc(sl.title)}</div><p class="sub"${ce('body')}>${esc(sl.body)}</p>` :
    L === 'two' ? `<h2${ce('title')}>${esc(sl.title)}</h2><div class="cols">${edit ? `<div class="pts"${ce('body')}>${esc(sl.body)}</div><div class="pts"${ce('body2')}>${esc(sl.body2 || '')}</div>` : `<ul>${pts(sl.body)}</ul><ul>${pts(sl.body2 || '')}</ul>`}</div>` :
    `<h2${ce('title')}>${esc(sl.title)}</h2>${edit ? `<div class="pts"${ce('body')}>${esc(sl.body)}</div>` : `<ul>${pts(sl.body)}</ul>`}`;
  return `<div class="yslide th-${theme} ly-${L}">${inner}</div>`;
}

export function slidesApp(ctx) {
  return {
    name: 'Slides', icon: 'film', w: 1100, h: 720,
    mount(body, { arg } = {}) {
      let deck = newDeck(), cur = 0, path = null, dirty = false, timer = 0;
      body.innerHTML = `<div class="office slides">
        <div class="otbar" role="toolbar" aria-label="Slides tools">
          <button class="ibtn" id="pNew" aria-label="New presentation" data-tip="New">${ic('plus')}</button><button class="ibtn" id="pOpen" aria-label="Open" data-tip="Open .yslides">${ic('folder')}</button><button class="ibtn" id="pSave" aria-label="Save" data-tip="Save · Ctrl S">${ic('download')}</button>
          <span class="osep"></span>
          <button class="btn sm" id="pAdd">${ic('plus')}New slide</button>
          <select class="field sm" id="pLayout" aria-label="Layout">${Object.entries(LAYOUTS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
          <select class="field sm" id="pTheme" aria-label="Theme">${Object.entries(THEMES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
          <button class="ibtn" id="pDup" aria-label="Duplicate slide" data-tip="Duplicate">${ic('copy')}</button><button class="ibtn" id="pUp" aria-label="Move slide up" data-tip="Move up">${ic('up')}</button><button class="ibtn" id="pDel" aria-label="Delete slide" data-tip="Delete slide">${ic('trash')}</button>
          <span style="flex:1"></span>
          <button class="ibtn" id="pExport" aria-label="Export" data-tip="Export">${ic('more')}</button>
          <button class="btn sm pri" id="pPlay">${ic('play')}Present</button>
        </div>
        <div class="obody"><nav class="sthumbs" id="pThumbs" aria-label="Slides"></nav>
          <div class="pstage"><div class="pcanvas" id="pCanvas"></div><textarea class="field pnotes" id="pNotes" placeholder="Speaker notes — only you see these while presenting" aria-label="Speaker notes"></textarea></div></div>
        <div class="ostatus"><span id="pName">Untitled — not saved yet</span><span style="flex:1"></span><span id="pCount" role="status"></span></div></div>`;
      const canvas = $('#pCanvas', body);
      function draw() {
        const sl = deck.slides[cur];
        $('#pThumbs', body).innerHTML = deck.slides.map((s, i) => `<button class="sthumb${i === cur ? ' on' : ''}" data-i="${i}" aria-label="Slide ${i + 1}: ${esc(s.title || LAYOUTS[s.layout])}" aria-current="${i === cur}"><span class="tn">${i + 1}</span><span class="tmini">${slideHtml(s, deck.theme)}</span></button>`).join('');
        $$('[data-i]', body).forEach(b => (b.onclick = () => { cur = +b.dataset.i; draw(); }));
        canvas.innerHTML = slideHtml(sl, deck.theme, true);
        $$('[data-f]', canvas).forEach(el => {
          el.addEventListener('input', () => { sl[el.dataset.f] = el.innerText.replace(/\n{3,}/g, '\n\n'); changed(false); });
          el.addEventListener('paste', e => { e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain')); });
        });
        $('#pLayout', body).value = sl.layout; $('#pTheme', body).value = deck.theme; $('#pNotes', body).value = sl.notes || '';
        $('#pCount', body).textContent = `Slide ${cur + 1} of ${deck.slides.length}`; status();
      }
      const status = () => ($('#pName', body).textContent = path ? `${basename(path)}${dirty ? ' — saving…' : ' — saved'}` : 'Untitled — not saved yet');
      function changed(redraw = true) { dirty = true; if (redraw) draw(); else { const t = $(`.sthumb[data-i="${cur}"] .tmini`, body); if (t) t.innerHTML = slideHtml(deck.slides[cur], deck.theme); status(); } clearTimeout(timer); if (path) timer = setTimeout(() => save(), 1500); }
      async function save(as = false) {
        if (!path || as) { const n = await ctx.promptText('Save as', `${(deck.slides[0].title || 'Presentation').slice(0, 40).replace(/[\\/:*?"<>|]/g, '_')}.yslides`); if (!n) return; path = (n.includes('/') ? n : `/Documents/${n}`).replace(/(\.yslides)?$/i, '.yslides'); }
        try { await ctx.vfs.write(path, JSON.stringify(deck)); dirty = false; status(); announce('Saved'); } catch (e) { ctx.toast('Couldn’t save: ' + e.message, { icon: 'info' }); }
      }
      async function open(p) { try { deck = cleanDeck(JSON.parse(await ctx.vfs.readText(p))); path = p; cur = 0; dirty = false; draw(); } catch (e) { ctx.toast('Couldn’t open: ' + e.message, { icon: 'info' }); } }
      $('#pNotes', body).oninput = e => { deck.slides[cur].notes = e.target.value; changed(false); };
      $('#pAdd', body).onclick = () => { deck.slides.splice(cur + 1, 0, { layout: 'content', title: 'New slide', body: 'First point\nSecond point', notes: '' }); cur++; changed(); $('[data-f="title"]', canvas)?.focus(); };
      $('#pDup', body).onclick = () => { deck.slides.splice(cur + 1, 0, { ...deck.slides[cur] }); cur++; changed(); };
      $('#pUp', body).onclick = () => { if (!cur) return; [deck.slides[cur - 1], deck.slides[cur]] = [deck.slides[cur], deck.slides[cur - 1]]; cur--; changed(); };
      $('#pDel', body).onclick = async () => { if (deck.slides.length === 1) { ctx.toast('A presentation needs at least one slide', { icon: 'info' }); return; }
        if (!(await ctx.confirm(`Delete slide ${cur + 1}?`, `“${deck.slides[cur].title || 'Untitled'}” and its notes will be removed.`, 'Delete'))) return;
        deck.slides.splice(cur, 1); cur = Math.min(cur, deck.slides.length - 1); changed(); announce('Slide deleted'); };
      $('#pLayout', body).onchange = e => { deck.slides[cur].layout = e.target.value; changed(); };
      $('#pTheme', body).onchange = e => { deck.theme = e.target.value; changed(); };
      $('#pNew', body).onclick = async () => { if (dirty && !path && !(await ctx.confirm('Start a new presentation?', 'This one isn’t saved yet.', 'Discard'))) return; deck = newDeck(); cur = 0; path = null; dirty = false; draw(); };
      $('#pOpen', body).onclick = async () => { const p = await ctx.promptText('Open (path) — .yslides', '/Documents/'); if (p) open(p.trim()); };
      $('#pSave', body).onclick = () => save(!path);
      $('#pExport', body).onclick = e => { const r = e.currentTarget.getBoundingClientRect(); ctx.menu.open([
        { label: 'PDF or print (one slide per page)…', icon: 'file', run: () => { const w = window.open('', '_blank'); if (!w) return ctx.toast('Your browser blocked the print window', { icon: 'info' });
          const css = [...document.styleSheets].map(s => { try { return [...s.cssRules].map(r => r.cssText).join('\n'); } catch { return ''; } }).join('\n');
          w.document.write(`<!doctype html><title>Slides</title><style>${css}@page{size:13.333in 7.5in;margin:0}body{margin:0;background:#fff}.pg{width:13.333in;height:7.5in;page-break-after:always;container-type:size}.pg .yslide{width:100%;height:100%;border-radius:0}</style>${deck.slides.map(s => `<div class="pg">${slideHtml(s, deck.theme)}</div>`).join('')}<script>onload=()=>print()<\/script>`); w.document.close(); } },
        { label: 'Copy outline as text', icon: 'copy', run: () => ctx.copyText(deck.slides.map((s, i) => `${i + 1}. ${s.title}\n${s.body.split('\n').map(l => '   - ' + l).join('\n')}`).join('\n\n'), 'Outline copied') },
      ], r.right - 260, r.bottom + 4, { label: 'Export' }); };

      // ---- Present: full screen, page-turn between slides, presenter strip with notes + timer (P) ----
      $('#pPlay', body).onclick = () => present(cur);
      function present(start) {
        let i = start, t0 = Date.now(), notes = false;
        const ov = document.createElement('div'); ov.className = 'present'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'Presentation'); ov.tabIndex = 0;
        ov.innerHTML = `<div class="pslide" id="ps"></div><div class="pbar" id="pb" hidden><div class="pnote" id="pn"></div><div class="pmeta"><b class="mono" id="pt">0:00</b><span id="pc"></span><span class="faint small">Next:</span><span class="pnext" id="px"></span></div></div><div class="phint">← → to move · P presenter view · Esc to end</div>`;
        document.body.append(ov); ov.requestFullscreen?.().catch(() => {}); ov.focus();
        const show = dir => { const s = $('#ps', ov); s.innerHTML = slideHtml(deck.slides[i], deck.theme); s.firstElementChild.classList.add(dir < 0 ? 'turnback' : 'turn');
          $('#pn', ov).textContent = deck.slides[i].notes || 'No notes for this slide.'; $('#pc', ov).textContent = `${i + 1} / ${deck.slides.length}`;
          $('#px', ov).innerHTML = deck.slides[i + 1] ? slideHtml(deck.slides[i + 1], deck.theme) : '<span class="faint small">End</span>'; announce(`Slide ${i + 1}`); };
        const tick = setInterval(() => { const s = Math.floor((Date.now() - t0) / 1000); $('#pt', ov).textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }, 1000);
        const end = () => { clearInterval(tick); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); ov.remove(); cur = i; draw(); };
        ov.addEventListener('keydown', e => { e.stopPropagation();
          if (['ArrowRight', 'PageDown', ' ', 'Enter'].includes(e.key)) { e.preventDefault(); if (i < deck.slides.length - 1) { i++; show(1); } else end(); }
          else if (['ArrowLeft', 'PageUp', 'Backspace'].includes(e.key)) { e.preventDefault(); if (i > 0) { i--; show(-1); } }
          else if (e.key === 'Escape') { e.preventDefault(); end(); } else if (e.key.toLowerCase() === 'p') { notes = !notes; $('#pb', ov).hidden = !notes; ov.classList.toggle('withbar', notes); }
          else if (e.key === 'Home') { i = 0; show(-1); } else if (e.key === 'End') { i = deck.slides.length - 1; show(1); } });
        ov.addEventListener('click', e => { if (e.target.closest('.pbar')) return; if (e.clientX < innerWidth / 3 && i > 0) { i--; show(-1); } else if (i < deck.slides.length - 1) { i++; show(1); } else end(); });
        document.addEventListener('fullscreenchange', function f() { if (!document.fullscreenElement && ov.isConnected) { document.removeEventListener('fullscreenchange', f); end(); } });
        show(1);
      }
      body.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(e.shiftKey || !path); } if (e.key === 'F5') { e.preventDefault(); present(e.shiftKey ? cur : 0); } });
      if (typeof arg === 'string' && arg) open(arg); else draw();
      return { arg: p => typeof p === 'string' && open(p), unmount: () => { clearTimeout(timer); if (dirty && path) save(); } };
    },
  };
}
