# YUKI OS

A calm, black-and-white desktop with a quiet manga touch. *Silence is a feature.*

![The YUKI desktop](docs/media/desktop.jpg)

▶ [Watch the film](docs/media/yuki-film.mp4)

YUKI has two parts:

- **Shell lab** (`shell-lab/`) — the whole desktop, running in a browser. Everything below works here today.
- **YUKI OS image** (`native/`) — a Fedora Atomic (bootc) image with KDE's KWin underneath. It's written but hasn't been booted on real hardware yet.

## Try it

```bash
git clone https://github.com/huntholic/yuki-os && cd yuki-os
python3 -m http.server 8080 -d shell-lab
```

Open http://localhost:8080 and press Enter on the lock screen. Ctrl K opens Yuki Command.

## What's inside

| | |
|---|---|
| ![Write](docs/media/write.jpg) | ![Sheets](docs/media/sheets.jpg) |
| **Write** saves real .docx files. | **Sheets** saves real .xlsx, formulas included. |
| ![Store](docs/media/store.jpg) | ![Shield](docs/media/shield-scan.jpg) |
| **YUKI Store** — 501 apps, from Flathub or the web. | **Shield** — scans, live protection, quarantine. |
| ![Machines](docs/media/machines.jpg) | ![Panel Mode](docs/media/panel-pill.jpg) |
| **Machines** — run Windows or Linux in a window. | **Panel Mode** and the **Yuki Pill**. |

Also: Slides with a presenter view, Files, Notes, Calendar and tasks, Terminal, Yuki Care (FPS, Boost, clean-up), Spaces, Memory Lane search, Yuki Assist, Daily Brief, Focus, Scratchpad (Alt X), text snippets, Ctrl Z for file mistakes, light and dark themes, high contrast and a keyboard shortcut for nearly everything.

No accounts, no ads, no telemetry.

## Windows apps and games

Most Windows programs run with Bottles (Wine) — double-click the .exe. Most Windows games run through Steam with Proton. Games with kernel anti-cheat (Valorant, Fortnite, League) don't run on Linux, and macOS can't legally run in a VM on a PC.

## Tests

```bash
node --test tests/unit          # 117 tests
python3 tests/ui/test_shell.py  # 280 browser checks (needs Playwright + Chrome)
```

## Layout

```
shell-lab/   the desktop (HTML, CSS, JS modules — no build step)
native/      the OS image: Containerfile, KWin script, QML shell, tools
design/      design tokens → tools/build-tokens.mjs → CSS and QML
tests/       unit and browser tests
tools/       token build, checks, film capture
```

## Licence

MIT
