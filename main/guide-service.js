'use strict';

// 이 두 곳은 남은 횟수 대신 들고 있는 입장 재료 수를 준다 (get_growth_guide 설명에 적혀 있다).
const ENTRY_ITEM = { '던전과 사냥터': '은동전', '심층 던전': '마족 공물' };

function toEntry(c) {
  return {
    name: c.Target,
    done: c.IsCompleted === true,
    locked: c.IsUnlocked === false,
    hint: c.UnlockHint || null,
    remaining: c.RemainingCount ?? null,
    max: c.MaxCount ?? null,
    entryItem: c.OwnedAmount == null ? null : { name: ENTRY_ITEM[c.Target] || '입장 재료', count: c.OwnedAmount },
  };
}

// 할 것 → 다 한 것 → 잠긴 것. 잠긴 것은 개수에서 뺀다.
function group(contents, dayType) {
  const rank = (e) => (e.locked ? 2 : e.done ? 1 : 0);
  const list = contents.filter((c) => c.DayType === dayType).map(toEntry);
  const open = list.filter((e) => !e.locked);
  return {
    list: list.map((e, i) => [e, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(([e]) => e),
    done: open.filter((e) => e.done).length,
    total: open.length,
  };
}

function createGuideService({ read }) {
  async function get() {
    const r = await read('get_growth_guide');
    if (!r.ok) return { ...r, hint: (r.body && r.body.unlockHint) || null };
    const contents = r.body.Contents || [];
    return { ok: true, daily: group(contents, 'Daily'), weekly: group(contents, 'Weekly') };
  }
  return { get };
}

module.exports = { createGuideService };
