'use strict';
// 게임이 돌려주는 까닭 코드를 어떻게 다룰지. 화면에 보이는 문장은 shared/messages.js에 있다.

// 지금만 안 되는 것 → 조금 뒤에 다시 하면 된다.
// loading(화면이 바뀌는 중)과 not_in_field(던전 안)는 시작하기 전에 거절되므로 날개가 들지 않는다.
// blocked(게임에 열린 창)는 시작한 뒤에도 올 수 있어서, 날개가 들지 않는 받기만 다시 해 본다.
const isForNow = (reason, kind) => reason === 'loading' || reason === 'not_in_field' || (kind === 'collect' && reason === 'blocked');

// 다음 일도 할 수 없는 것 → 순서대로 하기를 전부 멈춘다. 그 밖의 것(재료가 모자람 등)은 그 일만 건너뛴다.
const STOP_ALL = new Set([
  'user_stop', 'stopped_by_user', 'stopped', 'started', 'canceled', 'blocked', 'interrupted_by_attack',
  'disconnected', 'game_off', 'option_off', 'cli_missing', 'unknown_command', 'parse_error',
  'not_enough_currency', 'cost_payment_failed', 'overweight',
]);

module.exports = { isForNow, STOP_ALL };
