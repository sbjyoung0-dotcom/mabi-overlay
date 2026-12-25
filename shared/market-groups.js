(function (root) {
  'use strict';
  // 시세와 제작 이득에서 보여줄 묶음. 새 시즌 장비가 나오면 여기에 한 줄만 더하면 된다.
  const GEAR_SLOTS = ['무기', '방어구', '장신구']; // 거래소의 큰 분류 이름 그대로
  const GROUPS = [
    { key: 'hokhan', name: '혹한', gear: true, match: /^혹한의 / },
    { key: 'seori', name: '서리', gear: true, match: /^서리의 / },
    { key: 'haeyeon', name: '해연', gear: true, match: /^해연의 / },
    { key: 'soul', name: '영혼석', gear: false, match: /의 영혼석$/ },
    { key: 'mana', name: '마력석', gear: false, match: /의 마력석$/ },
  ];

  const groupOf = (name) => GROUPS.find((g) => g.match.test(name)) || null;

  // "혹한의 누비 전투복 투구ZZ" → "누비 전투복 투구". 묶음 안에서는 앞뒤 말이 모두 같아서 뺀다.
  function shortName(name) {
    const g = groupOf(name);
    return g && g.gear ? name.replace(g.match, '').replace(/Z+$/, '') : name;
  }

  const api = { GEAR_SLOTS, GROUPS, groupOf, shortName };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MarketGroups = api;
})(typeof window !== 'undefined' ? window : globalThis);
