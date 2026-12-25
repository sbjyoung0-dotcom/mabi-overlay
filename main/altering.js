'use strict';
const { PRIORITY } = require('./cli-lock');
const { FACILITIES } = require('../shared/facilities');

function isCompleted(w) { return w.IsCompleted === true || w.State === 'Completed'; }

function classifyFacility(name) {
  const n = name || '';
  const f = FACILITIES.find((fac) => fac.keywords.some((k) => n.includes(k)));
  return f ? f.key : 'other';
}

function groupWorks(works) {
  const groups = {};
  for (const f of FACILITIES) groups[f.key] = { key: f.key, facilityName: null, works: [], completed: [] };
  groups.other = { key: 'other', facilityName: null, works: [], completed: [] };
  for (const w of works || []) {
    const g = groups[classifyFacility(w.FacilityName || w.DisplayName)];
    g.facilityName = g.facilityName || w.FacilityName || null;
    g.works.push(w);
    if (isCompleted(w)) g.completed.push(w);
  }
  return groups;
}

function createAlteringPoller({ cli, lock, intervalMs = 3000, onUpdate, onError, setInterval: si = setInterval, clearInterval: ci = clearInterval }) {
  let timer = null;
  let running = false;

  // 주기 확인은 CLI가 바쁘면 건너뛴다. 꼭 지금 알아야 할 때(now)는 차례를 기다린다.
  async function poll({ now = false } = {}) {
    if (running) return;
    running = true;
    try {
      const ask = () => cli.run('get_altering_works');
      const p = now ? lock.run(PRIORITY.POLL, ask) : lock.tryRun(PRIORITY.POLL, ask);
      if (!p) return;
      const r = await p;
      if (r.ok && r.body && Array.isArray(r.body.works)) {
        onUpdate({ completedCount: r.body.completedCount || 0, works: r.body.works, groups: groupWorks(r.body.works), fetchedAt: Date.now() });
      } else {
        onError(r);
      }
    } finally {
      running = false;
    }
  }

  return {
    start() { if (!timer) { timer = si(() => poll(), intervalMs); poll({ now: true }); } },
    stop() { if (timer) { ci(timer); timer = null; } },
    refreshNow: () => poll({ now: true }),
  };
}

module.exports = { FACILITIES, isCompleted, classifyFacility, groupWorks, createAlteringPoller };
