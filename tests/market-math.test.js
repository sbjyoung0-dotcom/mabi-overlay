'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { costOf } = require('../shared/market-math');

const TIERS = [{ price: 74, count: 100 }, { price: 78, count: 9 }];

test('싼 것부터 차례로 더한다', () => {
  assert.deepEqual(costOf(10, TIERS), { cost: 740, covered: 10, complete: true });
  assert.deepEqual(costOf(105, TIERS), { cost: 7400 + 78 * 5, covered: 105, complete: true });
});

test('알려진 개수보다 많으면 모르는 값을 지어내지 않는다', () => {
  assert.deepEqual(costOf(200, TIERS), { cost: 7400 + 78 * 9, covered: 109, complete: false });
  assert.deepEqual(costOf(1, []), { cost: 0, covered: 0, complete: false });
});

test('0개나 이상한 값은 0', () => {
  assert.deepEqual(costOf(0, TIERS), { cost: 0, covered: 0, complete: true });
  assert.deepEqual(costOf('abc', TIERS), { cost: 0, covered: 0, complete: true });
});
