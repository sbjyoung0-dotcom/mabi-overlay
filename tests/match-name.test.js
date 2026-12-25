'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { matchName } = require('../shared/match-name');

test('이름의 일부, 띄어쓰기·대소문자 무시', () => {
  assert.equal(matchName('상급 통나무+', '통나무'), true);
  assert.equal(matchName('새록 버섯 포자', '버섯포자'), true);
  assert.equal(matchName('한손 도끼SS', 'ss'), true);
  assert.equal(matchName('통나무', '철'), false);
});

test('초성만 써도 찾는다', () => {
  assert.equal(matchName('상급 통나무', 'ㅌㄴㅁ'), true);
  assert.equal(matchName('철괴(철 광석)', 'ㅊㄱ'), true);
  assert.equal(matchName('가죽', 'ㅌㄴㅁ'), false);
});

test('빈 검색어는 아무것도 찾지 않는다', () => {
  assert.equal(matchName('통나무', ' '), false);
  assert.equal(matchName('통나무', ''), false);
});
