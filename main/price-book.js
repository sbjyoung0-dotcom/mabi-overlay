'use strict';
const { GEAR_SLOTS } = require('../shared/market-groups');

// 거래소의 모든 분류. 여섯 번만 물으면 전체 값을 1초 안에 받을 수 있다.
const CATEGORIES = [...GEAR_SLOTS, '아이템', '데코', '명품'];

// 거래소 전체의 "가장 싼 값" 모음. 시세, 제작 이득, 내 물건 값어치가 함께 쓴다.
function createPriceBook({ read, now = Date.now, maxAgeMs = 60_000 }) {
  let book = null;    // { at, items: Map(이름 → { category, price }) }
  let loading = null; // 여러 화면이 한꺼번에 찾아도 한 번만 묻는다

  async function fetchAll() {
    const items = new Map();
    for (const category of CATEGORIES) {
      const r = await read('get_market_prices', { category });
      if (!r.ok) return r;
      for (const row of r.body.Rows || []) {
        if (row.Star != null) continue; // 룬을 새긴 장비는 등급마다 값이 달라서 뺀다
        items.set(row.DisplayName, { category, price: (row.InStock && row.MinUnitPrice) || null });
      }
    }
    book = { at: now(), items };
    return { ok: true, ...book };
  }

  // 방금 받은 값이 있으면 그대로 쓴다. 새로 받지 못하면 아까 값이라도 준다 — 언제 것인지는 at으로 알 수 있다.
  async function load() {
    if (book && now() - book.at < maxAgeMs) return { ok: true, ...book };
    loading = loading || fetchAll().finally(() => { loading = null; });
    const r = await loading;
    return r.ok || !book ? r : { ok: true, ...book };
  }

  // price: 가장 싼 값. 거래소에 없거나 파는 사람이 없으면 null.
  const priceOf = (name) => { const x = book && book.items.get(name); return x ? x.price : null; };
  const isGear = (name) => { const x = book && book.items.get(name); return !!x && GEAR_SLOTS.includes(x.category); };

  return { load, priceOf, isGear };
}

module.exports = { CATEGORIES, createPriceBook };
