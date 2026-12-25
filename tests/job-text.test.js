'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { AMOUNT, question, explainAmount, describeStep, describeWork, describeDone } = require('../shared/job-text');

test('버튼에 적는 양', () => {
  assert.equal(AMOUNT.gather(10), '1,000개까지');
  assert.equal(AMOUNT.alter(7), '7칸');
  assert.equal(AMOUNT.craft(3), '3번');
});

test('시작 전에 묻는 말은 조사까지 맞는다', () => {
  assert.equal(question('gather', '통나무'), '통나무를 모을까요?');
  assert.equal(question('alter', '가죽'), '가죽을 맡길까요?');
});

test('이름이 같은 가공이 여럿이면 나올 수 있는 개수를 모두 말한다', () => {
  assert.equal(explainAmount('alter', 6, [3, 50]), '6칸 맡겨요. 한 칸에 3개 또는 50개가 나와요');
  assert.equal(explainAmount('alter', 6), '6칸 맡겨요');
});

test('제작은 모두 몇 개가 나오는지 곱해서 말한다', () => {
  assert.equal(explainAmount('craft', 3, [2]), '3번 만들면 6개가 나와요');
});

test('채집 중: 몇 번째인지와 모은 개수, 막대 길이', () => {
  const w = describeWork({ kind: 'gather', displayName: '통나무', repeat: 10, i: 3, gainedTotal: 200, status: 'gathering' });
  assert.equal(w.title, '통나무를 모으고 있어요');
  assert.equal(w.detail, '10번 중 3번째 · 200개 모았어요');
  assert.equal(w.ratio, 0.2);
});

test('채집을 막 시작했을 때도 0번째라고 하지 않는다', () => {
  const w = describeWork({ kind: 'gather', displayName: '통나무', repeat: 10, i: 0, gainedTotal: 0, status: 'started' });
  assert.equal(w.detail, '10번 중 1번째');
  assert.equal(w.ratio, 0);
});

test('멈추는 중이면 제목이 바뀌고, 바로 못 멈추면 이유를 보여준다', () => {
  const job = { kind: 'gather', displayName: '통나무', repeat: 10, i: 3, gainedTotal: 0, status: 'stopping' };
  assert.equal(describeWork(job).title, '멈추고 있어요');
  assert.equal(describeWork({ ...job, lastMessage: '지금 하는 것까지만 하고 멈출게요' }).detail, '지금 하는 것까지만 하고 멈출게요');
});

test('끝난 소식: 다 했을 때, 멈췄을 때, 안 됐을 때', () => {
  const base = { kind: 'gather', displayName: '통나무', gainedTotal: 500 };
  assert.deepEqual(describeDone({ ...base, reason: 'completed' }), { tone: 'good', title: '통나무 500개를 모았어요!', detail: '' });
  assert.equal(describeDone({ ...base, reason: 'user_stop' }).tone, 'info');
  const bad = describeDone({ ...base, reason: 'overweight', message: '가방이 너무 무거워요' });
  assert.deepEqual([bad.tone, bad.title, bad.detail], ['bad', '가방이 너무 무거워요', '그때까지 통나무 500개를 모았어요']);
});

test('저절로 또 맡기기: 잘되면 몇 칸인지, 문제가 있으면 무엇인지, 할 말이 없으면 조용히', () => {
  assert.equal(describeDone({ kind: 'auto', collected: 7, requeued: 7, problems: [] }).title, '7칸을 받고 7칸을 다시 맡겼어요');
  const bad = describeDone({ kind: 'auto', collected: 7, requeued: 0, problems: [{ displayName: '가죽', message: '재료가 모자라요', disabled: true }] });
  assert.equal(bad.tone, 'bad');
  assert.match(bad.detail, /껐어요/);
  assert.equal(describeDone({ kind: 'auto', collected: 0, requeued: 0, problems: [] }), null);
});

const STEPS = [{ kind: 'gather', displayName: '통나무', amount: 10 }, { kind: 'alter', displayName: '목재', amount: 7 }, { kind: 'collect' }];
const routine = (extra) => ({ kind: 'routine', running: true, name: '목재 만들기', steps: STEPS, laps: 3, lap: 2, index: 1, step: null, waiting: 0, hold: null, ...extra });

test('순서대로 하기: 지금 하는 일의 문장에 몇 번째인지를 덧붙인다', () => {
  const w = describeWork(routine({ step: { kind: 'alter', displayName: '목재', count: 7, registered: 3 } }));
  assert.deepEqual([w.title, w.above, w.short], ['목재를 맡기고 있어요', '목재 만들기 · 3바퀴 중 2바퀴째', '2/3 목재 3/7']);
  assert.deepEqual(w.chain.map((c) => c.state), ['done', 'now', 'later']);
});

test('순서대로 하기: 가공을 기다릴 때, 던전 안일 때, 멈출 때', () => {
  assert.equal(describeWork(routine({ index: 2, waiting: 5 })).detail, '5칸 남았어요. 그동안 게임을 해도 돼요');
  assert.equal(describeWork(routine({ index: 2, hold: 'not_in_field' })).detail, '던전 같은 곳에서 나오면 이어서 할게요');
  const stopping = describeWork(routine({ stopping: true }));
  assert.deepEqual([stopping.title, stopping.stopping, stopping.above], ['멈추고 있어요', true, '목재 만들기 · 3바퀴 중 2바퀴째']);
});

test('순서대로 하기: 끝난 소식', () => {
  const done = (extra) => describeDone({ kind: 'routine', running: false, name: '목재 만들기', steps: STEPS, laps: 2, done: 6, problems: [], reason: 'completed', message: '', ...extra });
  assert.deepEqual(done(), { tone: 'good', title: '목재 만들기를 모두 했어요!', detail: '2바퀴 돌았어요' });
  assert.deepEqual(done({ reason: 'overweight', message: '가방이 무거워요', done: 3 }), { tone: 'bad', title: '가방이 무거워요', detail: '목재 만들기: 6가지 중 3가지를 했어요' });
  const some = done({ done: 4, problems: [{ kind: 'alter', displayName: '목재', message: '재료가 모자라요' }, { kind: 'collect', displayName: null, message: '받을 것이 없어요' }] });
  assert.deepEqual([some.tone, some.detail], ['bad', '목재: 재료가 모자라요 (그 밖에 1가지 더)']);
  assert.equal(done({ reason: 'user_stop', done: 1 }).tone, 'info');
});

test('순서의 한 줄: 무엇을 얼마나 하는지', () => {
  assert.deepEqual(STEPS.map((s) => describeStep(s).detail), ['100개씩 10번 모으기', '7칸 맡기기', '앞에서 맡긴 것이 다 될 때까지 기다려요']);
});
