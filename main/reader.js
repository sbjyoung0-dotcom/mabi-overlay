'use strict';
const { PRIORITY } = require('./cli-lock');
const { explain } = require('../shared/messages');

function failure(reason, extra) {
  return { ok: false, reason, message: explain(reason), ...extra };
}

// 조회 명령 전용. 결과를 { ok, body } 또는 { ok: false, reason, message }로 통일한다.
// 조회 명령의 오류는 종료 코드가 아니라 body.error로 오므로 여기서 함께 걸러낸다.
// 캐릭터가 긴 일을 하는 중이면 몇 분씩 기다리게 하지 않고 바로 busy를 돌려준다.
function createReader({ cli, lock }) {
  return async function read(command, body) {
    if (lock.isLongBusy()) return failure('busy');
    const r = await lock.run(PRIORITY.MANUAL, () => cli.run(command, body));
    if (!r.ok) return failure(r.kind === 'disconnected' ? (r.reason || 'disconnected') : (r.error || r.kind), { body: r.body });
    if (r.body && !Array.isArray(r.body) && r.body.error) return failure(r.body.error, { body: r.body });
    return { ok: true, body: r.body };
  };
}

// 목록은 배열 그대로 오거나 { items } 안에 들어 있다.
function listOf(body) {
  if (Array.isArray(body)) return body;
  return (body && body.items) || [];
}

module.exports = { createReader, failure, listOf };
