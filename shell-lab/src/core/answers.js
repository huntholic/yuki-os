// Extra Yuki Command answers — pure functions, unit-tested. Each returns null or {title, copy, subtitle?, extra?}.

const pad = n => String(n).padStart(2, '0');
const MS_DAY = 86400000;

// ---- colours: "#1e90ff", "rgb(30,144,255)", "hsl 210 100 56" ----
export function colour(q) {
  const t = q.trim().toLowerCase();
  let r, g, b, m;
  if ((m = t.match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/)) && (t.startsWith('#') || /[a-f]/.test(m[1]) && m[1].length === 6)) {
    const h = m[1].length === 3 ? [...m[1]].map(c => c + c).join('') : m[1];
    [r, g, b] = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
  } else if ((m = t.match(/^rgb\(?\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})\s*\)?$/))) {
    [r, g, b] = m.slice(1, 4).map(Number); if ([r, g, b].some(v => v > 255)) return null;
  } else return null;
  const hex = '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');
  const mx = Math.max(r, g, b) / 255, mn = Math.min(r, g, b) / 255, l = (mx + mn) / 2, d = mx - mn;
  let h = 0, s = 0;
  if (d) {
    s = d / (1 - Math.abs(2 * l - 1));
    const R = r / 255, G = g / 255, B = b / 255;
    h = mx === R ? ((G - B) / d) % 6 : mx === G ? (B - R) / d + 2 : (R - G) / d + 4; h = Math.round(h * 60); if (h < 0) h += 360;
  }
  const hsl = `hsl(${h}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`;
  return { title: `${hex} · rgb(${r}, ${g}, ${b}) · ${hsl}`, copy: hex, subtitle: 'Colour · Enter copies hex', swatch: hex };
}

// ---- time zones: "time in tokyo" ----
export const ZONES = {
  london: 'Europe/London', paris: 'Europe/Paris', berlin: 'Europe/Berlin', madrid: 'Europe/Madrid', rome: 'Europe/Rome', moscow: 'Europe/Moscow', istanbul: 'Europe/Istanbul',
  dubai: 'Asia/Dubai', delhi: 'Asia/Kolkata', mumbai: 'Asia/Kolkata', india: 'Asia/Kolkata', kolkata: 'Asia/Kolkata', bangalore: 'Asia/Kolkata', karachi: 'Asia/Karachi', dhaka: 'Asia/Dhaka',
  kathmandu: 'Asia/Kathmandu', bangkok: 'Asia/Bangkok', singapore: 'Asia/Singapore', 'hong kong': 'Asia/Hong_Kong', beijing: 'Asia/Shanghai', shanghai: 'Asia/Shanghai',
  tokyo: 'Asia/Tokyo', japan: 'Asia/Tokyo', seoul: 'Asia/Seoul', sydney: 'Australia/Sydney', melbourne: 'Australia/Melbourne', auckland: 'Pacific/Auckland',
  'new york': 'America/New_York', nyc: 'America/New_York', toronto: 'America/Toronto', chicago: 'America/Chicago', denver: 'America/Denver',
  'los angeles': 'America/Los_Angeles', la: 'America/Los_Angeles', 'san francisco': 'America/Los_Angeles', seattle: 'America/Los_Angeles', 'mexico city': 'America/Mexico_City',
  'sao paulo': 'America/Sao_Paulo', 'buenos aires': 'America/Argentina/Buenos_Aires', cairo: 'Africa/Cairo', lagos: 'Africa/Lagos', nairobi: 'Africa/Nairobi', johannesburg: 'Africa/Johannesburg', utc: 'UTC', gmt: 'UTC',
};
export function timeIn(q, now = new Date()) {
  const m = q.trim().toLowerCase().match(/^(?:time\s+(?:in|at)\s+|what time is it in\s+)(.+?)\??$/);
  if (!m) return null;
  const tz = ZONES[m[1].trim()]; if (!tz) return null;
  const f = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', weekday: 'short', day: 'numeric', month: 'short' }).format(now);
  const name = m[1].trim().replace(/\b\w/g, c => c.toUpperCase());
  return { title: `${name}: ${f}`, copy: f, subtitle: tz };
}

// ---- dates: "days until 25 dec", "today + 45 days", "date in 3 weeks" ----
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
function parseDay(s, now) {
  let m = s.match(/^(\d{1,2})\s*([a-z]{3})[a-z]*(?:\s+(\d{4}))?$/) || s.match(/^([a-z]{3})[a-z]*\s+(\d{1,2})(?:\s+(\d{4}))?$/);
  if (m) {
    const [d, mo] = /^\d/.test(m[1]) ? [+m[1], m[2]] : [+m[2], m[1]];
    const mi = MONTHS.indexOf(mo); if (mi < 0 || d < 1 || d > 31) return null;
    let y = m[3] ? +m[3] : now.getFullYear();
    let dt = new Date(y, mi, d);
    if (!m[3] && dt < new Date(now.getFullYear(), now.getMonth(), now.getDate())) dt = new Date(y + 1, mi, d);
    return dt;
  }
  if ((m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/))) return new Date(+m[1], +m[2] - 1, +m[3]);
  return null;
}
const fmtDate = d => d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
export function dateMath(q, now = new Date()) {
  const t = q.trim().toLowerCase();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let m = t.match(/^(?:days?\s+(?:until|till|to)|how many days (?:until|till|to))\s+(.+?)\??$/);
  if (m) {
    const d = parseDay(m[1], now); if (!d) return null;
    const n = Math.round((d - today) / MS_DAY);
    return { title: `${n} day${n === 1 ? '' : 's'} until ${fmtDate(d)}`, copy: String(n), subtitle: 'Date' };
  }
  m = t.match(/^(?:today|date)\s*(\+|-|in)\s*(\d{1,4})\s*(day|week|month|year)s?$/) || t.match(/^(?:in)\s+(\d{1,4})\s*(day|week|month|year)s?$/);
  if (m) {
    const [sign, n, unit] = m.length === 4 ? [m[1] === '-' ? -1 : 1, +m[2], m[3]] : [1, +m[1], m[2]];
    const d = new Date(today);
    if (unit === 'day') d.setDate(d.getDate() + sign * n); else if (unit === 'week') d.setDate(d.getDate() + sign * 7 * n);
    else if (unit === 'month') d.setMonth(d.getMonth() + sign * n); else d.setFullYear(d.getFullYear() + sign * n);
    return { title: fmtDate(d), copy: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, subtitle: 'Date' };
  }
  return null;
}

// ---- password / random / uuid (crypto-strong) ----
const rnd = n => { const a = new Uint32Array(1); globalThis.crypto.getRandomValues(a); return a[0] % n; };
export function password(q) {
  const m = q.trim().toLowerCase().match(/^(?:password|pass|pw)(?:\s+(\d{1,3}))?$/); if (!m) return null;
  const len = Math.min(128, Math.max(8, +(m[1] || 20)));
  const sets = ['abcdefghijkmnopqrstuvwxyz', 'ABCDEFGHJKLMNPQRSTUVWXYZ', '23456789', '!@#$%^&*-_=+?'];
  const all = sets.join('');
  const chars = sets.map(s => s[rnd(s.length)]);
  while (chars.length < len) chars.push(all[rnd(all.length)]);
  for (let i = chars.length - 1; i > 0; i--) { const j = rnd(i + 1); [chars[i], chars[j]] = [chars[j], chars[i]]; }
  const p = chars.join('');
  return { title: p, copy: p, subtitle: `Strong password · ${len} characters · made on this device`, secret: true };
}
export function random(q) {
  const t = q.trim().toLowerCase(); let m;
  if (/^(roll\s+)?(a\s+)?dice?$/.test(t)) { const v = rnd(6) + 1; return { title: `🎲 ${v}`, copy: String(v), subtitle: 'Dice' }; }
  if (/^(flip\s+)?(a\s+)?coin$/.test(t)) { const v = rnd(2) ? 'Heads' : 'Tails'; return { title: v, copy: v, subtitle: 'Coin' }; }
  if ((m = t.match(/^random(?:\s+number)?(?:\s+(?:between\s+)?(-?\d+)\s*(?:and|to|-)\s*(-?\d+))?$/))) {
    let a = m[1] ? +m[1] : 1, b = m[2] ? +m[2] : 100; if (a > b) [a, b] = [b, a];
    const v = a + rnd(b - a + 1); return { title: String(v), copy: String(v), subtitle: `Random number ${a}–${b}` };
  }
  if (t === 'uuid') { const v = globalThis.crypto.randomUUID(); return { title: v, copy: v, subtitle: 'UUID v4' }; }
  return null;
}

// ---- percent: "18% of 2500", "250 is what % of 1000", "1000 + 18%" ----
const num = s => +s.replace(/,/g, '');
const nice = v => (Math.round(v * 1e6) / 1e6).toLocaleString('en-US', { maximumFractionDigits: 6 });
export function percent(q) {
  const t = q.trim().toLowerCase(); let m;
  if ((m = t.match(/^([\d.,]+)\s*%\s*of\s*([\d.,]+)$/))) { const v = num(m[1]) / 100 * num(m[2]); return { title: `= ${nice(v)}`, copy: nice(v).replace(/,/g, ''), subtitle: 'Percent' }; }
  if ((m = t.match(/^([\d.,]+)\s*is\s*what\s*(?:%|percent)\s*of\s*([\d.,]+)\??$/))) { const v = num(m[1]) / num(m[2]) * 100; return { title: `= ${nice(v)}%`, copy: nice(v), subtitle: 'Percent' }; }
  if ((m = t.match(/^([\d.,]+)\s*([+-])\s*([\d.,]+)\s*%$/))) { const v = num(m[1]) * (1 + (m[2] === '+' ? 1 : -1) * num(m[3]) / 100); return { title: `= ${nice(v)}`, copy: nice(v).replace(/,/g, ''), subtitle: m[2] === '+' ? 'Add percent' : 'Discount' }; }
  return null;
}

// ---- text tools: "base64 hello", "decode base64 aGVsbG8=", "count words …", "upper …", "lower …", "title …" ----
const b64e = s => btoa(String.fromCharCode(...new TextEncoder().encode(s)));
const b64d = s => new TextDecoder().decode(Uint8Array.from(atob(s), c => c.charCodeAt(0)));
export function textTool(q) {
  const m = q.match(/^\s*(base64|encode base64|decode base64|unbase64|count|upper|lower|title|reverse|slug)\s+([\s\S]+)$/i); if (!m) return null;
  const cmd = m[1].toLowerCase(), s = m[2];
  let v;
  try {
    if (cmd === 'base64' || cmd === 'encode base64') v = b64e(s);
    else if (cmd === 'decode base64' || cmd === 'unbase64') v = b64d(s.trim());
    else if (cmd === 'count') { const w = (s.trim().match(/\S+/g) || []).length; return { title: `${w} words · ${s.length} characters`, copy: String(w), subtitle: 'Count' }; }
    else if (cmd === 'upper') v = s.toUpperCase(); else if (cmd === 'lower') v = s.toLowerCase();
    else if (cmd === 'title') v = s.toLowerCase().replace(/\b\p{L}/gu, c => c.toUpperCase());
    else if (cmd === 'reverse') v = [...s].reverse().join('');
    else v = s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  } catch { return null; }
  return { title: v.length > 90 ? v.slice(0, 90) + '…' : v, copy: v, subtitle: cmd[0].toUpperCase() + cmd.slice(1) + ' · Enter copies' };
}

// ---- quick capture: "note buy milk", "task call mom tomorrow", "say hello" ----
export function capture(q) {
  const m = q.match(/^\s*(note|task|todo|say|read)\s*:?\s+(.+)$/i); if (!m) return null;
  const k = m[1].toLowerCase();
  return { kind: k === 'todo' ? 'task' : k === 'read' ? 'say' : k, text: m[2].trim().slice(0, 500) };
}

export function all(q, now = new Date()) {
  return [colour(q), timeIn(q, now), dateMath(q, now), password(q), random(q), percent(q), textTool(q)].filter(Boolean);
}
