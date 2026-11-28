// YUKI Store catalogue. Every Flathub ID and web address here is real; nothing is rated or sized because we don't have honest numbers.
// fp = Flathub ID (installs in YUKI OS) · web = official web version (works right now, even in the lab)
const A = (cat, name, dev, desc, fp, web, tags = '') => ({ cat, name, dev, desc, fp, web, tags, id: (fp || name).toLowerCase().replace(/[^a-z0-9]+/g, '-') });

export const CATS = [
  ['Chat', 'user'], ['Browsers', 'globe'], ['Work', 'briefcase'], ['Code', 'code'], ['Media', 'music'], ['Create', 'brush'],
  ['Games', 'gamepad'], ['Windows', 'monitor'], ['AI', 'spark'], ['Utilities', 'settings'], ['Security', 'shield'],
];

export const APPS = [
  // Chat
  A('Chat', 'Discord', 'Discord Inc.', 'Voice, video and text for friends and communities.', 'com.discordapp.Discord', 'https://discord.com/app', 'gaming voice server'),
  A('Chat', 'WhatsApp', 'Meta', 'Chat and calls from your phone, on the big screen.', null, 'https://web.whatsapp.com', 'message phone'),
  A('Chat', 'Telegram', 'Telegram FZ-LLC', 'Fast messaging that syncs across all your devices.', 'org.telegram.desktop', 'https://web.telegram.org', 'message'),
  A('Chat', 'Signal', 'Signal Foundation', 'End-to-end encrypted messages and calls.', 'org.signal.Signal', null, 'private message'),
  A('Chat', 'Slack', 'Slack Technologies', 'Channels and huddles for teams.', 'com.slack.Slack', 'https://app.slack.com', 'team work'),
  A('Chat', 'Microsoft Teams', 'Microsoft (web) · community app', 'Meetings and team chat. The desktop app is community-made.', 'com.github.IsmaelMartinez.teams_for_linux', 'https://teams.microsoft.com', 'meeting office'),
  A('Chat', 'Zoom', 'Zoom Video Communications', 'Video meetings and webinars.', 'us.zoom.Zoom', 'https://app.zoom.us/wc', 'meeting video call'),
  A('Chat', 'Google Meet', 'Google', 'Video calls in the browser.', null, 'https://meet.google.com', 'meeting video call'),
  A('Chat', 'Thunderbird', 'Mozilla', 'Email, calendar and contacts in one place.', 'org.mozilla.Thunderbird', null, 'mail outlook'),
  A('Chat', 'Gmail', 'Google', 'Google email.', null, 'https://mail.google.com', 'mail'),
  A('Chat', 'Outlook', 'Microsoft', 'Microsoft email and calendar.', null, 'https://outlook.live.com', 'mail calendar office'),
  A('Chat', 'Instagram', 'Meta', 'Photos, reels and DMs.', null, 'https://www.instagram.com', 'social'),
  // Browsers
  A('Browsers', 'Firefox', 'Mozilla', 'Fast, private browser. Comes with YUKI OS.', 'org.mozilla.firefox', null, 'web internet'),
  A('Browsers', 'Google Chrome', 'Google', 'Google’s browser, with your Google sign-in and sync.', 'com.google.Chrome', null, 'web internet'),
  A('Browsers', 'Microsoft Edge', 'Microsoft', 'Microsoft’s browser.', 'com.microsoft.Edge', null, 'web internet'),
  A('Browsers', 'Brave', 'Brave Software', 'Blocks ads and trackers by default.', 'com.brave.Browser', null, 'web private'),
  A('Browsers', 'Opera', 'Opera', 'Browser with a built-in VPN and sidebar.', 'com.opera.Opera', null, 'web'),
  A('Browsers', 'Zen Browser', 'Zen Team', 'Calm, Firefox-based browser with vertical tabs.', 'app.zen_browser.zen', null, 'web'),
  A('Browsers', 'Chromium', 'The Chromium Project', 'The open-source base of Chrome.', 'org.chromium.Chromium', null, 'web'),
  // Work
  A('Work', 'Microsoft 365', 'Microsoft', 'Word, Excel and PowerPoint in the browser, with OneDrive.', null, 'https://www.office.com', 'word excel powerpoint office'),
  A('Work', 'Google Docs', 'Google', 'Docs, Sheets and Slides that you edit together.', null, 'https://docs.google.com', 'office word excel'),
  A('Work', 'LibreOffice', 'The Document Foundation', 'Full office suite. Opens Word, Excel and PowerPoint files.', 'org.libreoffice.LibreOffice', null, 'word excel powerpoint office'),
  A('Work', 'ONLYOFFICE', 'Ascensio System', 'Office suite that looks and works like Microsoft Office.', 'org.onlyoffice.desktopeditors', null, 'word excel powerpoint office'),
  A('Work', 'Notion', 'Notion Labs', 'Notes, docs and projects in one workspace.', null, 'https://www.notion.so', 'notes'),
  A('Work', 'Obsidian', 'Obsidian', 'Notes in plain Markdown files you own.', 'md.obsidian.Obsidian', null, 'notes markdown'),
  A('Work', 'Joplin', 'Laurent Cozic', 'Open-source notes with end-to-end encrypted sync.', 'net.cozic.joplin_desktop', null, 'notes'),
  A('Work', 'Canva', 'Canva', 'Posters, slides and social posts from templates.', null, 'https://www.canva.com', 'design poster'),
  A('Work', 'Calibre', 'Kovid Goyal', 'Manage and read e-books.', 'com.calibre_ebook.calibre', null, 'books epub'),
  A('Work', 'Okular', 'KDE', 'Read and annotate PDFs.', 'org.kde.okular', null, 'pdf reader'),
  A('Work', 'AnyDesk', 'AnyDesk Software', 'Remote desktop to help or get help.', 'com.anydesk.Anydesk', null, 'remote'),
  A('Work', 'Remmina', 'Remmina', 'Connect to Windows PCs over RDP, and to VNC and SSH.', 'org.remmina.Remmina', null, 'remote rdp windows'),
  // Code
  A('Code', 'Visual Studio Code', 'Microsoft', 'The code editor most developers use.', 'com.visualstudio.code', 'https://vscode.dev', 'editor ide'),
  A('Code', 'IntelliJ IDEA Community', 'JetBrains', 'Java and Kotlin IDE.', 'com.jetbrains.IntelliJ-IDEA-Community', null, 'ide java'),
  A('Code', 'PyCharm Community', 'JetBrains', 'Python IDE.', 'com.jetbrains.PyCharm-Community', null, 'ide python'),
  A('Code', 'Sublime Text', 'Sublime HQ', 'Fast, minimal text editor.', 'com.sublimetext.three', null, 'editor'),
  A('Code', 'GitHub Desktop', 'Community build', 'Git with buttons instead of commands.', 'io.github.shiftey.Desktop', null, 'git'),
  A('Code', 'Postman', 'Postman', 'Build and test APIs.', 'com.getpostman.Postman', 'https://web.postman.co', 'api'),
  A('Code', 'Godot Engine', 'Godot Foundation', 'Make 2D and 3D games.', 'org.godotengine.Godot', null, 'game engine'),
  A('Code', 'GitHub', 'GitHub', 'Your repositories, issues and pull requests.', null, 'https://github.com', 'git'),
  // Media
  A('Media', 'Spotify', 'Spotify AB', 'Music and podcasts.', 'com.spotify.Client', 'https://open.spotify.com', 'music'),
  A('Media', 'YouTube', 'Google', 'Videos.', null, 'https://www.youtube.com', 'video'),
  A('Media', 'YouTube Music', 'Google (web) · community app', 'Music from YouTube. The desktop app is community-made.', 'com.github.th_ch.youtube_music', 'https://music.youtube.com', 'music'),
  A('Media', 'Netflix', 'Netflix', 'Films and series.', null, 'https://www.netflix.com', 'video movies'),
  A('Media', 'Prime Video', 'Amazon', 'Films and series.', null, 'https://www.primevideo.com', 'video movies'),
  A('Media', 'JioHotstar', 'JioStar', 'Cricket, films and series.', null, 'https://www.hotstar.com', 'video cricket'),
  A('Media', 'VLC', 'VideoLAN', 'Plays almost any video or audio file.', 'org.videolan.VLC', null, 'player video'),
  A('Media', 'mpv', 'mpv', 'Minimal, very fast video player.', 'io.mpv.Mpv', null, 'player video'),
  A('Media', 'Stremio', 'Stremio', 'One place for your films and series.', 'com.stremio.Stremio', null, 'video'),
  A('Media', 'Kodi', 'Kodi Foundation', 'Media centre for your TV.', 'tv.kodi.Kodi', null, 'tv'),
  A('Media', 'OBS Studio', 'OBS Project', 'Record your screen and stream live.', 'com.obsproject.Studio', null, 'record stream'),
  A('Media', 'Kdenlive', 'KDE', 'Video editor with multi-track timeline.', 'org.kde.kdenlive', null, 'video edit'),
  A('Media', 'Shotcut', 'Meltytech', 'Simple video editor.', 'org.shotcut.Shotcut', null, 'video edit'),
  A('Media', 'HandBrake', 'HandBrake Team', 'Convert and compress videos.', 'fr.handbrake.ghb', null, 'convert video'),
  A('Media', 'Audacity', 'Audacity Team', 'Record and edit audio.', 'org.audacityteam.Audacity', null, 'audio'),
  A('Media', 'LMMS', 'LMMS', 'Make music with beats and synths.', 'io.lmms.LMMS', null, 'music production'),
  // Create
  A('Create', 'Photopea', 'Photopea', 'Photoshop-style editor that opens PSD files.', null, 'https://www.photopea.com', 'photoshop photo psd'),
  A('Create', 'Figma', 'Figma', 'Design interfaces together.', null, 'https://www.figma.com', 'design ui'),
  A('Create', 'GIMP', 'GIMP Team', 'Powerful photo editing.', 'org.gimp.GIMP', null, 'photoshop photo'),
  A('Create', 'Krita', 'KDE', 'Digital painting — great for ink and manga.', 'org.kde.krita', null, 'draw paint manga'),
  A('Create', 'Inkscape', 'Inkscape Project', 'Vector illustration, like Illustrator.', 'org.inkscape.Inkscape', null, 'illustrator vector'),
  A('Create', 'Blender', 'Blender Foundation', '3D modelling, animation and rendering.', 'org.blender.Blender', null, '3d'),
  A('Create', 'darktable', 'darktable', 'RAW photo workflow, like Lightroom.', 'org.darktable.Darktable', null, 'lightroom raw photo'),
  A('Create', 'Pinta', 'Pinta Project', 'Simple drawing, like Paint.NET.', 'com.github.PintaProject.Pinta', null, 'paint'),
  A('Create', 'Upscayl', 'Upscayl', 'Make small images bigger and sharper with AI, on your PC.', 'org.upscayl.Upscayl', null, 'ai image'),
  A('Create', 'Excalidraw', 'Excalidraw', 'Hand-drawn style diagrams.', null, 'https://excalidraw.com', 'whiteboard diagram'),
  // Games
  A('Games', 'Steam', 'Valve', 'Your games. Windows games run with Proton.', 'com.valvesoftware.Steam', null, 'games proton'),
  A('Games', 'Heroic Games Launcher', 'Heroic', 'Epic Games, GOG and Amazon games.', 'com.heroicgameslauncher.hgl', null, 'epic gog'),
  A('Games', 'Lutris', 'Lutris', 'One library for games from every store.', 'net.lutris.Lutris', null, 'battle.net ea ubisoft'),
  A('Games', 'Prism Launcher', 'Prism Launcher', 'Minecraft: Java Edition with mods and instances.', 'org.prismlauncher.PrismLauncher', null, 'minecraft'),
  A('Games', 'Sober', 'Vinegar', 'Roblox player (community-made).', 'org.vinegarhq.Sober', null, 'roblox'),
  A('Games', 'RetroArch', 'Libretro', 'Classic consoles in one app.', 'org.libretro.RetroArch', null, 'emulator'),
  A('Games', 'ProtonUp-Qt', 'DavidoTek', 'Install newer Proton versions for tricky games.', 'net.davidotek.pupgui2', null, 'proton'),
  A('Games', 'Xbox Cloud Gaming', 'Microsoft', 'Play Xbox and PC games in the browser (Game Pass Ultimate).', null, 'https://www.xbox.com/play', 'cloud fortnite'),
  A('Games', 'GeForce NOW', 'NVIDIA', 'Stream games you own on Steam, Epic and more.', null, 'https://play.geforcenow.com', 'cloud fortnite valorant'),
  // Windows
  A('Windows', 'Bottles', 'Bottles Contributors', 'Run Windows .exe programs. Each app gets its own safe space.', 'com.usebottles.bottles', null, 'wine exe windows'),
  A('Windows', 'GNOME Boxes', 'GNOME', 'A full Windows PC in a window — for apps nothing else runs. Needs your Windows licence.', 'org.gnome.Boxes', null, 'vm virtual machine windows'),
  A('Windows', 'Lutris', 'Lutris', 'Installers for Windows games from Battle.net, EA and Ubisoft.', 'net.lutris.Lutris', null, 'wine games'),
  A('Windows', 'Heroic Games Launcher', 'Heroic', 'Epic and GOG Windows games, set up for you.', 'com.heroicgameslauncher.hgl', null, 'wine games'),
  // AI
  A('AI', 'Claude', 'Anthropic', 'AI assistant for writing, code and research.', null, 'https://claude.ai', 'ai chat'),
  A('AI', 'ChatGPT', 'OpenAI', 'AI assistant.', null, 'https://chatgpt.com', 'ai chat'),
  A('AI', 'Gemini', 'Google', 'AI assistant.', null, 'https://gemini.google.com', 'ai chat'),
  A('AI', 'Alpaca', 'Jeffser', 'Run AI models offline, on your own PC.', 'com.jeffser.Alpaca', null, 'ai local ollama'),
  // Utilities
  A('Utilities', 'qBittorrent', 'qBittorrent', 'Torrent client without ads.', 'org.qbittorrent.qBittorrent', null, 'download'),
  A('Utilities', 'LocalSend', 'LocalSend', 'Send files to phones and PCs nearby — like AirDrop.', 'org.localsend.localsend_app', null, 'share airdrop'),
  A('Utilities', 'Mission Center', 'Mission Center', 'Task Manager: CPU, GPU, memory and apps.', 'io.missioncenter.MissionCenter', null, 'task manager'),
  A('Utilities', 'Flatseal', 'Martin Abente Lahaye', 'See and change what each app is allowed to do.', 'com.github.tchx84.Flatseal', null, 'permissions'),
  A('Utilities', 'PeaZip', 'Giorgio Tani', 'Open zip, rar and 7z files.', 'io.github.peazip.PeaZip', null, 'rar 7z zip'),
  A('Utilities', 'Google Drive', 'Google', 'Your files in Google’s cloud.', null, 'https://drive.google.com', 'cloud files'),
  A('Utilities', 'OneDrive', 'Microsoft', 'Your files in Microsoft’s cloud.', null, 'https://onedrive.live.com', 'cloud files'),
  // Security
  A('Security', 'Bitwarden', 'Bitwarden', 'Password manager that syncs everywhere.', 'com.bitwarden.desktop', 'https://vault.bitwarden.com', 'password'),
  A('Security', 'KeePassXC', 'KeePassXC Team', 'Offline password manager.', 'org.keepassxc.KeePassXC', null, 'password'),
  A('Security', 'Proton VPN', 'Proton AG', 'VPN from the makers of Proton Mail.', 'com.protonvpn.www', null, 'vpn'),
  A('Security', 'Proton Mail', 'Proton AG', 'Encrypted email.', null, 'https://mail.proton.me', 'mail private'),
];

export const FEATURED = ['com-discordapp-discord', 'com-valvesoftware-steam', 'com-spotify-client', 'com-visualstudio-code', 'microsoft-365', 'org-kde-krita'];

export function search(q, cat = 'All') {
  const t = q.trim().toLowerCase();
  return APPS.filter(a => (cat === 'All' || a.cat === cat) && (!t || `${a.name} ${a.dev} ${a.desc} ${a.cat} ${a.tags} ${a.fp || ''}`.toLowerCase().includes(t)))
    .filter((a, i, all) => all.findIndex(b => b.id === a.id) === i)   // same app listed under two shelves shows once
    .sort((a, b) => !t ? 0 : (b.name.toLowerCase().startsWith(t) - a.name.toLowerCase().startsWith(t)));
}
export const byId = id => APPS.find(a => a.id === id);
export const installCmd = ids => `flatpak install -y flathub ${ids.join(' ')}`;
