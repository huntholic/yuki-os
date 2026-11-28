// Recorder (voice + screen), Camera, and real pixel screenshots. All use the browser's own permission prompts;
// nothing is captured until you say yes, and recordings are saved only to your YUKI files.
import { $, $$, esc } from '../core/dom.js';
import { ic } from '../core/icons.js';
import { announce } from '../core/a11y.js';

const stamp = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}.${p(d.getMinutes())}.${p(d.getSeconds())}`; };
const pickMime = list => list.find(t => window.MediaRecorder?.isTypeSupported?.(t)) ?? '';
const fmt = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

async function saveTo(ctx, dir, name, blob) {
  await ctx.vfs.mkdir(dir.split('/').slice(0, 2).join('/')).catch(() => {});
  await ctx.vfs.mkdir(dir).catch(() => {});
  const path = `${dir}/${name}`;
  await ctx.vfs.write(path, blob, { overwrite: false });
  return path;
}

/** Real pixel screenshot of a screen/window/tab the person picks in the browser's dialog. */
export async function captureScreen(ctx) {
  if (!navigator.mediaDevices?.getDisplayMedia) { ctx.toast('This browser can’t capture the screen.', { icon: 'info' }); return null; }
  let stream;
  try { stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 5 }, audio: false }); }
  catch { ctx.toast('Screen capture was cancelled.', { icon: 'info' }); return null; }
  try {
    const v = document.createElement('video'); v.srcObject = stream; v.muted = true; await v.play();
    await new Promise(r => setTimeout(r, 250));
    const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d').drawImage(v, 0, 0);
    const blob = await new Promise(r => c.toBlob(r, 'image/png'));
    const path = await saveTo(ctx, '/Pictures/Screenshots', `Screen ${stamp()}.png`, blob);
    ctx.toast('Screenshot saved to Pictures › Screenshots', { icon: 'camera' }); announce('Screenshot saved');
    return path;
  } finally { stream.getTracks().forEach(t => t.stop()); }
}

export function recorderApp(ctx) {
  return {
    name: 'Recorder', icon: 'mic', w: 520, h: 560,
    mount(body) {
      let mode = 'voice', rec = null, stream = null, chunks = [], t0 = 0, tick = 0, raf = 0, actx = null;
      body.innerHTML = `<div class="recorder"><div class="seg" role="tablist" aria-label="What to record"><button role="tab" data-m="voice">${ic('mic')}Voice</button><button role="tab" data-m="screen">${ic('video')}Screen</button></div>
        <div class="recstage"><canvas id="rWave" width="440" height="120" aria-hidden="true"></canvas><div class="mono bigtime" id="rTime" role="timer">00:00</div><p class="faint" id="rHint"></p></div>
        <div class="row" style="justify-content:center;gap:10px"><button class="btn pri recbtn" id="rGo">${ic('dot')}Record</button><button class="btn" id="rPause" disabled>Pause</button></div>
        <h3 class="label" style="margin-top:18px">Recordings</h3><div class="list" id="rList"></div></div>`;
      const hint = () => ($('#rHint', body).textContent = mode === 'voice' ? 'Uses your microphone. Saved to Music › Recordings.' : 'Pick a screen, window or tab. Saved to Videos › Screen recordings.');
      async function list() {
        const dirs = ['/Music/Recordings', '/Videos/Screen recordings'], all = [];
        for (const d of dirs) { try { all.push(...(await ctx.vfs.list(d)).filter(f => f.kind !== 'dir')); } catch { /* not there yet */ } }
        all.sort((a, b) => (b.modified ?? 0) - (a.modified ?? 0));
        $('#rList', body).innerHTML = all.length ? all.slice(0, 20).map(f => `<div class="item"><span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(f.name)}</span><button class="ibtn" data-play="${esc(f.path)}" aria-label="Play ${esc(f.name)}">${ic('play')}</button></div>`).join('') : '<div class="empty"><b>Nothing recorded yet.</b></div>';
        $$('[data-play]', body).forEach(b => (b.onclick = () => ctx.openApp('media', b.dataset.play)));
      }
      function wave(src) {
        actx = new AudioContext(); const an = actx.createAnalyser(); an.fftSize = 512; actx.createMediaStreamSource(src).connect(an);
        const buf = new Uint8Array(an.fftSize), cv = $('#rWave', body), g = cv.getContext('2d');
        const loop = () => { an.getByteTimeDomainData(buf); g.clearRect(0, 0, cv.width, cv.height); g.strokeStyle = getComputedStyle(body).color; g.lineWidth = 2; g.beginPath();
          buf.forEach((v, i) => { const x = i / buf.length * cv.width, y = v / 255 * cv.height; i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); raf = requestAnimationFrame(loop); };
        loop();
      }
      async function start() {
        try {
          if (mode === 'voice') stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
          else stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio: true });
        } catch { ctx.toast(mode === 'voice' ? 'Microphone permission was not given.' : 'Screen recording was cancelled.', { icon: 'info' }); return; }
        const mime = mode === 'voice' ? pickMime(['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4']) : pickMime(['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4']);
        rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined); chunks = [];
        rec.ondataavailable = e => e.data.size && chunks.push(e.data);
        rec.onstop = async () => {
          const ext = (rec.mimeType || '').includes('mp4') ? (mode === 'voice' ? 'm4a' : 'mp4') : 'webm';
          const blob = new Blob(chunks, { type: rec.mimeType || (mode === 'voice' ? 'audio/webm' : 'video/webm') });
          const path = await saveTo(ctx, mode === 'voice' ? '/Music/Recordings' : '/Videos/Screen recordings', `${mode === 'voice' ? 'Voice' : 'Screen'} ${stamp()}.${ext}`, blob);
          ctx.toast('Saved ' + path.split('/').pop(), { icon: 'check' }); list();
        };
        stream.getVideoTracks()[0]?.addEventListener('ended', stop);   // "Stop sharing" in the browser bar
        if (stream.getAudioTracks().length) wave(stream);
        rec.start(1000); t0 = Date.now();
        tick = setInterval(() => ($('#rTime', body).textContent = fmt((Date.now() - t0) / 1000)), 250);
        $('#rGo', body).innerHTML = `${ic('square')}Stop`; $('#rPause', body).disabled = false; announce('Recording');
        ctx.setRecording?.(true);
      }
      function stop() {
        if (!rec) return;
        if (rec.state !== 'inactive') rec.stop();
        stream?.getTracks().forEach(t => t.stop()); clearInterval(tick); cancelAnimationFrame(raf); actx?.close(); actx = null;
        rec = null; $('#rGo', body).innerHTML = `${ic('dot')}Record`; $('#rPause', body).disabled = true; $('#rPause', body).textContent = 'Pause'; announce('Recording saved');
        ctx.setRecording?.(false);
      }
      $('#rGo', body).onclick = () => (rec ? stop() : start());
      $('#rPause', body).onclick = e => { if (!rec) return; if (rec.state === 'recording') { rec.pause(); e.target.textContent = 'Resume'; } else { rec.resume(); e.target.textContent = 'Pause'; } };
      $$('[data-m]', body).forEach(b => (b.onclick = () => { if (rec) return; mode = b.dataset.m; $$('[data-m]', body).forEach(x => x.setAttribute('aria-selected', String(x === b))); hint(); }));
      $$('[data-m]', body)[0].setAttribute('aria-selected', 'true'); hint(); list();
      return { unmount: stop };
    },
  };
}

export function cameraApp(ctx) {
  return {
    name: 'Camera', icon: 'camera', w: 720, h: 600,
    mount(body) {
      let stream = null, mirror = true, timer = 0;
      body.innerHTML = `<div class="camera"><div class="camstage"><video id="cV" playsinline muted></video><div class="camcount mono" id="cN" aria-live="assertive"></div>
        <div class="empty" id="cOff"><b>Camera is off.</b><span>YUKI asks your browser for permission when you turn it on. Photos go to Pictures › Camera.</span><button class="btn pri" id="cOn">${ic('camera')}Turn on camera</button></div></div>
        <div class="row" style="justify-content:center;gap:10px;padding:12px"><button class="btn" id="cMir" aria-pressed="true">Mirror</button><div class="seg" aria-label="Self-timer"><button data-t="0" aria-pressed="true">No timer</button><button data-t="3">3 s</button><button data-t="10">10 s</button></div><button class="btn pri" id="cShot" disabled>${ic('camera')}Take photo</button></div></div>`;
      const v = $('#cV', body);
      async function on() {
        try { stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false }); }
        catch { ctx.toast('Camera permission was not given, or there is no camera.', { icon: 'info' }); return; }
        v.srcObject = stream; await v.play(); $('#cOff', body).hidden = true; $('#cShot', body).disabled = false; v.style.transform = mirror ? 'scaleX(-1)' : '';
      }
      async function shoot() {
        for (let n = timer; n > 0; n--) { $('#cN', body).textContent = n; await new Promise(r => setTimeout(r, 1000)); }
        $('#cN', body).textContent = '';
        const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; const g = c.getContext('2d');
        if (mirror) { g.translate(c.width, 0); g.scale(-1, 1); } g.drawImage(v, 0, 0);
        body.querySelector('.camstage').animate([{ opacity: .2 }, { opacity: 1 }], 300);
        const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .92));
        const path = await saveTo(ctx, '/Pictures/Camera', `Photo ${stamp()}.jpg`, blob);
        ctx.toast('Photo saved — open in Photos', { icon: 'image' }); announce('Photo saved'); return path;
      }
      $('#cOn', body).onclick = on;
      $('#cShot', body).onclick = shoot;
      $('#cMir', body).onclick = e => { mirror = !mirror; e.currentTarget.setAttribute('aria-pressed', String(mirror)); v.style.transform = mirror ? 'scaleX(-1)' : ''; };
      $$('[data-t]', body).forEach(b => (b.onclick = () => { timer = +b.dataset.t; $$('[data-t]', body).forEach(x => x.setAttribute('aria-pressed', String(x === b))); }));
      return { unmount: () => stream?.getTracks().forEach(t => t.stop()) };
    },
  };
}
