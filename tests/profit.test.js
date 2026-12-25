'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { feeOf, sellingPrice, isStuck, averageCount, buyingCost, profitOf, limitOf } = require('../shared/profit');

test('수수료 15%는 소수점을 올려서 뗀다', () => {
  assert.equal(feeOf(1000), 150);
  assert.equal(feeOf(1001), 151);
});

test('대성공하면 한 개가 더 나오는 것까지 평균으로 센다', () => {
  assert.equal(averageCount({ successRate: 100, criticalRate: 12 }), 1.12);
  assert.equal(averageCount({ made: 3, successRate: 90 }), 2.7);
});

test('파는 값은 가장 싼 값과 요즘 평균 가운데 낮은 쪽', () => {
  assert.equal(sellingPrice({ price: 23060, average: 14000 }), 14000);
  assert.equal(sellingPrice({ price: 900, average: 1000 }), 900);
  assert.equal(sellingPrice({ price: 900 }), 900);
});

test('가장 싼 값이 평균의 60%까지 내려와 있으면 잘 안 팔리는 것으로 본다', () => {
  assert.equal(isStuck({ price: 23060, average: 38434 }), true);
  assert.equal(isStuck({ price: 16020, average: 20025 }), false);
  assert.equal(isStuck({ price: 900 }), false);
  assert.equal(profitOf(recipe({ price: 23060, average: 38434 })).stuck, true);
});

test('살 때는 싼 것부터. 알려준 개수보다 많이 사면 마지막 값으로 어림한다', () => {
  const tiers = [{ price: 4, count: 10 }, { price: 9, count: 100 }];
  assert.deepEqual(buyingCost({ price: 4, tiers }, 30), { cost: 4 * 10 + 9 * 20, rough: false });
  assert.deepEqual(buyingCost({ price: 4, tiers }, 200), { cost: 4 * 10 + 9 * 190, rough: true });
  assert.deepEqual(buyingCost({ price: 4 }, 30), { cost: 120, rough: false });
});

// 해연 장비와 같은 꼴: 재료를 모두 사고, 100% 성공, 대성공 12%
const recipe = (over) => ({
  price: 6000, successRate: 100, criticalRate: 12,
  ingredients: [{ name: '백금강괴', need: 5, have: 0, price: 132 }, { name: '망령의 영혼석', need: 80, have: 0, price: 12 }], ...over,
});

test('재료를 모두 살 때: 판 돈 - 수수료 - 재료값', () => {
  const p = profitOf(recipe());
  assert.deepEqual([p.gross, p.fee, p.buy, p.give], [6720, 1008, 660 + 960, 0]);
  assert.equal(p.profit, 6720 - 1008 - 1620);
});

test('가진 재료도 팔면 받을 수 있는 돈만큼 뺀다', () => {
  const p = profitOf(recipe({ ingredients: [{ name: '망령의 영혼석', need: 80, have: 100, price: 12 }] }));
  assert.deepEqual([p.buy, p.give], [0, 960 - 144]);
});

test('여러 번 만들면 가진 재료를 먼저 쓰고 모자란 만큼 산다', () => {
  const p = profitOf(recipe({ ingredients: [{ name: '망령의 영혼석', need: 80, have: 100, price: 12 }] }), 2);
  assert.deepEqual([p.gross, p.buy, p.give], [13440, 60 * 12, 1200 - 180]);
});

test('살 수 없는 재료는 값에 넣지 않고, 모자라면 얼마나 모자란지 알려준다', () => {
  const stones = { ingredients: [{ name: '복종의 마력석', need: 15, have: 20, price: null }] };
  assert.deepEqual(profitOf(recipe(stones)).lacking, []);
  assert.deepEqual(profitOf(recipe(stones), 2).lacking, [{ name: '복종의 마력석', short: 10 }]);
  assert.equal(limitOf(recipe(stones)), 1);
  assert.equal(limitOf(recipe()), null);
});

test('완성품을 파는 사람이 없으면 값을 알 수 없다', () => {
  assert.equal(profitOf(recipe({ price: null })), null);
});
