'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createLock, PRIORITY } = require('../main/cli-lock');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('run: 순차 실행, 동시에 두 개가 돌지 않는다', async () => {
  const lock = createLock();
  const log = [];
  const job = (name, ms) => async () => { log.push(name + ':start'); await sleep(ms); log.push(name + ':end'); };
  await Promise.all([lock.run(PRIORITY.POLL, job('a', 20)), lock.run(PRIORITY.POLL, job('b', 5))]);
  assert.deepEqual(log, ['a:start', 'a:end', 'b:start', 'b:end']);
});

test('run: 대기열은 우선순위 숫자가 낮은 것 먼저', async () => {
  const lock = createLock();
  const log = [];
  const p0 = lock.run(PRIORITY.POLL, () => sleep(20));
  const pAuto = lock.run(PRIORITY.AUTO, async () => log.push('auto'));
  const pGather = lock.run(PRIORITY.GATHER, async () => log.push('gather'));
  await Promise.all([p0, pAuto, pGather]);
  assert.deepEqual(log, ['gather', 'auto']);
});

test('tryRun: 바쁘면 null, 비어 있으면 실행', async () => {
  const lock = createLock();
  const p = lock.run(PRIORITY.GATHER, () => sleep(10));
  assert.equal(lock.isBusy(), true);
  assert.equal(lock.busyPriority(), PRIORITY.GATHER);
  assert.equal(lock.tryRun(PRIORITY.POLL, async () => 1), null);
  await p;
  assert.equal(lock.isBusy(), false);
  assert.equal(await lock.tryRun(PRIORITY.POLL, async () => 1), 1);
});

test('run: 작업이 던져도 다음 작업은 계속', async () => {
  const lock = createLock();
  await assert.rejects(lock.run(PRIORITY.MANUAL, async () => { throw new Error('boom'); }), /boom/);
  assert.equal(await lock.run(PRIORITY.MANUAL, async () => 'ok'), 'ok');
});

test('isLongBusy: 캐릭터가 움직이는 일이 돌거나 먼저 실행될 예정이면 true', async () => {
  const lock = createLock();
  assert.equal(lock.isLongBusy(), false);
  const poll = lock.run(PRIORITY.POLL, () => sleep(10));
  assert.equal(lock.isLongBusy(), false); // 짧은 조회는 기다릴 만하다
  const long = lock.run(PRIORITY.MANUAL, () => sleep(10), { long: true });
  assert.equal(lock.isLongBusy(), true);
  await Promise.all([poll, long]);
  assert.equal(lock.isLongBusy(), false);
});

test('isLongBusy: 자동 작업은 직접 부탁한 조회보다 뒤에 서므로 기다릴 필요가 없다', async () => {
  const lock = createLock();
  const poll = lock.run(PRIORITY.POLL, () => sleep(10));
  const auto = lock.run(PRIORITY.AUTO, () => sleep(1), { long: true });
  assert.equal(lock.isLongBusy(), false);
  await Promise.all([poll, auto]);
});
