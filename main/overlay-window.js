'use strict';
const path = require('node:path');
const CH = require('../shared/channels');
const { isOverAny, toWindowPoint } = require('./hit-test');
const { pickDisplay, displayLabel } = require('./display-pick');

const CURSOR_POLL_MS = 50;
const MOVE_DELAY_MS = 150;

// 투명한 오버레이 창. 모니터 한 대를 덮고, 화면이 알려준 사각형 위에서만 클릭을 받는다.
//
// 창을 한 모니터 안에만 두는 이유: 여러 모니터를 한 창으로 덮으면 주사율이 다를 때 그 모니터 출력이
// 멈춘다(실측 144/120/60Hz). 어느 모니터에 둘지는 사용자가 고른다.
function createOverlayWindow({ BrowserWindow, screen, config, onChange = () => {} }) {
  let win = null;
  let rects = [];          // 클릭을 받을 사각형 (창 기준 CSS px)
  let lastOver = null;
  let clickThrough = false;
  let moveTimer = null;
  let cursorTimer = null;

  const alive = () => win !== null && !win.isDestroyed();
  const isVisible = () => alive() && win.isVisible();
  const send = (channel, data) => { if (alive()) win.webContents.send(channel, data); };

  function currentDisplay() {
    const { displayId, displayBounds } = config.get();
    const primary = screen.getPrimaryDisplay();
    return pickDisplay(screen.getAllDisplays(), { preferredId: displayId, preferredBounds: displayBounds, primaryId: primary.id }) || primary;
  }

  // 왼쪽 → 오른쪽 순으로 번호를 붙인다
  function displays() {
    const primaryId = screen.getPrimaryDisplay().id;
    const currentId = currentDisplay().id;
    return [...screen.getAllDisplays()]
      .sort((a, b) => a.bounds.x - b.bounds.x || a.bounds.y - b.bounds.y)
      .map((d, i) => ({ id: d.id, number: i + 1, label: displayLabel(d, i, primaryId), primary: d.id === primaryId, current: d.id === currentId, bounds: { ...d.bounds } }));
  }

  // 모니터를 꽂거나 빼거나, 해상도가 바뀌거나, 사용자가 다른 모니터를 고르면 창을 옮긴다.
  // 창 안의 자리는 창 기준 좌표라, 화면이 창 안으로 다시 당겨 넣도록 알린다.
  function moveToDisplay() {
    clearTimeout(moveTimer);
    moveTimer = setTimeout(() => {
      if (!alive()) return;
      const want = { ...currentDisplay().bounds };
      win.setBounds(want);
      const got = win.getBounds();
      if (got.width !== want.width || got.height !== want.height) console.error('[overlay] 창 크기를 맞추지 못했습니다', { 요청: want, 실제: got });
      lastOver = null;
      send(CH.EV_DISPLAYS);
      onChange();
    }, MOVE_DELAY_MS);
  }

  function choose(id) {
    const d = screen.getAllDisplays().find((x) => x.id === id);
    if (!d) return;
    config.set({ displayId: d.id, displayBounds: { ...d.bounds } });
    moveToDisplay();
  }

  // 숨기면 커서 확인도 쉰다. show()는 게임에서 포커스를 빼앗으므로 showInactive()를 쓴다.
  function setVisible(visible) {
    if (!alive()) return;
    if (visible) win.showInactive(); else win.hide();
    lastOver = null;
    onChange();
  }

  function setRects(list) {
    if (!Array.isArray(list)) return;
    rects = list.filter((r) => r && [r.x, r.y, r.w, r.h].every(Number.isFinite));
  }

  // 게임만 누르기: 창이 있어도 클릭이 모두 게임으로 간다. 화면은 끄는 단추 하나만 남기고 나머지 사각형을 뺀다.
  function toggleClickThrough() {
    if (!alive()) return;
    clickThrough = !clickThrough;
    rects = [];
    lastOver = null;
    win.setIgnoreMouseEvents(true, { forward: true });
    send(CH.EV_CLICKTHROUGH, clickThrough);
    onChange();
  }

  // 게임 창이 앞에 있으면 마우스 이벤트가 오지 않으므로 커서 위치를 직접 확인한다.
  function checkCursor() {
    if (!isVisible()) return;
    const over = isOverAny(toWindowPoint(screen.getCursorScreenPoint(), win.getBounds()), rects);
    if (over === lastOver) return;
    lastOver = over;
    win.setIgnoreMouseEvents(!over, { forward: true });
  }

  function open(onReady) {
    const bounds = { ...currentDisplay().bounds };
    win = new BrowserWindow({
      ...bounds,
      // resizable:false면 Windows가 창 최대 크기를 작업 영역(예: 1920x1032)으로 제한해
      // 작업 표시줄 위를 덮지 못한다. resizable로 두고 setBounds로 정확히 잡은 뒤
      // will-resize를 막아 사용자가 크기를 바꾸지 못하게 한다.
      transparent: true, frame: false, alwaysOnTop: true, skipTaskbar: true, resizable: true, hasShadow: false,
      minWidth: 1, minHeight: 1, maximizable: false, fullscreenable: false, movable: false,
      webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false },
    });
    win.setAlwaysOnTop(true, 'screen-saver');
    win.setBounds(bounds); // 생성 시 제한을 받았을 수 있어 다시 지정
    win.on('will-resize', (e) => e.preventDefault());
    win.setIgnoreMouseEvents(true, { forward: true });
    win.webContents.on('did-finish-load', onReady);
    win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
    for (const event of ['display-added', 'display-removed', 'display-metrics-changed']) screen.on(event, moveToDisplay);
    cursorTimer = setInterval(checkCursor, CURSOR_POLL_MS);
  }

  function close() {
    clearInterval(cursorTimer);
    clearTimeout(moveTimer);
  }

  return {
    open, close, send, displays, pickDisplay: choose, setVisible, isVisible, setRects, checkCursor,
    toggleClickThrough, isClickThrough: () => clickThrough,
  };
}

module.exports = { createOverlayWindow };
