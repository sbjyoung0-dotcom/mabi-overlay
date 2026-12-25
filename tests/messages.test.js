'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { TEXT, explain } = require('../shared/messages');

// 게임이 설명서(CAPABILITIES)에 적어 둔 실행 명령의 오류 코드. 게임이 업데이트되면 여기에 더한다.
const CODES = {
  execute_gathering: ['not_found', 'no_route', 'insufficient_living_skill_level', 'overweight', 'tool_missing', 'tool_broken',
    'required_consumable_missing', 'not_in_field', 'blocked', 'timeout', 'canceled', 'interrupted_by_attack', 'not_enough_currency', 'cost_payment_failed'],
  execute_altering: ['not_found', 'not_available', 'requires_user_interaction', 'queue_full', 'insufficient_facility_level', 'not_enough_ingredient',
    'ingredient_locked', 'insufficient_transfer_cost', 'blocked', 'overweight', 'not_in_field', 'facility_not_found', 'component_not_found', 'timeout', 'canceled'],
  complete_altering_work: ['no_altering', 'no_completed_work', 'not_found', 'no_completed_work_at_facility', 'not_completed_yet', 'blocked', 'overweight', 'not_in_field', 'facility_not_found'],
  execute_crafting: ['crafting_locked', 'not_found', 'not_available', 'ambiguous_recipe', 'invalid_count', 'insufficient_living_skill_level', 'insufficient_facility_level',
    'insufficient_decor_score', 'not_enough_ingredient', 'ingredient_locked', 'insufficient_transfer_cost', 'blocked', 'overweight', 'not_in_field', 'facility_not_found'],
  stop_action: ['invalid_state', 'timeout'],
  market: ['market_locked', 'market_unavailable', 'rate_limited', 'not_found', 'ambiguous_item'],
  guide: ['guide_locked'],
  connection: ['loading', 'game_off', 'option_off', 'cli_missing', 'parse_error', 'disconnected', 'unknown_command'],
};

for (const [command, codes] of Object.entries(CODES)) {
  test(`${command}: 모든 오류 코드에 쉬운 말이 있다`, () => {
    for (const code of codes) assert.ok(TEXT[code], code);
  });
}

test('쉬운 말에는 영어나 어려운 말이 섞이지 않는다', () => {
  for (const [code, text] of Object.entries(TEXT)) {
    assert.doesNotMatch(text.replace('AI 커넥터', ''), /[A-Za-z]/, code);
    assert.doesNotMatch(text, /큐|관통|폴링|미해금|이송/, code);
  }
});

test('모르는 코드는 한글 문장에 코드만 붙인다', () => {
  assert.equal(explain('brand_new_code'), '잘 안 됐어요. 조금 뒤에 다시 해 주세요 (brand_new_code)');
});

test('횟수 제한은 최대 횟수를 알려준다', () => {
  assert.equal(explain('invalid_count', { maxCount: 5 }), '한 번에 5번까지만 만들 수 있어요');
  assert.equal(explain('invalid_count'), TEXT.invalid_count);
});
