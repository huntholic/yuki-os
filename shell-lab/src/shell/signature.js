// YUKI signatures: Panel Mode, Zen Mode and the Shelf.
import { $, $$, esc } from '../core/dom.js';
import { ic } from '../core/icons.js';
import { announce } from '../core/a11y.js';
import { basename, typeOf } from '../core/vfs.js';

/** Panel layouts for a manga page: asymmetric, like a real page. Pure function, unit-tested. */
export function panels(n, a, g = 14) {
  const X = a.x + g, Y = a.y + g, W = a.w - 2 * g, H = a.h - 2 * g;
  const R = (x, y, w, h) => ({ x: Math.round(X + x * W), y: Math.round(Y + y * H), w: Math.round(w * W - (x + w < 1 ? g : 0)), h: Math.round(h * H - (y + h < 1 ? g : 0)) });
  const L = {
    1: [R(0, 0, 1, 1)],
    2: [R(0, 0, .62, 1), R(.62, 0, .38, 1)],
    3: [R(0, 0, .6, 1), R(.6, 0, .4, .45), R(.6, .45, .4, .55)],
    4: [R(0, 0, .58, .6), R(.58, 0, .42, .6), R(0, .6, .38, .4), R(.38, .6, .62, .4)],
    5: [R(0, 0, 1, .42), R(0, .42, .34, .58), R(.34, .42, .33, .58), R(.67, .42, .33, .29), R(.67, .71, .33, .29)],
    6: [R(0, 0, .5, .36), R(.5, 0, .5, .36), R(0, .36, .66, .34), R(.66, .36, .34, .34), R(0, .7, .4, .3), R(.4, .7, .6, .3)],
  };
  if (n <= 6) return L[Math.max(1, n)];
  const cols = Math.ceil(Math.sqrt(n)), rows = Math.ceil(n / cols);
  return Array.from({ length: n }, (_, i) => R((i % cols) / cols, Math.floor(i / cols) / rows, 1 / cols, 1 / rows));
}

export function createSignature(ctx) {
  const { wm, store, toast, notifications } = ctx;

  // ---------- Panel Mode: the open windows become a manga page ----------
  let panelOn = false;
  function panelMode(on = !panelOn) {
    const vis = wm.visible().filter(w => !w.min && w.mode !== 'full');
    if (on && !vis.length) { toast('Open a few apps first — Panel Mode lays them out as a manga page.', { icon: 'grid' }); return; }
    if (on && wm.compact()) { toast('Panel Mode needs a wider screen.', { icon: 'info' }); return; }
    panelOn = on; document.body.classList.toggle('panelmode', on);
    if (on) {
      const f = wm.front(), order = [f, ...vis.filter(w => w !== f)].filter(Boolean).slice(0, 12);
      panels(order.length, wm.area()).forEach((r, i) => wm.place(order[i], r));
      document.body.classList.add('pageturn'); setTimeout(() => document.body.classList.remove('pageturn'), 700);
    }
    announce(on ? `Panel Mode: ${vis.length} panels` : 'Panel Mode off');
  }

  // ---------- Zen Mode: one window, the Ensō Clock, nothing else ----------
  let zen = null;
  function zenMode(on = !zen) {
    if (on && !zen) {
      zen = { silent: store.get('notifications.silent'), wall: store.get('appearance.wallpaper') };
      store.set('notifications.silent', true);
      if (store.get('appearance.wallpaper') !== 'custom') store.set('appearance.wallpaper', 'enso-clock');
      document.body.classList.add('zen');
      wm.visible().filter(w => w !== wm.front() && !w.min).forEach(w => w.el.classList.add('zenhide'));
      toast('Zen — only this window. Alt Z or Esc to come back.', { icon: 'moon', ms: 3000 });
    } else if (!on && zen) {
      store.set('notifications.silent', zen.silent); store.set('appearance.wallpaper', zen.wall);
      document.body.classList.remove('zen'); $$('.win.zenhide').forEach(e => e.classList.remove('zenhide'));
      zen = null; announce('Zen off');
    }
  }

  // ---------- Shelf: park files and text at the screen edge, drag them out later ----------
  const shelf = document.createElement('aside'); shelf.id = 'shelf'; shelf.setAttribute('aria-label', 'Shelf');
  shelf.innerHTML = `<button class="shelftab" id="shTab" aria-expanded="false" aria-controls="shList" aria-label="Shelf" data-tip="Shelf · Alt J">${ic('archive')}<b id="shN"></b></button><div class="shelfbody" id="shList" hidden></div>`;
  document.body.append(shelf);
  const items = () => ctx.lists('shelf');
  const save = v => ctx.setList('shelf', v.slice(-30));
  function drawShelf() {
    const l = items(); $('#shN', shelf).textContent = l.length ? String(l.length) : '';
    $('#shList', shelf).innerHTML = `<div class="row" style="justify-content:space-between;min-height:0"><b style="font-weight:500">Shelf</b><span class="faint" style="font-size:var(--t-xs)">Drop files or text here</span></div>
      ${l.length ? l.map((x, i) => `<div class="shitem" draggable="true" data-i="${i}" tabindex="0" aria-label="${esc(x.kind === 'file' ? basename(x.v) : x.v.slice(0, 40))}">${ic(x.kind === 'file' ? 'file' : 'fileText')}<span>${esc(x.kind === 'file' ? basename(x.v) : x.v)}</span><button class="ibtn" data-x="${i}" aria-label="Remove from Shelf">${ic('x')}</button></div>`).join('')
        : '<p class="faint" style="font-size:var(--t-sm);margin:8px 0">Drag a file from Files, or text from anywhere, onto this edge. It waits here until you drag it where it needs to go.</p>'}
      ${l.length ? '<button class="btn sm" id="shClr">Clear shelf</button>' : ''}`;
    $$('[data-x]', shelf).forEach(b => (b.onclick = e => { e.stopPropagation(); save(items().filter((_, i) => i !== +b.dataset.x)); }));
    $('#shClr', shelf)?.addEventListener('click', () => save([]));
    $$('.shitem', shelf).forEach(el => {
      const x = items()[+el.dataset.i];
      el.ondragstart = e => { if (x.kind === 'file') e.dataTransfer.setData('text/yuki-path', x.v); e.dataTransfer.setData('text/plain', x.v); };
      el.onkeydown = e => { if (e.key === 'Enter') x.kind === 'file' ? ctx.openFile(x.v) : ctx.copyText(x.v, 'Copied from Shelf'); };
      el.ondblclick = () => (x.kind === 'file' ? ctx.openFile(x.v) : ctx.copyText(x.v, 'Copied from Shelf'));
    });
  }
  function toggleShelf(open = $('#shList', shelf).hidden) { $('#shList', shelf).hidden = !open; $('#shTab', shelf).setAttribute('aria-expanded', String(open)); shelf.classList.toggle('open', open); if (open) drawShelf(); }
  $('#shTab', shelf).onclick = () => toggleShelf();
  shelf.addEventListener('dragover', e => { e.preventDefault(); shelf.classList.add('drop'); });
  shelf.addEventListener('dragleave', () => shelf.classList.remove('drop'));
  shelf.addEventListener('drop', e => {
    e.preventDefault(); shelf.classList.remove('drop');
    const p = e.dataTransfer.getData('text/yuki-path'), t = e.dataTransfer.getData('text/plain');
    if (p) save([...items().filter(x => x.v !== p), { kind: 'file', v: p }]);
    else if (t) save([...items(), { kind: 'text', v: t.slice(0, 2000) }]);
    toggleShelf(true); announce('Added to Shelf');
  });
  /** Programmatic add (Files menu / tests). */
  function addToShelf(kind, v) { save([...items().filter(x => x.v !== v), { kind, v }]); drawShelf(); toast('On the Shelf', { icon: 'archive' }); }
  store.subscribe(p => { if (p === 'lists' || p === '*') drawShelf(); });
  drawShelf();

  return { panelMode, zenMode, toggleShelf, addToShelf, panelOn: () => panelOn, zenOn: () => !!zen };
}
