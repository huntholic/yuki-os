// YUKI Store — one place to find apps. Web versions install right now (as YUKI web apps);
// desktop apps install from Flathub in YUKI OS. Nothing here is a fake button.
import { $, $$, esc } from '../core/dom.js';
import { ic } from '../core/icons.js';
import { announce } from '../core/a11y.js';
import { APPS, CATS, FEATURED, search, byId, installCmd } from '../core/catalog.js';
import { addWebApp, openExternal } from './web.js';

// Black-and-white tile art, seeded from the app id: screentone, speed lines, stripes or ink.
// Real app icons: Flathub's own icon for desktop apps, the site's touch icon for web apps.
// If one can't load (offline, blocked), the black-and-white monogram underneath stays.
const iconUrl = a => a.fp ? `https://dl.flathub.org/repo/appstream/x86_64/icons/128x128/${a.fp}.png` : a.web ? `https://${new URL(a.web).host}/apple-touch-icon.png` : '';
function tile(a, size = 56) {
  const u = iconUrl(a);
  return `<span class="sico" style="width:${size}px;height:${size}px">${mono(a, size)}${u ? `<img class="sreal" src="${esc(u)}" alt="" loading="lazy" referrerpolicy="no-referrer" draggable="false">` : ''}</span>`;
}
function mono(a, size) {
  let h = 0; for (const c of a.id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const kind = h % 4, n = esc(a.name.replace(/^(Microsoft|Google|GNOME|Proton) (?=[A-Za-z])/, '').slice(0, 1).toUpperCase()), id = 'p' + (h % 99999);
  const pat = [
    `<pattern id="${id}" width="6" height="6" patternUnits="userSpaceOnUse"><circle cx="3" cy="3" r="1.3" fill="currentColor" opacity=".35"/></pattern>`,
    `<pattern id="${id}" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(${h % 90})"><rect width="3" height="8" fill="currentColor" opacity=".22"/></pattern>`,
    `<radialGradient id="${id}"><stop offset="0" stop-color="currentColor" stop-opacity=".05"/><stop offset="1" stop-color="currentColor" stop-opacity=".45"/></radialGradient>`,
    `<pattern id="${id}" width="10" height="10" patternUnits="userSpaceOnUse"><path d="M0 10 L10 0" stroke="currentColor" stroke-width="1" opacity=".3"/></pattern>`,
  ][kind];
  return `<svg class="stile" width="${size}" height="${size}" viewBox="0 0 56 56" aria-hidden="true"><defs>${pat}</defs><rect x="1" y="1" width="54" height="54" rx="14" fill="var(--s2)" stroke="currentColor" stroke-opacity=".35"/><rect x="1" y="1" width="54" height="54" rx="14" fill="url(#${id})"/><text x="28" y="37" text-anchor="middle" font-size="24" font-weight="600" fill="currentColor" font-family="var(--ui)">${n}</text></svg>`;
}

export function storeApp(ctx) {
  const { store } = ctx;
  return {
    name: 'YUKI Store', icon: 'bag', w: 1040, h: 700,
    mount(body, { arg } = {}) {
      let view = 'home', cat = 'All', q = '', detail = null, back = 'home';
      const isWeb = a => a.web && store.get('webapps').some(w => w.url === a.web);
      const queued = a => ctx.lists('storeQueue').some(x => x.id === a.id);
      body.innerHTML = `<div class="split ystore">
        <nav class="side" aria-label="Store">
          <div class="list">
            <button class="item" data-v="home">${ic('home')}Home</button>
            <button class="item" data-v="all">${ic('grid')}All apps</button>
            <button class="item" data-v="library">${ic('download')}Library <span class="badge" id="qn"></span></button>
          </div>
          <h3 class="label" style="margin:14px 12px 4px">Categories</h3>
          <div class="list">${CATS.map(([c, i]) => `<button class="item" data-cat="${c}">${ic(i)}${c}</button>`).join('')}</div>
        </nav>
        <div class="main" style="display:flex;flex-direction:column;min-height:0">
          <div class="stbar"><span class="stsearch">${ic('search')}<input class="field" id="sq" type="search" placeholder="Search ${new Set(APPS.map(a => a.id)).size} apps, games and tools" aria-label="Search the store"></span></div>
          <div class="stbody" id="sb" tabindex="-1"></div>
        </div></div>`;
      const sb = $('#sb', body);

      function card(a) {
        return `<button class="scard" data-app="${a.id}" aria-label="${esc(a.name)} — ${esc(a.desc)}">${tile(a, 48)}<span class="sm"><b>${esc(a.name)}</b><span>${esc(a.cat)} · ${esc(a.dev)}</span></span>${badges(a)}</button>`;
      }
      function badges(a) {
        if (isWeb(a)) return `<span class="ychip on">${ic('check')}Added</span>`;
        if (queued(a)) return `<span class="ychip on">${ic('check')}On your list</span>`;
        return `<span class="ychip">${a.web && a.fp ? 'Web + desktop' : a.web ? 'Web' : 'Desktop'}</span>`;
      }
      function getButtons(a, big = false) {
        const s = big ? '' : ' sm', out = [];
        if (a.web) out.push(isWeb(a) ? `<button class="btn pri${s}" data-open="${esc(a.web)}">${ic('external')}Open</button>` : `<button class="btn pri${s}" data-getweb="${a.id}">${ic('download')}Get${a.fp ? ' web app' : ''}</button>`);
        if (a.fp) out.push(queued(a) ? `<button class="btn${s}" data-unq="${a.id}">${ic('check')}On YUKI OS list</button>` : `<button class="btn${a.web ? '' : ' pri'}${s}" data-q="${a.id}">${ic('download')}Get for YUKI OS</button>`);
        return out.join('');
      }
      const row = (title, list, sub = '') => `<section class="srow"><h2>${esc(title)}</h2>${sub ? `<p class="faint small">${esc(sub)}</p>` : ''}<div class="sgrid">${list.map(card).join('')}</div></section>`;

      function draw() {
        $$('[data-v]', body).forEach(b => b.setAttribute('aria-current', String(b.dataset.v === view && cat === 'All' && !detail)));
        $$('[data-cat]', body).forEach(b => b.setAttribute('aria-current', String(b.dataset.cat === cat && !detail)));
        const n = ctx.lists('storeQueue').length; $('#qn', body).textContent = n || '';
        if (detail) return drawDetail(byId(detail));
        if (q || view === 'all' || cat !== 'All') {
          const list = search(q, cat);
          sb.innerHTML = list.length ? row(q ? `Results for “${q}”` : cat !== 'All' ? cat : 'All apps', list, `${list.length} app${list.length === 1 ? '' : 's'}`) : `<div class="empty"><b>No apps match “${esc(q)}”.</b><span>Flathub has thousands more.</span><button class="btn sm" data-open="https://flathub.org/apps/search?q=${encodeURIComponent(q)}">${ic('external')}Search Flathub</button></div>`;
        } else if (view === 'library') drawLibrary();
        else drawHome();
        wire();
      }
      function drawHome() {
        const f = FEATURED.map(byId).filter(Boolean), hero = f[(Date.now() / 86400000 | 0) % f.length];
        sb.innerHTML = `<section class="shero">
            <div class="shtext"><span class="label">App of the day</span><h1>${esc(hero.name)}</h1><p>${esc(hero.desc)}</p><div class="row" style="gap:8px">${getButtons(hero, true)}<button class="btn" data-app="${hero.id}">More</button></div></div>
            <div class="shart">${tile(hero, 150)}</div></section>
          ${row('Essentials', ['com-discordapp-discord', 'whatsapp', 'com-google-chrome', 'com-spotify-client', 'microsoft-365', 'org-videolan-vlc', 'com-visualstudio-code', 'org-telegram-desktop'].map(byId))}
          ${row('Play Windows games', ['com-valvesoftware-steam', 'com-heroicgameslauncher-hgl', 'net-lutris-lutris', 'xbox-cloud-gaming', 'geforce-now', 'org-prismlauncher-prismlauncher'].map(byId), 'Steam runs most Windows games with Proton. Cloud gaming also covers games with anti-cheat.')}
          ${row('Run Windows apps', ['com-usebottles-bottles', 'org-gnome-boxes', 'org-remmina-remmina'].map(byId), 'Bottles runs most .exe programs. Boxes runs a full Windows for the rest.')}
          ${row('Create', ['org-kde-krita', 'photopea', 'figma', 'org-gimp-gimp', 'org-blender-blender', 'org-kde-kdenlive'].map(byId))}
          <section class="srow"><h2>Browse</h2><div class="scats">${CATS.map(([c, i]) => `<button class="scat" data-cat="${c}">${ic(i)}<b>${c}</b><span>${APPS.filter(a => a.cat === c).length} apps</span></button>`).join('')}</div></section>
          <p class="faint small">App icons load from Flathub and from each app’s own website. Names and logos belong to their owners.</p>`;
      }
      function drawLibrary() {
        const web = APPS.filter(isWeb).filter((a, i, all) => all.findIndex(b => b.id === a.id) === i), qd = ctx.lists('storeQueue').map(x => byId(x.id)).filter(Boolean);
        sb.innerHTML = `<section class="srow"><h2>Ready to use</h2><p class="faint small">Web apps open in their own tab and show up in Yuki Command.</p>${web.length ? `<div class="sgrid">${web.map(card).join('')}</div>` : '<div class="empty"><b>Nothing yet.</b><span>Press Get on any app with a web version.</span></div>'}</section>
          <section class="srow"><h2>Your YUKI OS list</h2><p class="faint small">Desktop apps install from Flathub in YUKI OS — each in its own sandbox. This browser lab can’t install them, so YUKI keeps the list and gives you one command for all of them.</p>
          ${qd.length ? `<div class="sgrid">${qd.map(card).join('')}</div><div class="row" style="gap:8px;margin-top:12px"><button class="btn pri" id="qAll">${ic('copy')}Copy install command (${qd.length})</button><button class="btn" id="qClr">${ic('trash')}Clear list</button></div><pre class="scmd mono">${esc(installCmd(qd.map(a => a.fp)))}</pre>` : '<div class="empty"><b>Your list is empty.</b><span>Press “Get for YUKI OS” on any desktop app.</span></div>'}</section>`;
        $('#qAll', sb)?.addEventListener('click', () => ctx.copyText(installCmd(qd.map(a => a.fp)), 'Install command copied'));
        $('#qClr', sb)?.addEventListener('click', () => { ctx.setList('storeQueue', []); draw(); });
      }
      function drawDetail(a) {
        const same = APPS.filter(x => x.cat === a.cat && x.id !== a.id).slice(0, 4);
        sb.innerHTML = `<button class="btn sm ghost" id="sBack">${ic('back')}Back</button>
          <section class="sdetail">${tile(a, 120)}<div><h1>${esc(a.name)}</h1><p class="faint">${esc(a.dev)} · ${esc(a.cat)}</p><p>${esc(a.desc)}</p><div class="row" style="gap:8px;flex-wrap:wrap">${getButtons(a, true)}</div></div></section>
          <section class="sfacts">
            ${a.web ? `<div><b>${ic('globe')} Web version</b><span>Works right now. Opens ${esc(new URL(a.web).host)} in its own tab.</span></div>` : ''}
            ${a.fp ? `<div><b>${ic('shield')} Desktop app</b><span>From Flathub, sandboxed. You see its permissions before it installs.</span><code class="mono">${esc(a.fp)}</code></div>` : ''}
            ${a.fp ? `<div><b>${ic('copy')} Command</b><span><button class="btn sm" data-copy="${esc(installCmd([a.fp]))}">Copy install command</button> <button class="btn sm ghost" data-open="https://flathub.org/apps/${esc(a.fp)}">${ic('external')}Flathub page</button></span></div>` : ''}
          </section>
          ${same.length ? row(`More in ${a.cat}`, same) : ''}`;
        $('#sBack', sb).onclick = () => { detail = null; draw(); };
        wire(); $('#sBack', sb).focus();
      }
      function wire() {
        $$('img.sreal', sb).forEach(i => { if (i.complete && i.naturalWidth) i.classList.add('ok'); i.onload = () => i.classList.add('ok'); i.onerror = () => i.remove(); });
        $$('[data-app]', sb).forEach(b => (b.onclick = () => { detail = b.dataset.app; draw(); sb.scrollTop = 0; }));
        $$('[data-cat]', sb).forEach(b => (b.onclick = () => { cat = b.dataset.cat; detail = null; draw(); }));
        $$('[data-open]', sb).forEach(b => (b.onclick = e => { e.stopPropagation(); openExternal(b.dataset.open, ctx); }));
        $$('[data-copy]', sb).forEach(b => (b.onclick = () => ctx.copyText(b.dataset.copy, 'Install command copied')));
        $$('[data-getweb]', sb).forEach(b => (b.onclick = e => { e.stopPropagation(); const a = byId(b.dataset.getweb); addWebApp(ctx, a.name, a.web); draw(); }));
        $$('[data-q]', sb).forEach(b => (b.onclick = e => { e.stopPropagation(); const a = byId(b.dataset.q); ctx.setList('storeQueue', [...ctx.lists('storeQueue'), { id: a.id }]); ctx.toast(`${a.name} is on your YUKI OS list — Library has the install command`, { icon: 'download' }); announce(`${a.name} added to your list`); draw(); }));
        $$('[data-unq]', sb).forEach(b => (b.onclick = e => { e.stopPropagation(); ctx.setList('storeQueue', ctx.lists('storeQueue').filter(x => x.id !== b.dataset.unq)); draw(); }));
      }
      $$('.side [data-v]', body).forEach(b => (b.onclick = () => { view = b.dataset.v; cat = 'All'; detail = null; q = ''; $('#sq', body).value = ''; draw(); }));
      $$('.side [data-cat]', body).forEach(b => (b.onclick = () => { cat = b.dataset.cat; view = 'all'; detail = null; draw(); }));
      $('#sq', body).oninput = e => { q = e.target.value.trim(); detail = null; draw(); };
      const unsub = store.subscribe(p => { if (p === '*' || p === 'webapps') draw(); });
      if (typeof arg === 'string' && byId(arg)) detail = arg; else if (typeof arg === 'string' && arg) { q = arg; $('#sq', body).value = arg; }
      draw();
      return { arg: v => { if (byId(v)) { detail = v; draw(); } }, unmount: unsub };
    },
  };
}
