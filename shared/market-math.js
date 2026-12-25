(function (root) {
  'use strict';
  // 싼 것부터 차례로 살 때 드는 값.
  // 거래소는 가장 싼 값 3개까지만 알려준다. 그보다 많이 사면 나머지 값은 알 수 없으므로
  // 추측하지 않고 complete: false로 알린다.
  function costOf(count, tiers) {
    let left = Math.max(0, Math.floor(Number(count) || 0));
    const wanted = left;
    let cost = 0;
    for (const t of tiers || []) {
      const n = Math.min(left, t.count);
      cost += n * t.price;
      left -= n;
      if (left === 0) break;
    }
    return { cost, covered: wanted - left, complete: left === 0 };
  }

  const api = { costOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MarketMath = api;
})(typeof window !== 'undefined' ? window : globalThis);
