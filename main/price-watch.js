'use strict';
const { num } = require('../shared/friendly');

// "이 값이 되면 알려주기". 한 번 알려준 것은 지운다.
// config.priceAlerts: [{ name, below }] — below가 null이면 파는 사람이 생기기만 해도 알린다.
function createPriceWatch({ priceBook, config, notify, onChange, intervalMs = 60_000, setInterval: si = setInterval }) {
  const isHit = ({ name, below }) => {
    const price = priceBook.priceOf(name);
    return price !== null && (below === null || price <= below);
  };

  async function check() {
    if (config.get().priceAlerts.length === 0) return;
    const book = await priceBook.load();
    if (!book.ok) return;
    const alerts = config.get().priceAlerts; // 값을 받는 동안 바뀌었을 수 있다
    const hits = alerts.filter(isHit);
    if (hits.length === 0) return;
    for (const { name, below } of hits) {
      notify(below === null ? `${name}: 파는 사람이 생겼어요!` : `${name}: 값이 내려갔어요!`, `지금 가장 싼 값은 ${num(priceBook.priceOf(name))} 데카예요`);
    }
    config.set({ priceAlerts: alerts.filter((a) => !isHit(a)) });
    onChange();
  }

  return { check, start: () => { si(check, intervalMs); } };
}

module.exports = { createPriceWatch };
