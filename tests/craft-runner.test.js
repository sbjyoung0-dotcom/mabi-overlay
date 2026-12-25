'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { interpretCraftResult, createCraftRunner } = require('../main/craft-runner');
const { createCli } = require('../main/cli');
const { createLock, PRIORITY } = require('../main/cli-lock');
const { createFakeSpawn } = require('./helpers/fake-spawn');
const { TEXT } = require('../shared/messages');

const accepted = (body) => ({ stdout: JSON.stringify({ status: 'accepted', body }) });
const rejected = (body) => ({ stdout: JSON.stringify({ status: 'rejected', body }) });

test('interpret: completed는 성공, 보상·비용을 전달한다', () => {
  const it = interpretCraftResult({ ok: true, body: { result: 'completed', craftCount: 3, cost: '5 사용', rewards: ['가죽'] } });
  assert.equal(it.ok, true);
  assert.equal(it.reason, 'completed');
  assert.equal(it.craftCount, 3);
  assert.equal(it.cost, '5 사용');
});

test('interpret: 게임에서 직접 중단하면 실패가 아니라 중단으로 본다', () => {
  const it = interpretCraftResult({ ok: true, body: { result: 'stopped_by_user' } });
  assert.equal(it.ok, false);
  assert.equal(it.reason, 'stopped_by_user');
  assert.equal(it.message, TEXT.stopped_by_user);
});

test('interpret: 거부 사유를 한글로 바꾼다', () => {
  assert.equal(interpretCraftResult({ ok: false, kind: 'rejected', error: 'not_enough_ingredient' }).message, TEXT.not_enough_ingredient);
  assert.equal(interpretCraftResult({ ok: false, kind: 'rejected', error: 'crafting_locked' }).message, TEXT.crafting_locked);
  assert.equal(interpretCraftResult({ ok: false, kind: 'disconnected', reason: 'game_off' }).reason, 'disconnected');
});

test('interpret: invalid_count는 최대 횟수를 함께 알려준다', () => {
  const it = interpretCraftResult({ ok: true, body: { error: 'invalid_count', maxCount: 5 } });
  assert.equal(it.ok, false);
  assert.equal(it.maxCount, 5);
  assert.match(it.message, /5번까지/);
});

test('interpret: 실행 전에 거부된 invalid_count도 최대 횟수를 알려준다', () => {
  const it = interpretCraftResult({ ok: false, kind: 'rejected', error: 'invalid_count', body: { error: 'invalid_count', maxCount: 7 } });
  assert.equal(it.maxCount, 7);
  assert.match(it.message, /7번까지/);
});

test('interpret: blocked는 어떤 화면인지 함께 전달한다', () => {
  const it = interpretCraftResult({ ok: true, body: { error: 'blocked', kind: 'Popup' } });
  assert.equal(it.ok, false);
  assert.equal(it.blockedBy, 'Popup');
});

function setup(responses) {
  const { spawn, calls } = createFakeSpawn(responses);
  const cli = createCli({ cliPath: 'X:\\cli.exe', spawn });
  const events = [];
  const runner = createCraftRunner({ cli, lock: createLock(), onProgress: (p) => events.push(p) });
  return { runner, calls, events };
}

test('run: 한 번의 호출로 craftCount만큼 제작한다 (날개는 5개)', async () => {
  const { runner, calls, events } = setup([accepted({ result: 'completed', craftCount: 3, cost: '5 사용' })]);
  const r = await runner.run({ displayName: '실', craftCount: 3 });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].command, 'execute_crafting');
  assert.equal(Buffer.from(calls[0].bodyArg.slice(7), 'base64').toString('utf8'), '{"displayName":"실","craftCount":3}');
  assert.equal(r.ok, true);
  assert.equal(events[0].running, true);
  assert.equal(events.at(-1).running, false);
  assert.equal(runner.isRunning(), false);
});

test('run: 실패해도 진행 이벤트가 종료 상태로 끝난다', async () => {
  const { runner, events } = setup([rejected({ error: 'not_enough_ingredient' })]);
  const r = await runner.run({ displayName: '실', craftCount: 1 });
  assert.equal(r.ok, false);
  assert.equal(r.message, TEXT.not_enough_ingredient);
  assert.equal(events.at(-1).running, false);
  assert.equal(events.at(-1).message, TEXT.not_enough_ingredient);
});

test('run: 실행 중 다시 호출하면 거부한다', async () => {
  let release;
  const gate = new Promise((r) => { release = r; });
  const { runner } = setup([{ ...accepted({ result: 'completed', craftCount: 1 }), wait: gate }]);
  const p = runner.run({ displayName: '실', craftCount: 1 });
  await new Promise((r) => setImmediate(r));
  assert.equal(runner.isRunning(), true);
  await assert.rejects(runner.run({ displayName: '실', craftCount: 1 }), /already running/);
  release();
  await p;
});

test('run: 채집 루프가 잠금을 잡고 있으면 끝날 때까지 기다린다', async () => {
  const { spawn, calls } = createFakeSpawn([accepted({ result: 'completed', craftCount: 1 })]);
  const cli = createCli({ cliPath: 'X:\\cli.exe', spawn });
  const lock = createLock();
  let release;
  const hold = lock.run(PRIORITY.GATHER, () => new Promise((r) => { release = r; }));
  const runner = createCraftRunner({ cli, lock, onProgress: () => {} });
  const p = runner.run({ displayName: '실', craftCount: 1 });
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(calls.length, 0);
  release(); await hold; await p;
  assert.equal(calls.length, 1);
});

const decode = (c) => JSON.parse(Buffer.from(c.bodyArg.slice(7), 'base64').toString('utf8'));

test('run: 만드는 방법이 여러 개면 variant를 함께 보낸다', async () => {
  const { runner, calls } = setup([accepted({ result: 'completed', craftCount: 1 })]);
  await runner.run({ displayName: '저주 해제 물약', variant: 2, craftCount: 1 });
  assert.deepEqual(decode(calls[0]), { displayName: '저주 해제 물약', variant: 2, craftCount: 1 });
});

test('stop: 게임에 멈추기를 보내고, 끝나면 사용자가 멈춘 것으로 알린다', async () => {
  let release;
  const gate = new Promise((r) => { release = r; });
  const { runner, calls, events } = setup((command) => (command === 'execute_crafting'
    ? { ...accepted({ result: 'stopped_by_user' }), wait: gate }
    : accepted({ message: 'ok' })));
  const p = runner.run({ displayName: '실', craftCount: 1 });
  await new Promise((r) => setImmediate(r));
  assert.equal(await runner.stop(), true);
  release();
  assert.equal((await p).reason, 'user_stop');
  assert.deepEqual(calls.map((c) => c.command), ['execute_crafting', 'stop_action']);
  assert.equal(events.at(-1).running, false);
  assert.equal(await runner.stop(), false); // 하는 일이 없으면 아무것도 보내지 않는다
  assert.equal(calls.length, 2);
});
