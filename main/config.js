'use strict';
const fs = require('node:fs');
const path = require('node:path');

const VERSION = 2;

const DEFAULTS = Object.freeze({
  version: VERSION,
  gatherFavorites: [],   // [{ displayName, repeat }]
  alterFavorites: [],    // [{ displayName, count, autoRequeue, collectThreshold }]
  craftFavorites: [],    // [{ displayName, variant?, craftCount }]
  priceAlerts: [],       // 이 값이 되면 알려주기 [{ name, below }] — below가 null이면 파는 사람이 생기면
  routines: [],          // 순서대로 하기 [{ name, laps, steps: [{ kind, displayName, variant?, amount }] }]
  visibleFacilities: { metal: true, wood: true, leather: true, cloth: true, medicine: true, food: true },
  visibleWidgets: { routine: true, gather: true, alter: true, craft: true }, // 홈 화면에 보일 묶음
  panel: { x: 24, y: 24 }, // 창의 왼쪽 위 자리 (모니터 기준)
  compact: false,          // 작게 줄인 상태인지
  theme: 'dark',           // 'dark' | 'light'
  size: 'normal',          // 'small' | 'normal' | 'large'
  locked: false,           // 끌어도 움직이지 않게
  notifyOnComplete: true,  // 가공이 끝나면 Windows 알림
  notifyOnJobDone: true,   // 시킨 일(채집·제작·순서대로 하기)이 끝나면 Windows 알림
  hideTipSeen: false,      // 숨긴 뒤 다시 여는 방법을 한 번 알려줬는지
  displayId: null,         // 띄울 모니터 (null = 주 모니터)
  displayBounds: null,     // 그 모니터의 좌표 — 다시 연결해 id가 바뀌어도 같은 모니터를 찾기 위해
  autoSpentWings: { date: null, amount: 0 },
});

function clone(v) { return JSON.parse(JSON.stringify(v)); }

// v0.3까지는 위젯이 네 개였다 → 가공 현황이 있던 자리에 새 창을 둔다.
// 옛 positions·layout은 지우지 않는다. v0.3으로 되돌려도 위젯 자리가 남아 있다.
function migrate(saved) {
  if (saved.version >= VERSION) return saved;
  const old = saved.positions && saved.positions.altering;
  return {
    ...saved, version: VERSION, locked: false,
    notifyOnJobDone: saved.notifyOnComplete !== false, // 알림을 꺼 둔 사람에게 새 알림을 켜 주지 않는다
    ...(old ? { panel: { x: old.x, y: old.y } } : {}),
  };
}

function createConfig({ filePath, fsImpl = fs }) {
  let data = clone(DEFAULTS);
  try {
    data = { ...clone(DEFAULTS), ...migrate(JSON.parse(fsImpl.readFileSync(filePath, 'utf8'))) };
  } catch { /* 파일 없음 또는 깨짐 → 기본값 */ }

  function save() {
    fsImpl.mkdirSync(path.dirname(filePath), { recursive: true });
    fsImpl.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
  }

  return {
    filePath,
    get: () => clone(data),
    set(patch) { data = { ...data, ...clone(patch) }; save(); return clone(data); },
  };
}

module.exports = { VERSION, DEFAULTS, createConfig };
