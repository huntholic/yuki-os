// YUKI Shield scanning rules. Pure; unit-tested. These catch the tricks real attacks use on ordinary people:
// disguised programs, hidden-extension names, macro documents, and the industry-standard EICAR test file.
// It is not a signature antivirus — in YUKI OS, ClamAV does that part.
export const EICAR = 'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*';
const RUNNABLE = ['exe', 'msi', 'bat', 'cmd', 'com', 'scr', 'pif', 'vbs', 'vbe', 'jse', 'wsf', 'wsh', 'ps1', 'hta', 'jar', 'lnk', 'reg', 'cpl', 'apk', 'appimage', 'sh', 'run', 'deb', 'rpm', 'msix', 'appx'];
const DOCLIKE = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'jpg', 'jpeg', 'png', 'gif', 'txt', 'mp3', 'mp4', 'zip', 'rar', 'csv'];
const MACRO = ['docm', 'xlsm', 'pptm', 'dotm', 'xltm', 'xlam', 'ppsm'];
const exts = name => name.toLowerCase().split('.').slice(1);

/**
 * @param {string} path
 * @param {Uint8Array} head first bytes of the file (up to 4 KB)
 * @param {{downloads?:boolean}} [where]
 * @returns {{level:'danger'|'warn', kind:string, why:string}[]}
 */
export function inspect(path, head = new Uint8Array(), where = {}) {
  const name = path.split('/').pop(), e = exts(name), last = e.at(-1) || '', out = [];
  const ascii = new TextDecoder('latin1').decode(head.subarray(0, 4096));
  if (ascii.includes(EICAR)) out.push({ level: 'danger', kind: 'Test virus (EICAR)', why: 'This is the harmless standard file every antivirus uses to prove it works. Shield caught it.' });
  if (/[‮‭‏؜]/.test(name)) out.push({ level: 'danger', kind: 'Name reversed on purpose', why: 'The name hides its real ending with an invisible character — a known trick to make a program look like a document.' });
  if (e.length >= 2 && RUNNABLE.includes(last) && DOCLIKE.includes(e.at(-2))) out.push({ level: 'danger', kind: 'Program dressed as a document', why: `Looks like “.${e.at(-2)}” but is really a “.${last}” program. Real ${e.at(-2).toUpperCase()} files never end like this.` });
  const mz = head[0] === 0x4d && head[1] === 0x5a, elf = head[0] === 0x7f && head[1] === 0x45 && head[2] === 0x4c && head[3] === 0x46;
  if ((mz || elf) && DOCLIKE.includes(last)) out.push({ level: 'danger', kind: 'Pretends to be a ' + last.toUpperCase(), why: `It ends in .${last}, but inside it is a ${mz ? 'Windows' : 'Linux'} program.` });
  if (MACRO.includes(last)) out.push({ level: 'warn', kind: 'Document with macros', why: 'Macros can run code. Open it only if you expected it from someone you trust.' });
  if (RUNNABLE.includes(last) && !out.some(o => o.level === 'danger') && where.downloads) out.push({ level: 'warn', kind: 'Downloaded program', why: 'Programs can change your system. Keep it only if you know where it came from.' });
  if (/^\s*<(script|html)[\s>]/i.test(ascii) && ['svg', 'pdf', 'png', 'jpg'].includes(last)) out.push({ level: 'warn', kind: 'Image with web code', why: 'This picture contains web code that could open pages or ask for details.' });
  return out;
}

/** Protection score from simple facts (0–100) and the list of things to fix, worst first. */
export function score(facts) {
  const items = [
    ['pin', facts.pin, 20, 'Turn on a PIN for the lock screen', 'security'],
    ['autolock', facts.autolock > 0 && facts.autolock <= 15, 10, 'Lock automatically after 15 minutes or less', 'security'],
    ['live', facts.live, 20, 'Turn on Live protection', null],
    ['threats', !facts.threats, 25, 'Deal with the threats Shield found', null],
    ['backup', facts.backupDays != null && facts.backupDays <= 30, 10, 'Make a backup (none in the last 30 days)', 'backup'],
    ['persist', facts.persisted, 5, 'Ask the browser to keep YUKI’s files safe from clean-ups', null],
    ['secure', facts.secure, 10, 'Open YUKI over HTTPS', null],
  ];
  const s = items.reduce((a, [, ok, w]) => a + (ok ? w : 0), 0);
  return { score: s, fix: items.filter(([, ok]) => !ok).sort((a, b) => b[2] - a[2]).map(([id, , w, text, page]) => ({ id, w, text, page })) };
}
