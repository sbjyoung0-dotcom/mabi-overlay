(function (root) {
  'use strict';
  // 평균 값은 게임이 1초에 하나씩만 알려준다. 무엇부터 물어볼지와, 그동안 화면에 뭐라고 할지를 정한다.
  const inNode = typeof module !== 'undefined' && module.exports;
  const { when } = inNode ? require('./friendly') : root.Friendly;

  const AVERAGE_MS = 30 * 60_000; // 이만큼 지나면 새로 본다. 20분 뒤에 다시 봐도 그대로일 만큼 천천히 바뀐다
  const COUNT_MS = 60 * 60_000;   // 몇 개 파는지는 금방 바뀐다 → 이만큼 지난 것은 새로 볼 때까지 숨긴다

  // 줄 하나: { name, price, seen: { at, average, … } | null }. 파는 사람이 없으면(price가 null) 묻지 않는다.
  const isKnown = (r) => r.price === null || !!r.seen;
  const isOld = (r, now) => r.price !== null && !!r.seen && now - r.seen.at >= AVERAGE_MS;

  // 보고 있는 묶음(shown)의 모르는 것 → 그중 오래된 것 → 다른 묶음(all)의 모르는 것
  function nextToAsk(shown, all, now) {
    return shown.find((r) => !isKnown(r)) || shown.find((r) => isOld(r, now)) || all.find((r) => !isKnown(r)) || null;
  }

  // 오늘 본 평균을 새로 볼 때는 조용히 한다. 어제나 그 전 것이면 지금 값으로 착각하지 않게 알려준다.
  function progressText(shown, now) {
    const known = shown.filter(isKnown).length;
    if (known < shown.length) return `평균 값을 하나씩 알아보고 있어요 (${known}/${shown.length})\n처음 한 번만 하면 다음부터는 바로 보여요`;
    const oldest = Math.min(...shown.filter((r) => isOld(r, now)).map((r) => r.seen.at));
    if (!Number.isFinite(oldest) || new Date(oldest).toDateString() === new Date(now).toDateString()) return null;
    return `평균은 ${when(oldest, now)}에 본 값이에요. 새로 보고 있어요`;
  }

  const showsCount = (r, now) => !!r.seen && now - r.seen.at < COUNT_MS;

  const api = { nextToAsk, progressText, showsCount };
  if (inNode) module.exports = api;
  else root.Averages = api;
})(typeof window !== 'undefined' ? window : globalThis);
