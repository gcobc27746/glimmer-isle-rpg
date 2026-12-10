(function (RPG) {
  'use strict';

  RPG.data = RPG.data || {};

  RPG.data.POTIONS = {
    hp:     { name: '生命藥水', ico: '🧪', price: 25, desc: '立即回復 65% 最大生命' },
    haste:  { name: '疾風藥水', ico: '💨', price: 30, desc: '8 秒內移速 +40%' },
    fury:   { name: '狂暴藥水', ico: '🔥', price: 35, desc: '8 秒內攻擊力 +45%' },
    iron:   { name: '鐵壁藥水', ico: '🛡️', price: 35, desc: '獲得 60 點護盾持續 10 秒' },
    elixir: { name: '聖靈秘藥', ico: '✨', price: 60, desc: '回滿生命並重置所有技能冷卻' }
  };
})(window.RPG = window.RPG || {});
