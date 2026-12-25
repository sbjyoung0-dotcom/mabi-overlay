'use strict';
const CH = require('../shared/channels');

function registerIpc({ ipcMain, services }) {
  const { config, overlay, jobs, alterQueue, choices, startCheck, getStatus, items, market, profit, guide, appInfo, onConfigChanged, quit } = services;
  const h = (ch, fn) => ipcMain.handle(ch, (_event, payload) => fn(payload));

  h(CH.CONFIG_GET, () => config.get());
  // 화면이 스스로 바꾼 것이므로 EV_CONFIG는 보내지 않는다(이미 최신 값을 돌려받는다). 트레이 메뉴만 맞춘다.
  h(CH.CONFIG_SET, (patch) => { const c = config.set(patch); onConfigChanged(); return c; });

  h(CH.CHOICES, choices);
  h(CH.JOB_CHECK, startCheck);
  h(CH.JOB_START, (job) => jobs.start(job));
  h(CH.JOB_STOP, () => jobs.stop());
  h(CH.AUTO_PAUSE, (paused) => { alterQueue.pauseAuto(paused); return alterQueue.isAutoPaused(); });
  h(CH.STATUS_GET, () => getStatus());

  h(CH.ITEMS_REFRESH, () => items.refresh());
  h(CH.ITEMS_SEARCH, ({ query }) => items.search(query));
  h(CH.ITEMS_WORTH, () => items.worth());
  h(CH.ITEMS_RENAME, ({ job, label }) => items.rename(job, label));
  h(CH.ITEMS_FORGET, ({ job }) => items.forget(job));

  h(CH.MARKET_LIST, () => market.list());
  h(CH.MARKET_DETAIL, ({ name }) => market.detail(name));
  h(CH.MARKET_PROFIT, () => profit.list());
  h(CH.GUIDE_GET, () => guide.get());

  h(CH.APP_INFO, () => appInfo());
  h(CH.DISPLAY_PICK, ({ id }) => { overlay.pickDisplay(id); return appInfo(); });
  h(CH.WINDOW_HIDE, () => { overlay.setVisible(false); return true; });
  h(CH.WINDOW_QUIT, () => { quit(); return true; });
  h(CH.WINDOW_RECTS, (rects) => { overlay.setRects(rects); return true; });
  h(CH.CLICKTHROUGH_TOGGLE, () => { overlay.toggleClickThrough(); return true; });
}

module.exports = { registerIpc };
