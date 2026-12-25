'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'renderer', 'index.html'), 'utf8');
const linked = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => path.join(root, 'renderer', m[1]));
const listJs = (dir) => fs.readdirSync(path.join(root, dir), { recursive: true }).filter((f) => f.endsWith('.js')).map((f) => path.join(root, dir, f));

// 브라우저 전용 스크립트(require 없음)라 실행은 안 하고 구문만 검사한다.
for (const file of [...listJs('renderer'), ...listJs('shared')]) {
  test(`구문 검사: ${path.relative(root, file)}`, () => {
    assert.doesNotThrow(() => new Function(fs.readFileSync(file, 'utf8')));
  });
}

test('index.html이 부르는 파일이 모두 있고, renderer의 스크립트를 빠짐없이 부른다', () => {
  for (const file of linked) assert.ok(fs.existsSync(file), `없는 파일: ${file}`);
  for (const file of listJs('renderer')) assert.ok(linked.includes(file), `부르지 않는 파일: ${file}`);
});

test('화면에서 쓰는 그림 이름이 모두 icons.js에 있다', () => {
  const window = {};
  new Function('window', fs.readFileSync(path.join(root, 'renderer', 'lib', 'icons.js'), 'utf8'))(window);
  const { RULES, FACILITY_LOOK } = require('../shared/item-look');
  const names = [...Object.values(RULES).flat().map(([, icon]) => icon), ...Object.values(FACILITY_LOOK).map((l) => l.icon)];
  for (const file of listJs('renderer').filter((f) => !f.endsWith('icons.js'))) {
    const code = fs.readFileSync(file, 'utf8');
    for (const m of code.matchAll(/\bicon\('([a-z0-9-]+)'|\bicon: '([a-z0-9-]+)'/g)) names.push(m[1] || m[2]);
  }
  for (const name of new Set(names)) assert.ok(window.ICONS[name], `그림이 없음: ${name}`);
});
