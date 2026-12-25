'use strict';
const { PRIORITY } = require('./cli-lock');
const { isCompleted } = require('./altering');
const { STOP_LATER } = require('./gather-loop');
const { isForNow } = require('./reasons');
const { explain } = require('../shared/messages');
const { WINGS_PER_CALL } = require('../shared/job-kinds');

// execute_altering / complete_altering_work 결과 해석
function interpretAlterResult(r) {
  const fail = (reason, extra) => ({ ok: false, reason, message: explain(reason), ...extra });
  if (!r.ok) return fail(r.error || r.kind);
  const b = r.body || {};
  if (b.error) return fail(b.error, { cost: b.cost });
  // 시설로 가는 길에 게임에서 멈추면 오류 없이 이 결과가 온다. 맡기거나 받은 것이 아니다.
  if (b.result === 'stopped_by_user') return fail('stopped_by_user', { cost: b.cost });
  return { ok: true, result: b.result, cost: b.cost, collected: b.collected };
}

// 아이템별 threshold(1~7, 기본 1) 클램프 — 즐겨찾기에 값이 없거나 범위 밖이면 기본값
function clampThreshold(v) { return Math.max(1, Math.min(7, Number(v) || 1)); }

// 완료 k건, 미완료(pending) 건, threshold를 보고 지금 수령할지 결정하는 순수 함수
// - k가 threshold 이상이면 수령
// - threshold 미달이라도 더 완료될 게 없으면(pending === 0) 수령
function shouldCollect({ completed, pending, threshold }) {
  return completed >= threshold || (completed > 0 && pending === 0);
}

function todayKey(nowMs) {
  const d = new Date(nowMs);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// 자동 재가공으로 쓴 날개를 오늘 기준으로 누적 (자정 리셋)
function addAutoSpent(config, amount, nowMs) {
  const cur = config.get().autoSpentWings || { date: null, amount: 0 };
  const date = todayKey(nowMs);
  const next = cur.date === date ? { date, amount: cur.amount + amount } : { date, amount };
  config.set({ autoSpentWings: next });
  return next;
}

function createAlterQueue({
  cli, lock, config, onProgress = () => {}, onCollect = () => {}, onAutoEvent = () => {},
  now = Date.now, retryMs = 60_000, maxFailures = 3,
}) {
  let autoPaused = false;
  let active = null; // 지금 하는 일 { auto, stopRequested, tell } — 맡기기·받기·자동 중 하나만
  const itemState = {}; // displayName → { failures, retryAfter }

  // 한 번에 하나만 돌게 하고, 멈추기 요청을 받을 자리를 만든다.
  async function track(job, work) {
    active = job;
    try { return await work(job); } finally { active = null; }
  }

  async function enqueue({ displayName, count }) {
    if (active) throw new Error('already running');
    let registered = 0; let stoppedReason = null; let stoppedMessage = null; let lastCost = null;
    const tell = (extra) => onProgress({ running: true, displayName, count, registered, ...extra });
    return track({ stopRequested: false, tell }, async (job) => {
      tell();
      await lock.run(PRIORITY.MANUAL, async () => {
        for (let i = 0; i < count; i++) {
          if (job.stopRequested) { stoppedReason = 'user_stop'; break; }
          const it = interpretAlterResult(await cli.run('execute_altering', { displayName }));
          if (!it.ok) {
            stoppedReason = job.stopRequested ? 'user_stop' : it.reason;
            stoppedMessage = job.stopRequested ? null : it.message;
            break;
          }
          registered++;
          lastCost = it.cost || lastCost;
          tell();
        }
      }, { long: true });
      const summary = { running: false, displayName, count, registered, stoppedReason, stoppedMessage, lastCost };
      onProgress(summary);
      return summary;
    });
  }

  // 시설 한 곳에서 다 된 것을 모두 받는다. displayName은 어느 시설인지 고르는 데만 쓰인다.
  async function collect({ displayName }) {
    if (active) throw new Error('already running');
    const tell = (extra) => onCollect({ running: true, displayName, ...extra });
    return track({ stopRequested: false, tell }, async (job) => {
      tell();
      const it = interpretAlterResult(await lock.run(
        PRIORITY.MANUAL, () => (job.stopRequested ? { kind: 'user_stop' } : cli.run('complete_altering_work', { displayName })), { long: true },
      ));
      const stopped = job.stopRequested && !it.ok ? { reason: 'user_stop', message: '' } : {};
      const summary = { running: false, displayName, ...it, ...stopped };
      onCollect(summary);
      return summary;
    });
  }

  // 여러 번 실패하면 자동을 끈다. 껐는지를 돌려준다.
  // 던전 안에 있는 것처럼 지금만 안 되는 것은 세지 않는다 — 던전을 도는 동안 자동이 꺼지면 안 된다.
  function failItem(displayName, { reason, message }, kind) {
    const s = itemState[displayName] || { failures: 0, retryAfter: 0 };
    if (!isForNow(reason, kind)) s.failures += 1;
    s.retryAfter = now() + retryMs;
    itemState[displayName] = s;
    if (s.failures < maxFailures) {
      onAutoEvent({ type: 'paused', displayName, message, retryAfter: s.retryAfter });
      return false;
    }
    const favs = config.get().alterFavorites.map((f) => (f.displayName === displayName ? { ...f, autoRequeue: false } : f));
    config.set({ alterFavorites: favs });
    s.failures = 0;
    onAutoEvent({ type: 'disabled', displayName, message });
    return true;
  }

  // 폴링 결과에서 자동으로 받을 시설을 고른다 → [{ 아이템 이름: 완료 건수 }]
  function pickAutoTargets(update) {
    const favByName = new Map(config.get().alterFavorites.filter((f) => f.autoRequeue).map((f) => [f.displayName, f]));
    if (favByName.size === 0) return [];
    const t = now();
    const targets = [];
    for (const g of Object.values(update.groups)) {
      const items = {};
      for (const w of g.completed) {
        if (!favByName.has(w.DisplayName)) continue;
        const s = itemState[w.DisplayName];
        if (s && s.retryAfter > t) continue;
        items[w.DisplayName] = (items[w.DisplayName] || 0) + 1;
      }
      // 같은 시설 안에서 대상 아이템의 미완료 건수 — 더 완료될 게 남았는지 판단
      const pending = {};
      for (const w of g.works) {
        if (isCompleted(w) || !items[w.DisplayName]) continue;
        pending[w.DisplayName] = (pending[w.DisplayName] || 0) + 1;
      }
      const triggered = Object.entries(items).some(([name, k]) => shouldCollect({
        completed: k, pending: pending[name] || 0, threshold: clampThreshold(favByName.get(name).collectThreshold),
      }));
      if (triggered) targets.push(items);
    }
    return targets;
  }

  // 자동: 시설 단위로 한 번만 받고 → 아이템별로 같은 수만큼 다시 맡긴다
  async function handleWorksUpdate(update) {
    if (autoPaused || active) return;
    const targets = pickAutoTargets(update);
    if (targets.length === 0) return;

    const done = { collected: 0, requeued: 0, problems: [] };
    const problem = (displayName, message, disabled = false) => done.problems.push({ displayName, message, disabled });
    let current = {};
    const tell = (extra) => onAutoEvent({ type: 'stopping', ...current, ...extra });

    await track({ auto: true, stopRequested: false, tell }, async (job) => {
      // 게임에서 직접 멈췄다면 캐릭터가 다시 움직이지 않게 자동 전체를 쉰다.
      const isStopped = (it) => {
        if (!it.ok && it.reason === 'stopped_by_user') { job.stopRequested = true; autoPaused = true; }
        return job.stopRequested;
      };
      await lock.run(PRIORITY.AUTO, async () => {
        for (const items of targets) {
          if (job.stopRequested) return;
          const names = Object.keys(items);
          const totalCount = names.reduce((sum, n) => sum + items[n], 0);
          current = { displayName: names[0], count: totalCount };
          onAutoEvent({ type: 'collecting', ...current });
          // 시설 단위로 한 번만 수령 — 같은 시설의 다른 아이템까지 함께 수령된다
          const col = interpretAlterResult(await cli.run('complete_altering_work', { displayName: names[0] }));
          if (!col.ok) {
            if (isStopped(col)) return;
            if (col.reason === 'no_completed_work_at_facility') {
              // 다른 곳(수동/타 도구)이 이미 수령했다는 뜻 — 실패로 세지 않는다
              onAutoEvent({ type: 'skipped', displayName: names[0], message: col.message });
              continue;
            }
            for (const name of names) problem(name, col.message, failItem(name, col, 'collect'));
            continue;
          }
          done.collected += Number(col.collected) || totalCount;
          for (const [displayName, count] of Object.entries(items)) {
            let ok = true;
            for (let i = 0; i < count; i++) {
              if (job.stopRequested) return;
              const it = interpretAlterResult(await cli.run('execute_altering', { displayName }));
              if (!it.ok) {
                if (isStopped(it)) return;
                // 시설이 가득 찬 건 일시적이다(받으면 풀린다) → 실패로 세어 자동을 끄지 않는다.
                if (it.reason === 'queue_full') { onAutoEvent({ type: 'skipped', displayName, message: it.message }); problem(displayName, it.message); }
                else problem(displayName, it.message, failItem(displayName, it, 'alter'));
                ok = false;
                break;
              }
              done.requeued += 1;
              const autoSpentWings = addAutoSpent(config, WINGS_PER_CALL, now());
              current = { displayName, index: i + 1, count };
              onAutoEvent({ type: 'requeued', ...current, autoSpentWings });
            }
            if (ok) itemState[displayName] = { failures: 0, retryAfter: 0 };
          }
        }
      }, { long: true });
    });
    onAutoEvent({ type: 'finished', ...done, autoPaused });
  }

  // 지금 하는 일을 멈춘다. 자동으로 하던 일이면 자동도 쉰다(그러지 않으면 곧바로 다시 움직인다).
  async function stop() {
    if (!active) return false;
    const job = active;
    job.stopRequested = true;
    if (job.auto) autoPaused = true;
    job.tell({ stopping: true });
    const r = await cli.run('stop_action');
    if (!r.ok && active === job) job.tell({ stopping: true, note: STOP_LATER });
    return r.ok;
  }

  return {
    enqueue,
    collect,
    handleWorksUpdate,
    stop,
    isRunning: () => active !== null,
    pauseAuto: (v) => { autoPaused = !!v; },
    isAutoPaused: () => autoPaused,
  };
}

module.exports = { interpretAlterResult, addAutoSpent, clampThreshold, shouldCollect, createAlterQueue };
