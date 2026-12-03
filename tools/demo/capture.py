"""Capture crisp per-scene footage of the shell lab for the edited film.

Uses the Chrome DevTools screencast (JPEG frames with timestamps) instead of Playwright's low-bitrate
video. Writes /tmp/yuki-film/raw/<scene>/NNNNN.jpg resampled to 30 fps, plus focus events for zooms.
Usage: python3 tools/demo/capture.py
"""
import asyncio, base64, functools, http.server, io, json, math, os, shutil, threading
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
        self.pg, self.cdp, self.frames, self.events, self.t0, self.on = pg, cdp, [], [], 0, False
        cdp.on('Page.screencastFrame', self._frame)

    def _frame(self, p):
        if self.on: self.frames.append((p['metadata']['timestamp'], p['data']))
        asyncio.ensure_future(self.cdp.send('Page.screencastFrameAck', {'sessionId': p['sessionId']}))

    async def start(self):
        self.frames, self.events, self.on = [], [], True
        await self.cdp.send('Page.startScreencast', {'format': 'jpeg', 'quality': 92, 'maxWidth': int(VW * DPR), 'maxHeight': int(VH * DPR), 'everyNthFrame': 1})
        await self.pg.wait_for_timeout(250)
        self.t0 = self.frames[0][0] if self.frames else asyncio.get_event_loop().time()
        self.wall0 = asyncio.get_event_loop().time()

    def now(self): return asyncio.get_event_loop().time() - self.wall0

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
        json.dump({'length': length, 'events': self.events, 'vw': VW, 'vh': VH}, open(os.path.join(d, 'meta.json'), 'w'))
        print(f'{name}: {len(fr)} source frames → {n}')


CURSOR = """
(() => {
  const c = document.createElement('div'); c.id = '__cur';
  c.innerHTML = '<svg width="22" height="26" viewBox="0 0 22 26"><path d="M2 2 L2 21 L7 16.5 L10.5 24 L14 22.5 L10.6 15.2 L17.5 15.2 Z" fill="#fff" stroke="#000" stroke-width="1.4" stroke-linejoin="round"/></svg>';
  Object.assign(c.style, { position: 'fixed', left: '-40px', top: '-40px', zIndex: 2147483647, pointerEvents: 'none', filter: 'drop-shadow(0 2px 3px rgba(0,0,0,.45))', transition: 'transform .12s' });
  const put = () => document.documentElement.appendChild(c);
  document.readyState === 'loading' ? addEventListener('DOMContentLoaded', put) : put();
  addEventListener('mousemove', e => { c.style.left = e.clientX - 2 + 'px'; c.style.top = e.clientY - 2 + 'px'; }, true);
  addEventListener('mousedown', () => c.style.transform = 'scale(.86)', true);
  addEventListener('mouseup', () => c.style.transform = '', true);
  setInterval(() => { if (c.parentNode !== document.documentElement || c !== document.documentElement.lastElementChild) document.documentElement.appendChild(c); }, 200);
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
        async def move(x, y, ms=520):
            steps = max(8, ms // 16)
            await pg.mouse.move(x, y, steps=steps); pos['x'], pos['y'] = x, y
        async def click(sel, ms=520, dx=.5, dy=.5):
            loc = pg.locator(sel).first; await loc.scroll_into_view_if_needed(); box = await loc.bounding_box()
            await move(box['x'] + box['width'] * dx, box['y'] + box['height'] * dy, ms); await w(120)
            await pg.mouse.down(); await w(70); await pg.mouse.up()
        async def typ(text, delay=70): await pg.keyboard.type(text, delay=delay)
        close_all = lambda: pg.evaluate("(() => { let x; while ((x = __yuki.wm.front())) __yuki.wm.close(x); })()")
        no_toasts = lambda: pg.evaluate("document.querySelectorAll('.toast').forEach(t => t.remove())")
        await pg.goto(url); await pg.evaluate("localStorage.clear(); localStorage.setItem('yuki.shell-lab', JSON.stringify({version:5, firstRun:false}))")
        await pg.evaluate("(async () => { const d = await navigator.storage.getDirectory(); for await (const [n] of d.entries()) await d.removeEntry(n, {recursive:true}); })()")
        await pg.goto(url); await pg.wait_for_function('window.__yuki'); await w(2600)
        await move(VW * .62, VH * .55, 50)

        # 1 — lock → desktop
        await r.start(); await w(1400); await pg.keyboard.press('Enter'); await w(1600)
        await move(VW * .5, VH - 60, 900); await r.focus('#taskbar', pad=60); await w(2200); await r.focus(None); await move(VW * .7, VH * .45, 700)
        await r.stop('s1-desktop', 7.5)

        # 2 — Command: maths, units, a timer that lands in the Pill
        await r.start(); await w(400); await pg.keyboard.press('Control+k'); await w(250); await r.focus('#cmd', pad=50); await w(500)
        await typ('1299*12/100', 85); await w(1000)
        await pg.fill('#cmdq', ''); await typ('10 km in miles', 70); await w(1000)
        await pg.fill('#cmdq', ''); await typ('timer 5 min', 80); await w(700); await pg.keyboard.press('Enter'); await w(500)
        await no_toasts(); await r.focus('#pill', pad=150); await w(1700); await r.focus(None)
        await r.stop('s2-command', 9.5)

        # 3 — Write: type a document, save a real .docx
        await close_all(); await pg.evaluate("__yuki.ctx.timers ? 0 : 0; document.querySelectorAll('#pill [data-a]').forEach(b => b.click())")
        await pg.evaluate("__yuki.wm.open('write')"); await w(700); await pg.keyboard.press('Alt+ArrowUp'); await w(500)
        await r.start(); await w(300); await r.focus('.win.front .wpage', pad=40)
        await click('.win.front .wpage h1', 700); await pg.keyboard.press('Control+a'); await typ('Launch plan', 75); await pg.keyboard.press('Enter')
        await typ('Ship YUKI 1.0 ', 55); await pg.keyboard.press('Control+b'); await typ('this week', 60); await pg.keyboard.press('Control+b'); await typ('.', 60); await pg.keyboard.press('Enter')
        await click('.win.front [data-cmd="insertUnorderedList"]', 600); await typ('Record the film', 50); await pg.keyboard.press('Enter'); await typ('Post on GitHub', 50); await w(500)
        await r.focus('.win.front .otbar', pad=40); await click('.win.front #wSave', 600); await w(500); await pg.keyboard.press('Enter'); await w(700)
        await r.focus('.win.front .ostatus', pad=120); await w(1500)
        await r.stop('s3-write', 12)

        # 4 — Sheets: numbers, a formula, Σ, a chart
        await close_all(); await pg.evaluate("__yuki.wm.open('sheets')"); await w(700); await pg.keyboard.press('Alt+ArrowUp'); await w(500)
        await r.start(); await w(300); await r.focus('.win.front .gridwrap', pad=-60)
        rows = [('Rent', '15000'), ('Food', '6000'), ('Travel', '2500')]
        await click('td[data-k="A1"]', 600); await typ('Budget', 60); await pg.keyboard.press('Tab'); await typ('Amount', 60); await pg.keyboard.press('Enter')
        for i, (a, b2) in enumerate(rows):
            await pg.locator(f'td[data-k="A{i + 2}"]').click(); await typ(a, 32); await pg.keyboard.press('Tab'); await typ(b2, 32); await pg.keyboard.press('Enter')
        await click('td[data-k="B5"]', 450); await click('#sSum', 500); await w(400)
        await click('td[data-k="B2"]', 400); await pg.keyboard.down('Shift'); await click('td[data-k="B4"]', 400); await pg.keyboard.up('Shift')
        box = await pg.locator('.win.front #sFmt').bounding_box(); await move(box['x'] + 40, box['y'] + 12, 500); await pg.select_option('.win.front #sFmt', 'inr'); await w(400)
        await r.focus('.win.front .ostatus', pad=160); await w(700)
        await click('#sChart', 500); await r.focus('.win.front #sChartBox', pad=60); await w(1500)
        await r.stop('s4-sheets', 12)

        # 5 — Slides: a big-number slide, a theme, present
        await close_all(); await pg.evaluate("__yuki.wm.open('slides')"); await w(700); await pg.keyboard.press('Alt+ArrowUp'); await w(500)
        await r.start(); await w(300)
        await click('#pAdd', 600); await pg.select_option('.win.front #pLayout', 'big'); await w(300)
        await click('.win.front [data-f="title"]', 500); await pg.keyboard.press('Control+a'); await typ('501', 120)
        await click('.win.front [data-f="body"]', 500); await pg.keyboard.press('Control+a'); await typ('apps in YUKI Store', 50)
        box = await pg.locator('.win.front #pTheme').bounding_box(); await move(box['x'] + 40, box['y'] + 12, 500); await pg.select_option('.win.front #pTheme', 'speed'); await w(700)
        await click('#pPlay', 500); await w(2000); await pg.keyboard.press('Escape'); await w(400)
        await r.stop('s5-slides', 12)

        # 6 — Shield: live warning, scan, quarantine
        await close_all(); await r.start(); await w(300)
        await pg.evaluate("__yuki.vfs.write('/Downloads/invoice.pdf.exe', new Uint8Array([77,90,144,0]), {overwrite:true})"); await w(900)
        await r.focus('#toasts', pad=120); await w(1500); await r.focus(None); await no_toasts()
        await pg.evaluate("__yuki.vfs.write('/Downloads/eicar.txt', 'X5O!P%@AP[4\\\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*', {overwrite:true}); __yuki.wm.open('shield')"); await w(700); await no_toasts()
        await click('#shScan', 700); await w(900); await r.focus('.win.front #shRes', pad=50); await w(900)
        await click('#shRes [data-qi="0"]', 700); await w(900); await no_toasts(); await w(600)
        await r.stop('s6-shield', 10)

        # 7 — Store: search, open an app, get it
        await close_all(); await pg.evaluate("__yuki.wm.open('software')"); await w(700); await pg.keyboard.press('Alt+ArrowUp'); await w(600)
        await r.start(); await w(600)
        await click('.win.front #sq', 700); await pg.locator('.win.front #sq').press_sequentially('disc', delay=120); await w(700)
        await click('.win.front [data-app="com-discordapp-discord"]', 700); await w(600); await r.focus('.win.front .sdetail', pad=60); await w(500)
        await click('.win.front [data-getweb="com-discordapp-discord"]', 700); await w(1100); await no_toasts(); await r.focus(None)
        await click('.win.front .ystore .side [data-cat="Games"]', 800); await w(1400)
        await r.stop('s7-store', 10.5)

        # 8 — Machines: a Windows 11 machine
        await close_all(); await pg.evaluate("__yuki.wm.open('machines')"); await w(700); await pg.keyboard.press('Alt+ArrowUp'); await w(500)
        await r.start(); await w(300); await r.focus('.win.front', pad=24)
        await click('.win.front .ocard[data-os="win11"]', 800); await w(500)
        await click('.win.front [name=iso]', 600); await pg.locator('.win.front [name=iso]').press_sequentially('~/Downloads/Win11.iso', delay=45)
        await click('.win.front #mf .btn.pri', 700); await w(500); await no_toasts(); await r.focus('.win.front .mcmds', pad=40); await w(1800)
        await r.stop('s8-machines', 10)

        # 9 — Care: score, FPS overlay, Boost
        await close_all(); await pg.evaluate("__yuki.wm.open('care')"); await w(1200)
        await r.start(); await w(300); await r.focus('.win.front', pad=30); await w(900)
        await pg.keyboard.press('Control+Shift+F'); await w(300); await r.focus('#perfhud', pad=110); await w(1500)
        await r.focus(None); await click('.win.front #cBoost', 700); await w(1200); await no_toasts()
        await pg.keyboard.press('Control+Shift+F'); await w(300)
        await r.stop('s9-care', 7.5)

        # 10 — Panel Mode + Pill + Scratchpad
        await close_all(); await pg.evaluate("__yuki.boost ? 0 : 0; document.body.classList.contains('boost') && __yuki.ctx.boost && __yuki.ctx.boost(false)")
        await pg.evaluate("['notes','files','calendar','write'].forEach(a => __yuki.wm.open(a))"); await w(900)
        await pg.keyboard.press('Control+k'); await typ('timer 25 min', 20); await w(300); await pg.keyboard.press('Enter'); await w(400); await no_toasts()
        await r.start(); await w(500); await pg.keyboard.press('Alt+p'); await w(1700)
        await r.focus('#pill', pad=160); await w(1200); await r.focus(None)
        await pg.keyboard.press('Alt+x'); await w(400); await r.focus('#scratch', pad=70); await pg.locator('#spT').press_sequentially('call bhai at 6, buy milk', delay=55); await w(900); await pg.keyboard.press('Escape'); await r.focus(None); await w(300)
        await r.stop('s10-panel', 9.5)

        # 11 — Ensō Clock wallpaper
        await pg.keyboard.press('Alt+p'); await close_all(); await pg.evaluate("document.querySelectorAll('#pill [data-a]').forEach(b => b.click())")
        await pg.evaluate("__yuki.wm.open('settings','appearance')"); await w(900)
        await r.start(); await w(300); await r.focus('.win.front .walls', pad=60); await w(600)
        await click('.win.front .walls [data-v="enso-clock"]', 800); await w(900); await r.focus(None)
        await pg.evaluate("__yuki.wm.minimize(__yuki.wm.front())"); await move(VW * .8, VH * .3, 600); await w(2400)
        await r.stop('s11-wallpaper', 7.5)
        await b.close()
    srv.shutdown()

asyncio.run(main())
