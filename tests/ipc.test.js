'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const CH = require('../shared/channels');
const { registerIpc } = require('../main/ipc');
const { createMemoryConfig } = require('./helpers/memory-config');

// 부른 이름과 받은 값을 적어 두는 가짜 서비스
function setup() {
  const log = [];
  const spy = (name, result) => (...args) => { log.push([name, ...args]); return result; };
  const spies = (prefix, names) => Object.fromEntries(names.map((n) => [n, spy(`${prefix}.${n}`, `${prefix}.${n}`)]));
  const config = createMemoryConfig();
  const handlers = {};
  registerIpc({
    ipcMain: { handle: (ch, fn) => { handlers[ch] = (payload) => fn({}, payload); } },
    services: {
      config,
      overlay: spies('overlay', ['pickDisplay', 'setVisible', 'setRects', 'toggleClickThrough']),
      jobs: spies('jobs', ['start', 'stop']),
      alterQueue: { pauseAuto: spy('pauseAuto'), isAutoPaused: () => true },
      choices: spy('choices', 'rows'), startCheck: spy('startCheck', 'plan'), getStatus: spy('getStatus', 'status'),
      items: spies('items', ['refresh', 'search', 'worth', 'rename', 'forget']),
      market: spies('market', ['list', 'detail']),
      profit: spies('profit', ['list']),
      guide: spies('guide', ['get']),
      appInfo: () => ({ version: '1.2.3' }),
      onConfigChanged: spy('config-changed'), quit: spy('quit'),
    },
  });
  return { handlers, log, config };
}

test('모든 화면 → 메인 채널에 받는 곳이 있다', () => {
  const { handlers } = setup();
  for (const key of Object.keys(CH).filter((k) => !k.startsWith('EV_'))) assert.ok(handlers[CH[key]], key);
});

test('설정을 바꾸면 저장하고 트레이 메뉴를 한 번 맞춘다', () => {
  const { handlers, log, config } = setup();
  assert.equal(handlers[CH.CONFIG_SET]({ locked: true }).locked, true);
  assert.equal(config.get().locked, true);
  assert.deepEqual(log, [['config-changed']]);
});

test('받은 값을 맞는 곳에 그대로 넘긴다', () => {
  const job = { kind: 'gather', displayName: '통나무', amount: 2 };
  for (const [channel, payload, expected] of [
    [CH.CHOICES, { kind: 'alter' }, ['choices', { kind: 'alter' }]],
    [CH.JOB_CHECK, job, ['startCheck', job]],
    [CH.JOB_START, job, ['jobs.start', job]],
    [CH.JOB_STOP, undefined, ['jobs.stop']],
    [CH.ITEMS_SEARCH, { query: '버섯' }, ['items.search', '버섯']],
    [CH.ITEMS_RENAME, { job: '사제', label: '본캐' }, ['items.rename', '사제', '본캐']],
    [CH.ITEMS_FORGET, { job: '전사' }, ['items.forget', '전사']],
    [CH.ITEMS_WORTH, undefined, ['items.worth']],
    [CH.MARKET_LIST, undefined, ['market.list']],
    [CH.MARKET_DETAIL, { name: '복수의 영혼석' }, ['market.detail', '복수의 영혼석']],
    [CH.MARKET_PROFIT, undefined, ['profit.list']],
    [CH.DISPLAY_PICK, { id: 3 }, ['overlay.pickDisplay', 3]],
    [CH.WINDOW_HIDE, undefined, ['overlay.setVisible', false]],
    [CH.WINDOW_RECTS, [{ x: 0 }], ['overlay.setRects', [{ x: 0 }]]],
    [CH.CLICKTHROUGH_TOGGLE, undefined, ['overlay.toggleClickThrough']],
    [CH.WINDOW_QUIT, undefined, ['quit']],
  ]) {
    const { handlers, log } = setup();
    handlers[channel](payload);
    assert.deepEqual(log, [expected], channel);
  }
});

test('저절로 맡기기를 쉬면 지금 상태를 돌려준다', () => {
  const { handlers, log } = setup();
  assert.equal(handlers[CH.AUTO_PAUSE](true), true);
  assert.deepEqual(log, [['pauseAuto', true]]);
});
