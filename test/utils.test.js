import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseTime, atempoChain } from '../src/utils.js';

test('parseTime', () => {
  assert.equal(parseTime('90'), 90);
  assert.equal(parseTime('1:30'), 90);
  assert.equal(parseTime('00:01:30.5'), 90.5);
  assert.throws(() => parseTime('abc'));
});

test('atempoChain', () => {
  assert.equal(atempoChain(1.5), 'atempo=1.5');
  assert.equal(atempoChain(4), 'atempo=2,atempo=2');
  assert.equal(atempoChain(0.25), 'atempo=0.5,atempo=0.5');
  assert.throws(() => atempoChain(0));
});
