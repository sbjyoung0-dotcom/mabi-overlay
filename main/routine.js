'use strict';
const { failure } = require('./reader');
const { isCompleted, groupWorks } = require('./altering');
const { isForNow, STOP_ALL } = require('./reasons');

const CHECK_MS = 5000;  // 가공이 다 됐는지 다시 보는 간격
const MAX_MISSES = 12;  // 기다리는 동안 이만큼 잇달아 못 읽으면(약 1분) 연결이 끊긴 것으로 본다
const SETTLE_MS = 1500; // 다시 시킨 일이 이만큼 거절되지 않으면 정말 시작한 것이다

// 정해 둔 일을 차례대로 하나씩 시킨다: 모으기 → 맡기기 → (다 되면) 받기 → 만들기 …
// run[kind](step) → { ok, reason, message }. 한 가지 일을 끝까지 하고 결과를 돌려준다.
// getWorks() → { ok, works }. 지금 가공 시설에 들어 있는 것.
function createRoutine({ run, getWorks, onProgress, checkMs = CHECK_MS, settleMs = SETTLE_MS }) {
  // step: 지금 하는 일의 진행 상황, waiting: 가공이 다 되길 기다리는 칸 수, hold: 지금만 안 되는 까닭
  let job = null; // { name, steps, laps, lap, index, step, waiting, hold, stopRequested, wake }

  function emit() {
    const { name, steps, laps, lap, index, step, waiting, hold, stopRequested } = job;
    onProgress({ running: true, name, steps, laps, lap, index, step, waiting, hold, stopping: stopRequested });
  }

  const pause = (ms) => new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    job.wake = () => { clearTimeout(timer); resolve(); };
  });

  // 던전 안에 있는 것처럼 지금만 안 되는 것이면, 될 때까지 기다렸다가 다시 시킨다.
  async function attempt(kind, step) {
    for (;;) {
      const started = setTimeout(() => { if (job && job.hold) { job.hold = null; emit(); } }, settleMs);
      const r = await run[kind](step);
      clearTimeout(started);
      if (r.ok || job.stopRequested || !isForNow(r.reason, kind)) { job.hold = null; return r; }
      if (job.hold !== r.reason) { job.hold = r.reason; job.step = null; emit(); }
      await pause(checkMs);
      if (job.stopRequested) return failure('user_stop');
    }
  }

  // names가 하나도 남김없이 다 될 때까지 기다린다. 기다리는 동안 캐릭터는 자유롭다.
  async function waitFor(names) {
    let misses = 0;
    while (!job.stopRequested) {
      const r = await getWorks();
      if (r.ok) {
        misses = 0;
        job.waiting = r.works.filter((w) => !isCompleted(w) && names.has(w.DisplayName)).length;
        if (job.waiting === 0) return r;
      } else if (++misses >= MAX_MISSES) return r;
      emit();
      await pause(checkMs);
    }
    return failure('user_stop');
  }

  // 앞에서 맡긴 것(names)이 다 되면, 다 된 것이 있는 시설을 돌며 받는다.
  // 앞에서 맡긴 것이 없으면 기다리지 않고 지금 다 된 것만 받는다.
  async function collectAll(names) {
    const r = await waitFor(names);
    if (!r.ok) return r;
    let idle = true;
    for (const { completed } of Object.values(groupWorks(r.works))) {
      if (completed.length === 0) continue;
      if (job.stopRequested) return failure('user_stop');
      const got = await attempt('collect', { displayName: completed[0].DisplayName });
      if (!got.ok && got.reason !== 'no_completed_work_at_facility') return got; // 그 사이 직접 받아 갔으면 문제가 아니다
      idle = false;
    }
    names.clear();
    return { ok: true, idle };
  }

  // 끝까지 돌고 { reason, message, done, problems }를 돌려준다.
  async function runAll({ steps, laps }) {
    const ordered = new Set(); // 맡겼지만 아직 받지 않은 것
    const problems = [];       // 건너뛴 일. 바퀴마다 똑같이 안 된 것은 한 번만 적는다.
    let done = 0;
    const end = (reason, message = '') => ({ reason, message, done, problems });

    for (let lap = 1; lap <= laps; lap++) {
      let worked = false;
      for (const [index, step] of steps.entries()) {
        Object.assign(job, { lap, index, step: null, waiting: 0, hold: null });
        emit();
        const r = step.kind === 'collect' ? await collectAll(ordered) : await attempt(step.kind, step);
        if (step.kind === 'alter') ordered.add(step.displayName);
        if (job.stopRequested) return end('user_stop');
        if (r.ok) { done += 1; worked = worked || !r.idle; continue; }
        if (STOP_ALL.has(r.reason)) return end(r.reason, r.message);
        const { kind, displayName = null } = step;
        if (!problems.some((p) => p.kind === kind && p.displayName === displayName && p.message === r.message)) problems.push({ kind, displayName, message: r.message });
      }
      // 한 바퀴를 도는 동안 안 된 것뿐이면 더 돌아도 똑같다
      if (!worked && problems.length) return end('nothing_done', problems.at(-1).message);
    }
    return end('completed');
  }

  async function start({ name, steps, laps }) {
    if (job) throw new Error('already running');
    job = { name, steps, laps, lap: 1, index: 0, step: null, waiting: 0, hold: null, stopRequested: false, wake: () => {} };
    let result;
    try { result = await runAll({ steps, laps }); } finally { job = null; }
    const summary = { running: false, name, steps, laps, ...result };
    onProgress(summary);
    return summary;
  }

  return {
    start,
    isRunning: () => job !== null,
    // 하고 있는 일(채집 등)이 보낸 진행 상황을 이 순서의 진행 상황에 끼워 넣는다.
    // 다시 시켜 보는 중(hold)에는 곧 거절될 수 있으므로 화면을 바꾸지 않는다.
    tell(step) { if (job && step.running) { job.step = step; if (!job.hold) emit(); } },
    // 다음 일로 넘어가지 않게 한다. 지금 하는 일을 멈추는 것은 부르는 쪽이 한다.
    stop() { if (!job) return; job.stopRequested = true; job.wake(); emit(); },
  };
}

module.exports = { MAX_MISSES, createRoutine };
