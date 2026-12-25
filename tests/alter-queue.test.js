'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { interpretAlterResult, addAutoSpent, createAlterQueue, shouldCollect } = require('../main/alter-queue');
const { WINGS_PER_CALL } = require('../shared/job-kinds');
const { createCli } = require('../main/cli');
const { createLock, PRIORITY } = require('../main/cli-lock');
const { groupWorks } = require('../main/altering');
const { createFakeSpawn } = require('./helpers/fake-spawn');
const { createMemoryConfig } = require('./helpers/memory-config');
const { TEXT } = require('../shared/messages');

const accepted = (body) => ({ stdout: JSON.stringify({ status: 'accepted', body }) });
const rejected = (body) => ({ stdout: JSON.stringify({ status: 'rejected', body }) });
const started = accepted({ result: 'started', cost: '5 spent' });
const work = (name, fac, done) => ({ DisplayName: name, FacilityName: fac, State: done ? 'Completed' : 'InProgress', IsCompleted: done, RemainingSeconds: done ? 0 : 100 });
const update = (works) => ({ completedCount: works.filter((w) => w.IsCompleted).length, works, groups: groupWorks(works), fetchedAt: 0 });

function setup(responses, cfg, opts = {}) {
  const { spawn, calls } = createFakeSpawn(responses);
  const cli = createCli({ cliPath: 'X:\\cli.exe', spawn });
  const lock = opts.lock || createLock();
  const config = createMemoryConfig(cfg);
  const events = [];
  const q = createAlterQueue({ cli, lock, config, onAutoEvent: (e) => events.push(e), ...opts });
  return { q, calls, config, events, lock };
}

test('interpretAlterResult: started/rejected/body.error', () => {
  assert.deepEqual(interpretAlterResult({ ok: true, body: { result: 'started', cost: 'c' } }), { ok: true, result: 'started', cost: 'c', collected: undefined });
  assert.equal(interpretAlterResult({ ok: false, kind: 'rejected', error: 'not_enough_ingredient' }).message, TEXT.not_enough_ingredient);
  assert.equal(interpretAlterResult({ ok: true, body: { error: 'blocked', kind: 'Dialog' } }).reason, 'blocked');
});

test('addAutoSpent: 같은 날은 누적, 날짜 바뀌면 리셋', () => {
  const config = createMemoryConfig();
  const day1 = new Date(2026, 8, 21, 10).getTime();
  const day2 = new Date(2026, 8, 22, 1).getTime();
  assert.deepEqual(addAutoSpent(config, 5, day1), { date: '2026-09-21', amount: 5 });
  assert.deepEqual(addAutoSpent(config, 5, day1), { date: '2026-09-21', amount: 10 });
  assert.deepEqual(addAutoSpent(config, 5, day2), { date: '2026-09-22', amount: 5 });
});

test('enqueue: N건 모두 started', async () => {
  const { q, calls } = setup([started]);
  const s = await q.enqueue({ displayName: '상급 가죽', count: 3 });
  assert.equal(calls.length, 3);
  assert.equal(s.registered, 3); assert.equal(s.stoppedReason, null); assert.equal(s.lastCost, '5 spent');
});

test('enqueue: 2건째 거부되면 멈춘다', async () => {
  const { q, calls } = setup([started, rejected({ error: 'not_enough_ingredient' })]);
  const s = await q.enqueue({ displayName: '상급 가죽', count: 5 });
  assert.equal(calls.length, 2);
  assert.equal(s.registered, 1); assert.equal(s.stoppedReason, 'not_enough_ingredient'); assert.equal(s.stoppedMessage, TEXT.not_enough_ingredient);
});

test('auto: 켜진 즐겨찾기의 완료 건을 수령하고 같은 수만큼 재등록', async () => {
  const { q, calls, config, events } = setup(
    (command) => (command === 'complete_altering_work' ? accepted({ collected: 2 }) : started),
    { alterFavorites: [{ displayName: '상급 가죽', count: 6, autoRequeue: true }] },
    { now: () => new Date(2026, 8, 21).getTime() },
  );
  await q.handleWorksUpdate(update([work('상급 가죽', '가죽 가공 시설', true), work('상급 가죽', '가죽 가공 시설', true), work('상급 가죽', '가죽 가공 시설', false)]));
  assert.deepEqual(calls.map((c) => c.command), ['complete_altering_work', 'execute_altering', 'execute_altering']);
  assert.equal(config.get().autoSpentWings.amount, 2 * WINGS_PER_CALL);
  assert.deepEqual(events.map((e) => e.type), ['collecting', 'requeued', 'requeued', 'finished']);
  assert.deepEqual(events.at(-1), { type: 'finished', collected: 2, requeued: 2, problems: [], autoPaused: false });
});

test('auto: 한 시설에 즐겨찾기 2종이 완료되면 수령은 시설당 1회, 아이템별로 순서대로 재등록', async () => {
  const { q, calls, config, events } = setup(
    (command) => (command === 'complete_altering_work' ? accepted({ collected: 3 }) : started),
    { alterFavorites: [
      { displayName: '상급 가죽', count: 6, autoRequeue: true },
      { displayName: '고급 가죽끈', count: 6, autoRequeue: true },
    ] },
    { now: () => new Date(2026, 8, 21).getTime() },
  );
  await q.handleWorksUpdate(update([
    work('상급 가죽', '가죽 가공 시설', true),
    work('상급 가죽', '가죽 가공 시설', true),
    work('고급 가죽끈', '가죽 가공 시설', true),
  ]));
  assert.deepEqual(calls.map((c) => c.command), ['complete_altering_work', 'execute_altering', 'execute_altering', 'execute_altering']);
  const decode = (c) => JSON.parse(Buffer.from(c.bodyArg.slice(7), 'base64').toString('utf8')).displayName;
  assert.equal(decode(calls[0]), '상급 가죽'); // complete_altering_work는 그룹의 첫 아이템 이름으로 1회만
  assert.deepEqual(calls.slice(1).map(decode), ['상급 가죽', '상급 가죽', '고급 가죽끈']);
  assert.equal(events.filter((e) => e.type === 'paused' || e.type === 'disabled').length, 0);
  assert.equal(config.get().autoSpentWings.amount, 3 * WINGS_PER_CALL);
});

test('auto: 수령이 no_completed_work_at_facility로 거부되면 실패로 세지 않고 건너뛴다', async () => {
  const { q, calls, config, events } = setup(
    (command) => (command === 'complete_altering_work' ? rejected({ error: 'no_completed_work_at_facility' }) : started),
    { alterFavorites: [{ displayName: '상급 가죽', count: 6, autoRequeue: true }] },
  );
  await q.handleWorksUpdate(update([work('상급 가죽', '가죽 가공 시설', true)]));
  assert.deepEqual(calls.map((c) => c.command), ['complete_altering_work']);
  assert.equal(events.filter((e) => e.type === 'paused').length, 0);
  assert.equal(events.filter((e) => e.type === 'disabled').length, 0);
  assert.deepEqual(events.filter((e) => e.type === 'skipped').map((e) => e.displayName), ['상급 가죽']);
  assert.equal(config.get().alterFavorites[0].autoRequeue, true);
});

test('auto: 꺼진 즐겨찾기나 일시정지 상태면 아무것도 안 한다', async () => {
  const { q, calls } = setup([started], { alterFavorites: [{ displayName: '상급 가죽', count: 6, autoRequeue: false }] });
  await q.handleWorksUpdate(update([work('상급 가죽', '가죽 가공 시설', true)]));
  assert.equal(calls.length, 0);
  const on = setup([started], { alterFavorites: [{ displayName: '상급 가죽', count: 6, autoRequeue: true }] });
  on.q.pauseAuto(true);
  await on.q.handleWorksUpdate(update([work('상급 가죽', '가죽 가공 시설', true)]));
  assert.equal(on.calls.length, 0);
});

test('auto: 실패하면 60초 대기, 3회 연속이면 토글 해제', async () => {
  let t = 1_000_000;
  const { q, calls, config, events } = setup(
    (command) => (command === 'complete_altering_work' ? accepted({ collected: 1 }) : rejected({ error: 'not_enough_ingredient' })),
    { alterFavorites: [{ displayName: '상급 가죽', count: 6, autoRequeue: true }] },
    { now: () => t, retryMs: 60_000, maxFailures: 3 },
  );
  const u = update([work('상급 가죽', '가죽 가공 시설', true)]);
  await q.handleWorksUpdate(u);
  assert.equal(events.at(-2).type, 'paused');
  assert.deepEqual(events.at(-1).problems, [{ displayName: '상급 가죽', message: TEXT.not_enough_ingredient, disabled: false }]);
  await q.handleWorksUpdate(u);            // 60초 안 지남 → 건너뜀
  assert.equal(calls.length, 2);
  t += 61_000; await q.handleWorksUpdate(u);
  t += 61_000; await q.handleWorksUpdate(u);
  assert.equal(events.at(-2).type, 'disabled');
  assert.equal(events.at(-1).problems[0].disabled, true);
  assert.equal(config.get().alterFavorites[0].autoRequeue, false);
});

test('auto: 던전 안이거나 창이 열려 있어 못 받은 것은 몇 번이든 세지 않는다', async () => {
  for (const reason of ['not_in_field', 'blocked', 'loading']) {
    let t = 1_000_000;
    const { q, calls, config, events } = setup([rejected({ error: reason })], { alterFavorites: [{ displayName: '상급 가죽', count: 6, autoRequeue: true }] }, { now: () => t });
    for (let i = 0; i < 5; i++) { await q.handleWorksUpdate(update([work('상급 가죽', '가죽 가공 시설', true)])); t += 61_000; }
    assert.equal(calls.length, 5, reason);
    assert.equal(events.at(-1).problems[0].disabled, false);
    assert.equal(config.get().alterFavorites[0].autoRequeue, true);
  }
});

test('shouldCollect: threshold 미달이면서 아직 완료될 게 남아있으면 false, 그 외엔 true', () => {
  assert.equal(shouldCollect({ completed: 3, pending: 3, threshold: 6 }), false);
  assert.equal(shouldCollect({ completed: 3, pending: 0, threshold: 6 }), true);
  assert.equal(shouldCollect({ completed: 6, pending: 1, threshold: 6 }), true);
  assert.equal(shouldCollect({ completed: 0, pending: 0, threshold: 1 }), false);
  assert.equal(shouldCollect({ completed: 1, pending: 5, threshold: 1 }), true);
});

test('auto: collectThreshold 미달 + 남은 pending 있으면 CLI 호출 없이 건너뛴다', async () => {
  const { q, calls, events } = setup(
    (command) => (command === 'complete_altering_work' ? accepted({ collected: 3 }) : started),
    { alterFavorites: [{ displayName: '목재', count: 3, autoRequeue: true, collectThreshold: 6 }] },
  );
  await q.handleWorksUpdate(update([
    work('목재', '목재 가공 시설', true), work('목재', '목재 가공 시설', true), work('목재', '목재 가공 시설', true),
    work('목재', '목재 가공 시설', false), work('목재', '목재 가공 시설', false), work('목재', '목재 가공 시설', false),
  ]));
  assert.equal(calls.length, 0);
  assert.equal(events.length, 0);
});

test('auto: collectThreshold 미달이어도 pending이 0이면(더 완료될 게 없으면) 수령한다', async () => {
  const { q, calls } = setup(
    (command) => (command === 'complete_altering_work' ? accepted({ collected: 3 }) : started),
    { alterFavorites: [{ displayName: '목재', count: 3, autoRequeue: true, collectThreshold: 6 }] },
  );
  await q.handleWorksUpdate(update([
    work('목재', '목재 가공 시설', true), work('목재', '목재 가공 시설', true), work('목재', '목재 가공 시설', true),
  ]));
  assert.deepEqual(calls.map((c) => c.command), ['complete_altering_work', 'execute_altering', 'execute_altering', 'execute_altering']);
});

test('auto: collectThreshold에 도달하면 pending이 남아있어도 수령한다', async () => {
  const { q, calls } = setup(
    (command) => (command === 'complete_altering_work' ? accepted({ collected: 6 }) : started),
    { alterFavorites: [{ displayName: '목재', count: 3, autoRequeue: true, collectThreshold: 6 }] },
  );
  await q.handleWorksUpdate(update([
    work('목재', '목재 가공 시설', true), work('목재', '목재 가공 시설', true), work('목재', '목재 가공 시설', true),
    work('목재', '목재 가공 시설', true), work('목재', '목재 가공 시설', true), work('목재', '목재 가공 시설', true),
  ]));
  assert.deepEqual(calls.map((c) => c.command), [
    'complete_altering_work', 'execute_altering', 'execute_altering', 'execute_altering',
    'execute_altering', 'execute_altering', 'execute_altering',
  ]);
});

test('auto: 한 시설의 두 아이템 중 하나만 threshold를 넘어도 시설 전체를 수령하고 각자의 완료 수만큼 재등록', async () => {
  const { q, calls } = setup(
    (command) => (command === 'complete_altering_work' ? accepted({ collected: 3 }) : started),
    { alterFavorites: [
      { displayName: '철광석', count: 6, autoRequeue: true, collectThreshold: 6 },
      { displayName: '구리광석', count: 6, autoRequeue: true },
    ] },
  );
  await q.handleWorksUpdate(update([
    work('철광석', '금속 가공 시설', true), work('철광석', '금속 가공 시설', true),
    work('철광석', '금속 가공 시설', false), work('철광석', '금속 가공 시설', false),
    work('철광석', '금속 가공 시설', false), work('철광석', '금속 가공 시설', false),
    work('구리광석', '금속 가공 시설', true),
  ]));
  const decode = (c) => JSON.parse(Buffer.from(c.bodyArg.slice(7), 'base64').toString('utf8')).displayName;
  assert.equal(calls[0].command, 'complete_altering_work');
  assert.equal(decode(calls[0]), '철광석');
  assert.deepEqual(calls.slice(1).map(decode), ['철광석', '철광석', '구리광석']);
});

test('auto: 채집 루프(GATHER)가 잠금을 잡고 있으면 끝날 때까지 기다린다', async () => {
  const lock = createLock();
  let release;
  const hold = lock.run(PRIORITY.GATHER, () => new Promise((r) => { release = r; }));
  const { q, calls } = setup(
    (command) => (command === 'complete_altering_work' ? accepted({ collected: 1 }) : started),
    { alterFavorites: [{ displayName: '상급 가죽', count: 6, autoRequeue: true }] },
    { lock },
  );
  const p = q.handleWorksUpdate(update([work('상급 가죽', '가죽 가공 시설', true)]));
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(calls.length, 0);
  release(); await hold; await p;
  assert.equal(calls.length, 2);
});

test('queue_full은 한글로 알리고, 자동 재가공을 실패로 세지 않는다 (일시적 상황)', async () => {
  const { q, calls, config, events } = setup(
    (command) => (command === 'complete_altering_work'
      ? accepted({ collected: 1 })
      : rejected({ error: 'queue_full', message: 'Altering requirements are not met; the error field says which.' })),
    { alterFavorites: [{ displayName: '목재', count: 3, autoRequeue: true, collectThreshold: 1 }] },
  );
  const u = update([work('목재', '목재 가공 시설', true)]);
  await q.handleWorksUpdate(u);
  const last = events.at(-2);
  assert.equal(last.type, 'skipped');
  assert.equal(last.message, TEXT.queue_full);
  assert.doesNotMatch(last.message, /[A-Za-z]{6,}/);      // 영어 원문이 새어나오지 않는다
  assert.equal(config.get().alterFavorites[0].autoRequeue, true);  // 꺼지지 않는다

  // 같은 상황이 세 번 반복돼도 자동 재가공은 유지된다
  await q.handleWorksUpdate(u);
  await q.handleWorksUpdate(u);
  assert.equal(config.get().alterFavorites[0].autoRequeue, true);
  assert.ok(calls.length >= 2);
});

test('모르는 오류 코드도 영어 원문 대신 한글로 보여준다', () => {
  const it = interpretAlterResult({ ok: false, kind: 'rejected', error: 'brand_new_code', message: 'Some English sentence that users should not see.' });
  assert.equal(it.ok, false);
  assert.match(it.message, /brand_new_code/);
  assert.doesNotMatch(it.message, /English sentence/);
});

const tick = () => new Promise((r) => setImmediate(r));

test('가는 길에 게임에서 멈추면(stopped_by_user) 맡긴 것으로 세지 않는다', async () => {
  const { q, calls } = setup([accepted({ result: 'stopped_by_user' })]);
  const s = await q.enqueue({ displayName: '목재', count: 3 });
  assert.equal(s.registered, 0);
  assert.equal(s.stoppedReason, 'stopped_by_user');
  assert.equal(calls.length, 1);
});

test('collect: 받는 동안과 끝난 뒤를 알린다', async () => {
  const seen = [];
  const { q, calls } = setup([accepted({ collected: 2 })], {}, { onCollect: (p) => seen.push(p) });
  const r = await q.collect({ displayName: '상급 가죽' });
  assert.equal(calls[0].command, 'complete_altering_work');
  assert.equal(r.collected, 2);
  assert.deepEqual(seen.map((p) => p.running), [true, false]);
});

test('stop: 맡기던 중이면 지금 것까지만 하고 더 맡기지 않는다', async () => {
  let release;
  const gate = new Promise((r) => { release = r; });
  const { q, calls } = setup((command) => (command === 'execute_altering'
    ? { ...started, wait: gate }
    : rejected({ error: 'invalid_state' })));
  const p = q.enqueue({ displayName: '목재', count: 5 });
  await tick();
  assert.equal(q.isRunning(), true);
  assert.equal(await q.stop(), false); // 게임이 거절해도
  release();
  const s = await p;
  assert.deepEqual([s.registered, s.stoppedReason], [1, 'user_stop']); // 다음 것은 시작하지 않는다
  assert.deepEqual(calls.map((c) => c.command), ['execute_altering', 'stop_action']);
  assert.equal(q.isRunning(), false);
});

test('auto: 게임에서 직접 멈추면 자동을 쉬어서 캐릭터가 다시 움직이지 않게 한다', async () => {
  const { q, calls, config, events } = setup(
    [accepted({ result: 'stopped_by_user' })],
    { alterFavorites: [{ displayName: '목재', count: 3, autoRequeue: true, collectThreshold: 1 }] },
  );
  const u = update([work('목재', '목재 가공 시설', true)]);
  await q.handleWorksUpdate(u);
  assert.equal(calls.length, 1);
  assert.equal(events.at(-1).autoPaused, true);
  assert.equal(config.get().alterFavorites[0].autoRequeue, true); // 설정은 그대로, 잠깐 쉬는 것뿐
  await q.handleWorksUpdate(u);
  assert.equal(calls.length, 1);
  q.pauseAuto(false);
  await q.handleWorksUpdate(u);
  assert.equal(calls.length, 2);
});

test('auto: 멈추기를 누르면 남은 것을 맡기지 않고 자동을 쉰다', async () => {
  let release;
  const gate = new Promise((r) => { release = r; });
  const { q, calls, events } = setup(
    (command) => (command === 'complete_altering_work' ? { ...accepted({ collected: 3 }), wait: gate } : accepted({})),
    { alterFavorites: [{ displayName: '목재', count: 3, autoRequeue: true, collectThreshold: 1 }] },
  );
  const p = q.handleWorksUpdate(update([work('목재', '목재 가공 시설', true), work('목재', '목재 가공 시설', true)]));
  await tick();
  await q.stop();
  release();
  await p;
  assert.deepEqual(calls.map((c) => c.command), ['complete_altering_work', 'stop_action']);
  assert.deepEqual(events.at(-1), { type: 'finished', collected: 3, requeued: 0, problems: [], autoPaused: true });
});
