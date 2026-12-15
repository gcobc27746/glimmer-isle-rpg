(function (RPG) {
  'use strict';

  // 《微光群島》v3 大世界固定藍圖資料（12,800 × 12,800，Lv.1 → Lv.100）
  // 座標原點 (0, 0) = 微光村（開放式新手村，無擋路圓牆）
  RPG.worldData = {
    // 1. 主大陸陸地輪廓（由多塊重疊有機橢圓構成，外部即為不可通行的外海）
    MAINLAND_SHAPES: [
      { x: 200,   y: -200,  rx: 2600, ry: 2200 }, // 中央原野與丘陵
      { x: 2700,  y: -1800, rx: 2500, ry: 2100 }, // 東北迷霧幽林
      { x: 2900,  y: 200,   rx: 2450, ry: 1850 }, // 東南三角洲與漁港
      { x: 2100,  y: 1950,  rx: 2350, ry: 1650 }, // 南端赤砂峽谷與流沙神殿
      { x: -2000, y: 200,   rx: 2100, ry: 1750 }, // 西側幽暗腐沼與枯骨荒原
      { x: -1800, y: -2300, rx: 2150, ry: 1850 }, // 西北霜雪高地
      { x: 850,   y: -3150, rx: 2100, ry: 1550 }, // 極北黑曜火山帶
      { x: -1550, y: 2100,  rx: 2150, ry: 1550 }  // 西南遠古沉沒遺跡
    ],

    // 2. 五座跨海外島（皆透過跨海橋樑與主大陸相連）
    ISLANDS: [
      { id: 'pirate_isle',  name: '翡翠海盜灣', biome: 'pirate_isle',  minLv: 25, maxLv: 35, x: 6450,  y: 1150,  rx: 820,  ry: 700 },
      { id: 'ghost_reef',   name: '沉船霧礁',   biome: 'ghost_reef',   minLv: 55, maxLv: 65, x: -4550, y: 2850,  rx: 760,  ry: 660 },
      { id: 'island_star',  name: '星墜浮空島', biome: 'island_star',  minLv: 81, maxLv: 90, x: 5650,  y: -4850, rx: 1020, ry: 840 },
      { id: 'island_void',  name: '裂隙深谷',   biome: 'island_void',  minLv: 85, maxLv: 95, x: -3750, y: -5150, rx: 920,  ry: 740 },
      { id: 'island_abyss', name: '深淵龍脊',   biome: 'island_abyss', minLv: 91, maxLv: 100, x: 950,  y: -5850, rx: 1320, ry: 720 }
    ],

    // 3. 主大陸 11 個階梯分區（依各區中心距離除以半徑的最小值判定）
    REGIONS: [
      { id: 'meadow',      name: '微光原野',     biome: 'meadow',      minLv: 1,  maxLv: 6,  x: 0,     y: 150,   r: 1350 },
      { id: 'hills',       name: '晨露丘陵',     biome: 'hills',       minLv: 7,  maxLv: 12, x: 1050,  y: -750,  r: 1250 },
      { id: 'forest',      name: '迷霧幽林',     biome: 'forest',      minLv: 13, maxLv: 20, x: 3450,  y: -2250, r: 2150 },
      { id: 'delta',       name: '微光三角洲',   biome: 'delta',       minLv: 21, maxLv: 28, x: 3750,  y: 150,   r: 1750 },
      { id: 'desert',      name: '赤砂峽谷',     biome: 'desert',      minLv: 30, maxLv: 38, x: 2550,  y: 1750,  r: 1650 },
      { id: 'deep_desert', name: '流沙神殿',     biome: 'deep_desert', minLv: 38, maxLv: 45, x: 3050,  y: 2850,  r: 1350 },
      { id: 'swamp',       name: '幽暗腐沼',     biome: 'swamp',       minLv: 42, maxLv: 50, x: -2350, y: 650,   r: 1550 },
      { id: 'wasteland',   name: '枯骨荒原',     biome: 'wasteland',   minLv: 50, maxLv: 58, x: -2250, y: -1150, r: 1500 },
      { id: 'tundra',      name: '霜雪高地',     biome: 'tundra',      minLv: 58, maxLv: 66, x: -2150, y: -2950, r: 1950 },
      { id: 'volcano',     name: '黑曜火山帶',   biome: 'volcano',     minLv: 66, maxLv: 74, x: 950,   y: -3550, r: 1750 },
      { id: 'ruins',       name: '遠古沉沒遺跡', biome: 'ruins',       minLv: 72, maxLv: 80, x: -1850, y: 2450,  r: 1750 }
    ],

    // 4. 內陸湖泊（中央微光湖為全島地標；西北冰封湖為雪原景觀）
    LAKES: [
      { id: 'glimmer_lake', name: '微光湖', x: 740,   y: -1520, rx: 560, ry: 340, frozen: false },
      { id: 'frozen_lake',  name: '冰封湖', x: -2350, y: -3350, rx: 360, ry: 210, frozen: true }
    ],

    // 5. 三條主要河流（不可涉水通行，必須透過橋樑跨越）
    RIVERS: [
      {
        id: 'east_river', halfW: 48,
        pts: [[1240, -1580], [2250, -1720], [3350, -1420], [4550, -980], [5650, -520]]
      },
      {
        id: 'south_river', halfW: 48,
        pts: [[940, -1210], [1320, -450], [1580, 420], [1560, 1450], [1420, 2550], [1350, 3850]]
      },
      {
        id: 'nw_river', halfW: 44,
        pts: [[-2020, -3260], [-1450, -2880], [-780, -2420], [-140, -1980], [320, -1680]]
      }
    ],

    // 6. 橋樑清單（4 座跨河木／石橋 + 5 座跨海外島長橋）
    // to 標記跨海橋的目標區域，封印位於橋中央
    BRIDGES: [
      // === 跨河橋樑 ===
      { id: 'br_east_forest', name: '東林木橋',   x1: 2740,  y1: -1360, x2: 2880,  y2: -1820, halfW: 52, style: 'wood' },
      { id: 'br_lake_south',  name: '湖畔南橋',   x1: 1120,  y1: -320,  x2: 1620,  y2: -460,  halfW: 52, style: 'wood' },
      { id: 'br_desert_pass', name: '赤砂渡橋',   x1: 1300,  y1: 1460,  x2: 1840,  y2: 1500,  halfW: 52, style: 'wood' },
      { id: 'br_frost_stone', name: '霜原石橋',   x1: -1260, y1: -2420, x2: -940,  y2: -2860, halfW: 52, style: 'stone' },
      // === 跨海外島長橋 ===
      { id: 'br_pirate_isle', name: '海盜灣棧橋', x1: 4920,  y1: 720,   x2: 5920,  y2: 1020,  halfW: 54, style: 'wood', to: 'pirate_isle' },
      { id: 'br_ghost_reef',  name: '霧礁斷棧橋', x1: -3280, y1: 2380,  x2: -4050, y2: 2680,  halfW: 54, style: 'wood', to: 'ghost_reef' },
      { id: 'br_star_isle',   name: '星墜長虹橋', x1: 4100,  y1: -3280, x2: 5050,  y2: -4320, halfW: 56, style: 'stone', to: 'island_star' },
      { id: 'br_void_isle',   name: '裂隙懸索橋', x1: -2920, y1: -3850, x2: -3420, y2: -4620, halfW: 54, style: 'stone', to: 'island_void' },
      { id: 'br_abyss_isle',  name: '龍脊古石橋', x1: 950,   y1: -4480, x2: 950,   y2: -5350, halfW: 60, style: 'stone', to: 'island_abyss' }
    ],

    // 7. 天然山脈／峽谷／遺跡斷垣壁壘（不可通行，但嚴格避開所有道路、橋樑與據點）
    MOUNTAIN_BARRIERS: [
      { x1: 280,   y1: -2680, x2: 1550,  y2: -2620, halfW: 85, style: 'mountain' }, // 火山南側山脊（留左右山口）
      { x1: 2220,  y1: -3680, x2: 2480,  y2: -2750, halfW: 78, style: 'mountain' }, // 森林與火山分水嶺
      { x1: 2050,  y1: 980,   x2: 2780,  y2: 920,   halfW: 72, style: 'canyon' },   // 赤砂峽谷西岩壁
      { x1: 3680,  y1: 1120,  x2: 4320,  y2: 1220,  halfW: 72, style: 'canyon' },   // 赤砂峽谷東岩壁
      { x1: -3150, y1: -1480, x2: -2250, y2: -1520, halfW: 70, style: 'canyon' },   // 枯骨荒原斷崖
      { x1: -1450, y1: 1280,  x2: -780,  y2: 1460,  halfW: 48, style: 'ruin_wall' } // 遺跡外圍斷垣石牆
    ],

    // 牆線兩端為圓形。村口留出道路與側門，沿著圍牆可繞行。
    WALLS: [
      { style: 'fence', x1: -214, y1: 165, x2: -68, y2: 181, halfW: 8 },
      { style: 'fence', x1: 84, y1: -172, x2: 220, y2: -158, halfW: 8 },
      { style: 'fence', x1: 226, y1: 8, x2: 226, y2: 144, halfW: 8 },
      { style: 'fence', x1: -429, y1: -26, x2: -297, y2: 47, halfW: 8 },
      { style: 'fence', x1: 830, y1: -435, x2: 994, y2: -470, halfW: 8 },
      { style: 'fence', x1: 4500, y1: 135, x2: 4835, y2: 210, halfW: 9 },
      { style: 'hedge', x1: -390, y1: 273, x2: -365, y2: 490, halfW: 22 },
      { style: 'hedge', x1: 495, y1: -555, x2: 610, y2: -400, halfW: 22 },
      { style: 'hedge', x1: 2320, y1: -1260, x2: 2550, y2: -1210, halfW: 25 },
      { style: 'hedge', x1: 3050, y1: -2550, x2: 3230, y2: -2880, halfW: 23 },
      { style: 'hedge', x1: 3770, y1: -2400, x2: 4100, y2: -2550, halfW: 25 },
      { style: 'hedge', x1: -2590, y1: 115, x2: -2220, y2: 337, halfW: 24 },
      { style: 'stone', x1: 345, y1: 301, x2: 555, y2: 271, halfW: 14 },
      { style: 'stone', x1: -906, y1: -225, x2: -817, y2: 65, halfW: 14 },
      { style: 'stone', x1: 2250, y1: 1805, x2: 2350, y2: 2110, halfW: 17 },
      { style: 'stone', x1: -2480, y1: 2310, x2: -2100, y2: 2400, halfW: 17 },
      { style: 'stone', x1: 5250, y1: -4750, x2: 5490, y2: -4660, halfW: 16 },
      { style: 'ice', x1: -1950, y1: -2190, x2: -1640, y2: -2300, halfW: 22 },
      { style: 'ice', x1: -2690, y1: -2870, x2: -2200, y2: -2770, halfW: 25 },
      { style: 'ice', x1: -1630, y1: -3780, x2: -1250, y2: -3660, halfW: 24 },
      { style: 'ice', x1: -4250, y1: -5250, x2: -3930, y2: -5480, halfW: 26 }
    ],

    // 地面效果與阻擋共用同一份幾何；溪流、凍湖和橋樑沿用原有資料。
    GROUND_PATCHES: [
      { style: 'mud', x: 395, y: 91, rx: 99, ry: 61 },
      { style: 'mud', x: -252, y: -480, rx: 115, ry: 74 },
      { style: 'mud', x: 3250, y: 120, rx: 240, ry: 118 },
      { style: 'mud', x: -2160, y: 605, rx: 170, ry: 101 },
      { style: 'mud', x: -2640, y: 1090, rx: 275, ry: 141 },
      { style: 'sand', x: 1990, y: 1900, rx: 205, ry: 120 },
      { style: 'sand', x: 2720, y: 2475, rx: 240, ry: 143 },
      { style: 'sand', x: 3600, y: 2230, rx: 178, ry: 127 },
      { style: 'lava', x: 142, y: -3030, rx: 285, ry: 112 },
      { style: 'lava', x: 1060, y: -3600, rx: 202, ry: 128 },
      { style: 'lava', x: 1580, y: -3290, rx: 283, ry: 105 },
      { style: 'rift', x: -2210, y: 3070, rx: 340, ry: 91 },
      { style: 'rift', x: -3860, y: -4830, rx: 204, ry: 68 },
      { style: 'rift', x: 404, y: -5750, rx: 190, ry: 90 },
      { style: 'rift', x: 1460, y: -6070, rx: 232, ry: 74 }
    ],

    // 8. 9 座固定安全據點（微光村為開放式牧野村落，無擋路圓牆；皆具 🔮 快速傳送功能）
    SETTLEMENTS: [
      { key: 's_glimmer', name: '微光村', type: 'open_village', ico: '🏘️', x: 0, y: 0, radius: 230, hasDummy: true, discoveredDefault: true,
        cottages: [[-148, -108], [137, -108], [-150, 94]] },
      { key: 's_dawn',    name: '晨露獵營',   type: 'camp',         ico: '🏕️', x: 760,   y: -2200, radius: 175, hasDummy: false },
      { key: 's_silver',  name: '銀葉林村',   type: 'village',      ico: '🏘️', x: 3550,  y: -2550, radius: 210, hasDummy: false },
      { key: 's_port',    name: '藍汐漁港',   type: 'village',      ico: '⚓', x: 4350,  y: 280,   radius: 215, hasDummy: false },
      { key: 's_oasis',   name: '沙海綠洲城', type: 'town',         ico: '🏰', x: 3050,  y: 1680,  radius: 255, hasDummy: true },
      { key: 's_gray',    name: '灰岩要塞',   type: 'town',         ico: '🏰', x: -1620, y: -1580, radius: 245, hasDummy: false },
      { key: 's_cedar',   name: '雪松哨站',   type: 'camp',         ico: '🏕️', x: -1250, y: -3320, radius: 180, hasDummy: false },
      { key: 's_forge',   name: '熔岩神殿',   type: 'village',      ico: '⚒️', x: 120,   y: -3620, radius: 215, hasDummy: true },
      { key: 's_stone',   name: '青石要塞',   type: 'town',         ico: '🏰', x: -1180, y: 1920,  radius: 250, hasDummy: true }
    ],

    // 9. 自然踩踏的彎曲主徑（低對比柔和土徑，絕不筆直直衝 Boss）
    MAIN_TRAILS: [
      // 微光村 -> 湖畔南橋 -> 彎曲過東林木橋 -> 銀葉林村
      [[0, 0], [210, -32], [520, -140], [1120, -320], [1620, -460], [2280, -820], [2740, -1360], [2880, -1820], [3220, -2260], [3550, -2550]],
      // 東線分岔 -> 藍汐漁港 -> 沙海綠洲城
      [[2280, -820], [3120, -480], [3850, -120], [4350, 280], [3650, 850], [3070, 1390], [3050, 1680]],
      // 微光村 -> 南支流赤砂渡橋 -> 沙海綠洲城
      [[0, 0], [480, 620], [920, 1180], [1300, 1460], [1840, 1500], [2480, 1620], [3050, 1680]],
      // 微光村 -> 往西蜿蜒至灰岩要塞 -> 過霜原石橋 -> 雪松哨站 -> 熔岩神殿
      [[0, 0], [-210, -22], [-405, -112], [-620, -240], [-1250, -820], [-1590, -1290], [-1620, -1580], [-1600, -1840], [-1450, -2120], [-1260, -2420], [-940, -2860], [-1250, -3320], [-620, -3540], [120, -3620]],
      // 西線分岔 -> 幽暗腐沼 -> 青石要塞
      [[-1250, -820], [-1650, -80], [-1780, 740], [-1540, 1420], [-1220, 1650], [-1180, 1920]]
    ],

    // 10. 模糊支線野徑與深處漸隱小道（探索感，指引往外島橋口、林間與海岸）
    SIDE_TRAILS: [
      [[0, 0], [-65, -720], [60, -1280], [75, -1550], [-140, -1810], [-680, -2150], [-1260, -2420], [-940, -2860], [-550, -2430], [160, -2150], [760, -2200]], // 沿湖西岸，經霜原石橋至晨露獵營
      [[3550, -2550], [3850, -2950], [4100, -3280]],                    // 林村往星墜長虹橋
      [[4350, 280], [4680, 520], [4920, 720]],                          // 漁港往海盜灣棧橋
      [[3050, 1680], [3120, 2240], [3220, 2650]],                       // 沙海城往流沙深處（漸隱）
      [[-1780, 740], [-2320, 820], [-2750, 640]],                       // 腐沼木棧支線（漸隱）
      [[-1250, -3320], [-2080, -3520], [-2920, -3850]],                 // 雪松哨站往裂隙懸索橋
      [[120, -3620], [580, -3950], [950, -4480]],                       // 熔岩神殿往龍脊古石橋
      [[-1180, 1920], [-2250, 2180], [-3280, 2380]]                     // 青石要塞往霧礁斷棧橋
    ]
  };

  // 屋頂可遮住走在屋後的角色，只有屋基會擋路。
  RPG.worldData.BUILDINGS = RPG.worldData.SETTLEMENTS.flatMap(s =>
    (s.cottages || []).map(([x, y]) => ({
      style: 'cottage', x1: s.x + x - 27, x2: s.x + x + 27,
      y1: s.y + y + 5, y2: s.y + y + 5, halfW: 14
    })));
  // 屋門朝南，南側小屋需先繞過屋角才能回廣場。
  RPG.worldData.FOOTPATHS = RPG.worldData.SETTLEMENTS.flatMap(s =>
    (s.cottages || []).map(([dx, dy]) => {
      const x = s.x + dx, y = s.y + dy;
      const path = [[x + 20, y + 46]];
      if (dy > 0) path.push([x + 58, y + 46], [x + 85, y + 2]);
      path.push([s.x, s.y]);
      return path;
    }));

  // 要塞四角與原有箭塔對齊，中央留出四個出入口。
  RPG.worldData.SETTLEMENTS.filter(s => s.type === 'town').forEach(s => {
    const corner = s.radius * 0.82 / Math.SQRT2;
    for (const dx of [-1, 1]) for (const dy of [-1, 1]) {
      const x1 = s.x + dx * corner, y1 = s.y + dy * corner;
      const base = { style: 'stone', x1, y1, halfW: 13 };
      RPG.worldData.WALLS.push(
        { ...base, x2: s.x + dx * 72, y2: y1 },
        { ...base, x2: x1, y2: s.y + dy * 72 }
      );
    }
  });
})(window.RPG = window.RPG || {});
