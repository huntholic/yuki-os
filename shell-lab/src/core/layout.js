// Window layouts for "Tile all": an even grid, or one main window with a stack. Pure, unit-tested.

/** @param {number} n @param {{x:number,y:number,w:number,h:number}} a work area @param {'grid'|'main'} kind */
export function tile(n, a, kind = 'grid', g = 8) {
  if (n <= 0) return [];
  const X = a.x + g, Y = a.y + g, W = a.w - 2 * g, H = a.h - 2 * g;
  if (n === 1) return [{ x: X, y: Y, w: W, h: H }];
  if (kind === 'main') {
    const mw = Math.round((W - g) * 0.6), sw = W - g - mw, k = n - 1, sh = (H - g * (k - 1)) / k;
    return [{ x: X, y: Y, w: mw, h: H }, ...Array.from({ length: k }, (_, i) => ({ x: X + mw + g, y: Math.round(Y + i * (sh + g)), w: sw, h: Math.round(sh) }))];
  }
  const cols = Math.ceil(Math.sqrt(n * (W / H) / 1.6)), rows = Math.ceil(n / cols);
  const out = [];
  for (let i = 0; i < n; i++) {
    const r = Math.floor(i / cols), inRow = r === rows - 1 ? n - cols * (rows - 1) : cols, c = i - r * cols;
    const cw = (W - g * (inRow - 1)) / inRow, ch = (H - g * (rows - 1)) / rows;
    out.push({ x: Math.round(X + c * (cw + g)), y: Math.round(Y + r * (ch + g)), w: Math.round(cw), h: Math.round(ch) });
  }
  return out;
}
