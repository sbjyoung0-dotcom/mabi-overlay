'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createJobs } = require('../main/jobs');

function setup() {
  const log = [];
  let release;
  const runner = (name, method) => {
    let busy = false;
    return {
      isRunning: () => busy,
      [method]: (args) => { log.push([name, args]); busy = true; return new Promise((r) => { release = () => { busy = false; r(); }; }); },
      stop: async () => { log.push([`${name}.stop`]); return true; },
    };
  };
  const alterQueue = { ...runner('alter', 'enqueue'), collect: async (args) => { log.push(['collect', args]); } };
  const jobs = createJobs({ gather: runner('gather', 'start'), alterQueue, craftRunner: runner('craft', 'run'), onSettled: () => log.push(['settled']) });
  return { jobs, log, release: () => release() };
}

test('일의 종류에 맞는 곳으로 보내고, 횟수는 정해진 범위로 맞춘다', async () => {
  for (const [kind, sent, expected] of [
    ['gather', { displayName: '통나무', amount: 999 }, ['gather', { displayName: '통나무', repeat: 20 }]],
    ['alter', { displayName: '목재', amount: 0 }, ['alter', { displayName: '목재', count: 1 }]],
    ['craft', { displayName: '못', variant: 2, amount: 3 }, ['craft', { displayName: '못', variant: 2, craftCount: 3 }]],
    ['collect', { displayName: '가죽' }, ['collect', { displayName: '가죽' }]],
  ]) {
    const { jobs, log } = setup();
    assert.deepEqual(jobs.start({ kind, ...sent }), { ok: true });
    assert.deepEqual(log[0], expected);
  }
});

test('하는 일이 있으면 새로 시작하지 않는다', async () => {
  const { jobs, log, release } = setup();
  jobs.start({ kind: 'gather', displayName: '통나무', amount: 1 });
  assert.equal(jobs.start({ kind: 'alter', displayName: '목재', amount: 1 }).reason, 'busy');
  release();
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(log.map((l) => l[0]), ['gather', 'settled']);
  assert.equal(jobs.isRunning(), false);
});

test('멈추기는 지금 하는 일에만 보낸다', async () => {
  const { jobs, log } = setup();
  assert.equal(await jobs.stop(), false);
  jobs.start({ kind: 'craft', displayName: '못', amount: 1 });
  assert.equal(await jobs.stop(), true);
  assert.deepEqual(log.map((l) => l[0]), ['craft', 'craft.stop']);
});

// 진짜처럼 진행 상황을 알리는 채집·가공
function setupRoutine() {
  const events = [];
  const log = [];
  let jobs;
  const did = (kind, result) => async (args) => {
    log.push([kind, args]);
    jobs.report(kind, { running: true, displayName: args.displayName });
    await new Promise((r) => setImmediate(r));
    jobs.report(kind, { running: false, displayName: args.displayName });
    return result;
  };
  const idle = { isRunning: () => false, stop: async () => true };
  jobs = createJobs({
    gather: { ...idle, start: did('gather', { reason: 'completed', message: '' }) },
    alterQueue: { ...idle, enqueue: did('alter', { stoppedReason: 'queue_full', stoppedMessage: '가득 찼어요' }), collect: did('collect', { ok: true }) },
    craftRunner: { ...idle, run: did('craft', { ok: true, reason: 'completed', message: '' }) },
    getWorks: async () => ({ ok: true, works: [] }),
    onEvent: (e) => events.push(e),
  });
  return { jobs, events, log };
}

test('순서대로 하기: 하나씩 하고, 진행 상황은 routine 하나로 모아 보낸다', async () => {
  const { jobs, events, log } = setupRoutine();
  const steps = [{ kind: 'gather', displayName: '통나무', amount: 2 }, { kind: 'alter', displayName: '목재', amount: 7 }, { kind: 'craft', displayName: '못', variant: 1, amount: 3 }];
  assert.deepEqual(jobs.start({ kind: 'routine', name: '아침', laps: 1, steps }), { ok: true });
  assert.deepEqual([jobs.isRunning(), jobs.isRoutineRunning()], [true, true]);
  assert.equal(jobs.start({ kind: 'gather', displayName: '쌀', amount: 1 }).reason, 'busy');
  while (jobs.isRunning()) await new Promise((r) => setImmediate(r));
  assert.deepEqual(log, [['gather', { displayName: '통나무', repeat: 2 }], ['alter', { displayName: '목재', count: 7 }], ['craft', { displayName: '못', variant: 1, craftCount: 3 }]]);
  assert.deepEqual([...new Set(events.map((e) => e.kind))], ['routine']);
  assert.deepEqual(events.filter((e) => e.step).map((e) => e.step.kind), ['gather', 'alter', 'craft']);
  const last = events.at(-1);
  assert.deepEqual([last.running, last.done, last.problems], [false, 2, [{ kind: 'alter', displayName: '목재', message: '가득 찼어요' }]]);
});

test('순서대로 하기: 할 일이 없으면 시작하지 않는다', () => {
  const { jobs } = setupRoutine();
  assert.equal(jobs.start({ kind: 'routine', name: '빈 것', laps: 1, steps: [{ kind: 'dance' }] }).reason, 'empty_routine');
  assert.equal(jobs.isRunning(), false);
});
