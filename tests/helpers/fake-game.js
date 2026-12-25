'use strict';
const { createCli } = require('../../main/cli');
const { createLock } = require('../../main/cli-lock');
const { createReader } = require('../../main/reader');
const { createFakeSpawn } = require('./fake-spawn');

// 명령 이름 → 응답(객체 또는 (body) => 객체). 객체는 JSON으로 바꿔 stdout에 싣는다.
function createFakeGame(answers) {
  const { spawn, calls } = createFakeSpawn((command, bodyArg) => {
    const answer = answers[command];
    if (answer === undefined) return { stdout: '{"error":"unknown_command"}', exitCode: 4 };
    const sent = bodyArg && bodyArg.startsWith('base64:') ? Buffer.from(bodyArg.slice(7), 'base64').toString('utf8') : bodyArg;
    const value = typeof answer === 'function' ? answer(sent ? JSON.parse(sent) : undefined) : answer;
    return value.exitCode || value.wait ? { stdout: JSON.stringify(value.body || {}), ...value } : { stdout: JSON.stringify(value) };
  });
  const cli = createCli({ cliPath: 'X:\\cli.exe', spawn });
  const lock = createLock();
  const bodies = (command) => calls.filter((c) => c.command === command)
    .map((c) => JSON.parse(c.bodyArg.startsWith('base64:') ? Buffer.from(c.bodyArg.slice(7), 'base64').toString('utf8') : c.bodyArg));
  return { cli, lock, calls, bodies, read: createReader({ cli, lock }) };
}

module.exports = { createFakeGame };
