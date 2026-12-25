'use strict';
const { failure } = require('./reader');
const { createRoutine } = require('./routine');
const { clampAmount, cleanRoutine } = require('../shared/job-kinds');

// 캐릭터가 직접 움직이는 일은 한 번에 하나만 한다.
// 화면은 일의 종류와 횟수만 말하고, 어떤 명령으로 하는지는 여기서 정한다.
// onEvent({ kind, running, ... }): 진행 상황과 결과. 순서대로 하는 중이면 kind는 'routine' 하나로 모인다.
function createJobs({ gather, alterQueue, craftRunner, getWorks, onEvent = () => {}, onSettled = () => {}, checkMs }) {
  const result = (ok, reason, message) => ({ ok, reason, message });
  const run = {
    gather: ({ displayName, amount }) => gather.start({ displayName, repeat: clampAmount('gather', amount) })
      .then((r) => result(r.reason === 'completed', r.reason, r.message)),
    alter: ({ displayName, amount }) => alterQueue.enqueue({ displayName, count: clampAmount('alter', amount) })
      .then((r) => result(!r.stoppedReason, r.stoppedReason, r.stoppedMessage)),
    craft: ({ displayName, variant, amount }) => craftRunner.run({ displayName, variant, craftCount: clampAmount('craft', amount) }),
    collect: ({ displayName }) => alterQueue.collect({ displayName }),
  };
  const routine = createRoutine({ run, getWorks, checkMs, onProgress: (p) => onEvent({ kind: 'routine', ...p }) });
  const runner = () => [gather, craftRunner, alterQueue].find((r) => r.isRunning()) || null;
  const isRunning = () => routine.isRunning() || runner() !== null;

  // 끝날 때까지 기다리지 않는다. 진행 상황은 onEvent로 따로 간다.
  function start({ kind, ...job }) {
    if (isRunning()) return failure('busy');
    let work;
    if (kind === 'routine') {
      const clean = cleanRoutine(job);
      if (clean.steps.length === 0) return failure('empty_routine');
      work = routine.start(clean);
    } else work = run[kind](job);
    work.catch(() => {}).then(onSettled);
    return { ok: true };
  }

  async function stop() {
    routine.stop();
    const r = runner();
    return r ? r.stop() : false;
  }

  // 채집·가공·제작이 보내는 진행 상황
  function report(kind, progress) {
    if (routine.isRunning()) routine.tell({ kind, ...progress });
    else onEvent({ kind, ...progress });
  }

  return { start, stop, report, isRunning, isRoutineRunning: routine.isRunning };
}

module.exports = { createJobs };
