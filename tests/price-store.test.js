'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createPriceStore } = require('../main/price-store');

// 메모리에만 있는 파일
function fakeDisk(text) {
  const disk = { text, writes: 0 };
  disk.fsImpl = {
    readFileSync: () => { if (disk.text === undefined) throw new Error('ENOENT'); return disk.text; },
    mkdirSync: () => {},
    writeFileSync: (_path, body) => { disk.text = body; disk.writes += 1; },
  };
  return disk;
}
const store = (disk, now = () => 10_000) => createPriceStore({ filePath: 'C:/x/prices-cache.json', fsImpl: disk.fsImpl, now });
const SOUL = { at: 9_000, lowest: 9, highest: 12, average: 10, tiers: [{ price: 9, count: 5 }] };

test('적어 둔 값을 껐다 켜도 그대로 읽는다', () => {
  const disk = fakeDisk();
  store(disk).save(new Map([['복수의 영혼석', SOUL]]));
  assert.deepEqual([...store(disk).load()], [['복수의 영혼석', SOUL]]);
});

test('파일이 없거나 깨졌으면 처음부터 시작한다', () => {
  for (const text of [undefined, '', '{', '{}', 'null', '{"details":null}', '{"details":{"가":null}}']) assert.equal(store(fakeDisk(text)).load().size, 0, String(text));
});

test('지금보다 나중에 본 것으로 적힌 값은 버린다 (컴퓨터 시계가 틀렸던 것)', () => {
  const disk = fakeDisk();
  store(disk).save(new Map([['가', { ...SOUL, at: 10_001 }], ['나', { ...SOUL, at: 10_000 }]]));
  assert.deepEqual([...store(disk).load().keys()], ['나']);
});

test('적어 두지 못해도 멈추지 않는다', () => {
  const disk = fakeDisk();
  disk.fsImpl.writeFileSync = () => { throw new Error('EPERM'); };
  assert.doesNotThrow(() => store(disk).save(new Map([['가', SOUL]])));
});
