'use strict';
const { describeDone } = require('../shared/job-text');

// 받기는 금방 끝나고, 저절로 또 맡기기는 계속 되풀이되므로 알리지 않는다.
const KINDS = ['gather', 'alter', 'craft', 'routine'];
const WATCHING_MS = 10_000; // 이보다 빨리 끝났으면 아직 화면을 보고 있다

// 시킨 일이 끝나거나 중간에 안 되면 Windows 알림으로 알려준다. 직접 멈춘 것은 알리지 않는다.
function createJobNotifier({ notify, getConfig, now = Date.now }) {
  let startedAt = null;
  return function onEvent(job) {
    if (job.running) { startedAt = startedAt ?? now(); return; }
    const took = now() - (startedAt ?? now());
    startedAt = null;
    if (!KINDS.includes(job.kind) || took < WATCHING_MS || getConfig().notifyOnJobDone === false) return;
    const { tone, title, detail } = describeDone(job);
    if (tone !== 'info') notify(title, detail);
  };
}

module.exports = { WATCHING_MS, createJobNotifier };
