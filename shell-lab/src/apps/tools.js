// Calculator, Clock (world clock · stopwatch · timer · alarms) and Focus (Pomodoro). Everything runs on this device.
import { $, $$, esc } from '../core/dom.js';
import { ic } from '../core/icons.js';
import { announce } from '../core/a11y.js';
import { evaluate, format } from '../core/calc.js';
import { convert, formatConversion } from '../core/units.js';
import { ZONES } from '../core/answers.js';

const pad = n => String(n).padStart(2, '0');
const fmtMs = (ms, cs = true) => { const t = Math.max(0, ms), h = Math.floor(t / 3600000), m = Math.floor(t / 60000) % 60, s = Math.floor(t / 1000) % 60, c = Math.floor(t / 10) % 100; return (h ? h + ':' + pad(m) : pad(m)) + ':' + pad(s) + (cs ? '.' + pad(c) : ''); };

// ---------------- Calculator ----------------
const KEYS_STD = [['C', 'clear'], ['(', '('], [')', ')'], ['÷', '/'], ['7', '7'], ['8', '8'], ['9', '9'], ['×', '*'], ['4', '4'], ['5', '5'], ['6', '6'], ['−', '-'], ['1', '1'], ['2', '2'], ['3', '3'], ['+', '+'], ['±', 'neg'], ['0', '0'], ['.', '.'], ['=', '=']];
const KEYS_SCI = [['sin', 'sin('], ['cos', 'cos('], ['tan', 'tan('], ['√', 'sqrt('], ['ln', 'ln('], ['log', 'log('], ['xʸ', '^'], ['π', 'pi'], ['e', 'e'], ['%', '%'], ['abs', 'abs('], ['⌫', 'back']];
const UNIT_SETS = { Length: ['m', 'km', 'cm', 'mm', 'mi', 'yd', 'ft', 'in'], Weight: ['kg', 'g', 'lb', 'oz', 't'], Temperature: ['c', 'f', 'k'], Data: ['b', 'kb', 'mb', 'gb', 'tb', 'mib', 'gib'], Time: ['s', 'min', 'h', 'd', 'wk'], Speed: ['km/h', 'm/s', 'mph', 'kn'], Volume: ['l', 'ml', 'gal', 'cup'] };

export function calculatorApp(ctx) {
  return {
    name: 'Calculator', icon: 'calc', w: 420, h: 600,
    mount(body) {
      let expr = '', last = '', mode = 'std';
      body.innerHTML = `<div class="calc">
        <div class="seg calc-modes" role="tablist" aria-label="Calculator mode"><button role="tab" data-m="std">Standard</button><button role="tab" data-m="sci">Scientific</button><button role="tab" data-m="conv">Convert</button><button role="tab" data-m="hist">History</button></div>
        <div id="kPane"></div></div>`;
      const pane = $('#kPane', body);
      const hist = () => ctx.lists('calcHistory');
      function result() { try { return expr.trim() ? format(evaluate(expr.replace(/×/g, '*').replace(/÷/g, '/'))) : ''; } catch { return ''; } }
      function key(k) {
        if (k === 'clear') expr = '';
        else if (k === 'back') expr = expr.slice(0, -1);
        else if (k === 'neg') expr = expr ? `-(${expr})` : '-';
        else if (k === '=') {
          const r = result(); if (!r) { ctx.sound?.('error'); announce('Not a valid sum'); return; }
          ctx.setList('calcHistory', [{ e: expr, r }, ...hist()].slice(0, 50)); last = expr; expr = r.replace(/,/g, ''); announce('Equals ' + r);
        } else expr += k;
        drawDisplay();
      }
      function drawDisplay() {
        const d = $('#kExpr', body), r = $('#kRes', body); if (!d) return;
        d.value = expr; r.textContent = expr && result() && result() !== expr ? '= ' + result() : last ? last + ' =' : ' ';
      }
      function draw() {
        $$('[data-m]', body).forEach(b => b.setAttribute('aria-selected', String(b.dataset.m === mode)));
        if (mode === 'std' || mode === 'sci') {
          const keys = mode === 'sci' ? [...KEYS_SCI, ...KEYS_STD] : KEYS_STD;
          pane.innerHTML = `<div class="kdisp"><small id="kRes" class="faint mono"> </small><input id="kExpr" class="mono" aria-label="Expression — type or use the keys" autocomplete="off" spellcheck="false"></div>
            <div class="kpad ${mode}">${keys.map(([l, v]) => `<button class="kk ${/[=]/.test(v) ? 'eq' : /^[\d.]$/.test(v) ? 'num' : ''}" data-k="${esc(v)}" aria-label="${esc({ '÷': 'divide', '×': 'times', '−': 'minus', '±': 'plus minus', '√': 'square root', 'xʸ': 'power', '⌫': 'backspace', C: 'clear' }[l] ?? l)}">${esc(l)}</button>`).join('')}</div>`;
          const inp = $('#kExpr', body);
          inp.oninput = () => { expr = inp.value; drawDisplay(); };
          inp.onkeydown = e => { if (e.key === 'Enter' || e.key === '=') { e.preventDefault(); key('='); } if (e.key === 'Escape' && expr) { e.preventDefault(); key('clear'); } };
          $$('[data-k]', pane).forEach(b => (b.onclick = () => { key(b.dataset.k); inp.focus(); }));
          drawDisplay(); setTimeout(() => inp.focus(), 30);
        } else if (mode === 'conv') {
          const cat = pane.dataset.cat || 'Length', units = UNIT_SETS[cat];
          pane.innerHTML = `<div class="conv"><label class="faint" for="cvCat">Measure</label><select id="cvCat" class="field">${Object.keys(UNIT_SETS).map(c => `<option ${c === cat ? 'selected' : ''}>${c}</option>`).join('')}</select>
            <div class="cvrow"><input id="cvA" class="field mono" inputmode="decimal" value="1" aria-label="Value"><select id="cvF" class="field" aria-label="From unit">${units.map((u, i) => `<option ${i === 0 ? 'selected' : ''}>${u}</option>`).join('')}</select></div>
            <div class="cvarrow">${ic('next')}</div>
            <div class="cvrow"><output id="cvB" class="field mono" aria-live="polite"></output><select id="cvT" class="field" aria-label="To unit">${units.map((u, i) => `<option ${i === 1 ? 'selected' : ''}>${u}</option>`).join('')}</select></div>
            <button class="btn sm" id="cvCopy">${ic('copy')}Copy result</button></div>`;
          const run = () => { const c = convert(`${$('#cvA', pane).value || 0} ${$('#cvF', pane).value} to ${$('#cvT', pane).value}`); $('#cvB', pane).textContent = c ? formatConversion(c).split(' = ')[1] : '—'; };
          $('#cvCat', pane).onchange = e => { pane.dataset.cat = e.target.value; draw(); };
          ['cvA', 'cvF', 'cvT'].forEach(id => ($('#' + id, pane).oninput = run)); $('#cvF', pane).onchange = run; $('#cvT', pane).onchange = run;
          $('#cvCopy', pane).onclick = () => ctx.copyText($('#cvB', pane).textContent);
          run();
        } else {
          const h = hist();
          pane.innerHTML = h.length ? `<div class="list">${h.map((x, i) => `<button class="item" data-h="${i}"><span class="mono" style="flex:1;text-align:left">${esc(x.e)}</span><b class="mono">= ${esc(x.r)}</b></button>`).join('')}</div><div class="row" style="justify-content:flex-end;margin-top:8px"><button class="btn sm" id="hClr">Clear history</button></div>`
            : `<div class="empty"><b>No calculations yet.</b><span>Results you get with = appear here.</span></div>`;
          $$('[data-h]', pane).forEach(b => (b.onclick = () => { expr = h[+b.dataset.h].e; mode = 'std'; draw(); }));
          $('#hClr', pane)?.addEventListener('click', () => { ctx.setList('calcHistory', []); draw(); });
        }
      }
      $$('[data-m]', body).forEach(b => (b.onclick = () => { mode = b.dataset.m; draw(); }));
      draw();
      return {};
    },
  };
}

// ---------------- Clock ----------------
export function clockApp(ctx) {
  return {
    name: 'Clock', icon: 'clock', w: 560, h: 560,
    mount(body) {
      let tab = 'world', sw = { run: false, t0: 0, acc: 0, laps: [] }, raf = 0, tick = 0;
      body.innerHTML = `<div class="clockapp"><div class="seg" role="tablist" aria-label="Clock">${[['world', 'World'], ['alarm', 'Alarms'], ['sw', 'Stopwatch'], ['timer', 'Timer']].map(([k, l]) => `<button role="tab" data-t="${k}">${l}</button>`).join('')}</div><div id="cPane" class="cpane"></div></div>`;
      const pane = $('#cPane', body);
      const twelve = () => ctx.pref('clock.format') === '12';
      function draw() {
        cancelAnimationFrame(raf); clearInterval(tick);
        $$('[data-t]', body).forEach(b => b.setAttribute('aria-selected', String(b.dataset.t === tab)));
        if (tab === 'world') {
          const list = ctx.lists('clocks');
          const zones = Object.entries(ZONES).filter(([k], i, a) => a.findIndex(([, z]) => z === a[i][1]) === i).map(([k, z]) => [k.replace(/\b\w/g, c => c.toUpperCase()), z]).sort();
          pane.innerHTML = `<div class="wclocks" id="wc"></div>
            <div class="row" style="gap:8px;margin-top:12px"><select id="wcAdd" class="field" aria-label="City"><option value="">Add a city…</option>${zones.map(([n, z]) => `<option value="${esc(n + '|' + z)}">${esc(n)}</option>`).join('')}</select></div>`;
          const paint = () => {
            const now = new Date(), here = Intl.DateTimeFormat().resolvedOptions().timeZone;
            const rows = [{ n: 'Here', z: here }, ...list];
            $('#wc', pane).innerHTML = rows.map((c, i) => {
              const t = new Intl.DateTimeFormat(twelve() ? 'en-US' : 'en-GB', { timeZone: c.z, hour: '2-digit', minute: '2-digit', hour12: twelve() }).format(now);
              const d = new Intl.DateTimeFormat('en-GB', { timeZone: c.z, weekday: 'short' }).format(now);
              const off = (new Date(now.toLocaleString('en-US', { timeZone: c.z })) - new Date(now.toLocaleString('en-US', { timeZone: here }))) / 3600000;
              return `<div class="wc"><div><b>${esc(c.n)}</b><small class="faint">${d} · ${off === 0 ? 'same time' : (off > 0 ? '+' : '') + off + ' h'}</small></div><span class="mono">${t}</span>${i ? `<button class="ibtn" data-rm="${i - 1}" aria-label="Remove ${esc(c.n)}">${ic('x')}</button>` : '<span></span>'}</div>`;
            }).join('');
            $$('[data-rm]', pane).forEach(b => (b.onclick = () => { ctx.setList('clocks', list.filter((_, j) => j !== +b.dataset.rm)); draw(); }));
          };
          $('#wcAdd', pane).onchange = e => { const [n, z] = e.target.value.split('|'); if (n && !list.some(c => c.z === z)) { ctx.setList('clocks', [...list, { n, z }]); draw(); } };
          paint(); tick = setInterval(paint, 15000);
        } else if (tab === 'alarm') {
          const al = ctx.lists('alarms');
          pane.innerHTML = `<p class="faint" style="margin:0 0 10px;font-size:var(--t-sm)">Alarms ring while YUKI is open. In YUKI OS they wake the system.</p>
            ${al.length ? `<div class="list">${al.map((a, i) => `<div class="item"><span class="mono" style="font-size:22px;flex:1">${esc(a.t)}</span><span class="faint" style="flex:2">${esc(a.label || 'Alarm')}</span><button class="tog" role="switch" data-on="${i}" aria-checked="${a.on}" aria-label="Alarm ${esc(a.t)} on"></button><button class="ibtn" data-del="${i}" aria-label="Delete alarm ${esc(a.t)}">${ic('trash')}</button></div>`).join('')}</div>` : '<div class="empty"><b>No alarms.</b></div>'}
            <form class="row" id="aForm" style="gap:8px;margin-top:12px"><input type="time" class="field" name="t" required aria-label="Time" value="07:00"><input class="field" name="label" placeholder="Label" aria-label="Label" style="flex:1"><button class="btn pri">${ic('plus')}Add</button></form>`;
          $('#aForm', pane).onsubmit = e => { e.preventDefault(); const f = new FormData(e.target); ctx.setList('alarms', [...al, { id: Date.now().toString(36), t: f.get('t'), label: String(f.get('label') || '').slice(0, 60), on: true }]); announce('Alarm added'); draw(); };
          $$('[data-on]', pane).forEach(b => (b.onclick = () => { ctx.setList('alarms', al.map((a, i) => (i === +b.dataset.on ? { ...a, on: !a.on } : a))); draw(); }));
          $$('[data-del]', pane).forEach(b => (b.onclick = () => { ctx.setList('alarms', al.filter((_, i) => i !== +b.dataset.del)); draw(); }));
        } else if (tab === 'sw') {
          const el = () => sw.acc + (sw.run ? performance.now() - sw.t0 : 0);
          pane.innerHTML = `<div class="bigtime mono" id="swT" role="timer" aria-live="off">${fmtMs(el())}</div>
            <div class="row" style="justify-content:center;gap:10px"><button class="btn pri" id="swGo">${sw.run ? 'Pause' : el() ? 'Resume' : 'Start'}</button><button class="btn" id="swLap" ${sw.run ? '' : 'disabled'}>Lap</button><button class="btn" id="swRst" ${el() ? '' : 'disabled'}>Reset</button></div>
            <ol class="laps mono">${sw.laps.map((l, i) => `<li><span>Lap ${sw.laps.length - i}</span><span>${fmtMs(l)}</span></li>`).join('')}</ol>`;
          const loop = () => { const t = $('#swT', pane); if (t) t.textContent = fmtMs(el()); if (sw.run) raf = requestAnimationFrame(loop); };
          $('#swGo', pane).onclick = () => { if (sw.run) { sw.acc = el(); sw.run = false; } else { sw.t0 = performance.now(); sw.run = true; } draw(); };
          $('#swLap', pane).onclick = () => { const prev = sw.laps.reduce((a, b) => a + b, 0); sw.laps.unshift(el() - prev); draw(); };
          $('#swRst', pane).onclick = () => { sw = { run: false, t0: 0, acc: 0, laps: [] }; draw(); };
          loop();
        } else {
          pane.innerHTML = `<div class="tpresets">${[1, 3, 5, 10, 15, 25, 30, 45, 60].map(m => `<button class="btn" data-min="${m}">${m} min</button>`).join('')}</div>
            <form class="row" id="tForm" style="gap:8px;margin-top:12px;justify-content:center"><input class="field mono" name="m" type="number" min="1" max="1440" value="20" aria-label="Minutes" style="width:110px"><button class="btn pri">${ic('play')}Start</button></form>
            <p class="faint" style="text-align:center;font-size:var(--t-sm)">Timers keep running in the taskbar while you work. Tip: type “timer 10” in Command.</p>`;
          $$('[data-min]', pane).forEach(b => (b.onclick = () => ctx.startTimer({ ms: +b.dataset.min * 60000, label: `${b.dataset.min} min timer` })));
          $('#tForm', pane).onsubmit = e => { e.preventDefault(); const m = +new FormData(e.target).get('m'); if (m > 0) ctx.startTimer({ ms: m * 60000, label: `${m} min timer` }); };
        }
      }
      $$('[data-t]', body).forEach(b => (b.onclick = () => { tab = b.dataset.t; draw(); }));
      draw();
      return { unmount: () => { cancelAnimationFrame(raf); clearInterval(tick); } };
    },
  };
}

// ---------------- Focus (Pomodoro) ----------------
export function focusApp(ctx) {
  return {
    name: 'Focus', icon: 'target', w: 460, h: 560,
    mount(body) {
      const S = ctx.focus;   // shared session lives in the shell so it survives closing the window
      body.innerHTML = `<div class="focus"><div class="fring" aria-hidden="true"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="44" class="trk"/><circle id="fArc" cx="50" cy="50" r="44" class="arc" pathLength="100"/></svg><div class="fmid"><b id="fTime" class="mono">--:--</b><small id="fPhase" class="faint"></small></div></div>
        <div class="row" style="justify-content:center;gap:10px"><button class="btn pri" id="fGo"></button><button class="btn" id="fSkip">Skip</button><button class="btn ghost" id="fStop">Stop</button></div>
        <div class="setrow" style="margin-top:16px"><div><b>Focus / break</b><small>Minutes for each part of a round.</small></div><span class="row" style="gap:6px"><input class="field mono" id="fW" type="number" min="5" max="120" aria-label="Focus minutes" style="width:70px"><span class="faint">/</span><input class="field mono" id="fR" type="number" min="1" max="60" aria-label="Break minutes" style="width:70px"></span></div>
        <div class="setrow"><div><b>Silent while focusing</b><small>Notifications wait until your break.</small></div><button class="tog" role="switch" id="fSil" aria-label="Silent while focusing"></button></div>
        <p class="faint" id="fToday" style="text-align:center;font-size:var(--t-sm)"></p></div>`;
      const paint = () => {
        const s = S.state(), left = s.running || s.paused ? s.left : ctx.pref('focus.work') * 60000, total = (s.phase === 'rest' ? ctx.pref('focus.rest') : ctx.pref('focus.work')) * 60000;
        $('#fTime', body).textContent = fmtMs(left, false);
        $('#fPhase', body).textContent = s.running || s.paused ? (s.phase === 'rest' ? 'Break' : 'Focus') + ` · round ${s.round}` + (s.paused ? ' · paused' : '') : 'Ready';
        $('#fArc', body).style.strokeDashoffset = String(100 - 100 * (1 - left / total));
        $('#fGo', body).textContent = s.running ? 'Pause' : s.paused ? 'Resume' : 'Start focus';
        $('#fSkip', body).disabled = !(s.running || s.paused); $('#fStop', body).disabled = !(s.running || s.paused);
        $('#fW', body).value = ctx.pref('focus.work'); $('#fR', body).value = ctx.pref('focus.rest');
        $('#fSil', body).setAttribute('aria-checked', String(ctx.pref('focus.silent')));
        const today = ctx.lists('focusLog').filter(x => x.d === new Date().toISOString().slice(0, 10)).reduce((a, x) => a + (x.m || 0), 0);
        $('#fToday', body).textContent = today ? `Focused ${today} min today.` : 'No focus time yet today.';
      };
      $('#fGo', body).onclick = () => { const s = S.state(); s.running ? S.pause() : s.paused ? S.resume() : S.start(); paint(); };
      $('#fSkip', body).onclick = () => { S.skip(); paint(); };
      $('#fStop', body).onclick = () => { S.stop(); paint(); };
      $('#fW', body).onchange = e => ctx.setPref('focus.work', +e.target.value);
      $('#fR', body).onchange = e => ctx.setPref('focus.rest', +e.target.value);
      $('#fSil', body).onclick = () => { ctx.setPref('focus.silent', !ctx.pref('focus.silent')); paint(); };
      const t = setInterval(paint, 500); paint();
      return { unmount: () => clearInterval(t) };
    },
  };
}
