'use strict';
const { PRIORITY } = require('./cli-lock');
const { explain } = require('../shared/messages');

// execute_gathering 한 번의 결과 → 루프를 계속할지
function interpretGatherResult(r) {
  const stop = (reason, extra) => ({ action: 'stop', reason, message: explain(reason), gained: 0, ...extra });
  if (!r.ok) return stop(r.kind === 'disconnected' ? 'disconnected' : (r.error || r.kind));
  const b = r.body || {};
  const gained = Number(b.gained) || 0;
  // 게임은 9분이 지나면 스스로 멈춘다. 고장이 아니므로 이어서 한다.
  if (b.error === 'timeout') return { action: 'continue', reason: 'timeout', message: '오래 걸려서 이어서 하고 있어요', gained, target: b.target, cost: b.cost };
  if (b.error) return stop(b.error, { gained, cost: b.cost, blockedBy: b.kind });
  if (b.result === 'stopped' || b.result === 'started') return stop(b.result, { gained, cost: b.cost });
  return { action: 'continue', reason: 'completed', message: '', gained, target: b.target, cost: b.cost };
}

function createGatherLoop({ cli, lock, onProgress }) {
  let state = null; // { displayName, repeat, i, gainedTotal, lastCost, stopRequested }

  function emit(extra) { onProgress({ running: true, ...state, ...extra }); }

  async function start({ displayName, repeat }) {
    if (state) throw new Error('already running');
    state = { displayName, repeat, i: 0, gainedTotal: 0, lastCost: null, stopRequested: false };
    emit({ status: 'started' });
    let reason = 'completed';
    let message = '';
    await lock.run(PRIORITY.GATHER, async () => {
      for (let i = 1; i <= repeat; i++) {
        if (state.stopRequested) { reason = 'user_stop'; break; }
        state.i = i;
        emit({ status: 'gathering' });
        const it = interpretGatherResult(await cli.run('execute_gathering', { displayName }));
        state.gainedTotal += it.gained;
        state.lastCost = it.cost || state.lastCost;
        if (state.stopRequested) { reason = 'user_stop'; break; }
        if (it.action === 'stop') { reason = it.reason; message = it.message; break; }
        emit({ status: 'iteration_done', lastMessage: it.message });
      }
    }, { long: true });
    const summary = { done: true, status: 'done', reason, message, displayName, repeat, i: state.i, gainedTotal: state.gainedTotal, lastCost: state.lastCost };
    state = null;
    onProgress({ running: false, ...summary });
    return summary;
  }

  // 잠금을 거치지 않고 stop_action을 바로 보낸다 — 진행 중인 채집을 게임에서 멈추게 하기 위해.
  // 게임이 거절해도 stopRequested 덕분에 다음 회차는 시작하지 않는다.
  async function stop() {
    if (!state) return false;
    state.stopRequested = true;
    emit({ status: 'stopping' });
    const r = await cli.run('stop_action');
    if (!r.ok && state) emit({ status: 'stopping', lastMessage: STOP_LATER });
    return r.ok;
  }

  return { start, stop, isRunning: () => state !== null };
}

const STOP_LATER = '지금 하는 것까지만 하고 멈출게요';

module.exports = { STOP_LATER, interpretGatherResult, createGatherLoop };
