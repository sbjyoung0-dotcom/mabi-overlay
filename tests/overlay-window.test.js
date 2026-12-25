'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const CH = require('../shared/channels');
const { createOverlayWindow } = require('../main/overlay-window');
const { createMemoryConfig } = require('./helpers/memory-config');

const DISPLAYS = [
  { id: 1, bounds: { x: 0, y: 0, width: 1920, height: 1080 } },
  { id: 2, bounds: { x: -1920, y: 0, width: 1920, height: 1080 } },
  { id: 3, bounds: { x: 1920, y: 0, width: 1920, height: 1080 } },
];

function setup(cfg) {
  const state = { ignore: null, visible: true, sent: [], cursor: { x: 0, y: 0 }, bounds: null, shown: [] };
  class FakeWindow {
    constructor(options) { state.bounds = { x: options.x, y: options.y, width: options.width, height: options.height }; this.webContents = Object.assign(new EventEmitter(), { send: (ch, data) => state.sent.push([ch, data]) }); }
    setAlwaysOnTop() {} loadFile() {} on() {}
    isDestroyed() { return false; }
    isVisible() { return state.visible; }
    setBounds(b) { state.bounds = b; } getBounds() { return state.bounds; }
    setIgnoreMouseEvents(v) { state.ignore = v; }
    showInactive() { state.visible = true; state.shown.push('showInactive'); } hide() { state.visible = false; }
  }
  const screen = Object.assign(new EventEmitter(), { getAllDisplays: () => DISPLAYS, getPrimaryDisplay: () => DISPLAYS[0], getCursorScreenPoint: () => state.cursor });
  const config = createMemoryConfig(cfg);
  const overlay = createOverlayWindow({ BrowserWindow: FakeWindow, screen, config });
  overlay.open(() => {});
  return { overlay, state, config };
}

test('고른 모니터 한 대만 덮는다', () => {
  const { overlay, state } = setup({ displayId: 2 });
  assert.deepEqual(state.bounds, DISPLAYS[1].bounds);
  assert.deepEqual(overlay.displays().map((d) => [d.number, d.id, d.current, d.primary]), [[1, 2, true, false], [2, 1, false, true], [3, 3, false, false]]);
  overlay.close();
});

test('커서가 사각형 위에 있을 때만 클릭을 받는다', () => {
  const { overlay, state } = setup({ displayId: 2 });
  assert.equal(state.ignore, true);
  overlay.setRects([{ x: 10, y: 10, w: 100, h: 50 }, { x: NaN, y: 0, w: 1, h: 1 }]);
  state.cursor = { x: -1920 + 20, y: 20 }; overlay.checkCursor();
  assert.equal(state.ignore, false);
  state.cursor = { x: 500, y: 500 }; overlay.checkCursor();
  assert.equal(state.ignore, true);
  overlay.close();
});

test('게임만 누르기: 창은 안 눌리지만, 끄는 단추로 알려준 사각형은 눌린다', () => {
  const { overlay, state } = setup({ displayId: 1 });
  overlay.setRects([{ x: 0, y: 0, w: 400, h: 700 }]);
  state.cursor = { x: 200, y: 300 }; overlay.checkCursor();
  assert.equal(state.ignore, false);

  overlay.toggleClickThrough();
  assert.equal(state.ignore, true);
  assert.deepEqual(state.sent.at(-1), [CH.EV_CLICKTHROUGH, true]);
  overlay.checkCursor();
  assert.equal(state.ignore, true); // 창이 있던 자리도 게임으로

  overlay.setRects([{ x: 0, y: 0, w: 200, h: 40 }]);
  state.cursor = { x: 20, y: 20 }; overlay.checkCursor();
  assert.equal(state.ignore, false);
  overlay.toggleClickThrough();
  assert.equal(overlay.isClickThrough(), false);
  overlay.close();
});

test('숨겼다가 보일 때 게임의 포커스를 빼앗지 않는다', () => {
  const { overlay, state } = setup();
  overlay.setVisible(false);
  assert.equal(overlay.isVisible(), false);
  overlay.setVisible(true);
  assert.deepEqual(state.shown, ['showInactive']);
  overlay.close();
});

test('모니터를 고르면 저장하고 창을 옮긴 뒤 화면에 알린다', async () => {
  const { overlay, state, config } = setup({ displayId: 1 });
  overlay.pickDisplay(3);
  assert.equal(config.get().displayId, 3);
  await new Promise((r) => setTimeout(r, 200));
  assert.deepEqual(state.bounds, DISPLAYS[2].bounds);
  assert.equal(state.sent.at(-1)[0], CH.EV_DISPLAYS);
  overlay.pickDisplay(999); // 없는 모니터는 무시
  assert.equal(config.get().displayId, 3);
  overlay.close();
});
