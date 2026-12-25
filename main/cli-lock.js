'use strict';

// CLI는 한 번에 하나만. 숫자가 낮을수록 먼저 실행된다.
const PRIORITY = { GATHER: 0, MANUAL: 1, AUTO: 2, POLL: 3 };

function createLock() {
  let current = null;   // { priority, long }
  const queue = [];     // { priority, long, fn, resolve, reject, seq }
  let seq = 0;

  function next() {
    if (current || queue.length === 0) return;
    queue.sort((a, b) => a.priority - b.priority || a.seq - b.seq);
    const job = queue.shift();
    current = { priority: job.priority, long: job.long };
    (async () => {
      try {
        const result = await job.fn();
        current = null;
        next();
        job.resolve(result);
      } catch (err) {
        current = null;
        next();
        job.reject(err);
      }
    })();
  }

  // long: 캐릭터가 직접 움직이는 일(채집·가공·제작·받기). 몇 분씩 걸릴 수 있다.
  function run(priority, fn, { long = false } = {}) {
    return new Promise((resolve, reject) => {
      queue.push({ priority, long, fn, resolve, reject, seq: seq++ });
      next();
    });
  }

  function tryRun(priority, fn) {
    if (current || queue.length > 0) return null;
    return run(priority, fn);
  }

  return {
    run,
    tryRun,
    isBusy: () => current !== null,
    busyPriority: () => (current ? current.priority : null),
    // 지금 조회를 부탁하면 한참 기다려야 하는지. 먼저 실행될 긴 일이 줄 서 있어도 그렇다.
    isLongBusy: () => (current !== null && current.long) || queue.some((j) => j.long && j.priority <= PRIORITY.MANUAL),
  };
}

module.exports = { PRIORITY, createLock };
