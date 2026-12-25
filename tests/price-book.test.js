'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { CATEGORIES, createPriceBook } = require('../main/price-book');
const { createFakeGame } = require('./helpers/fake-game');

const ROWS = {
  무기: [{ DisplayName: '혹한의 숏소드ZZ', InStock: true, MinUnitPrice: 14000 }, { DisplayName: '혹한의 숏소드ZZ', Star: 4, InStock: true, MinUnitPrice: 99 }],
  아이템: [{ DisplayName: '복종의 마력석', InStock: false }, { DisplayName: '복수의 영혼석', InStock: true, MinUnitPrice: 9 }],
};
const answer = ({ category }) => ({ Category: category, Rows: ROWS[category] || [] });

test('모든 분류를 한 번씩 묻고 이름마다 가장 싼 값을 기억한다', async () => {
  const game = createFakeGame({ get_market_prices: answer });
  const book = createPriceBook({ read: game.read, now: () => 1000 });
  const r = await book.load();
  assert.deepEqual([r.ok, r.at], [true, 1000]);
  assert.deepEqual(game.bodies('get_market_prices').map((b) => b.category), CATEGORIES);
  assert.equal(book.priceOf('복수의 영혼석'), 9);
  assert.equal(book.priceOf('복종의 마력석'), null); // 파는 사람이 없음
  assert.equal(book.priceOf('통나무'), null);        // 거래소에 없음
});

test('룬을 새긴 장비 값은 섞지 않고, 장비인지도 알려준다', async () => {
  const book = createPriceBook({ read: createFakeGame({ get_market_prices: answer }).read });
  await book.load();
  assert.equal(book.priceOf('혹한의 숏소드ZZ'), 14000);
  assert.deepEqual([book.isGear('혹한의 숏소드ZZ'), book.isGear('복수의 영혼석'), book.isGear('없는 것')], [true, false, false]);
});

test('1분 안에는 다시 묻지 않고, 한꺼번에 찾아도 한 번만 묻는다', async () => {
  let t = 0;
  const game = createFakeGame({ get_market_prices: answer });
  const book = createPriceBook({ read: game.read, now: () => t });
  await Promise.all([book.load(), book.load()]);
  t = 59_000;
  await book.load();
  assert.equal(game.calls.length, CATEGORIES.length);
  t = 61_000;
  await book.load();
  assert.equal(game.calls.length, CATEGORIES.length * 2);
});

test('새로 받지 못하면 아까 값을 주고, 처음부터 못 받으면 이유를 알려준다', async () => {
  let t = 0;
  let locked = false;
  const game = createFakeGame({ get_market_prices: (b) => (locked ? { error: 'market_unavailable' } : answer(b)) });
  const book = createPriceBook({ read: game.read, now: () => t });
  await book.load();
  locked = true;
  t = 100_000;
  const r = await book.load();
  assert.deepEqual([r.ok, r.at], [true, 0]);
  assert.equal((await createPriceBook({ read: game.read }).load()).reason, 'market_unavailable');
});
