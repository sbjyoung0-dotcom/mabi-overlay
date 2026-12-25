'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { groupOf, shortName } = require('../shared/market-groups');

test('이름으로 묶음을 찾는다', () => {
  assert.equal(groupOf('혹한의 라운드 하프ZZ').key, 'hokhan');
  assert.equal(groupOf('서리의 철판 갑옷 하의ZZ').key, 'seori');
  assert.equal(groupOf('해연의 숏소드ZZ').key, 'haeyeon');
  assert.equal(groupOf('복수의 영혼석').key, 'soul');
  assert.equal(groupOf('허상의 마력석').key, 'mana');
});

test('이름이 비슷해도 다른 물건은 넣지 않는다', () => {
  for (const name of ['서리 왕좌 의자', '통나무', '영혼석 상자']) assert.equal(groupOf(name), null, name);
});

test('묶음 안에서는 앞뒤의 같은 말을 뺀다', () => {
  assert.equal(shortName('혹한의 누비 전투복 투구ZZ'), '누비 전투복 투구');
  assert.equal(shortName('복수의 영혼석'), '복수의 영혼석');
});
