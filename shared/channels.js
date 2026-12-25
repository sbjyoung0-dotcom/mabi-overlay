(function (root) {
  'use strict';
  const CH = {
    // 화면 → 메인 (invoke)
    CONFIG_GET: 'config:get',
    CONFIG_SET: 'config:set',
    CHOICES: 'job:choices',          // 고를 수 있는 채집·가공·제작 목록
    JOB_CHECK: 'job:check',          // 시작 전 확인 (날개, 재료)
    JOB_START: 'job:start',          // 채집·가공·제작·받기 시작
    JOB_STOP: 'job:stop',
    AUTO_PAUSE: 'auto:pause',
    STATUS_GET: 'status:get',
    ITEMS_REFRESH: 'items:refresh',
    ITEMS_SEARCH: 'items:search',
    ITEMS_WORTH: 'items:worth',      // 가진 것을 모두 팔면 얼마쯤인지
    ITEMS_RENAME: 'items:rename',
    ITEMS_FORGET: 'items:forget',
    MARKET_LIST: 'market:list',      // 정해 둔 묶음의 시세
    MARKET_DETAIL: 'market:detail',  // 하나의 평균 값과 싼 값 세 가지
    MARKET_PROFIT: 'market:profit',  // 장비를 만들어 팔 때의 계산 재료
    GUIDE_GET: 'guide:get',
    APP_INFO: 'app:info',            // 버전, 모니터 배치
    DISPLAY_PICK: 'display:pick',
    WINDOW_HIDE: 'window:hide',
    WINDOW_QUIT: 'window:quit',
    WINDOW_RECTS: 'window:set-rects',
    CLICKTHROUGH_TOGGLE: 'window:toggle-clickthrough',
    // 메인 → 화면 (send)
    EV_ALTERING: 'altering:update',
    EV_JOB: 'job:progress',          // { kind: gather|alter|craft|collect|auto|routine, running, ... }
    EV_CONN: 'conn:status',
    EV_CLICKTHROUGH: 'clickthrough:changed',
    EV_CONFIG: 'config:changed',
    EV_DISPLAYS: 'displays:changed',
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = CH;
  else root.CH = CH;
})(typeof window !== 'undefined' ? window : globalThis);
