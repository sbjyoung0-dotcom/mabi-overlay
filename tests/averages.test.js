'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { nextToAsk, progressText, showsCount } = require('../shared/averages');

const NOW = new Date(2026, 11, 25, 17, 0).getTime();
const MIN = 60_000;
// ago: 몇 분 전에 본 평균인지. null이면 아직 모른다.
const item = (name, ago, price = 10) => ({ name, price, seen: ago === null ? null : { at: NOW - ago * MIN, average: 10 } });
const nameOf = (r) => r && r.name;

test('nextToAsk: 보고 있는 것 중 모르는 것을 위에서부터 먼저 묻는다', () => {
  const shown = [item('오래됨', 40), item('모름1', null), item('모름2', null)];
  assert.equal(nameOf(nextToAsk(shown, shown, NOW)), '모름1');
});

test('nextToAsk: 다 알면 30분이 지난 것만 새로 본다', () => {
  assert.equal(nameOf(nextToAsk([item('방금', 1), item('29분', 29), item('30분', 30)], [], NOW)), '30분');
  assert.equal(nextToAsk([item('방금', 1), item('29분', 29)], [], NOW), null);
});

test('nextToAsk: 보고 있는 묶음이 다 되면 다른 묶음의 모르는 것도 미리 알아 둔다', () => {
  const shown = [item('방금', 1)];
  assert.equal(nameOf(nextToAsk(shown, [...shown, item('다른 묶음의 오래된 것', 500), item('다른 묶음의 모름', null)], NOW)), '다른 묶음의 모름');
  assert.equal(nextToAsk(shown, [...shown, item('다른 묶음의 오래된 것', 500)], NOW), null);
});

test('nextToAsk: 파는 사람이 없으면 묻지 않는다', () => {
  assert.equal(nextToAsk([item('없음', null, null), item('예전에는 있었음', 90, null)], [], NOW), null);
});

test('progressText: 처음 알아볼 때만 몇 개째인지 보여준다', () => {
  assert.match(progressText([item('앎', 1), item('모름', null), item('파는 사람 없음', null, null)], NOW), /\(2\/3\)\n처음 한 번만/);
  assert.equal(progressText([item('앎', 1), item('오늘 아침', 300)], NOW), null);
  assert.equal(progressText([], NOW), null);
});

test('progressText: 어제나 그 전에 본 평균이면 언제 것인지 알려준다', () => {
  assert.equal(progressText([item('방금', 1), item('어제', 24 * 60)], NOW), '평균은 어제 17:00에 본 값이에요. 새로 보고 있어요');
  assert.match(progressText([item('어제', 24 * 60), item('사흘 전', 3 * 24 * 60)], NOW), /^평균은 12월 22일에 본 값이에요/);
});

test('progressText: 자정이 막 지났어도 30분이 안 된 값이면 아무 말도 하지 않는다', () => {
  const midnight = new Date(2026, 11, 26, 0, 10).getTime();
  assert.equal(progressText([{ name: '가', price: 1, seen: { at: midnight - 20 * MIN } }], midnight), null);
});

test('showsCount: 몇 개 파는지는 한 시간 안에 본 것만 보여준다', () => {
  assert.equal(showsCount(item('가', 59), NOW), true);
  assert.equal(showsCount(item('가', 60), NOW), false);
  assert.equal(showsCount(item('가', null), NOW), false);
});
