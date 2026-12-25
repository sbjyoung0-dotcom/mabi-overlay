'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { MAX_MISSES, createRoutine } = require('../main/routine');
const { cleanRoutine, routineWings } = require('../shared/job-kinds');

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const work = (DisplayName, State, FacilityName = '목재 가공 시설') => ({ DisplayName, State, FacilityName, IsCompleted: State === 'Completed' });
const G = (displayName, amount = 1) => ({ kind: 'gather', displayName, amount });
const A = (displayName, amount = 1) => ({ kind: 'alter', displayName, amount });
const C = { kind: 'collect' };

const LOST = { ok: false, reason: 'disconnected', message: '끊김' };

// answers: '종류:이름' → 결과. 없으면 잘된 것으로 친다. works: getWorks가 차례로 돌려줄 목록(LOST는 못 읽은 것).
function setup({ answers = {}, works = [[]] } = {}) {
  const log = [];
  const events = [];
  let n = 0;
  const did = (kind) => async (step) => { log.push(`${kind}:${step.displayName}`); await tick(); const a = answers[`${kind}:${step.displayName}`]; return (typeof a === 'function' ? a() : a) || { ok: true }; };
  const routine = createRoutine({
    run: { gather: did('gather'), alter: did('alter'), craft: did('craft'), collect: did('collect') },
    getWorks: async () => { const w = works[Math.min(n++, works.length - 1)]; return w === LOST ? LOST : { ok: true, works: w }; },
    onProgress: (e) => events.push(e), checkMs: 5, settleMs: 5,
  });
  return { routine, log, events };
}

test('적힌 순서대로, 바퀴 수만큼 한다', async () => {
  const { routine, log, events } = setup();
  const r = await routine.start({ name: '아침', laps: 2, steps: [G('통나무'), A('목재')] });
  assert.deepEqual(log, ['gather:통나무', 'alter:목재', 'gather:통나무', 'alter:목재']);
  assert.deepEqual([r.reason, r.done, r.problems], ['completed', 4, []]);
  assert.deepEqual(events.filter((e) => e.running).map((e) => [e.lap, e.index]), [[1, 0], [1, 1], [2, 0], [2, 1]]);
  assert.equal(routine.isRunning(), false);
});

test('받기: 앞에서 맡긴 것이 다 될 때까지 기다렸다가 시설마다 한 번씩 받는다', async () => {
  const { routine, log, events } = setup({ works: [
    [work('목재', 'InProgress'), work('목재', 'NotStarted')],
    [work('목재', 'Completed'), work('목재', 'InProgress')],
    [work('목재', 'Completed'), work('목재', 'Completed'), work('빵', 'Completed', '식재료 가공 시설')],
  ] });
  const r = await routine.start({ name: '목재', laps: 1, steps: [A('목재', 2), C, G('통나무')] });
  assert.deepEqual(log, ['alter:목재', 'collect:목재', 'collect:빵', 'gather:통나무']);
  assert.deepEqual(events.map((e) => e.waiting).filter(Boolean), [2, 1]);
  assert.equal(r.reason, 'completed');
});

test('받기: 앞에서 맡긴 것이 없으면 다른 것이 안 끝났어도 기다리지 않는다', async () => {
  const { routine, log } = setup({ works: [[work('가죽', 'InProgress'), work('빵', 'Completed', '식재료 가공 시설')]] });
  await routine.start({ name: '받기', laps: 1, steps: [C] });
  assert.deepEqual(log, ['collect:빵']);
});

test('받기가 맨 앞이어도 지난 바퀴에 맡긴 것은 기다린다', async () => {
  const { routine, log } = setup({ works: [[], [work('목재', 'InProgress')], [work('목재', 'Completed')]] });
  await routine.start({ name: '돌기', laps: 2, steps: [C, A('목재')] });
  assert.deepEqual(log, ['alter:목재', 'collect:목재', 'alter:목재']);
});

test('기다리는 동안 잠깐 못 읽어도 이어서 기다리고, 오래 못 읽으면 멈춘다', async () => {
  const short = setup({ works: [[work('목재', 'InProgress')], LOST, LOST, [work('목재', 'Completed')]] });
  assert.equal((await short.routine.start({ name: '일', laps: 1, steps: [A('목재'), C] })).reason, 'completed');
  assert.deepEqual(short.log, ['alter:목재', 'collect:목재']);
  const long = setup({ works: [[work('목재', 'InProgress')], LOST] });
  assert.equal((await long.routine.start({ name: '일', laps: 1, steps: [A('목재'), C] })).reason, 'disconnected');
  assert.equal(long.events.filter((e) => e.waiting).length, MAX_MISSES);
});

test('재료가 모자라는 것 같은 문제는 건너뛰고 다음 일을 한다', async () => {
  const { routine, log } = setup({ answers: { 'alter:가죽': { ok: false, reason: 'not_enough_ingredient', message: '재료가 모자라요' } } });
  const r = await routine.start({ name: '일', laps: 1, steps: [A('가죽'), G('쌀')] });
  assert.deepEqual(log, ['alter:가죽', 'gather:쌀']);
  assert.deepEqual([r.reason, r.done, r.problems], ['completed', 1, [{ kind: 'alter', displayName: '가죽', message: '재료가 모자라요' }]]);
});

test('가방이 무겁거나 날개가 모자라면 전부 멈춘다', async () => {
  for (const reason of ['blocked', 'overweight', 'not_enough_currency', 'disconnected', 'stopped_by_user']) {
    const { routine, log } = setup({ answers: { 'gather:통나무': { ok: false, reason, message: '이유' } } });
    const r = await routine.start({ name: '일', laps: 3, steps: [G('통나무'), G('쌀')] });
    assert.deepEqual(log, ['gather:통나무'], reason);
    assert.deepEqual([r.reason, r.message, r.done], [reason, '이유', 0]);
  }
});

test('던전 안이면 나올 때까지 기다렸다가 이어서 한다', async () => {
  let inside = 3;
  const { routine, log, events } = setup({
    works: [[work('목재', 'Completed')]],
    answers: { 'collect:목재': () => (inside-- > 0 ? { ok: false, reason: 'not_in_field', message: '밖으로 나가 주세요' } : { ok: true }) },
  });
  const r = await routine.start({ name: '일', laps: 1, steps: [C, G('쌀')] });
  assert.deepEqual(log, ['collect:목재', 'collect:목재', 'collect:목재', 'collect:목재', 'gather:쌀']);
  assert.equal(events.filter((e) => e.hold === 'not_in_field').length, 1);
  assert.deepEqual([r.reason, r.done], ['completed', 2]);
});

test('열린 창은 받기일 때만 기다린다 — 다른 일은 다시 시킬 때마다 날개가 들 수 있다', async () => {
  let open = 1;
  const once = () => (open-- > 0 ? { ok: false, reason: 'blocked', message: '창을 닫아 주세요' } : { ok: true });
  const { routine, log } = setup({ works: [[work('목재', 'Completed')]], answers: { 'collect:목재': once, 'gather:쌀': { ok: false, reason: 'blocked', message: '창을 닫아 주세요' } } });
  const r = await routine.start({ name: '일', laps: 1, steps: [C, G('쌀')] });
  assert.deepEqual(log, ['collect:목재', 'collect:목재', 'gather:쌀']);
  assert.equal(r.reason, 'blocked');
});

test('나오길 기다리는 동안에도 멈출 수 있다', async () => {
  const { routine, log } = setup({ answers: { 'gather:쌀': { ok: false, reason: 'not_in_field', message: '' } } });
  const running = routine.start({ name: '일', laps: 1, steps: [G('쌀'), G('통나무')] });
  await tick(12);
  routine.stop();
  assert.equal((await running).reason, 'user_stop');
  assert.equal(log.includes('gather:통나무'), false);
});

test('한 바퀴 동안 하나도 못 했으면 더 돌지 않는다', async () => {
  const no = { ok: false, reason: 'tool_missing', message: '도구가 없어요' };
  const { routine, log } = setup({ answers: { 'gather:통나무': no, 'gather:쌀': no } });
  const r = await routine.start({ name: '일', laps: 5, steps: [G('통나무'), G('쌀')] });
  assert.equal(log.length, 2);
  assert.deepEqual([r.reason, r.message], ['nothing_done', '도구가 없어요']);
});

test('받을 것이 없던 받기는 한 것으로 치지 않고, 똑같은 문제는 한 번만 적는다', async () => {
  const no = { ok: false, reason: 'not_enough_ingredient', message: '재료가 모자라요' };
  const stuck = setup({ answers: { 'alter:가죽': no } });
  assert.equal((await stuck.routine.start({ name: '일', laps: 5, steps: [A('가죽'), C] })).reason, 'nothing_done');
  assert.deepEqual(stuck.log, ['alter:가죽']);
  const mixed = setup({ answers: { 'alter:가죽': no } });
  const r = await mixed.routine.start({ name: '일', laps: 3, steps: [A('가죽'), G('쌀')] });
  assert.deepEqual([r.reason, r.done, r.problems.length], ['completed', 3, 1]);
});

test('받을 것이 없기만 했으면 문제가 아니다', async () => {
  const { routine } = setup();
  const r = await routine.start({ name: '받기', laps: 2, steps: [C] });
  assert.deepEqual([r.reason, r.done], ['completed', 2]);
});

test('기다리는 동안에도 바로 멈출 수 있다', async () => {
  const { routine, log } = setup({ works: [[work('목재', 'InProgress')]] });
  const running = routine.start({ name: '일', laps: 1, steps: [A('목재'), C, G('쌀')] });
  await tick(12);
  routine.stop();
  const r = await running;
  assert.equal(r.reason, 'user_stop');
  assert.deepEqual(log, ['alter:목재']);
});

test('하는 일의 진행 상황을 끼워 넣어 알려준다', async () => {
  const { routine, events } = setup();
  const running = routine.start({ name: '일', laps: 1, steps: [G('쌀')] });
  routine.tell({ kind: 'gather', running: true, displayName: '쌀', i: 1, repeat: 2 });
  routine.tell({ kind: 'gather', running: false }); // 끝난 소식은 결과로 받으므로 무시한다
  await running;
  assert.equal(events[1].step.i, 1);
  assert.equal(events.length, 3);
});

test('cleanRoutine: 모르는 일은 빼고 횟수를 정해진 범위로 맞춘다', () => {
  const r = cleanRoutine({ name: ' ', laps: 99, steps: [G('쌀', 50), { kind: 'dance' }, C, { kind: 'craft', displayName: '못', variant: 2, amount: 1 }, { kind: 'alter' }] });
  assert.deepEqual(r, { name: '순서대로 하기', laps: 20, steps: [G('쌀', 20), C, { kind: 'craft', displayName: '못', variant: 2, amount: 1 }] });
});

test('routineWings: 제작은 몇 번이든 5개, 받기는 0개', () => {
  assert.equal(routineWings({ laps: 2, steps: [G('쌀', 10), A('목재', 7), C, { kind: 'craft', displayName: '못', amount: 9 }] }), 2 * (50 + 35 + 0 + 5));
});
