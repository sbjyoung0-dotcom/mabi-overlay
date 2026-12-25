(function (root) {
  'use strict';
  // 이름을 보고 어울리는 그림과 색을 고른다. CLI가 그림을 주지 않아서 이름의 낱말로 짐작한다.
  // 위에서부터 먼저 맞는 것을 쓴다.
  const RULES = {
    gather: [
      [/버섯|이끼/, 'sprout', 'brown'],
      [/거미줄|양털/, 'scissors', 'purple'],
      [/나비|나방|풍뎅이|벌레|반딧불이|하늘소|초파리|하루살이/, 'bug', 'teal'],
      [/잉어|붕어|자루퍼|송어|연어|농어|메기|고등어|은어|아귀|잡어|사랑어|금린어|유령고기/, 'fish', 'blue'],
      [/꽃가지|꽃$|수국|꽃 |네잎클로버/, 'flower-2', 'pink'],
      [/통나무|나뭇가지|나무 진액/, 'tree-pine', 'green'],
      [/광석|석탄|돌|점토|주괴|얼음$|부스러기/, 'pickaxe', 'gray'],
      [/달걀/, 'egg', 'yellow'],
      [/우유/, 'milk', 'blue'],
      [/병$/, 'droplet', 'blue'],
      [/사과/, 'apple', 'red'],
      [/감자|양파|당근|파스닙|마늘|순무|양배추|호박|헤이즐넛/, 'carrot', 'orange'],
      [/쌀|^밀$|보리|귀리|옥수수|^콩$/, 'wheat', 'yellow'],
      [/허브|풀|줄기|찻잎|진정초|물보라초/, 'sprout', 'green'],
      [/조개|고둥/, 'shell', 'pink'],
      [/결정/, 'gem', 'purple'],
      [/./, 'package', 'gray'],
    ],
    alter: [
      [/밀가루/, 'wheat', 'yellow'],
      [/결정|파편/, 'gem', 'purple'],
      [/진액|가루|포자|기폭제|아교/, 'flask-conical', 'green'],
      [/목재|막대/, 'axe', 'brown'],
      [/가죽/, 'layers', 'orange'],
      [/옷감|실크|섬유|밧줄/, 'shirt', 'purple'],
      [/괴$|괴\(|타르/, 'anvil', 'gray'],
      [/./, 'utensils', 'yellow'],
    ],
    craft: [
      [/물약|비약|붕대|유탄|성수/, 'flask-conical', 'green'],
      [/데코|의자|침대|테이블|소파|러그|커튼|벽지|조명/, 'sofa', 'teal'],
      [/검|도끼$|완드|활|궁|류트|하프|탬버린|너클|스태프|케인|코일|오브|부채|소드|대거|핼버드|글레이브|클리버|보우|방패/, 'swords', 'red'],
      [/갑옷|투구|장갑|신발|모자|상의|하의|옷/, 'shirt', 'purple'],
      [/목걸이|반지|네크리스|펜던트|링[SZ]*$/, 'gem', 'pink'],
      [/샐러드|수프|빵|스테이크|파이$|케이크|주스|구이|볶음|찜|[가-힣]차$|쿠키|파피요트/, 'utensils', 'yellow'],
      [/./, 'hammer', 'orange'],
    ],
    collect: [[/^/, 'package', 'green']], // 다 되면 받기: 이름이 없다
  };

  function lookOf(kind, name = '') {
    const [, icon, color] = RULES[kind].find(([pattern]) => pattern.test(name)) || [null, 'package', 'gray'];
    return { icon, color };
  }

  // 가공 시설 여섯 곳
  const FACILITY_LOOK = {
    metal: { icon: 'anvil', color: 'gray' },
    wood: { icon: 'axe', color: 'brown' },
    leather: { icon: 'layers', color: 'orange' },
    cloth: { icon: 'shirt', color: 'purple' },
    medicine: { icon: 'flask-conical', color: 'green' },
    food: { icon: 'utensils', color: 'yellow' },
  };

  const api = { RULES, lookOf, FACILITY_LOOK };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ItemLook = api;
})(typeof window !== 'undefined' ? window : globalThis);
