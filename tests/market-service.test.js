'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMarketService } = require('../main/market-service');
const { createFakeGame } = require('./helpers/fake-game');
const { createFakePrices } = require('./helpers/fake-prices');

const DETAIL = { DisplayName: '복수의 영혼석', MinAskUnitPrice: 9, MaxAskUnitPrice: 12, AverageUnitPrice: 10, PriceTiers: [{ UnitPrice: 9, Count: 26840 }] };
const items = { refresh: async () => {}, ownedTotals: () => new Map([['복수의 영혼석', 173]]) };

function setup(answers, priceBook = createFakePrices({ '복수의 영혼석': 9, '통나무': 1 }), store = { load: () => new Map(), save: () => {} }) {
  const clock = { t: 10_000 };
  const waits = [];
  const game = createFakeGame(answers);
  const market = createMarketService({ read: game.read, priceBook, itemService: items, store, now: () => clock.t, wait: async (ms) => { waits.push(ms); clock.t += ms; } });
  return { market, game, waits, clock };
}

test('list: 정해 둔 묶음만, 내가 가진 개수와 함께 준다', async () => {
  const { market } = setup({});
  const r = await market.list();
  assert.deepEqual(r.rows, [{ name: '복수의 영혼석', group: 'soul', slot: null, price: 9, have: 173, seen: null }]);
});

test('list: 장비는 무기·방어구·장신구 가운데 무엇인지 알려준다', async () => {
  const { market } = setup({}, createFakePrices({ '혹한의 숏소드ZZ': 14000 }, { category: '무기' }));
  assert.deepEqual((await market.list()).rows.map((r) => [r.group, r.slot]), [['hokhan', '무기']]);
});

test('detail: 알아본 값을 기억해서 목록에도 채우고, 1분 안에는 다시 묻지 않는다', async () => {
  const { market, game, clock } = setup({ get_market_price_detail: DETAIL });
  const r = await market.detail('복수의 영혼석');
  assert.deepEqual(r, { ok: true, name: '복수의 영혼석', at: 10_000, lowest: 9, highest: 12, average: 10, tiers: [{ price: 9, count: 26840 }] });
  assert.equal((await market.list()).rows[0].seen.average, 10);
  await market.detail('복수의 영혼석');
  assert.equal(game.calls.length, 1);
  clock.t += 61_000;
  await market.detail('복수의 영혼석');
  assert.equal(game.calls.length, 2);
});

test('detail: 알아본 값을 적어 두어, 껐다 켜면 목록에 바로 채운다', async () => {
  let saved = new Map();
  const store = { load: () => new Map(saved), save: (details) => { saved = new Map(details); } };
  const prices = createFakePrices({ '복수의 영혼석': 9 });
  await setup({ get_market_price_detail: DETAIL }, prices, store).market.detail('복수의 영혼석');
  const again = setup({}, prices, store);
  assert.equal((await again.market.list()).rows[0].seen.average, 10);
  assert.equal(again.game.calls.length, 0);
});

test('detail: 룬을 새기지 않은 장비는 star 0으로 콕 집는다', async () => {
  const { market, game } = setup({ get_market_price_detail: DETAIL }, createFakePrices({ '혹한의 숏소드ZZ': 14000 }, { category: '무기' }));
  await market.detail('혹한의 숏소드ZZ');
  assert.deepEqual(game.bodies('get_market_price_detail'), [{ displayName: '혹한의 숏소드ZZ', star: 0 }]);
});

test('detail: 1초에 하나씩만 되므로 간격을 두고 묻는다', async () => {
  const { market, waits } = setup({ get_market_price_detail: DETAIL });
  await market.detail('a');
  assert.deepEqual(waits, []);
  await market.detail('b');
  assert.deepEqual(waits, [1100]);
});

test('detail: 너무 빨랐다고 하면 기다렸다가 한 번만 다시 묻는다', async () => {
  let n = 0;
  const limited = { error: 'rate_limited', retryAfterSeconds: 1 };
  const once = setup({ get_market_price_detail: () => (n++ === 0 ? limited : DETAIL) });
  assert.equal((await once.market.detail('a')).ok, true);
  const always = setup({ get_market_price_detail: limited });
  assert.equal((await always.market.detail('a')).reason, 'rate_limited');
  assert.equal(always.game.calls.length, 2);
});
