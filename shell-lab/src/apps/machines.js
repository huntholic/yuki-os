// YUKI Machines — run another OS in a window (like VirtualBox), or restart straight into one.
// In YUKI OS this drives QEMU/KVM through `yuki-vm`. A browser can't run virtual machines, so here
// you design the machine, YUKI checks it, keeps it, and gives you the exact command. No fake Start button.
import { $, $$, esc } from '../core/dom.js';
import { ic } from '../core/icons.js';
import { announce } from '../core/a11y.js';
import { OSES, check, createCommand, slug } from '../core/machines.js';
import { openExternal } from './web.js';

export function machinesApp(ctx) {
  const hostGB = Math.max(4, Math.round(navigator.deviceMemory || 8));
  return {
    name: 'Machines', icon: 'monitor', w: 940, h: 640,
    mount(body) {
      let sel = null, form = null;
      body.innerHTML = `<div class="split ymach">
        <nav class="side" aria-label="Machines"><div class="list" id="mList"></div>
          <div style="padding:10px"><button class="btn pri" id="mNew" style="width:100%">${ic('plus')}New machine</button></div>
          <div style="padding:0 10px 10px"><button class="btn" id="mSwitch" style="width:100%">${ic('power')}Restart into…</button></div></nav>
        <div class="main" id="mMain" style="overflow:auto;padding:var(--pad)"></div></div>`;
      const main = $('#mMain', body), mine = () => ctx.lists('machines');

      function list() {
        $('#mList', body).innerHTML = mine().length ? mine().map(m => `<button class="item" data-m="${esc(m.id)}" aria-current="${m.id === sel}">${ic('monitor')}<span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis">${esc(m.name)}</span><span class="faint small">${esc(OSES.find(o => o.id === m.os)?.name || '')}</span></button>`).join('') : '<div class="empty" style="padding:16px"><b>No machines yet.</b></div>';
        $$('[data-m]', body).forEach(b => (b.onclick = () => { sel = b.dataset.m; form = null; draw(); }));
      }
      function draw() {
        list();
        if (form) return drawForm();
        const m = mine().find(x => x.id === sel);
        if (!m) return drawHome();
        const os = OSES.find(o => o.id === m.os), cmd = createCommand(m), n = () => `'${slug(m.name)}'`;
        main.innerHTML = `<div class="mhead">${osTile(os, 72)}<div><h1>${esc(m.name)}</h1><p class="faint">${esc(os.name)} · ${m.ram} GB memory · ${m.cpu} processors · ${m.disk} GB disk${m.share ? ' · shares ' + esc(m.share) : ''}</p></div></div>
          <div class="banner">${ic('info')}<span><b style="font-weight:500">Runs in YUKI OS.</b> A browser can’t run another operating system, so Start lives in YUKI OS. Every start there takes a safety snapshot first, so you can always go back.</span></div>
          <div class="mcmds">
            ${[['Create it', cmd], ['Start (snapshot first)', `yuki-vm start ${n()}`], ['Shut down cleanly', `yuki-vm stop ${n()}`], ['See snapshots', `yuki-vm snapshots ${n()}`]].map(([l, c]) => `<div class="mcmd"><span>${esc(l)}</span><code class="mono">${esc(c)}</code><button class="ibtn" data-copy="${esc(c)}" aria-label="Copy: ${esc(l)}">${ic('copy')}</button></div>`).join('')}
          </div>
          <div class="row" style="gap:8px;margin-top:14px"><button class="btn" id="mEdit">${ic('edit')}Edit</button><button class="btn" id="mDel">${ic('trash')}Remove from list</button>${os.get?.startsWith('http') ? `<button class="btn ghost" id="mGet">${ic('external')}Get ${esc(os.name)}</button>` : ''}</div>
          ${os.note ? `<p class="faint small" style="margin-top:10px">${esc(os.note)}</p>` : ''}`;
        $$('[data-copy]', main).forEach(b => (b.onclick = () => ctx.copyText(b.dataset.copy, 'Command copied')));
        $('#mEdit', main).onclick = () => { form = { ...m }; draw(); };
        $('#mDel', main).onclick = async () => { if (await ctx.confirm(`Remove “${m.name}” from this list?`, 'This only forgets the plan here. A machine already created in YUKI OS is not touched — delete that with yuki-vm delete.', 'Remove')) remove(m); };
        $('#mGet', main)?.addEventListener('click', () => openExternal(os.get, ctx));
      }
      function remove(m) { ctx.setList('machines', mine().filter(x => x.id !== m.id)); sel = null; announce('Removed'); draw(); }
      function drawHome() {
        main.innerHTML = `<h1 style="margin:0 0 4px;font-weight:600">Machines</h1><p class="faint" style="margin:0 0 16px">Run another operating system in a window — or restart straight into one you’ve installed next to YUKI.</p>
          <div class="ogrid">${OSES.map(o => `<button class="ocard${o.blocked ? ' off' : ''}" data-os="${o.id}">${osTile(o, 44)}<b>${esc(o.name)}</b><span>${o.blocked ? 'Not allowed on PCs' : esc(o.fam)}</span></button>`).join('')}</div>
          <p class="faint small" style="margin-top:14px">Your machines live in your home folder, never touch YUKI’s own files, and can be rolled back from snapshots.</p>`;
        $$('[data-os]', main).forEach(b => (b.onclick = () => start(b.dataset.os)));
      }
      function start(osId) {
        const os = OSES.find(o => o.id === osId);
        if (os.blocked) { ctx.toast(os.blocked, { icon: 'info', timeout: 9000 }); return; }
        form = { id: null, name: os.id === 'other' ? 'My machine' : os.name, os: os.id, ram: Math.min(Math.max(os.ram, 4), hostGB - 2) || os.ram, cpu: Math.max(os.cpu, 2), disk: os.disk, iso: '', share: '' };
        draw();
      }
      function drawForm() {
        const os = OSES.find(o => o.id === form.os);
        main.innerHTML = `<button class="btn sm ghost" id="fBack">${ic('back')}Back</button>
          <form id="mf" class="mform" novalidate>
            <div class="mhead">${osTile(os, 56)}<h1>${form.id ? 'Edit' : 'New'} ${esc(os.name)} machine</h1></div>
            <label>Name<input class="field" name="name" value="${esc(form.name)}" maxlength="40" required></label>
            <label>Memory <output id="oRam">${form.ram} GB</output><input type="range" name="ram" min="1" max="${Math.max(2, hostGB - 2)}" value="${form.ram}"></label>
            <label>Processors <output id="oCpu">${form.cpu}</output><input type="range" name="cpu" min="1" max="${Math.max(2, navigator.hardwareConcurrency || 4)}" value="${form.cpu}"></label>
            <label>Disk size (GB)<input class="field" type="number" name="disk" min="1" max="2048" value="${form.disk}"></label>
            <label>Installer (.iso) path in YUKI OS<input class="field mono" name="iso" value="${esc(form.iso)}" placeholder="~/Downloads/${esc(os.id)}.iso"></label>
            <label>Shared folder <span class="faint">(optional)</span><input class="field mono" name="share" value="${esc(form.share)}" placeholder="~/Public"></label>
            <div id="mErr" role="alert" class="merr"></div>
            <div class="row" style="gap:8px"><button class="btn pri">${ic('check')}${form.id ? 'Save' : 'Create machine'}</button>${os.get?.startsWith('http') ? `<button type="button" class="btn ghost" id="fGet">${ic('external')}Download ${esc(os.name)}</button>` : ''}</div>
            ${os.note ? `<p class="faint small">${esc(os.note)}</p>` : ''}
          </form>`;
        const f = $('#mf', main), read = () => { const d = new FormData(f); return { ...form, name: String(d.get('name')).trim(), ram: +d.get('ram'), cpu: +d.get('cpu'), disk: +d.get('disk'), iso: String(d.get('iso')).trim(), share: String(d.get('share')).trim() }; };
        f.oninput = () => { const v = read(); $('#oRam', f).textContent = v.ram + ' GB'; $('#oCpu', f).textContent = v.cpu; };
        f.onsubmit = e => {
          e.preventDefault(); const v = read(), errs = check(v, hostGB);
          $('#mErr', f).innerHTML = errs.map(x => `<div>${ic('info')} ${esc(x)}</div>`).join('');
          if (errs.length) return;
          if (!v.id) v.id = 'm' + Date.now().toString(36);
          ctx.setList('machines', [...mine().filter(x => x.id !== v.id), v]); sel = v.id; form = null;
          ctx.toast(`“${v.name}” is ready — copy its command in YUKI OS`, { icon: 'monitor' }); announce('Machine saved'); draw();
        };
        $('#fBack', main).onclick = () => { form = null; draw(); };
        $('#fGet', main)?.addEventListener('click', () => openExternal(os.get, ctx));
        $('[name=name]', f).focus();
      }
      $('#mNew', body).onclick = () => { sel = null; form = null; draw(); };
      $('#mSwitch', body).onclick = () => {
        main.innerHTML = `<button class="btn sm ghost" id="fBack">${ic('back')}Back</button><h1 style="font-weight:600">Restart into another system</h1>
          <p>If Windows or another Linux is installed next to YUKI, YUKI OS can restart straight into it once — next time you’re back in YUKI. Save your work first; open apps close.</p>
          <div class="mcmd"><span>In YUKI OS</span><code class="mono">yuki-switch</code><button class="ibtn" data-copy="yuki-switch" aria-label="Copy yuki-switch">${ic('copy')}</button></div>
          <p class="faint small">This browser lab can’t restart your computer.</p>`;
        $('[data-copy]', main).onclick = () => ctx.copyText('yuki-switch', 'Command copied');
        $('#fBack', main).onclick = () => draw();
      };
      draw();
      return {};
    },
  };
}

function osTile(o, size) {
  const n = esc(o.name.replace(/^Any other /, '').slice(0, 1).toUpperCase());
  return `<svg class="otile" width="${size}" height="${size}" viewBox="0 0 44 44" aria-hidden="true"><rect x="1" y="1" width="42" height="42" rx="10" fill="var(--s2)" stroke="currentColor" stroke-opacity=".35"/><rect x="7" y="9" width="30" height="20" rx="3" fill="none" stroke="currentColor" stroke-opacity=".6"/><path d="M16 35h12M22 29v6" stroke="currentColor" stroke-opacity=".6"/><text x="22" y="24" text-anchor="middle" font-size="13" font-weight="600" fill="currentColor" font-family="var(--ui)">${n}</text></svg>`;
}
