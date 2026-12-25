'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { josa, num, remain, when } = require('../shared/friendly');

test('josa: 받침에 맞는 조사를 붙인다', () => {
  assert.equal(josa('통나무', '을/를'), '통나무를');
  assert.equal(josa('가죽', '을/를'), '가죽을');
  assert.equal(josa('가죽', '이/가'), '가죽이');
  assert.equal(josa('철괴', '은/는'), '철괴는');
});

test('josa: 괄호·기호·영문·숫자로 끝나는 게임 이름도 자연스럽다', () => {
  assert.equal(josa('철괴(철 광석)', '을/를'), '철괴(철 광석)를');
  assert.equal(josa('목재+', '을/를'), '목재+를');
  assert.equal(josa('한손 도끼SS', '을/를'), '한손 도끼SS를');
  assert.equal(josa('물약 L', '을/를'), '물약 L을');
  assert.equal(josa('비약 3', '을/를'), '비약 3을');
  assert.equal(josa('', '을/를'), '를');
});

test('num: 세 자리마다 쉼표', () => {
  assert.equal(num(61250), '61,250');
  assert.equal(num(null), '0');
});

test('remain: 1분이 넘으면 분까지만, 1분 안쪽은 초로', () => {
  assert.equal(remain(0), '곧 끝나요');
  assert.equal(remain(32), '32초 남음');
  assert.equal(remain(61), '2분 남음');
  assert.equal(remain(3600), '1시간 남음');
  assert.equal(remain(3900), '1시간 5분 남음');
});

test('when: 오늘·어제·그 전을 구분한다', () => {
  const now = new Date(2026, 11, 25, 15, 0).getTime();
  assert.equal(when(new Date(2026, 11, 25, 9, 5).getTime(), now), '오늘 9:05');
  assert.equal(when(new Date(2026, 11, 24, 23, 59).getTime(), now), '어제 23:59');
  assert.equal(when(new Date(2026, 9, 3, 12, 0).getTime(), now), '10월 3일');
  assert.equal(when(null, now), '');
});
