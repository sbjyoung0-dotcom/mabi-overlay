'use strict';

// 정해 둔 값만 돌려주는 시세 모음. { 이름: 값 } — 값이 null이면 거래소에 있지만 파는 사람이 없는 것.
function createFakePrices(prices, { category = '아이템' } = {}) {
  const items = new Map(Object.entries(prices).map(([name, price]) => [name, { category, price }]));
  return {
    load: async () => ({ ok: true, at: 5000, items }),
    priceOf: (name) => (items.has(name) ? items.get(name).price : null),
    isGear: () => category !== '아이템',
  };
}

module.exports = { createFakePrices };
