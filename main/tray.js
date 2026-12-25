'use strict';
const path = require('node:path');
const { DEFAULTS } = require('./config');

// 화면 오른쪽 아래(시계 옆) 주황색 아이콘. 누르면 보이기/숨기기, 오른쪽 클릭하면 메뉴.
function createTray({ Tray, Menu, overlay, config, onConfigChanged, quit }) {
  const tray = new Tray(path.join(__dirname, 'tray.ico'));
  tray.setToolTip('mabi-overlay — 누르면 보이거나 숨어요');
  tray.on('click', () => overlay.setVisible(!overlay.isVisible()));

  const change = (patch) => { config.set(patch); onConfigChanged(); };

  function refresh() {
    const { locked } = config.get();
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: '화면에 보이기', type: 'checkbox', checked: overlay.isVisible(), click: (item) => overlay.setVisible(item.checked) },
      {
        label: '어느 모니터에 보일까요?',
        submenu: overlay.displays().map((d) => ({ label: d.label, type: 'radio', checked: d.current, click: () => overlay.pickDisplay(d.id) })),
      },
      { type: 'separator' },
      { label: '게임만 누르기 (F8)', type: 'checkbox', checked: overlay.isClickThrough(), click: overlay.toggleClickThrough },
      { label: '움직이지 않게 고정하기', type: 'checkbox', checked: locked, click: () => change({ locked: !locked }) },
      { label: '처음 자리로 옮기기', click: () => change({ panel: DEFAULTS.panel }) },
      { type: 'separator' },
      { label: '끄기', click: quit },
    ]));
  }

  refresh();
  return { refresh };
}

module.exports = { createTray };
