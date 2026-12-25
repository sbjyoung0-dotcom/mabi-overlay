'use strict';
const { PRIORITY } = require('./cli-lock');

function findWings(currencies) {
  const c = (currencies || []).find((x) => x.DisplayName === '정령의 날개');
  return c ? c.Amount : null;
}

// 날개 잔량 + 무게. 다른 조회와 겹치면 차례를 기다린다.
// 캐릭터가 긴 일(채집·가공 등)을 하는 중이면 몇 분을 기다려야 하므로 null을 돌려주고, 부른 쪽은 아까 값을 그대로 쓴다.
// wait: 확인창처럼 꼭 최신 값이 있어야 할 때. 긴 일이 끝날 때까지도 기다린다.
async function fetchGameStatus({ cli, lock, wait = false }) {
  if (!wait && lock.isLongBusy()) return null;
  const { cur, inv } = await lock.run(wait ? PRIORITY.MANUAL : PRIORITY.POLL,
    async () => ({ cur: await cli.run('get_currencies'), inv: await cli.run('get_inventory') }));
  return {
    wings: cur.ok ? findWings(cur.body) : null,
    weight: inv.ok && inv.body ? { current: inv.body.CurrentInventoryWeightAsDecimal, max: inv.body.MaxInventoryWeightAsDecimal } : null,
  };
}

module.exports = { findWings, fetchGameStatus };
