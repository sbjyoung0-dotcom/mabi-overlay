(function (root) {
  'use strict';
  // 가공 시설 6곳. keywords는 FacilityName(없으면 DisplayName)에 부분 일치로 찾는다.
  const FACILITIES = [
    { key: 'metal', name: '금속 가공 시설', short: '금속', keywords: ['금속'] },
    { key: 'wood', name: '목재 가공 시설', short: '목재', keywords: ['목재', '나무'] },
    { key: 'leather', name: '가죽 가공 시설', short: '가죽', keywords: ['가죽'] },
    { key: 'cloth', name: '옷감 가공 시설', short: '옷감', keywords: ['옷감', '직물', '천 '] },
    { key: 'medicine', name: '약품 가공 시설', short: '약품', keywords: ['약품', '포자', '진액', '연금'] },
    { key: 'food', name: '식재료 가공 시설', short: '식재료', keywords: ['식재료', '요리', '음식'] },
  ];
  const SLOTS = 7; // 시설 하나에 맡길 수 있는 칸 수

  const api = { FACILITIES, SLOTS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Facilities = api;
})(typeof window !== 'undefined' ? window : globalThis);
