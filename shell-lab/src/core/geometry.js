export const MIN_W = 320;
export const MIN_H = 220;
export const MIN_VISIBLE = 96;
export const TITLE_H = 40;

export function workArea(viewport, insets = { top: 10, bottom: 84, side: 8 }) {
  const w = Math.max(0, viewport.w - insets.side * 2);
  const h = Math.max(0, viewport.h - insets.top - insets.bottom);
  return { x: insets.side, y: insets.top, w, h };
}

export const isCompact = area => area.w < 640;

export function fitSize(rect, area) {
  const w = Math.min(Math.max(rect.w, Math.min(MIN_W, area.w)), area.w);
  const h = Math.min(Math.max(rect.h, Math.min(MIN_H, area.h)), area.h);
  return { ...rect, w, h };
}

export function keepOnScreen(rect, area) {
  const r = fitSize(rect, area);
  const minX = area.x - r.w + MIN_VISIBLE;
  const maxX = area.x + area.w - MIN_VISIBLE;
  const minY = area.y;
  const maxY = area.y + area.h - TITLE_H;
  return { ...r, x: clamp(r.x, minX, maxX), y: clamp(r.y, minY, maxY) };
}

export function cascade(n, size, area) {
  const s = fitSize({ x: 0, y: 0, ...size }, area);
  const step = (n % 6) * 28;
  const x = Math.round(area.x + (area.w - s.w) / 2 - 70 + step);
  const y = Math.round(area.y + Math.max(0, (area.h - s.h) / 2 - 40) + step);
  return keepOnScreen({ x, y, w: s.w, h: s.h }, area);
}

export function snapRect(kind, area, gutter = 6) {
  const g = gutter / 2;
  const L = area.x, T = area.y, W = area.w, H = area.h;
  const halfW = W / 2, halfH = H / 2;
  switch (kind) {
    case 'max': return { x: L, y: T, w: W, h: H };
    case 'left': return { x: L, y: T, w: halfW - g, h: H };
    case 'right': return { x: L + halfW + g, y: T, w: halfW - g, h: H };
    case 'tl': return { x: L, y: T, w: halfW - g, h: halfH - g };
    case 'tr': return { x: L + halfW + g, y: T, w: halfW - g, h: halfH - g };
    case 'bl': return { x: L, y: T + halfH + g, w: halfW - g, h: halfH - g };
    case 'br': return { x: L + halfW + g, y: T + halfH + g, w: halfW - g, h: halfH - g };
    default: throw new Error('unknown snap kind ' + kind);
  }
}

export function detectSnap(p, viewport, edge = 14) {
  const corner = Math.min(120, viewport.h / 5);
  const atL = p.x <= edge, atR = p.x >= viewport.w - edge, atT = p.y <= edge;
  if (atL || atR) {
    const side = atL ? 'l' : 'r';
    if (p.y <= corner) return side === 'l' ? 'tl' : 'tr';
    if (p.y >= viewport.h - corner) return side === 'l' ? 'bl' : 'br';
    return side === 'l' ? 'left' : 'right';
  }
  if (atT) return 'max';
  return null;
}

export function nextSnap(current, dir) {
  const map = {
    left:  { null: 'left',  left: 'left', right: null, max: 'left', tl: 'left', bl: 'left', tr: 'tl', br: 'bl' },
    right: { null: 'right', right: 'right', left: null, max: 'right', tr: 'right', br: 'right', tl: 'tr', bl: 'br' },
    up:    { null: 'max', left: 'tl', right: 'tr', bl: 'left', br: 'right', tl: 'max', tr: 'max', max: 'max' },
    down:  { null: 'min', max: null, left: 'bl', right: 'br', tl: 'left', tr: 'right', bl: 'min', br: 'min' },
  };
  const row = map[dir];
  if (!row) throw new Error('unknown direction ' + dir);
  const key = current == null ? 'null' : current;
  return key in row ? row[key] : null;
}

export function resizeFrom(start, handle, dx, dy, area) {
  let w = start.w, h = start.h, x = start.x;
  const west = handle.includes('w');
  if (handle.includes('e')) w = start.w + dx;
  if (west) w = start.w - dx;
  if (handle.includes('s')) h = start.h + dy;
  const maxW = west ? start.x + start.w - area.x : area.x + area.w - start.x;
  w = clamp(w, MIN_W, Math.max(MIN_W, maxW));
  h = clamp(h, MIN_H, Math.max(MIN_H, area.y + area.h - start.y));
  if (west) x = start.x + start.w - w;
  return { x, y: start.y, w, h };
}

export function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
