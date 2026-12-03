"""Render the edited YUKI film from captured footage (tools/demo/capture.py).

python3 tools/demo/film/render.py            → docs/media/yuki-film.mp4
python3 tools/demo/film/render.py --stills   → a few full-size test frames in /tmp/yuki-film/stills
"""
import asyncio, functools, http.server, json, os, shutil, subprocess, sys, threading, wave
import numpy as np
from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(HERE)))
WORK = '/tmp/yuki-film'
FPS = 30
ENC = ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', str(FPS)]

CHAPTERS = [  # id, title, line under it, chip name
    ('s1-desktop', 'A calm desktop', 'One taskbar, your spaces and a quiet tray. Nothing blinks for attention.', 'Desktop'),
    ('s2-command', 'Find anything', 'Ctrl K for apps, files, maths and units. Timers live in the Pill at the top.', 'Yuki Command'),
    ('s3-write', 'Write, and keep it', 'A word processor that saves real .docx files.', 'Write'),
    ('s4-sheets', 'Sheets that count', 'Formulas, rupee formats, live sums and charts. Saves real .xlsx.', 'Sheets'),
    ('s5-slides', 'Slides, like a manga page', 'Ink themes, page-turns and a presenter view.', 'Slides'),
    ('s6-shield', 'Protection you can see', 'Shield catches disguised programs and keeps them in quarantine.', 'Shield'),
    ('s7-store', '501 apps, one store', 'Search, open, get. Web apps work at once.', 'YUKI Store'),
    ('s8-machines', 'Another OS, in a window', 'Windows, Linux or BSD in a virtual machine.', 'Machines'),
    ('s9-care', 'Fast, and you can see why', 'Health score, live FPS and Boost for games.', 'Yuki Care'),
    ('s10-panel', 'Panel Mode', 'Your windows become a manga page.', 'Panel Mode'),
    ('s11-wallpaper', 'A wallpaper that keeps time', 'The Ensō Clock fills with your day.', 'Ensō Clock'),
]


def scenes():
    out = [{'id': 'intro', 'kind': 'intro', 'length': 5.2}]
    for i, (sid, title, sub, short) in enumerate(CHAPTERS, 1):
        meta = json.load(open(f'{WORK}/raw/{sid}/meta.json'))
        n = len([f for f in os.listdir(f'{WORK}/raw/{sid}') if f.endswith('.jpg')])
        speed = min(1.25, max(1.0, meta['length'] / 14))       # only long scenes play a touch faster
        out.append({'id': sid, 'kind': 'footage', 'index': i, 'total': len(CHAPTERS), 'title': title, 'sub': sub, 'short': short, 'speed': speed,
                    'sounds': [[k, t / speed] for k, t in meta.get('sounds', [])],
                    'length': round(meta['length'] / speed, 2), 'events': [{**e, 't': e['t'] / speed} for e in meta['events']], 'frames': n})
    out.append({'id': 'outro', 'kind': 'outro', 'length': 6.5})
    return out


def sfx(scenes_, sr=48000):
    """Soft keyboard taps and mouse clicks at the moments they happened in the footage."""
    total = sum(s['length'] for s in scenes_); out = np.zeros(int(total * sr) + sr); rng = np.random.default_rng(3)
    def tap(kind):
        n = int((.045 if kind != 'click' else .03) * sr); t = np.arange(n) / sr
        noise = rng.standard_normal(n); hp = np.diff(noise, prepend=0)                  # bright, papery tick
        body = np.sin(2 * np.pi * (rng.uniform(1700, 2300) if kind == 'key' else 1300 if kind == 'space' else 3200) * t)
        env = np.exp(-t * (95 if kind == 'key' else 70 if kind == 'space' else 160))
        v = (.55 * hp + .45 * body) * env
        return v * (rng.uniform(.75, 1.0) * (.16 if kind == 'key' else .2 if kind == 'space' else .22))
    off = 0.0
    for s in scenes_:
        for kind, t in s.get('sounds', []):
            if 0 <= t < s['length'] - .3:
                v = tap(kind); i = int((off + t) * sr); out[i:i + len(v)] += v[:len(out) - i]
        off += s['length']
    return out[:int(total * sr)]


def music(total, path, fx=None):
    """A soft ambient pad, generated here (no third-party audio). Am9 → Fmaj7 → Cmaj7 → G6."""
    sr = 48000; n = int(total * sr); t = np.arange(n) / sr
    chords = [[57, 64, 67, 71, 76], [53, 60, 64, 69, 76], [48, 55, 64, 67, 71], [55, 62, 64, 71, 74]]
    hz = lambda m: 440 * 2 ** ((m - 69) / 12)
    seg = 8.0; out = np.zeros(n)
    for k in range(int(np.ceil(total / seg)) + 1):
        c = chords[k % 4]; s0 = k * seg - 1.5
        env = np.clip((t - s0) / 2.5, 0, 1) * np.clip((s0 + seg + 3.0 - t) / 3.0, 0, 1)
        env = np.sin(env * np.pi / 2) ** 2
        for j, m in enumerate(c):
            f = hz(m) * (1 + 0.0015 * np.sin(2 * np.pi * 0.11 * t + j))
            v = (0.55 if j == 0 else 0.32) * (1 + 0.15 * np.sin(2 * np.pi * (0.07 + 0.02 * j) * t))
            out += env * v * (np.sin(2 * np.pi * f * t) + 0.18 * np.sin(4 * np.pi * f * t + 0.3))
    # gentle echo for space
    for d, g in [(0.37, .28), (0.71, .17), (1.13, .1)]:
        k = int(d * sr); out[k:] += g * out[:-k]
    out /= np.max(np.abs(out)) + 1e-9
    fade = np.clip(t / 2.0, 0, 1) * np.clip((total - t) / 3.0, 0, 1)
    out = out * fade * 0.22
    if fx is not None: out = np.clip(out + fx[:len(out)] * 0.9, -.98, .98)
    st = np.stack([out, np.roll(out, int(0.012 * sr))], 1)
    pcm = (st * 32767).astype(np.int16)
    with wave.open(path, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(sr); w.writeframes(pcm.tobytes())


async def main():
    stills = '--stills' in sys.argv
    os.makedirs(f'{WORK}/stage', exist_ok=True); shutil.copy(os.path.join(HERE, 'stage.html'), f'{WORK}/stage/index.html')
    h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=WORK); http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8797), h); threading.Thread(target=srv.serve_forever, daemon=True).start()
    sc = scenes(); parts = []
    os.makedirs(f'{WORK}/parts', exist_ok=True); os.makedirs(f'{WORK}/stills', exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'))
        pg = await (await b.new_context(viewport={'width': 1920, 'height': 1080}, device_scale_factor=1)).new_page()
        await pg.goto('http://127.0.0.1:8797/stage/index.html'); await pg.evaluate('document.fonts.ready')
        for s in sc:
            await pg.evaluate('s => setup(s)', s)
            if stills:
                for t in ([2.6, 4.2] if s['kind'] != 'footage' else [0.2, 1.4, s['length'] * 0.55, s['length'] - 0.3]):
                    await pg.evaluate('t => render(t)', t)
                    await pg.screenshot(path=f"{WORK}/stills/{s['id']}-{t:05.2f}.jpg", type='jpeg', quality=92)
                continue
            n = int(round(s['length'] * FPS)); tmp = f"{WORK}/parts/{s['id']}.part.mp4"; final = f"{WORK}/parts/{s['id']}.mp4"
            ff = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', str(FPS), '-c:v', 'mjpeg', '-i', '-', *ENC, tmp], stdin=subprocess.PIPE)
            for i in range(n):
                await pg.evaluate('t => render(t)', i / FPS)
                ff.stdin.write(await pg.screenshot(type='jpeg', quality=92))
            ff.stdin.close()
            if ff.wait() != 0: raise SystemExit('ffmpeg failed on ' + s['id'])
            os.replace(tmp, final); parts.append(final); print('rendered', s['id'], n, 'frames', flush=True)
        await b.close()
    srv.shutdown()
    if stills: return
    with open(f'{WORK}/parts/list.txt', 'w') as f: f.writelines(f"file '{x}'\n" for x in parts)
    total = sum(s['length'] for s in sc)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', f'{WORK}/parts/list.txt', '-c', 'copy', f'{WORK}/silent.mp4'], check=True)
    music(total, f'{WORK}/music.wav', sfx(sc))
    out = os.path.join(ROOT, 'docs', 'media', 'yuki-film.mp4'); tmp = out.replace('.mp4', '.part.mp4')
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', f'{WORK}/silent.mp4', '-i', f'{WORK}/music.wav', '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart', tmp], check=True)
    os.replace(tmp, out); print(out)

asyncio.run(main())
