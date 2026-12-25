'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { lookOf, FACILITY_LOOK } = require('../shared/item-look');
const { FACILITIES } = require('../shared/facilities');

test('이름의 낱말로 어울리는 그림을 고른다', () => {
  assert.equal(lookOf('gather', '상급 통나무').icon, 'tree-pine');
  assert.equal(lookOf('gather', '통나무 버섯').icon, 'sprout'); // 더 앞에 있는 낱말이 이긴다
  assert.equal(lookOf('alter', '강철괴').icon, 'anvil');
  assert.equal(lookOf('alter', '철괴(철 광석)').icon, 'anvil');
  assert.equal(lookOf('craft', '사과 주스').icon, 'utensils');
});

test('처음 보는 이름도 기본 그림이 나온다', () => {
  for (const kind of ['gather', 'alter', 'craft']) assert.ok(lookOf(kind, '처음 보는 것').icon);
});

test('모든 가공 시설에 그림이 있다', () => {
  for (const f of FACILITIES) assert.ok(FACILITY_LOOK[f.key], f.key);
});
