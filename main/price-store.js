'use strict';
const fs = require('node:fs');
const path = require('node:path');

// 알아본 자세한 값(평균 등)을 적어 두는 파일. 게임이 1초에 하나씩만 알려주므로, 껐다 켜도 처음부터 다시 묻지 않게 한다.
function createPriceStore({ filePath, fsImpl = fs, now = Date.now }) {
  // 이름 → { at, lowest, highest, average, tiers }
  function load() {
    try {
      const { details } = JSON.parse(fsImpl.readFileSync(filePath, 'utf8'));
      return new Map(Object.entries(details).filter(([, d]) => d.at <= now())); // 컴퓨터 시계가 틀렸을 때 적은 값은 버린다
    } catch { return new Map(); } // 파일이 없거나 깨졌으면 처음부터
  }

  function save(details) {
    try {
      fsImpl.mkdirSync(path.dirname(filePath), { recursive: true });
      fsImpl.writeFileSync(filePath, JSON.stringify({ version: 1, details: Object.fromEntries(details) }), 'utf8');
    } catch { /* 적어 두지 못해도 지금 보는 데는 문제가 없다 */ }
  }

  return { load, save };
}

module.exports = { createPriceStore };
