'use strict';
const { listOf } = require('./reader');
const { buildSnapshot, searchItems, valueItems, locateInSnapshots } = require('./item-search');

const MAX_WORTH_ROWS = 100; // 값어치 목록에 보일 줄 수. 합계는 전부 더한다.

// 찾기 화면을 열 때 한 번만 CLI를 부르고(refresh), 글자를 칠 때마다는 메모리에서 거른다(search).
function createItemService({ read, store, priceBook, now = Date.now }) {
  let live = null; // { items, job, at }
  let lastKnownJob = null;

  const jobOf = (info) => (info.ok && info.body && info.body.EnabledCombatJobDisplayName) || null;

  async function refresh() {
    const info = await read('get_my_info');
    const items = await read('get_items');
    if (!items.ok) {
      const { reason, message } = items;
      return { ok: false, reason, message, liveJob: live ? live.job : null, refreshedAt: live ? live.at : null, characters: store.all() };
    }

    const job = jobOf(info);
    const at = now();
    live = { items: listOf(items.body), job, at };

    // 직업을 못 읽으면 어느 캐릭터 것인지 알 수 없으므로 저장하지 않는다(남의 칸을 덮어쓰지 않기 위해).
    let characters = store.all();
    if (job) { lastKnownJob = job; characters = store.save(buildSnapshot({ items: live.items, job, savedAt: at })); }

    return { ok: true, liveJob: job, refreshedAt: at, characters };
  }

  // 지금 캐릭터의 물건 + 적어 둔 다른 캐릭터들의 물건
  function owners() {
    const snapshots = store.all();
    const liveJob = live ? live.job : null;
    const saved = liveJob ? snapshots.find((c) => c.job === liveJob) : null;
    return { liveItems: live ? live.items : null, liveJob, liveLabel: saved ? saved.label : null, snapshots };
  }

  // 모두 팔면 얼마쯤인지, 비싼 것부터
  async function worth() {
    const book = await priceBook.load();
    if (!book.ok) return book;
    const { rows, ...sum } = valueItems({ ...owners(), priceOf: priceBook.priceOf });
    return { ok: true, at: book.at, ...sum, rows: rows.slice(0, MAX_WORTH_ROWS) };
  }

  function search(query) {
    const who = owners();
    const { liveJob, snapshots: characters } = who;
    return {
      results: searchItems({ query, ...who }).map((r) => ({ ...r, price: priceBook.priceOf(r.displayName) })),
      liveJob,
      // 직업을 못 읽으면 저장도 못 하고, 저장된 다른 기록과 중복될 수 있어 화면에서 알린다.
      jobUnknown: !!live && !liveJob,
      refreshedAt: live ? live.at : null,
      characters,
    };
  }

  // 지금 캐릭터가 쓸 수 있는 전부: 가방 + 개인 창고 + 공용 창고
  function ownedTotals() {
    const totals = new Map();
    for (const i of live ? live.items : []) totals.set(i.DisplayName, (totals.get(i.DisplayName) || 0) + (Number(i.Count) || 0));
    return totals;
  }

  // 찾기 화면을 연 적이 없으면 live가 비어 있어 현재 직업을 모른다. 그대로 두면 내 캐릭터의
  // 지난 스냅샷이 "다른 캐릭터가 갖고 있다"로 나오므로, 직업만 가볍게 확인한다.
  async function currentJob() {
    if (live && live.job) return live.job;
    if (!lastKnownJob) lastKnownJob = jobOf(await read('get_my_info'));
    return lastKnownJob;
  }

  // 부족한 재료를 다른 캐릭터가 갖고 있는지 (저장된 기록만 본다)
  async function locate(names) {
    const snapshots = store.all();
    const job = await currentJob();
    return {
      found: locateInSnapshots({ names, snapshots, excludeJob: job }),
      // 현재 접속 캐릭터를 뺀, 참고할 수 있는 기록 수
      characterCount: snapshots.filter((s) => s.job !== job).length,
      // 직업을 못 읽어 현재 캐릭터를 제외하지 못했다면 화면에서 주의를 준다
      currentUnknown: !job,
    };
  }

  return {
    refresh,
    search,
    worth,
    locate,
    ownedTotals,
    rename: (job, label) => store.rename(job, label),
    forget: (job) => store.forget(job),
  };
}

module.exports = { createItemService };
