'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createPriceWatch } = require('../main/price-watch');
const { createFakePrices } = require('./helpers/fake-prices');
const { createMemoryConfig } = require('./helpers/memory-config');

function setup(priceAlerts, prices) {
  const config = createMemoryConfig({ priceAlerts });
  const shown = [];
  let changes = 0;
  const watch = createPriceWatch({ priceBook: createFakePrices(prices), config, notify: (title, body) => shown.push([title, body]), onChange: () => { changes += 1; } });
  return { watch, config, shown, changes: () => changes };
}

test('정한 값까지 내려가면 한 번 알리고 지운다', async () => {
  const { watch, config, shown, changes } = setup([{ name: '허상의 마력석', below: 60 }, { name: '복수의 영혼석', below: 5 }], { '허상의 마력석': 58, '복수의 영혼석': 9 });
  await watch.check();
  await watch.check();
  assert.deepEqual(shown, [['허상의 마력석: 값이 내려갔어요!', '지금 가장 싼 값은 58 데카예요']]);
  assert.deepEqual(config.get().priceAlerts, [{ name: '복수의 영혼석', below: 5 }]);
  assert.equal(changes(), 1);
});

test('파는 사람이 없던 것은 생기기만 해도 알린다', async () => {
  const none = setup([{ name: '복종의 마력석', below: null }], { '복종의 마력석': null });
  await none.watch.check();
  assert.deepEqual(none.shown, []);
  const some = setup([{ name: '복종의 마력석', below: null }], { '복종의 마력석': 299 });
  await some.watch.check();
  assert.deepEqual(some.shown, [['복종의 마력석: 파는 사람이 생겼어요!', '지금 가장 싼 값은 299 데카예요']]);
});

test('정해 둔 것이 없으면 게임에 묻지 않는다', async () => {
  let asked = 0;
  const watch = createPriceWatch({ priceBook: { load: async () => { asked += 1; return { ok: false }; } }, config: createMemoryConfig(), notify: () => {}, onChange: () => {} });
  await watch.check();
  assert.equal(asked, 0);
});
