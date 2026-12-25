(function (root) {
  'use strict';
  // CLI가 돌려주는 코드를 쉬운 말로 바꾼다. 메인 프로세스와 화면이 함께 쓴다.
  // 무엇이 안 됐는지와 어떻게 하면 되는지를 한 문장에 담는다.
  const TEXT = {
    // 연결
    disconnected: '게임과 연결이 끊겼어요',
    game_off: '게임이 꺼져 있어요',
    option_off: '게임 설정에서 AI 커넥터가 꺼져 있어요',
    cli_missing: '마비노기 모바일이 설치된 곳을 찾지 못했어요',
    parse_error: '게임이 알 수 없는 대답을 했어요. 조금 뒤에 다시 해 볼게요',
    unknown_command: '게임이 이 기능을 아직 몰라요. 게임을 업데이트해 주세요',
    busy: '캐릭터가 일하는 중이에요. 끝나면 볼 수 있어요',
    loading: '게임 화면이 바뀌는 중이에요. 잠깐만 기다려 주세요',
    // 채집·가공·제작 공통
    not_enough_currency: '정령의 날개가 모자라요',
    cost_payment_failed: '정령의 날개를 쓰지 못했어요. 다시 해 주세요',
    overweight: '가방이 너무 무거워요. 물건을 정리해 주세요',
    not_in_field: '지금 있는 곳에서는 할 수 없어요. 밖으로 나가 주세요',
    blocked: '게임 화면을 확인해 주세요. 열린 창이 있으면 닫고 다시 해 주세요',
    timeout: '시간이 너무 오래 걸려서 멈췄어요',
    canceled: '다른 일을 시작해서 멈췄어요',
    stopped_by_user: '게임에서 멈췄어요',
    not_found: '게임에서 이 이름을 찾지 못했어요',
    not_listed: '지금은 목록에 없어요. 레벨이나 도구를 확인해 주세요',
    not_available: '지금은 할 수 없어요',
    facility_not_found: '시설을 찾지 못했어요',
    component_not_found: '시설 화면을 열지 못했어요. 다시 해 주세요',
    insufficient_living_skill_level: '생활 스킬 레벨이 모자라요',
    insufficient_facility_level: '시설 레벨이 모자라요',
    insufficient_decor_score: '데코 점수가 모자라요',
    insufficient_transfer_cost: '창고에서 재료를 옮길 돈이 모자라요',
    not_enough_ingredient: '재료가 모자라요',
    ingredient_locked: '재료가 잠겨 있어요. 게임에서 잠금을 풀어 주세요',
    // 채집
    tool_missing: '도구가 없거나 다 닳았어요',
    tool_broken: '도구가 부서졌어요',
    no_route: '가는 길을 찾지 못했어요',
    required_consumable_missing: '빈 병처럼 꼭 필요한 물건을 다 썼어요',
    interrupted_by_attack: '몬스터에게 공격받아서 멈췄어요',
    started: '한 번 시작하면 계속하는 일이에요. 그만할 때는 게임에서 멈춰 주세요',
    stopped: '중간에 멈췄어요',
    invalid_state: '지금은 멈출 일이 없어요',
    // 가공
    queue_full: '시설이 가득 찼어요. 다 된 것을 먼저 받아 주세요',
    requires_user_interaction: '이건 게임에서 직접 시작해야 해요',
    no_altering: '맡긴 것이 없어요',
    no_completed_work: '받을 것이 없어요',
    no_completed_work_at_facility: '받을 것이 없어요',
    not_completed_yet: '아직 다 안 됐어요',
    // 제작
    crafting_locked: '제작 기능이 아직 열리지 않았어요',
    ambiguous_recipe: '만드는 방법이 여러 개예요. 버튼을 지우고 다시 만들어서 방법을 골라 주세요',
    invalid_count: '한 번에 만들 수 있는 횟수를 넘었어요',
    // 순서대로 하기
    empty_routine: '할 일을 하나 이상 넣어 주세요',
    // 시세
    market_locked: '거래소가 아직 열리지 않았어요',
    market_unavailable: '거래소가 쉬는 중이에요. 조금 뒤에 다시 해 주세요',
    rate_limited: '너무 빨리 눌렀어요. 잠깐만 기다려 주세요',
    ambiguous_item: '같은 이름이 여러 개라 자세한 값은 게임 거래소에서 봐 주세요',
    // 할 일
    guide_locked: '성장 가이드가 아직 열리지 않았어요',
  };

  function explain(code, { maxCount } = {}) {
    if (code === 'invalid_count' && maxCount) return `한 번에 ${maxCount}번까지만 만들 수 있어요`;
    // 모르는 코드가 와도 CLI의 영어 문장을 그대로 띄우지 않는다. 코드만 작게 남긴다.
    return TEXT[code] || `잘 안 됐어요. 조금 뒤에 다시 해 주세요 (${code})`;
  }

  const api = { TEXT, explain };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Messages = api;
})(typeof window !== 'undefined' ? window : globalThis);
