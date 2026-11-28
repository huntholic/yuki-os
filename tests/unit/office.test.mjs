import test from 'node:test';
import assert from 'node:assert/strict';
import { zip, unzip, text, crc32 } from '../../shell-lab/src/core/zip.js';
import { blocksToDocx, docxToBlocks, evaluate, colName, colIndex, toCSV, fromCSV, cellsToXlsx } from '../../shell-lab/src/core/office.js';

test('zip: crc32 matches the standard and files round-trip', async () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
  const m = await unzip(zip([{ name: 'a.txt', data: 'hello' }, { name: 'd/b.xml', data: '<x/>' }]));
  assert.equal(text(m.get('a.txt')), 'hello'); assert.equal(text(m.get('d/b.xml')), '<x/>');
});
test('docx: Write blocks survive a save and reopen', async () => {
  const blocks = [{ type: 'h1', runs: [{ t: 'Plan & goals' }] }, { type: 'p', align: 'center', runs: [{ t: 'Bold', b: true }, { t: ' and ' }, { t: 'italic', i: true }] },
    { type: 'li', runs: [{ t: 'one' }] }, { type: 'oli', runs: [{ t: 'two' }] }, { type: 'quote', runs: [{ t: '“Silence”' }] }, { type: 'table', rows: [['a', 'b'], ['1', '2']] }];
  const files = await unzip(blocksToDocx(blocks, 'T'));
  for (const n of ['[Content_Types].xml', '_rels/.rels', 'word/document.xml', 'word/styles.xml', 'word/numbering.xml']) assert.ok(files.has(n), n);
  const back = docxToBlocks(text(files.get('word/document.xml')));
  assert.deepEqual(back.map(b => b.type), ['h1', 'p', 'li', 'oli', 'quote', 'table']);
  assert.equal(back[0].runs[0].t, 'Plan & goals'); assert.equal(back[1].align, 'center');
  assert.ok(back[1].runs[0].b && !back[1].runs[1].b && back[1].runs[2].i);
  assert.deepEqual(back[5].rows, [['a', 'b'], ['1', '2']]);
});
test('sheets: formulas, ranges, functions and errors', () => {
  const v = evaluate({ A1: '10', A2: '20', A3: '=A1+A2*2', B1: '=SUM(A1:A3)', B2: '=AVERAGE(A1:A2)', B3: '=IF(B1>50,"big","small")', C1: '=A1/0', C2: '=C3', C3: '=C2', C4: '=FOO(1)', C5: '="Hi "&UPPER("yuki")', C6: '=ROUND(2/3,2)', C7: '=SUMIF(A1:A3,">15")', C8: '=-A1^2+50%', C9: '=COUNTIF(A1:A3,">=20")' });
  assert.equal(v.A3, 50); assert.equal(v.B1, 80); assert.equal(v.B2, 15); assert.equal(v.B3, 'big');
  assert.equal(v.C1, '#DIV/0!'); assert.equal(v.C2, '#CYCLE!'); assert.equal(v.C4, '#NAME?'); assert.equal(v.C5, 'Hi YUKI'); assert.equal(v.C6, 0.67);
  assert.equal(v.C7, 70); assert.equal(v.C8, 100.5)  // Excel: unary minus binds tighter than ^; assert.equal(v.C9, 2);
});
test('sheets: columns, CSV and xlsx', async () => {
  assert.equal(colName(0), 'A'); assert.equal(colName(25), 'Z'); assert.equal(colName(26), 'AA'); assert.equal(colIndex('AA'), 26);
  const rows = [['name', 'note'], ['Yuki', 'a, "quoted" one'], ['x', 'two\nlines']];
  assert.deepEqual(fromCSV(toCSV(rows)), rows);
  const f = await unzip(cellsToXlsx({ A1: '2', A2: '=A1*3', B1: 'hi' }, { A1: 2, A2: 6, B1: 'hi' }));
  const s = text(f.get('xl/worksheets/sheet1.xml'));
  assert.match(s, /<c r="A2"><f>A1\*3<\/f><v>6<\/v><\/c>/); assert.match(s, /inlineStr.*hi/);
});
import { xlsxToCells } from '../../shell-lab/src/core/office.js';
test('xlsx: a saved sheet opens again with formulas', async () => {
  const f = await unzip(cellsToXlsx({ A1: '2', A2: '=A1*3', B1: 'hi & bye' }, { A1: 2, A2: 6, B1: 'hi & bye' }, 'Budget'));
  const { cells, name } = xlsxToCells(f);
  assert.deepEqual(cells, { A1: '2', A2: '=A1*3', B1: 'hi & bye' }); assert.equal(name, 'Budget');
});
