'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { listOf } = require('../main/reader');
const { PRIORITY } = require('../main/cli-lock');
const { createFakeGame } = require('./helpers/fake-game');
const { TEXT } = require('../shared/messages');

test('조회 결과를 그대로 돌려준다', async () => {
  const { read } = createFakeGame({ get_currencies: [{ DisplayName: '데카', Amount: 3 }] });
  assert.deepEqual(await read('get_currencies'), { ok: true, body: [{ DisplayName: '데카', Amount: 3 }] });
});

test('종료 코드는 정상인데 body.error가 오면 실패로 본다', async () => {
  const { read } = createFakeGame({ get_market_prices: { error: 'market_locked', message: 'English' } });
  const r = await read('get_market_prices');
  assert.deepEqual([r.ok, r.reason, r.message], [false, 'market_locked', TEXT.market_locked]);
});

test('연결이 끊기면 이유를 알려준다', async () => {
  const { read } = createFakeGame({ get_items: { exitCode: 5, body: { pipe: 'disconnected', reason: 'option_off' } } });
  assert.equal((await read('get_items')).reason, 'option_off');
});

test('게임이 모르는 명령이면 업데이트하라고 알려준다', async () => {
  const { read } = createFakeGame({});
  assert.equal((await read('get_growth_guide')).message, TEXT.unknown_command);
});

test('캐릭터가 오래 걸리는 일을 하는 중이면 기다리지 않는다', async () => {
  const { read, lock, calls } = createFakeGame({ get_items: [] });
  let release;
  const hold = lock.run(PRIORITY.GATHER, () => new Promise((r) => { release = r; }), { long: true });
  assert.equal((await read('get_items')).reason, 'busy');
  assert.equal(calls.length, 0);
  release(); await hold;
  assert.equal((await read('get_items')).ok, true);
});

test('listOf: 배열이든 items 안이든 목록으로', () => {
  assert.deepEqual(listOf([1]), [1]);
  assert.deepEqual(listOf({ items: [2] }), [2]);
  assert.deepEqual(listOf(null), []);
});
