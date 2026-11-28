// YUKI Office core: real .docx and .xlsx in and out, plus the Sheets formula engine. Pure; unit-tested.
import { zip } from './zip.js';

const x = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const unx = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

// ---------------- Write (.docx) ----------------
// Block model: {type: 'h1'|'h2'|'h3'|'p'|'li'|'oli'|'quote'|'table', align?, runs?: [{t, b?, i?, u?, s?}], rows?: string[][]}
const STY = { h1: 'Heading1', h2: 'Heading2', h3: 'Heading3', quote: 'Quote', li: 'ListBullet', oli: 'ListNumber' };
const run = r => `<w:r>${r.b || r.i || r.u || r.s ? `<w:rPr>${r.b ? '<w:b/>' : ''}${r.i ? '<w:i/>' : ''}${r.u ? '<w:u w:val="single"/>' : ''}${r.s ? '<w:strike/>' : ''}</w:rPr>` : ''}${String(r.t).split('\n').map(t => `<w:t xml:space="preserve">${x(t)}</w:t>`).join('<w:br/>')}</w:r>`;
const para = blk => `<w:p>${STY[blk.type] || blk.align ? `<w:pPr>${STY[blk.type] ? `<w:pStyle w:val="${STY[blk.type]}"/>` : ''}${blk.type === 'li' || blk.type === 'oli' ? `<w:numPr><w:ilvl w:val="0"/><w:numId w:val="${blk.type === 'li' ? 1 : 2}"/></w:numPr>` : ''}${blk.align && blk.align !== 'left' ? `<w:jc w:val="${blk.align === 'justify' ? 'both' : blk.align}"/>` : ''}</w:pPr>` : ''}${(blk.runs || []).map(run).join('')}</w:p>`;
const table = blk => `<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="0" w:type="auto"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(s => `<w:${s} w:val="single" w:sz="4" w:color="000000"/>`).join('')}</w:tblBorders></w:tblPr>${blk.rows.map(r => `<w:tr>${r.map(c => `<w:tc><w:p>${run({ t: c })}</w:p></w:tc>`).join('')}</w:tr>`).join('')}</w:tbl>`;

export function blocksToDocx(blocks, title = 'Document') {
  const body = blocks.map(b => b.type === 'table' ? table(b) : para(b)).join('');
  const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
  const style = (id, name, rpr, ppr = '') => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/><w:pPr>${ppr}</w:pPr><w:rPr>${rpr}</w:rPr></w:style>`;
  return zip([
    { name: '[Content_Types].xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>` },
    { name: '_rels/.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>` },
    { name: 'docProps/core.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${x(title)}</dc:title><dc:creator>YUKI Write</dc:creator></cp:coreProperties>` },
    { name: 'word/_rels/document.xml.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/></Relationships>` },
    { name: 'word/styles.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="22"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>${style('Heading1', 'heading 1', '<w:b/><w:sz w:val="40"/>', '<w:spacing w:before="240"/><w:outlineLvl w:val="0"/>')}${style('Heading2', 'heading 2', '<w:b/><w:sz w:val="30"/>', '<w:spacing w:before="200"/><w:outlineLvl w:val="1"/>')}${style('Heading3', 'heading 3', '<w:b/><w:sz w:val="26"/>', '<w:outlineLvl w:val="2"/>')}${style('Quote', 'Quote', '<w:i/>', '<w:ind w:left="720"/>')}${style('ListBullet', 'List Bullet', '')}${style('ListNumber', 'List Number', '')}<w:style w:type="table" w:styleId="TableGrid"><w:name w:val="Table Grid"/></w:style></w:styles>` },
    { name: 'word/numbering.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:numbering ${W}><w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr></w:lvl></w:abstractNum><w:abstractNum w:abstractNumId="1"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num><w:num w:numId="2"><w:abstractNumId w:val="1"/></w:num></w:numbering>` },
    { name: 'word/document.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${W}><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body></w:document>` },
  ]);
}

/** document.xml (from any Word file) → blocks. Keeps headings, lists, quotes, bold/italic/underline, alignment and tables. */
export function docxToBlocks(xml) {
  const blocks = [], runsOf = p => [...p.matchAll(/<w:r[ >][\s\S]*?<\/w:r>/g)].map(([r]) => {
    const pr = (r.match(/<w:rPr>([\s\S]*?)<\/w:rPr>/) || [, ''])[1], on = tag => new RegExp(`<w:${tag}(?: w:val="(?!false|0|none)[^"]*")?\\s*/>`).test(pr);
    const t = [...r.matchAll(/<w:t(?: [^>]*)?>([\s\S]*?)<\/w:t>|<w:(tab|br)\s*\/>/g)].map(m => m[1] != null ? unx(m[1]) : m[2] === 'tab' ? '\t' : '\n').join('');
    return { t, b: on('b'), i: on('i'), u: on('u'), s: on('strike') };
  }).filter(r => r.t);
  const parts = xml.replace(/^[\s\S]*?<w:body>/, '').split(/(<w:tbl>[\s\S]*?<\/w:tbl>)/);
  for (const part of parts) {
    if (part.startsWith('<w:tbl>')) { blocks.push({ type: 'table', rows: [...part.matchAll(/<w:tr[ >][\s\S]*?<\/w:tr>/g)].map(([tr]) => [...tr.matchAll(/<w:tc>[\s\S]*?<\/w:tc>/g)].map(([tc]) => runsOf(tc).map(r => r.t).join(''))) }); continue; }
    for (const [p] of part.matchAll(/<w:p[ >][\s\S]*?<\/w:p>|<w:p\/>/g)) {
      const st = (p.match(/<w:pStyle w:val="([^"]+)"/) || [, ''])[1].toLowerCase(), jc = (p.match(/<w:jc w:val="([^"]+)"/) || [, ''])[1];
      const num = /<w:numPr>/.test(p), type = /^(heading1|title)$/.test(st) ? 'h1' : st === 'heading2' || st === 'subtitle' ? 'h2' : /^heading[3-9]$/.test(st) ? 'h3' : /quote/.test(st) ? 'quote' : num || /list/.test(st) ? (/number/.test(st) ? 'oli' : 'li') : 'p';
      const b = { type, runs: runsOf(p) }; if (jc && jc !== 'left' && jc !== 'start') b.align = jc === 'both' ? 'justify' : jc === 'end' ? 'right' : jc;
      blocks.push(b);
    }
  }
  return blocks;
}

// ---------------- Sheets ----------------
export const colName = n => { let s = ''; n++; while (n) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = (n - m - 1) / 26; } return s; };
export const colIndex = s => [...s.toUpperCase()].reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0) - 1;
export const parseRef = r => { const m = /^\$?([A-Za-z]{1,3})\$?(\d{1,5})$/.exec(r); return m ? { c: colIndex(m[1]), r: +m[2] - 1 } : null; };
export const refName = (c, r) => colName(c) + (r + 1);

const FN = {
  SUM: a => a.flat(Infinity).filter(v => typeof v === 'number').reduce((s, v) => s + v, 0),
  AVERAGE: a => { const n = a.flat(Infinity).filter(v => typeof v === 'number'); if (!n.length) throw new Error('#DIV/0!'); return n.reduce((s, v) => s + v, 0) / n.length; },
  MIN: a => Math.min(...a.flat(Infinity).filter(v => typeof v === 'number')),
  MAX: a => Math.max(...a.flat(Infinity).filter(v => typeof v === 'number')),
  COUNT: a => a.flat(Infinity).filter(v => typeof v === 'number').length,
  COUNTA: a => a.flat(Infinity).filter(v => v !== '' && v != null).length,
  IF: ([c, t, f = false]) => (c ? t : f),
  AND: a => a.flat(Infinity).every(Boolean), OR: a => a.flat(Infinity).some(Boolean), NOT: ([v]) => !v,
  ROUND: ([v, d = 0]) => Math.round(v * 10 ** d) / 10 ** d, ABS: ([v]) => Math.abs(v), SQRT: ([v]) => Math.sqrt(v), POWER: ([a, b]) => a ** b, MOD: ([a, b]) => a % b,
  INT: ([v]) => Math.floor(v), CONCAT: a => a.flat(Infinity).join(''), LEN: ([s]) => String(s).length, UPPER: ([s]) => String(s).toUpperCase(), LOWER: ([s]) => String(s).toLowerCase(), TRIM: ([s]) => String(s).trim(),
  SUMIF: ([r, c, s]) => { const t = test(c), R = r.flat(Infinity), S = (s || r).flat(Infinity); return R.reduce((acc, v, i) => acc + (t(v) && typeof S[i] === 'number' ? S[i] : 0), 0); },
  COUNTIF: ([r, c]) => { const t = test(c); return r.flat(Infinity).filter(t).length; },
  TODAY: () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; },
};
function test(c) { const m = /^(<=|>=|<>|<|>|=)?(.*)$/.exec(String(c)), op = m[1] || '=', v = isNaN(+m[2]) || m[2] === '' ? m[2] : +m[2];
  return x => op === '=' ? x == v : op === '<>' ? x != v : op === '<' ? x < v : op === '>' ? x > v : op === '<=' ? x <= v : x >= v; }

/** Evaluate every cell. cells: {"A1": "=SUM(B1:B3)", ...}. Returns {A1: value|'#ERR'} with cycles → #CYCLE!. */
export function evaluate(cells) {
  const out = {}, busy = new Set();
  const val = k => {
    k = k.toUpperCase(); if (k in out) return out[k];
    if (busy.has(k)) throw new Error('#CYCLE!');
    const raw = cells[k]; if (raw == null || raw === '') return '';
    if (typeof raw === 'string' && raw.startsWith('=')) { busy.add(k); try { out[k] = formula(raw.slice(1)); } catch (e) { out[k] = /^#/.test(e.message) ? e.message : '#ERROR!'; } busy.delete(k); return out[k]; }
    const n = typeof raw === 'number' ? raw : raw.trim() !== '' && !isNaN(+raw) ? +raw : raw; out[k] = n; return n;
  };
  const range = (a, b) => { const A = parseRef(a), B = parseRef(b); if (!A || !B) throw new Error('#REF!'); const rows = [];
    for (let r = Math.min(A.r, B.r); r <= Math.max(A.r, B.r); r++) { const row = []; for (let c = Math.min(A.c, B.c); c <= Math.max(A.c, B.c); c++) { const v = val(refName(c, r)); if (typeof v === 'string' && v.startsWith('#')) throw new Error(v); row.push(v); } rows.push(row); } return rows; };
  function formula(src) {
    const toks = src.match(/"[^"]*"|\$?[A-Za-z]{1,3}\$?\d{1,5}(?::\$?[A-Za-z]{1,3}\$?\d{1,5})?|[A-Za-z_][A-Za-z0-9_.]*(?=\s*\()|TRUE|FALSE|\d+(?:\.\d+)?%?|<=|>=|<>|[-+*/^&(),<>=:]|\S/gi) || [];
    let i = 0; const peek = () => toks[i], next = () => toks[i++];
    const expr = () => cmp();
    const cmp = () => { let a = cat(); while (['=', '<>', '<', '>', '<=', '>='].includes(peek())) { const o = next(), b = cat(); a = o === '=' ? a == b : o === '<>' ? a != b : o === '<' ? a < b : o === '>' ? a > b : o === '<=' ? a <= b : a >= b; } return a; };
    const cat = () => { let a = add(); while (peek() === '&') { next(); a = String(a) + String(add()); } return a; };
    const num = v => { if (v === '' || v == null) return 0; if (typeof v === 'boolean') return +v; if (typeof v !== 'number') { if (isNaN(+v)) throw new Error('#VALUE!'); return +v; } return v; };
    const add = () => { let a = mul(); while (peek() === '+' || peek() === '-') { const o = next(), b = mul(); a = o === '+' ? num(a) + num(b) : num(a) - num(b); } return a; };
    const mul = () => { let a = pow(); while (peek() === '*' || peek() === '/') { const o = next(), b = pow(); if (o === '/' && num(b) === 0) throw new Error('#DIV/0!'); a = o === '*' ? num(a) * num(b) : num(a) / num(b); } return a; };
    const pow = () => { let a = unary(); while (peek() === '^') { next(); a = num(a) ** num(unary()); } return a; };
    const unary = () => peek() === '-' ? (next(), -num(unary())) : peek() === '+' ? (next(), num(unary())) : atom();
    const atom = () => {
      const t = next(); if (t == null) throw new Error('#ERROR!');
      if (t === '(') { const v = expr(); if (next() !== ')') throw new Error('#ERROR!'); return v; }
      if (t[0] === '"') return t.slice(1, -1);
      if (/^\d/.test(t)) return t.endsWith('%') ? parseFloat(t) / 100 : +t;
      if (/^(TRUE|FALSE)$/i.test(t)) return t.toUpperCase() === 'TRUE';
      if (peek() === '(' && /^[A-Za-z_]/.test(t)) { const f = FN[t.toUpperCase()]; if (!f) throw new Error('#NAME?'); next(); const args = [];
        if (peek() !== ')') { do { const s = peek(); args.push(s && s.includes(':') && /^\$?[A-Za-z]/.test(s) ? (next(), range(...s.split(':'))) : expr()); } while (peek() === ',' && next()); }
        if (next() !== ')') throw new Error('#ERROR!');
        return f(args.map(a => Array.isArray(a) ? a : a)); }
      if (t.includes(':')) return range(...t.split(':'));
      if (parseRef(t)) { const v = val(t.replace(/\$/g, '')); if (typeof v === 'string' && v.startsWith('#')) throw new Error(v); return v; }
      throw new Error('#NAME?');
    };
    const v = expr(); if (i < toks.length) throw new Error('#ERROR!');
    if (typeof v === 'number' && !isFinite(v)) throw new Error('#NUM!');
    return Array.isArray(v) ? v[0][0] : v;
  }
  for (const k of Object.keys(cells)) val(k);
  return out;
}

export function toCSV(rows) { return rows.map(r => r.map(v => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(',')).join('\n'); }
export function fromCSV(text) {
  const rows = [[]]; let f = '', q = false;
  for (let i = 0; i < text.length; i++) { const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { f += '"'; i++; } else if (c === '"') q = false; else f += c; }
    else if (c === '"') q = true; else if (c === ',') { rows.at(-1).push(f); f = ''; } else if (c === '\n') { rows.at(-1).push(f.replace(/\r$/, '')); rows.push([]); f = ''; } else f += c; }
  rows.at(-1).push(f); if (rows.length > 1 && rows.at(-1).length === 1 && rows.at(-1)[0] === '') rows.pop();
  return rows;
}

/** cells {A1: raw} + values {A1: value} → real .xlsx (formulas kept, cached values included). */
export function cellsToXlsx(cells, values, name = 'Sheet1') {
  const byRow = {};
  for (const k of Object.keys(cells)) { const p = parseRef(k); if (p && cells[k] !== '' && cells[k] != null) (byRow[p.r] ||= []).push([p.c, k]); }
  const rows = Object.keys(byRow).map(Number).sort((a, b) => a - b).map(r => `<row r="${r + 1}">${byRow[r].sort((a, b) => a[0] - b[0]).map(([, k]) => {
    const raw = cells[k], v = values[k];
    if (typeof raw === 'string' && raw.startsWith('=')) return typeof v === 'number' ? `<c r="${k}"><f>${x(raw.slice(1))}</f><v>${v}</v></c>` : typeof v === 'boolean' ? `<c r="${k}" t="b"><f>${x(raw.slice(1))}</f><v>${+v}</v></c>` : `<c r="${k}" t="str"><f>${x(raw.slice(1))}</f><v>${x(v)}</v></c>`;
    return typeof v === 'number' ? `<c r="${k}"><v>${v}</v></c>` : `<c r="${k}" t="inlineStr"><is><t xml:space="preserve">${x(v)}</t></is></c>`;
  }).join('')}</row>`).join('');
  return zip([
    { name: '[Content_Types].xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>` },
    { name: '_rels/.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
    { name: 'xl/_rels/workbook.xml.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>` },
    { name: 'xl/workbook.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${x(name.slice(0, 31))}" sheetId="1" r:id="rId1"/></sheets><calcPr fullCalcOnLoad="1"/></workbook>` },
    { name: 'xl/worksheets/sheet1.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rows}</sheetData></worksheet>` },
  ]);
}

/** Real .xlsx (first sheet) → {cells, name}. Keeps formulas, numbers, booleans and text (shared or inline). */
export function xlsxToCells(files, dec = u8 => new TextDecoder().decode(u8)) {
  const get = n => files.get(n) && dec(files.get(n));
  const wb = get('xl/workbook.xml') || '', name = unx((wb.match(/<sheet [^>]*name="([^"]+)"/) || [, 'Sheet1'])[1]);
  const rels = get('xl/_rels/workbook.xml.rels') || '', rid = (wb.match(/<sheet [^>]*r:id="([^"]+)"/) || [])[1];
  let target = rid && (rels.match(new RegExp(`Id="${rid}"[^>]*Target="([^"]+)"`)) || rels.match(new RegExp(`Target="([^"]+)"[^>]*Id="${rid}"`)) || [])[1];
  target = target ? 'xl/' + target.replace(/^\/?xl\//, '').replace(/^\//, '') : 'xl/worksheets/sheet1.xml';
  const sheet = get(target); if (!sheet) throw new Error('No sheet found in this file.');
  const ss = [...(get('xl/sharedStrings.xml') || '').matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => [...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(t => unx(t[1])).join(''));
  const cells = {};
  for (const m of sheet.matchAll(/<c ([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
    const at = m[1], inner = m[2] || '', r = (at.match(/r="([A-Z]+\d+)"/) || [])[1]; if (!r) continue;
    const t = (at.match(/t="([^"]+)"/) || [])[1], f = inner.match(/<f[^>]*>([\s\S]*?)<\/f>/), v = (inner.match(/<v>([\s\S]*?)<\/v>/) || [])[1];
    if (f) cells[r] = '=' + unx(f[1]);
    else if (t === 's') cells[r] = ss[+v] ?? '';
    else if (t === 'inlineStr') cells[r] = [...inner.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(x => unx(x[1])).join('');
    else if (t === 'b') cells[r] = v === '1' ? 'TRUE' : 'FALSE';
    else if (v != null) cells[r] = unx(v);
  }
  return { cells, name };
}
