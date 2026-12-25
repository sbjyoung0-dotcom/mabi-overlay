'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { WATCHING_MS, createJobNotifier } = require('../main/job-notify');

const gathered = { kind: 'gather', running: false, displayName: '통나무', reason: 'completed', gainedTotal: 1000 };

function setup(config = {}) {
  const shown = [];
  const clock = { t: 0 };
  const onEvent = createJobNotifier({ notify: (title, body) => shown.push([title, body]), getConfig: () => config, now: () => clock.t });
  // ms 동안 하다가 끝난 일
  const work = (done, ms = WATCHING_MS) => { onEvent({ kind: done.kind, running: true }); clock.t += ms / 2; onEvent({ kind: done.kind, running: true }); clock.t += ms / 2; onEvent(done); };
  return { shown, work };
}

test('오래 걸린 일이 끝나면 알린다', () => {
  const { shown, work } = setup();
  work(gathered);
  assert.deepEqual(shown, [['통나무 1,000개를 모았어요!', '']]);
});

test('중간에 안 되면 까닭을 알린다', () => {
  const { shown, work } = setup();
  work({ ...gathered, reason: 'overweight', message: '가방이 너무 무거워요', gainedTotal: 300 });
  assert.deepEqual(shown, [['가방이 너무 무거워요', '그때까지 통나무 300개를 모았어요']]);
});

test('금방 끝난 일, 직접 멈춘 일, 받기, 저절로 맡기기는 알리지 않는다', () => {
  const { shown, work } = setup();
  work(gathered, WATCHING_MS - 1);
  work({ ...gathered, reason: 'user_stop' });
  work({ kind: 'collect', running: false, ok: true, collected: 3 });
  work({ kind: 'auto', running: false, collected: 3, requeued: 3, problems: [] });
  assert.deepEqual(shown, []);
});

test('설정에서 끄면 알리지 않는다', () => {
  const { shown, work } = setup({ notifyOnJobDone: false });
  work(gathered);
  assert.deepEqual(shown, []);
});
