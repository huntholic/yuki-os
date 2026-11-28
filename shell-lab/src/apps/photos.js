// Photos: every picture in your files, a viewer with zoom and slideshow, and a non-destructive editor
// (rotate, flip, crop, light, contrast, black & white, ink — a manga line-art filter). Saves a copy.
import { $, $$, esc } from '../core/dom.js';
import { ic } from '../core/icons.js';
import { announce } from '../core/a11y.js';
import { basename, dirname, MIME, extOf } from '../core/vfs.js';

const CROPS = [['free', 'Original'], ['1', 'Square'], ['1.7778', '16:9'], ['1.3333', '4:3'], ['0.8', '4:5']];

export function photosApp(ctx) {
  return {
    name: 'Photos', icon: 'image', w: 980, h: 640,
    mount(body, { arg }) {
      let pics = [], idx = 0, view = 'grid', urls = new Map(), show = 0, zoom = 1;
      const edit = () => ({ rot: 0, flipH: false, crop: 'free', bright: 100, contrast: 100, mode: 'none', ink: 50 });
      let E = edit();
      body.innerHTML = `<div class="photos" id="ph"></div>`;
      const root = $('#ph', body);
      const url = async p => { if (!urls.has(p)) { const b = await ctx.vfs.readBlob(p); urls.set(p, URL.createObjectURL(new Blob([b], { type: MIME[extOf(p).toLowerCase()] || 'image/png' }))); } return urls.get(p); };
      async function load() {
        const all = (await ctx.vfs.walk('/')).filter(f => f.kind !== 'dir' && f.type === 'image' && !f.path.startsWith('/.Trash'));
        pics = all.sort((a, b) => (b.modified ?? 0) - (a.modified ?? 0));
      }
      async function draw() {
        clearInterval(show); show = 0;
        if (view === 'grid') {
          root.innerHTML = `<div class="toolbar sub"><b style="font-weight:500">${pics.length} picture${pics.length === 1 ? '' : 's'}</b><span style="flex:1"></span><label class="btn sm" tabindex="0">${ic('upload')}Import<input type="file" id="pImp" accept="image/*" multiple hidden></label></div>
            ${pics.length ? `<div class="pgrid" role="list">${pics.map((p, i) => `<button class="pcell" role="listitem" data-i="${i}" aria-label="${esc(p.name)}"><img alt="" data-src="${esc(p.path)}"></button>`).join('')}</div>` : `<div class="empty"><b>No pictures yet.</b><span>Import some, take a photo with Camera, or save one from Screenshot.</span></div>`}`;
          $$('img[data-src]', root).forEach(async im => { im.src = await url(im.dataset.src); });
          $$('[data-i]', root).forEach(b => (b.onclick = () => { idx = +b.dataset.i; zoom = 1; view = 'view'; draw(); }));
          $('#pImp', root).onchange = async e => { await ctx.vfs.mkdir('/Pictures').catch(() => {}); for (const f of e.target.files) await ctx.vfs.write('/Pictures/' + f.name.replace(/[\\/:*?"<>|]/g, '_'), f, { overwrite: false }).catch(() => {}); await load(); draw(); };
        } else if (view === 'view') {
          const p = pics[idx]; if (!p) { view = 'grid'; return draw(); }
          root.innerHTML = `<div class="toolbar sub"><button class="ibtn" id="pBack" aria-label="Back to all pictures">${ic('back')}</button><b style="font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(p.name)}</b><span class="faint" style="font-size:var(--t-sm)">${idx + 1} / ${pics.length}</span><span style="flex:1"></span>
            <button class="ibtn" id="pZo" aria-label="Zoom out">${ic('minus')}</button><button class="ibtn" id="pZi" aria-label="Zoom in">${ic('plus')}</button>
            <button class="btn sm" id="pShow">${ic('play')}Slideshow</button><button class="btn sm" id="pEdit">${ic('edit')}Edit</button><button class="btn sm" id="pWall">${ic('palette')}Wallpaper</button></div>
            <div class="pstage" id="pStage"><button class="pnav l" id="pPrev" aria-label="Previous picture">${ic('prev')}</button><img id="pImg" alt="${esc(p.name)}" style="transform:scale(${zoom})"><button class="pnav r" id="pNext" aria-label="Next picture">${ic('next')}</button></div>`;
          $('#pImg', root).src = await url(p.path);
          const go = d => { idx = (idx + d + pics.length) % pics.length; zoom = 1; draw(); };
          $('#pPrev', root).onclick = () => go(-1); $('#pNext', root).onclick = () => go(1);
          $('#pBack', root).onclick = () => { view = 'grid'; draw(); };
          $('#pZi', root).onclick = () => { zoom = Math.min(5, zoom * 1.25); $('#pImg', root).style.transform = `scale(${zoom})`; };
          $('#pZo', root).onclick = () => { zoom = Math.max(.2, zoom / 1.25); $('#pImg', root).style.transform = `scale(${zoom})`; };
          $('#pEdit', root).onclick = () => { E = edit(); view = 'edit'; draw(); };
          $('#pWall', root).onclick = () => ctx.setWallpaper(p.path);
          $('#pShow', root).onclick = () => { const s = $('#pStage', root); s.requestFullscreen?.().catch(() => {}); show = setInterval(async () => { idx = (idx + 1) % pics.length; $('#pImg', root).src = await url(pics[idx].path); }, 3500); announce('Slideshow started. Press Escape to stop.'); };
          root.onkeydown = e => { if (e.key === 'ArrowLeft') go(-1); if (e.key === 'ArrowRight') go(1); if (e.key === 'Escape' && show) { clearInterval(show); show = 0; } };
          root.tabIndex = -1; root.focus();
        } else {
          const p = pics[idx];
          root.innerHTML = `<div class="toolbar sub"><button class="ibtn" id="eBack" aria-label="Cancel editing">${ic('back')}</button><b style="font-weight:500">Edit · ${esc(p.name)}</b><span style="flex:1"></span><button class="btn sm" id="eReset">Reset</button><button class="btn sm pri" id="eSave">${ic('check')}Save a copy</button></div>
            <div class="pedit"><div class="pcanvas"><canvas id="eCv" aria-label="Preview of your edit"></canvas></div>
            <div class="ptools">
              <div class="label">Rotate & flip</div><div class="row" style="gap:6px"><button class="btn sm" data-a="rl" aria-label="Rotate left">${ic('back')}90°</button><button class="btn sm" data-a="rr" aria-label="Rotate right">90°${ic('forward')}</button><button class="btn sm" data-a="fh" aria-label="Flip horizontally">Flip</button></div>
              <div class="label">Crop</div><div class="seg" data-g="crop">${CROPS.map(([v, l]) => `<button data-v="${v}">${l}</button>`).join('')}</div>
              <label class="label" for="eB">Light</label><input type="range" id="eB" min="40" max="180" value="100">
              <label class="label" for="eC">Contrast</label><input type="range" id="eC" min="40" max="200" value="100">
              <div class="label">Look</div><div class="seg" data-g="mode"><button data-v="none">Original</button><button data-v="bw">B&W</button><button data-v="ink">Ink</button><button data-v="tone">Tone</button></div>
              <div id="eInkRow"><label class="label" for="eI">Ink strength</label><input type="range" id="eI" min="10" max="90" value="50"></div>
              <p class="faint" style="font-size:var(--t-xs)">Ink turns photos into clean black-and-white line art. Tone adds manga-style dots. Your original is never changed.</p>
            </div></div>`;
          const img = new Image(); img.src = await url(p.path); await img.decode();
          const cv = $('#eCv', root), g = cv.getContext('2d', { willReadFrequently: true });
          const render = (target = cv, max = 1400) => {
            const rot = ((E.rot % 360) + 360) % 360, sw = rot % 180 ? img.naturalHeight : img.naturalWidth, sh = rot % 180 ? img.naturalWidth : img.naturalHeight;
            let cw = sw, ch = sh; const r = +E.crop || 0;
            if (r) { if (sw / sh > r) cw = Math.round(sh * r); else ch = Math.round(sw / r); }
            const k = Math.min(1, max / Math.max(cw, ch)); target.width = Math.round(cw * k); target.height = Math.round(ch * k);
            const c = target.getContext('2d', { willReadFrequently: true });
            c.save(); c.filter = `brightness(${E.bright}%) contrast(${E.contrast}%)${E.mode !== 'none' ? ' grayscale(1)' : ''}`;
            c.translate(target.width / 2, target.height / 2); c.rotate(rot * Math.PI / 180); if (E.flipH) c.scale(-1, 1);
            const dw = (rot % 180 ? sh : sw) * k, dh = (rot % 180 ? sw : sh) * k; c.drawImage(img, -dw / 2, -dh / 2, dw, dh); c.restore();
            if (E.mode === 'ink' || E.mode === 'tone') {
              const d = c.getImageData(0, 0, target.width, target.height), px = d.data, w = target.width, t = 255 * (E.ink / 100);
              const lum = new Float32Array(w * target.height); for (let i = 0; i < lum.length; i++) lum[i] = px[i * 4];
              for (let y = 0; y < target.height; y++) for (let x = 0; x < w; x++) {
                const i = y * w + x, l = lum[i];
                let v;
                if (E.mode === 'ink') { const gx = x + 1 < w ? Math.abs(l - lum[i + 1]) : 0, gy = y + 1 < target.height ? Math.abs(l - lum[i + w]) : 0; v = l < t * .55 || gx + gy > (100 - E.ink) ? 0 : 255; }
                else { const cell = 6, cx = (x % cell) - cell / 2 + .5, cy = (y % cell) - cell / 2 + .5, rad = (1 - l / 255) * cell * .72; v = l < t * .35 ? 0 : cx * cx + cy * cy < rad * rad ? 0 : 255; }
                px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = v;
              }
              c.putImageData(d, 0, 0);
            }
          };
          let raf = 0; const redraw = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => render(cv, 900)); syncUI(); };
          const syncUI = () => { $$('[data-g]', root).forEach(gp => $$('[data-v]', gp).forEach(b => b.setAttribute('aria-pressed', String(String(E[gp.dataset.g]) === b.dataset.v)))); $('#eInkRow', root).hidden = !['ink', 'tone'].includes(E.mode); };
          $$('[data-a]', root).forEach(b => (b.onclick = () => { if (b.dataset.a === 'rl') E.rot -= 90; if (b.dataset.a === 'rr') E.rot += 90; if (b.dataset.a === 'fh') E.flipH = !E.flipH; redraw(); }));
          $$('[data-g]', root).forEach(gp => gp.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (!b) return; E[gp.dataset.g] = b.dataset.v; redraw(); }));
          $('#eB', root).oninput = e => { E.bright = +e.target.value; redraw(); };
          $('#eC', root).oninput = e => { E.contrast = +e.target.value; redraw(); };
          $('#eI', root).oninput = e => { E.ink = +e.target.value; redraw(); };
          $('#eReset', root).onclick = () => { E = edit(); $('#eB', root).value = 100; $('#eC', root).value = 100; redraw(); };
          $('#eBack', root).onclick = () => { view = 'view'; draw(); };
          $('#eSave', root).onclick = async () => {
            const full = document.createElement('canvas'); render(full, 4096);
            const blob = await new Promise(r => full.toBlob(r, 'image/png'));
            const name = basename(p.path).replace(/\.[^.]+$/, '') + ' (edited).png', out = dirname(p.path) + '/' + name;
            await ctx.vfs.write(out, blob, { overwrite: true }); ctx.toast('Saved ' + name, { icon: 'check' });
            await load(); idx = Math.max(0, pics.findIndex(x => x.path === out)); view = 'view'; draw();
          };
          redraw();
        }
      }
      load().then(async () => { if (typeof arg === 'string') { const i = pics.findIndex(p => p.path === arg); if (i >= 0) { idx = i; view = 'view'; } } draw(); });
      const off = ctx.vfs.onChange?.(() => { if (view === 'grid') load().then(draw); });
      return { arg: a => { const i = pics.findIndex(p => p.path === a); if (i >= 0) { idx = i; view = 'view'; draw(); } }, unmount: () => { clearInterval(show); urls.forEach(u => URL.revokeObjectURL(u)); off?.(); } };
    },
  };
}
