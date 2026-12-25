'use strict';
const path = require('node:path');
const { app, BrowserWindow, ipcMain, globalShortcut, Notification, screen, Tray, Menu } = require('electron');
const CH = require('../shared/channels');
const { createConfig } = require('./config');
const { findCliPath, createCli } = require('./cli');
const { createLock } = require('./cli-lock');
const { createReader } = require('./reader');
const { createAlteringPoller } = require('./altering');
const { createGatherLoop } = require('./gather-loop');
const { createAlterQueue } = require('./alter-queue');
const { createCraftRunner } = require('./craft-runner');
const { createJobs } = require('./jobs');
const { createChoices } = require('./choices');
const { createStartCheck } = require('./start-check');
const { createCompletionNotifier } = require('./completion-notify');
const { createJobNotifier } = require('./job-notify');
const { createConnectionMonitor } = require('./connection');
const { createItemStore } = require('./item-store');
const { createItemService } = require('./item-service');
const { createPriceBook } = require('./price-book');
const { createPriceStore } = require('./price-store');
const { createPriceWatch } = require('./price-watch');
const { createMarketService } = require('./market-service');
const { createProfitService } = require('./profit-service');
const { createGuideService } = require('./guide-service');
const { fetchGameStatus } = require('./game-status');
const { createOverlayWindow } = require('./overlay-window');
const { createTray } = require('./tray');
const { registerIpc } = require('./ipc');

// 개발·검증 때 실제 설정을 건드리지 않도록 저장 폴더를 바꿀 수 있다.
const dataDir = path.resolve(process.env.MABI_OVERLAY_DATA_DIR || path.join(app.getPath('appData'), 'mabi-overlay'));
if (process.env.MABI_OVERLAY_DATA_DIR) app.setPath('userData', dataDir);

let cli = null;
let overlay = null;
let tray = null; // 지역 변수로 두면 쓰레기 수집되어 아이콘이 사라진다

function start() {
  const config = createConfig({ filePath: path.join(dataDir, 'config.json') });
  cli = createCli({ locate: findCliPath });
  const lock = createLock();
  const read = createReader({ cli, lock });

  overlay = createOverlayWindow({ BrowserWindow, screen, config, onChange: () => tray && tray.refresh() });
  const { send } = overlay;
  const report = (kind) => (progress) => jobs.report(kind, progress);
  const getConfig = () => config.get();
  const notify = (title, body) => { if (Notification.isSupported()) new Notification({ title, body, silent: false }).show(); };
  const quit = () => app.quit();

  const gather = createGatherLoop({ cli, lock, onProgress: report('gather') });
  const craftRunner = createCraftRunner({ cli, lock, onProgress: report('craft') });
  const alterQueue = createAlterQueue({
    cli, lock, config, onProgress: report('alter'), onCollect: report('collect'),
    onAutoEvent: (e) => {
      // 중간에 하나가 안 돼도(paused·disabled·skipped) 일은 이어진다. 결과는 finished에 모아 온다.
      if (['collecting', 'requeued', 'stopping', 'finished'].includes(e.type)) report('auto')({ running: e.type !== 'finished', ...e });
      if (['requeued', 'disabled'].includes(e.type)) send(CH.EV_CONFIG, config.get());
    },
  });

  const conn = createConnectionMonitor({ cli, lock, onChange: (s) => send(CH.EV_CONN, s) });
  const notifier = createCompletionNotifier({ notify, getConfig, isAutoPaused: () => alterQueue.isAutoPaused() });
  const poller = createAlteringPoller({
    cli, lock,
    onUpdate: (u) => {
      send(CH.EV_ALTERING, u);
      // 순서대로 하는 동안에는 가공 알림도 저절로 맡기기도 끼어들지 않는다. 끝난 뒤에 남아 있으면 그때 한다.
      if (jobs.isRoutineRunning()) return;
      notifier.handleWorksUpdate(u);
      alterQueue.handleWorksUpdate(u).catch(() => {});
    },
    onError: (r) => conn.report(r),
  });
  const notifyJob = createJobNotifier({ notify, getConfig });
  const jobs = createJobs({
    gather, alterQueue, craftRunner,
    getWorks: async () => { const r = await read('get_altering_works'); return r.ok ? { ok: true, works: r.body.works || [] } : r; },
    onEvent: (e) => { send(CH.EV_JOB, e); notifyJob(e); },
    onSettled: () => poller.refreshNow(),
  });

  const priceBook = createPriceBook({ read });
  const items = createItemService({ read, priceBook, store: createItemStore({ filePath: path.join(dataDir, 'items-cache.json') }) });
  const market = createMarketService({ read, priceBook, itemService: items, store: createPriceStore({ filePath: path.join(dataDir, 'prices-cache.json') }) });
  const freshStatus = () => fetchGameStatus({ cli, lock, wait: true });

  const priceWatch = createPriceWatch({ priceBook, config, notify, onChange: () => send(CH.EV_CONFIG, config.get()) });

  overlay.open(() => { conn.start(); poller.start(); priceWatch.start(); });
  tray = createTray({
    Tray, Menu, overlay, config, quit,
    onConfigChanged: () => { send(CH.EV_CONFIG, config.get()); tray.refresh(); },
  });
  registerIpc({
    ipcMain,
    services: {
      config, overlay, jobs, alterQueue, items, market, quit,
      choices: createChoices({ read }),
      startCheck: createStartCheck({ read, getStatus: freshStatus, itemService: items, priceBook }),
      getStatus: () => fetchGameStatus({ cli, lock }),
      profit: createProfitService({ read, priceBook, itemService: items, market }),
      guide: createGuideService({ read }),
      appInfo: () => ({ version: app.getVersion(), displays: overlay.displays() }),
      onConfigChanged: () => tray.refresh(),
    },
  });
  globalShortcut.register('F8', overlay.toggleClickThrough);
}

// 이미 켜져 있으면 새로 띄우지 않고 숨어 있던 창을 보여준다 → 바탕화면 아이콘을 다시 눌러도 찾을 수 있다.
if (app.requestSingleInstanceLock()) {
  app.on('second-instance', () => overlay && overlay.setVisible(true));
  app.whenReady().then(start);
  app.on('before-quit', () => { if (cli) cli.killCurrent(); });
  app.on('will-quit', () => { globalShortcut.unregisterAll(); if (overlay) overlay.close(); });
  app.on('window-all-closed', () => app.quit());
} else {
  app.quit();
}
