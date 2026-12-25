'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { findWings, fetchGameStatus } = require('../main/game-status');
const { createCli } = require('../main/cli');
const { createLock, PRIORITY } = require('../main/cli-lock');
const { createFakeSpawn } = require('./helpers/fake-spawn');

const STATUS = { wings: 50, weight: { current: 1449, max: 1700 } };
const fakeCli = () => createCli({
  cliPath: 'X:\\cli.exe',
  spawn: createFakeSpawn((command) => (command === 'get_currencies'
    ? { stdout: '[{"DisplayName":"정령의 날개","Amount":50}]' }
    : { stdout: '{"CurrentInventoryWeightAsDecimal":1449,"MaxInventoryWeightAsDecimal":1700}' })).spawn,
});

// 잠금을 잡고 있다가 놓아 준다
function hold(lock, priority, options) {
  let release;
  const done = lock.run(priority, () => new Promise((r) => { release = r; }), options);
  return () => { release(); return done; };
}

test('findWings', () => {
  assert.equal(findWings([{ DisplayName: '골드', Amount: 1 }, { DisplayName: '정령의 날개', Amount: 28255 }]), 28255);
  assert.equal(findWings([]), null);
  assert.equal(findWings(null), null);
});

test('날개와 무게를 읽는다', async () => {
  assert.deepEqual(await fetchGameStatus({ cli: fakeCli(), lock: createLock() }), STATUS);
});

test('다른 조회와 겹치면 건너뛰지 않고 차례를 기다린다', async () => {
  const lock = createLock();
  const release = hold(lock, PRIORITY.POLL);
  const p = fetchGameStatus({ cli: fakeCli(), lock });
  await release();
  assert.deepEqual(await p, STATUS);
});

test('캐릭터가 긴 일을 하는 중이면 기다리지 않고 null', async () => {
  const lock = createLock();
  const release = hold(lock, PRIORITY.GATHER, { long: true });
  assert.equal(await fetchGameStatus({ cli: fakeCli(), lock }), null);
  await release();
});

test('wait를 주면 긴 일이 끝날 때까지도 기다린다', async () => {
  const lock = createLock();
  const release = hold(lock, PRIORITY.GATHER, { long: true });
  const p = fetchGameStatus({ cli: fakeCli(), lock, wait: true });
  await release();
  assert.deepEqual(await p, STATUS);
});
