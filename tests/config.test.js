'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createConfig, DEFAULTS } = require('../main/config');

function tmpFile() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mabi-cfg-'));
  return path.join(dir, 'sub', 'config.json');
}

test('파일이 없으면 기본값', () => {
  const cfg = createConfig({ filePath: tmpFile() });
  assert.deepEqual(cfg.get(), DEFAULTS);
});

test('set은 얕은 병합 후 저장하고, 다시 열면 유지된다', () => {
  const file = tmpFile();
  const cfg = createConfig({ filePath: file });
  cfg.set({ locked: false, gatherFavorites: [{ displayName: '통나무', repeat: 10 }] });
  const again = createConfig({ filePath: file });
  assert.equal(again.get().locked, false);
  assert.deepEqual(again.get().gatherFavorites, [{ displayName: '통나무', repeat: 10 }]);
  assert.equal(again.get().theme, 'dark');
});

test('get은 복사본을 준다', () => {
  const cfg = createConfig({ filePath: tmpFile() });
  cfg.get().gatherFavorites.push({ displayName: 'x', repeat: 1 });
  assert.equal(cfg.get().gatherFavorites.length, 0);
});

test('깨진 파일은 기본값으로 대체', () => {
  const file = tmpFile();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, '{oops', 'utf8');
  assert.deepEqual(createConfig({ filePath: file }).get(), DEFAULTS);
});

test('기본값에 홈에 보일 묶음 설정이 있다 (가공 시설은 따로 고르므로 제외)', () => {
  const v = createConfig({ filePath: tmpFile() }).get().visibleWidgets;
  assert.deepEqual(v, { routine: true, gather: true, alter: true, craft: true });
});

const V1 = {
  gatherFavorites: [{ displayName: '통나무', repeat: 20 }],
  alterFavorites: [{ displayName: '목재', count: 7, autoRequeue: true, collectThreshold: 7 }],
  visibleWidgets: { gather: true, alter: true, craft: false },
  layout: '1row', positions: { altering: { x: 16, y: 0 }, gather: { x: 1639, y: 1 } }, locked: true, notifyOnComplete: false,
  displayId: 852779327, displayBounds: { x: -1920, y: 0, width: 1920, height: 1080 },
};

function fileWith(content) {
  const file = tmpFile();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(content), 'utf8');
  return file;
}

test('v0.3 설정을 옮긴다: 가공 현황 자리에 창을 두고, 즐겨찾기·모니터·알림은 그대로', () => {
  const c = createConfig({ filePath: fileWith(V1) }).get();
  assert.equal(c.version, 2);
  assert.deepEqual(c.panel, { x: 16, y: 0 });
  assert.equal(c.locked, false);
  for (const key of ['gatherFavorites', 'alterFavorites', 'visibleWidgets', 'displayId', 'displayBounds', 'notifyOnComplete']) assert.deepEqual(c[key], V1[key], key);
  assert.deepEqual(c.craftFavorites, []);
});

test('옛 위젯 자리는 지우지 않는다 (v0.3으로 되돌려도 남아 있게)', () => {
  const file = fileWith(V1);
  createConfig({ filePath: file }).set({ compact: true });
  const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.deepEqual(saved.positions, V1.positions);
  assert.equal(saved.layout, '1row');
});

test('한 번 옮긴 뒤에는 다시 옮기지 않는다', () => {
  const file = fileWith(V1);
  createConfig({ filePath: file }).set({ panel: { x: 300, y: 200 }, locked: true });
  const c = createConfig({ filePath: file }).get();
  assert.deepEqual(c.panel, { x: 300, y: 200 });
  assert.equal(c.locked, true);
});

test('위젯 자리가 없는 옛 설정도 열린다', () => {
  assert.deepEqual(createConfig({ filePath: fileWith({ gatherFavorites: [] }) }).get().panel, DEFAULTS.panel);
});
