'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createProfitService } = require('../main/profit-service');
const { createFakeGame } = require('./helpers/fake-game');
const { createFakePrices } = require('./helpers/fake-prices');

const recipe = (DisplayName, extra) => ({
  DisplayName, Craftable: false, ProducedPerCraft: 1, SuccessRate: 100, CriticalSuccessRate: 12,
  Ingredients: [{ DisplayName: '복종의 마력석', Required: 15, Owned: 0 }, { DisplayName: '복수의 영혼석', Required: 80, Owned: 0 }], ...extra,
});

function setup(items, seen = null) {
  const game = createFakeGame({ get_craftable_items: { craftingUnlocked: true, items } });
  return createProfitService({
    read: game.read,
    priceBook: createFakePrices({ '혹한의 브로드 소드ZZ': 15512, '복수의 영혼석': 9, '복종의 마력석': null }),
    itemService: { refresh: async () => {}, ownedTotals: () => new Map([['복종의 마력석', 20], ['복수의 영혼석', 173]]) },
    market: { seen: () => seen },
  });
}

test('혹한·서리·해연 장비만, 재료마다 가진 개수와 값을 붙여 준다', async () => {
  const r = await setup([recipe('혹한의 브로드 소드ZZ', { Variant: 1, Reason: 'not_enough_ingredient' }), recipe('붕대')]).list();
  assert.equal(r.rows.length, 1);
  assert.deepEqual(r.rows[0], {
    name: '혹한의 브로드 소드ZZ', group: 'hokhan', variant: 1, price: 15512, seen: null,
    made: 1, successRate: 100, criticalRate: 12, blocked: null,
    ingredients: [{ name: '복종의 마력석', need: 15, have: 20, price: null }, { name: '복수의 영혼석', need: 80, have: 173, price: 9 }],
  });
});

test('레벨이 모자라 못 만드는 것은 까닭을 알려주고, 전에 알아본 자세한 값이 있으면 함께 준다', async () => {
  const r = await setup([recipe('혹한의 브로드 소드ZZ', { Reason: 'insufficient_facility_level' })], { average: 14000 }).list();
  assert.deepEqual([r.rows[0].blocked, r.rows[0].seen], ['insufficient_facility_level', { average: 14000 }]);
});
