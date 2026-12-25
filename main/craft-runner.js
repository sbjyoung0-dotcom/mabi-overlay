'use strict';
const { PRIORITY } = require('./cli-lock');
const { STOP_LATER } = require('./gather-loop');
const { explain } = require('../shared/messages');

// 제작은 가공과 달리 큐가 없다. execute_crafting 한 번이 이동·제작·수령까지 끝내고,
// craftCount로 여러 번 제작해도 정령의 날개는 호출당 5개만 든다.
function interpretCraftResult(r) {
  const fail = (reason, extra = {}) => ({ ok: false, reason, message: explain(reason, extra), ...extra });
  if (!r.ok) {
    const maxCount = r.body && r.body.maxCount;
    return fail(r.kind === 'disconnected' ? 'disconnected' : (r.error || r.kind), maxCount ? { maxCount } : {});
  }
  const b = r.body || {};
  if (b.error) return fail(b.error, { cost: b.cost, ...(b.maxCount ? { maxCount: b.maxCount } : {}), ...(b.kind ? { blockedBy: b.kind } : {}) });
  // 사용자가 게임에서 직접 끝낸 것은 오류가 아니다(새로 만들어진 것도 없다).
  if (b.result === 'stopped_by_user') return fail('stopped_by_user', { cost: b.cost });
  return {
    ok: true, reason: 'completed', message: '',
    craftCount: b.craftCount, rewards: b.rewards, criticalRewards: b.criticalRewards, cost: b.cost,
  };
}

function createCraftRunner({ cli, lock, onProgress }) {
  let running = null; // { displayName, craftCount, stopRequested }

  // variant: 같은 이름의 제작법이 여러 개일 때 어느 것인지 (get_craftable_items의 Variant)
  async function run({ displayName, variant = null, craftCount }) {
    if (running) throw new Error('already running');
    running = { displayName, craftCount };
    onProgress({ running: true, displayName, craftCount, status: 'crafting' });
    const body = { displayName, ...(variant == null ? {} : { variant }), craftCount };
    try {
      const it = interpretCraftResult(await lock.run(
        PRIORITY.MANUAL, () => (running.stopRequested ? { kind: 'user_stop' } : cli.run('execute_crafting', body)), { long: true },
      ));
      const stopped = running.stopRequested && !it.ok ? { reason: 'user_stop', message: '' } : {};
      const summary = { running: false, displayName, craftCount, status: 'done', ...it, ...stopped };
      running = null;
      onProgress(summary);
      return summary;
    } finally {
      running = null;
    }
  }

  async function stop() {
    if (!running) return false;
    running.stopRequested = true;
    const { displayName, craftCount } = running;
    onProgress({ running: true, displayName, craftCount, status: 'stopping' });
    const r = await cli.run('stop_action');
    if (!r.ok && running) onProgress({ running: true, displayName, craftCount, status: 'stopping', lastMessage: STOP_LATER });
    return r.ok;
  }

  return { run, stop, isRunning: () => running !== null };
}

module.exports = { interpretCraftResult, createCraftRunner };
