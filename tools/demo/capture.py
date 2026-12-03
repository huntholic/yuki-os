"""Capture crisp per-scene footage of the shell lab for the edited film.

Uses the Chrome DevTools screencast (JPEG frames with timestamps) instead of Playwright's low-bitrate
video. Writes /tmp/yuki-film/raw/<scene>/NNNNN.jpg resampled to 30 fps, plus focus events for zooms.
Usage: python3 tools/demo/capture.py
"""
import asyncio, base64, functools, http.server, io, json, math, os, random, shutil, threading
from playwright.async_api import async_playwright
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = '/tmp/yuki-film/raw'
VW, VH, DPR, FPS = 1440, 810, 1.5, 30


def serve():
    h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=os.path.join(ROOT, 'shell-lab'))
    http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
    s = http.server.ThreadingHTTPServer(('127.0.0.1', 8796), h)
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s


def mountains():
    im = Image.new('L', (1920, 1080), 0); d = ImageDraw.Draw(im)
    for y in range(1080): d.line([(0, y), (1920, y)], fill=int(30 + 120 * (y / 1080) ** 2))
    for k, (base, amp, tone) in enumerate([(620, 160, 70), (720, 120, 40), (840, 80, 15)]):
        pts = [(x, base - amp * (0.6 * math.sin(x / 210 + k) + 0.4 * math.sin(x / 77 + k * 2))) for x in range(0, 1921, 8)]
        d.polygon(pts + [(1920, 1080), (0, 1080)], fill=tone)
    d.ellipse([1320, 180, 1460, 320], fill=235)
    b = io.BytesIO(); im.filter(ImageFilter.GaussianBlur(1.2)).convert('RGB').save(b, 'JPEG', quality=92); return b.getvalue()


class Rec:
    def __init__(self, pg, cdp):
        self.pg, self.cdp, self.frames, self.events, self.t0, self.on, self.sounds = pg, cdp, [], [], 0, False, []
        cdp.on('Page.screencastFrame', self._frame)

    def _frame(self, p):
        if self.on: self.frames.append((p['metadata']['timestamp'], p['data']))
        asyncio.ensure_future(self.cdp.send('Page.screencastFrameAck', {'sessionId': p['sessionId']}))

    async def start(self):
        self.frames, self.events, self.sounds, self.on = [], [], [], True
        await self.cdp.send('Page.startScreencast', {'format': 'jpeg', 'quality': 92, 'maxWidth': int(VW * DPR), 'maxHeight': int(VH * DPR), 'everyNthFrame': 1})
        await self.pg.wait_for_timeout(250)
        self.t0 = self.frames[0][0] if self.frames else asyncio.get_event_loop().time()
        self.wall0 = asyncio.get_event_loop().time()

    def now(self): return asyncio.get_event_loop().time() - self.wall0

    def sound(self, kind):
        if self.on: self.sounds.append([kind, round(self.now(), 3)])

    async def focus(self, sel=None, rect=None, pad=36):
        """Mark a zoom target (CSS px) at the current time; sel=None and rect=None means full view."""
        if sel:
            rect = await self.pg.evaluate("(s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r ? [r.left, r.top, r.width, r.height] : null }", sel)
        self.events.append({'t': round(self.now(), 3), 'rect': rect, 'pad': pad})

    async def stop(self, name, length):
        # never cut the action short: a scene lasts at least until its last step plus a beat
        length = round(max(length, self.now() + 1.0), 2)
        await self.pg.wait_for_timeout(max(0, int((length - self.now()) * 1000)))
        self.on = False
        await self.cdp.send('Page.stopScreencast')
        d = os.path.join(OUT, name); shutil.rmtree(d, ignore_errors=True); os.makedirs(d)
        fr = sorted(self.frames)
        if not fr: raise RuntimeError('no frames for ' + name)
        base = fr[0][0]; n = int(length * FPS); j = 0
        for i in range(n):
            t = i / FPS
            while j + 1 < len(fr) and fr[j + 1][0] - base <= t: j += 1
            with open(os.path.join(d, f'{i:05d}.jpg'), 'wb') as f: f.write(base64.b64decode(fr[j][1]))
        json.dump({'length': length, 'events': self.events, 'sounds': self.sounds, 'vw': VW, 'vh': VH}, open(os.path.join(d, 'meta.json'), 'w'))
        print(f'{name}: {len(fr)} source frames → {n}')


CURSOR = """
(() => {
  const st = document.createElement('style');
  st.textContent = `#__cur{position:fixed;left:-60px;top:-60px;z-index:2147483647;pointer-events:none;filter:drop-shadow(0 3px 6px rgba(0,0,0,.45));transform-origin:3px 3px;transition:transform .14s cubic-bezier(.3,.7,.3,1)}
    #__cur.down{transform:scale(.84)}
    .__rip{position:fixed;z-index:2147483646;pointer-events:none;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;border:2px solid rgba(255,255,255,.85);animation:__rip .55s cubic-bezier(.2,.7,.3,1) forwards}
    @keyframes __rip{from{transform:scale(.25);opacity:.9}to{transform:scale(1.5);opacity:0}}`;
  const c = document.createElement('div'); c.id = '__cur';
  c.innerHTML = '<svg width="24" height="28" viewBox="0 0 24 28"><path d="M3 2.5 L3 22 L8.2 17.2 L11.8 25.2 L15.4 23.6 L11.9 15.9 L19 15.9 Z" fill="#fff" stroke="#111" stroke-width="1.5" stroke-linejoin="round"/></svg>';
  const put = () => { document.documentElement.appendChild(st); document.documentElement.appendChild(c); };
  document.readyState === 'loading' ? addEventListener('DOMContentLoaded', put) : put();
  addEventListener('mousemove', e => { c.style.left = e.clientX - 3 + 'px'; c.style.top = e.clientY - 3 + 'px'; }, true);
  addEventListener('mousedown', e => { c.classList.add('down'); const r = document.createElement('div'); r.className = '__rip'; r.style.left = e.clientX + 'px'; r.style.top = e.clientY + 'px'; document.documentElement.appendChild(r); setTimeout(() => r.remove(), 700); }, true);
  addEventListener('mouseup', () => c.classList.remove('down'), true);
  setInterval(() => { if (c !== document.documentElement.lastElementChild && !document.querySelector('.__rip')) document.documentElement.appendChild(c); }, 200);
})();
"""


async def main():
    srv = serve(); url = 'http://127.0.0.1:8796/'
    shutil.rmtree(OUT, ignore_errors=True); os.makedirs(OUT)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'))
        ctx = await b.new_context(viewport={'width': VW, 'height': VH}, device_scale_factor=DPR)
        await ctx.add_init_script(CURSOR)
        pg = await ctx.new_page(); cdp = await ctx.new_cdp_session(pg); r = Rec(pg, cdp)
        w = pg.wait_for_timeout
        pos = {'x': VW * .62, 'y': VH * .55}
        rnd = random.Random(11)
        async def glide(x0, y0, x, y, dur):
            d = math.hypot(x - x0, y - y0)
            if d < 1: return
            nx, ny = -(y - y0) / d, (x - x0) / d; bend = rnd.uniform(-.16, .16) * min(d, 500)
            cx, cy = (x0 + x) / 2 + nx * bend, (y0 + y) / 2 + ny * bend
            n = max(8, int(dur * 60))
            for i in range(1, n + 1):
                t = i / n; e = t * t * t * (t * (6 * t - 15) + 10)        # smootherstep: slow start, slow finish
                bx = (1 - e) ** 2 * x0 + 2 * (1 - e) * e * cx + e * e * x
                by = (1 - e) ** 2 * y0 + 2 * (1 - e) * e * cy + e * e * y
                await pg.mouse.move(bx, by); await asyncio.sleep(dur / n)
        async def move(x, y, ms=None):
            x0, y0 = pos['x'], pos['y']; d = math.hypot(x - x0, y - y0)
            dur = (ms / 1000) if ms else min(1.05, .32 + d / 1500)
            if d > 260:                                                   # long moves overshoot a touch, then settle
                ox, oy = x + (x - x0) / d * rnd.uniform(6, 14), y + (y - y0) / d * rnd.uniform(4, 10)
                await glide(x0, y0, ox, oy, dur * .86); await glide(ox, oy, x, y, .16)
            else: await glide(x0, y0, x, y, dur)
            pos['x'], pos['y'] = x, y
        async def click(sel, ms=None, dx=.5, dy=.5):
            loc = pg.locator(sel).first; await loc.scroll_into_view_if_needed(); box = await loc.bounding_box()
            await move(box['x'] + box['width'] * dx + rnd.uniform(-3, 3), box['y'] + box['height'] * dy + rnd.uniform(-2, 2)); await w(rnd.randint(90, 170))
            r.sound('click'); await pg.mouse.down(); await w(rnd.randint(60, 95)); await pg.mouse.up()
        async def typ(text, delay=None):
            for ch in text:
                r.sound('space' if ch == ' ' else 'key'); await pg.keyboard.type(ch)
                base = rnd.gauss(78, 26) if delay is None else rnd.gauss(delay, delay * .3)
                if ch == ' ' and rnd.random() < .3: base += rnd.uniform(60, 160)
                await asyncio.sleep(max(.03, min(.24, base / 1000)))
        async def key(k):
            r.sound('key'); await pg.keyboard.press(k); await w(rnd.randint(70, 140))
        async def typ_in(sel, text, delay=None):
            await pg.locator(sel).first.focus(); await typ(text, delay)
        close_all = lambda: pg.evaluate("(() => { let x; while ((x = __yuki.wm.front())) __yuki.wm.close(x); })()")
        no_toasts = lambda: pg.evaluate("document.querySelectorAll('.toast').forEach(t => t.remove())")
        await pg.goto(url); await pg.evaluate("localStorage.clear(); localStorage.setItem('yuki.shell-lab', JSON.stringify({version:5, firstRun:false}))")
        await pg.evaluate("(async () => { const d = await navigator.storage.getDirectory(); for await (const [n] of d.entries()) await d.removeEntry(n, {recursive:true}); })()")
        await pg.goto(url); await pg.wait_for_function('window.__yuki'); await w(2600)
        await move(VW * .62, VH * .55, 50)

        # 1 — lock → desktop
        await r.start(); await w(1400); await key('Enter'); await w(1600)
        await move(VW * .5, VH - 60, 900); await r.focus('#taskbar', pad=60); await w(2200); await r.focus(None); await move(VW * .7, VH * .45, 700)
        await r.stop('s1-desktop', 7.5)

        # 2 — Command: maths, units, a timer that lands in the Pill
        await r.start(); await w(400); await pg.keyboard.press('Control+k'); await w(250); await r.focus('#cmd', pad=50); await w(500)
        await typ('1299*12/100'); await w(1000)
        await pg.fill('#cmdq', ''); await typ('10 km in miles'); await w(1000)
        await pg.fill('#cmdq', ''); await typ('timer 5 min'); await w(700); await key('Enter'); await w(500)
        await no_toasts(); await r.focus('#pill', pad=150); await w(1700); await r.focus(None)
        await r.stop('s2-command', 9.5)

        # 3 — Write: type a document, save a real .docx
        await close_all(); await pg.evaluate("__yuki.ctx.timers ? 0 : 0; document.querySelectorAll('#pill [data-a]').forEach(b => b.click())")
        await pg.evaluate("__yuki.wm.open('write')"); await w(700); await pg.keyboard.press('Alt+ArrowUp'); await w(500)
        await r.start(); await w(300); await r.focus('.win.front .wpage', pad=40)
        await click('.win.front .wpage h1'); await pg.keyboard.press('Control+a'); await typ('Launch plan'); await key('Enter')
        await typ('Ship YUKI 1.0 '); await pg.keyboard.press('Control+b'); await typ('this week'); await pg.keyboard.press('Control+b'); await typ('.'); await key('Enter')
        await click('.win.front [data-cmd="insertUnorderedList"]'); await typ('Record the film'); await key('Enter'); await typ('Post on GitHub'); await w(500)
        await r.focus('.win.front .otbar', pad=40); await click('.win.front #wSave'); await w(500); await key('Enter'); await w(700)
        await r.focus('.win.front .ostatus', pad=120); await w(1500)
        await r.stop('s3-write', 12)

        # 4 — Sheets: numbers, a formula, Σ, a chart
        await close_all(); await pg.evaluate("__yuki.wm.open('sheets')"); await w(700); await pg.keyboard.press('Alt+ArrowUp'); await w(500)
        await r.start(); await w(300); await r.focus('.win.front .gridwrap', pad=-60)
        rows = [('Rent', '15000'), ('Food', '6000'), ('Travel', '2500')]
        await click('td[data-k="A1"]'); await typ('Budget'); await key('Tab'); await typ('Amount'); await key('Enter')
        for i, (a, b2) in enumerate(rows):
            await click(f'td[data-k="A{i + 2}"]'); await typ(a, 60); await key('Tab'); await typ(b2, 60); await key('Enter')
        await click('td[data-k="B5"]'); await click('#sSum'); await w(400)
        await click('td[data-k="B2"]'); await pg.keyboard.down('Shift'); await click('td[data-k="B4"]'); await pg.keyboard.up('Shift')
        box = await pg.locator('.win.front #sFmt').bounding_box(); await move(box['x'] + 40, box['y'] + 12, 500); await pg.select_option('.win.front #sFmt', 'inr'); await w(400)
        await r.focus('.win.front .ostatus', pad=160); await w(700)
        await click('#sChart'); await r.focus('.win.front #sChartBox', pad=60); await w(1500)
        await r.stop('s4-sheets', 12)

        # 5 — Slides: a big-number slide, a theme, present
        await close_all(); await pg.evaluate("__yuki.wm.open('slides')"); await w(700); await pg.keyboard.press('Alt+ArrowUp'); await w(500)
        await r.start(); await w(300)
        await click('#pAdd'); await pg.select_option('.win.front #pLayout', 'big'); await w(300)
        await click('.win.front [data-f="title"]'); await pg.keyboard.press('Control+a'); await typ('501')
        await click('.win.front [data-f="body"]'); await pg.keyboard.press('Control+a'); await typ('apps in YUKI Store')
        box = await pg.locator('.win.front #pTheme').bounding_box(); await move(box['x'] + 40, box['y'] + 12, 500); await pg.select_option('.win.front #pTheme', 'speed'); await w(700)
        await click('#pPlay'); await w(2000); await pg.keyboard.press('Escape'); await w(400)
        await r.stop('s5-slides', 12)

        # 6 — Shield: live warning, scan, quarantine
        await close_all(); await r.start(); await w(300)
        await pg.evaluate("__yuki.vfs.write('/Downloads/invoice.pdf.exe', new Uint8Array([77,90,144,0]), {overwrite:true})"); await w(900)
        await r.focus('#toasts', pad=120); await w(1500); await r.focus(None); await no_toasts()
        await pg.evaluate("__yuki.vfs.write('/Downloads/eicar.txt', 'X5O!P%@AP[4\\\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*', {overwrite:true}); __yuki.wm.open('shield')"); await w(700); await no_toasts()
        await click('#shScan'); await w(900); await r.focus('.win.front #shRes', pad=50); await w(900)
        await click('#shRes [data-qi="0"]'); await w(900); await no_toasts(); await w(600)
        await r.stop('s6-shield', 10)

        # 7 — Store: search, open an app, get it
        await close_all(); await pg.evaluate("__yuki.wm.open('software')"); await w(700); await pg.keyboard.press('Alt+ArrowUp'); await w(600)
        await r.start(); await w(600)
        await click('.win.front #sq'); await typ_in('.win.front #sq', 'disc', 110); await w(700)
        await click('.win.front [data-app="com-discordapp-discord"]'); await w(600); await r.focus('.win.front .sdetail', pad=60); await w(500)
        await click('.win.front [data-getweb="com-discordapp-discord"]'); await w(1100); await no_toasts(); await r.focus(None)
        await click('.win.front .ystore .side [data-cat="Games"]'); await w(1400)
        await r.stop('s7-store', 10.5)

        # 8 — Machines: a Windows 11 machine
        await close_all(); await pg.evaluate("__yuki.wm.open('machines')"); await w(700); await pg.keyboard.press('Alt+ArrowUp'); await w(500)
        await r.start(); await w(300); await r.focus('.win.front', pad=24)
        await click('.win.front .ocard[data-os="win11"]'); await w(500)
        await click('.win.front [name=iso]'); await typ_in('.win.front [name=iso]', '~/Downloads/Win11.iso', 55)
        await click('.win.front #mf .btn.pri'); await w(500); await no_toasts(); await r.focus('.win.front .mcmds', pad=40); await w(1800)
        await r.stop('s8-machines', 10)

        # 9 — Care: score, FPS overlay, Boost
        await close_all(); await pg.evaluate("__yuki.wm.open('care')"); await w(1200)
        await r.start(); await w(300); await r.focus('.win.front', pad=30); await w(900)
        await pg.keyboard.press('Control+Shift+F'); await w(300); await r.focus('#perfhud', pad=110); await w(1500)
        await r.focus(None); await click('.win.front #cBoost'); await w(1200); await no_toasts()
        await pg.keyboard.press('Control+Shift+F'); await w(300)
        await r.stop('s9-care', 7.5)

        # 10 — Panel Mode + Pill + Scratchpad
        await close_all(); await pg.evaluate("__yuki.boost ? 0 : 0; document.body.classList.contains('boost') && __yuki.ctx.boost && __yuki.ctx.boost(false)")
        await pg.evaluate("['notes','files','calendar','write'].forEach(a => __yuki.wm.open(a))"); await w(900)
        await pg.keyboard.press('Control+k'); await typ('timer 25 min'); await w(300); await key('Enter'); await w(400); await no_toasts()
        await r.start(); await w(500); await pg.keyboard.press('Alt+p'); await w(1700)
        await r.focus('#pill', pad=160); await w(1200); await r.focus(None)
        await pg.keyboard.press('Alt+x'); await w(400); await r.focus('#scratch', pad=70); await typ_in('#spT', 'call bhai at 6, buy milk'); await w(900); await pg.keyboard.press('Escape'); await r.focus(None); await w(300)
        await r.stop('s10-panel', 9.5)

        # 11 — Ensō Clock wallpaper
        await pg.keyboard.press('Alt+p'); await close_all(); await pg.evaluate("document.querySelectorAll('#pill [data-a]').forEach(b => b.click())")
        await pg.evaluate("__yuki.wm.open('settings','appearance')"); await w(900)
        await r.start(); await w(300); await r.focus('.win.front .walls', pad=60); await w(600)
        await click('.win.front .walls [data-v="enso-clock"]'); await w(900); await r.focus(None)
        await pg.evaluate("__yuki.wm.minimize(__yuki.wm.front())"); await move(VW * .8, VH * .3, 600); await w(2400)
        await r.stop('s11-wallpaper', 7.5)
        await b.close()
    srv.shutdown()

asyncio.run(main())
