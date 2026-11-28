import test from 'node:test';
import assert from 'node:assert/strict';
import { expandAt } from '../../shell-lab/src/shell/live.js';
const sn = [{ k: ';addr', v: '12 Park Road' }, { k: ';sig', v: '— Yuki' }];
test('snippet expands the key before the caret', () => {
  assert.deepEqual(expandAt('Ship to ;addr', 13, sn), { text: 'Ship to 12 Park Road', caret: 20 });
  assert.deepEqual(expandAt(';SIG', 4, sn), { text: '— Yuki', caret: 6 });
});
test('snippet ignores unknown keys and mid-word semicolons', () => {
  assert.equal(expandAt('x;addr', 6, sn), null);
  assert.equal(expandAt('hi ;nope', 8, sn), null);
  assert.equal(expandAt('hello', 5, sn), null);
});
