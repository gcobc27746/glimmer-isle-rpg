(function (RPG) {
  'use strict';

  RPG.data = RPG.data || {};

  // 裝備稀有度定義（收斂白字膨脹，將強度重心放在規則改變型詞條）
  RPG.data.RARITIES = {
    common:    { key: 'common',    name: '普通', color: '#cbd5e1', bg: 'rgba(148,163,184,0.14)', mult: 1.00, affixMin: 0, affixMax: 0, priceMult: 1.0 },
    rare:      { key: 'rare',      name: '精良', color: '#38bdf8', bg: 'rgba(56,189,248,0.16)',  mult: 1.18, affixMin: 1, affixMax: 1, priceMult: 1.65 },
    epic:      { key: 'epic',      name: '史詩', color: '#c084fc', bg: 'rgba(192,132,252,0.18)', mult: 1.38, affixMin: 1, affixMax: 2, priceMult: 2.5 },
    legendary: { key: 'legendary', name: '傳奇', color: '#fbbf24', bg: 'rgba(251,191,36,0.20)',  mult: 1.62, affixMin: 2, affixMax: 2, priceMult: 3.8 }
  };

  // 裝備欄位定義
  RPG.data.EQUIP_SLOTS = {
    weapon:    { key: 'weapon',    name: '武器', ico: '⚔️' },
    armor:     { key: 'armor',     name: '護甲', ico: '🛡️' },
    accessory: { key: 'accessory', name: '飾品', ico: '💍' }
  };

  // 基礎裝備模板（以「標準擊殺刀數」校準白字預算）
  RPG.data.ITEM_TEMPLATES = {
    weapon: [
      { name: '微光長劍', ico: '🗡️', atk: 4, crit: 0.02 },
      { name: '炎紋戰斧', ico: '🪓', atk: 6, crit: 0.01 },
      { name: '霜鋒細劍', ico: '⚔️', atk: 4, crit: 0.03 },
      { name: '雷鳴法刃', ico: '🔱', atk: 5, crit: 0.02 }
    ],
    armor: [
      { name: '遊俠皮甲', ico: '🦺', maxHp: 15, def: 2, speed: 8 },
      { name: '精鋼胸甲', ico: '🛡️', maxHp: 22, def: 3, speed: 0 },
      { name: '符文戰袍', ico: '🧥', maxHp: 18, def: 2, crit: 0.02 }
    ],
    accessory: [
      { name: '星輝指環', ico: '💍', atk: 2, crit: 0.03 },
      { name: '風行護符', ico: '🧿', maxHp: 14, speed: 16 },
      { name: '元素徽記', ico: '🔮', atk: 3, maxHp: 12, def: 1, crit: 0.02 }
    ]
  };

  // 規則改變型「元素連攜詞條」（與火/冰/雷技能樹及破防聯動）
  RPG.data.AFFIXES = {
    ember_burst: {
      id: 'ember_burst',
      tag: '🔥 餘燼爆裂',
      element: 'flame',
      color: '#fb923c',
      desc: '攻擊燃燒目標必觸發小型火焰爆裂（65% ATK 範圍火傷 + 18 削韌）'
    },
    wildfire_spread: {
      id: 'wildfire_spread',
      tag: '🌋 野火蔓延',
      element: 'flame',
      color: '#f97316',
      desc: '暴擊或重擊命中燃燒目標時，將燃燒擴散至周圍 145px 敵人並延長 2s'
    },
    shatter_cd: {
      id: 'shatter_cd',
      tag: '❄️ 碎冰回流',
      element: 'frost',
      color: '#38bdf8',
      desc: '攻擊凍結/減速目標附加 +35% 碎冰傷，並返還所有技能 30% 冷卻（1.5s CD）'
    },
    cryo_aegis: {
      id: 'cryo_aegis',
      tag: '🧊 寒冰護佑',
      element: 'frost',
      color: '#7dd3fc',
      desc: '生命低於 45% 受擊或閃避時，自動觸發 55 點冰盾並凍結周身 1.2s（12s CD）'
    },
    storm_caller: {
      id: 'storm_caller',
      tag: '⚡ 雷霆召引',
      element: 'lightning',
      color: '#fde047',
      desc: '暴擊時 45% 機率額外召喚落雷（85% ATK 雷傷 + 0.45s 麻痺）'
    },
    volt_overdrive: {
      id: 'volt_overdrive',
      tag: '🌩️ 電弧過載',
      element: 'lightning',
      color: '#facc15',
      desc: '施放技能後 4s 內，普攻附加連鎖電弧跳躍至附近 2 名敵人（45% ATK）'
    },
    breaker_surge: {
      id: 'breaker_surge',
      tag: '💥 破防處決',
      element: 'universal',
      color: '#f472b6',
      desc: '對破防硬直目標傷害 +35%，並回復 8% 最大生命'
    },
    elemental_fusion: {
      id: 'elemental_fusion',
      tag: '🌈 元素共鳴',
      element: 'universal',
      color: '#a78bfa',
      desc: '目標帶有 2 種以上異常狀態或處於破防時，全傷害 +28% 且暴擊率 +15%'
    }
  };
})(window.RPG = window.RPG || {});
