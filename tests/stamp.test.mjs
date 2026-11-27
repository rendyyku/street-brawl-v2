import assert from 'node:assert/strict';
import test from 'node:test';
import { stamp } from '../tools/stamp.mjs';

test('pages carry the current src version stamp (run: node tools/stamp.mjs)', () => {
  assert.deepEqual(stamp(false).stale, []);
});
