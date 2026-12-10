(function (RPG) {
  'use strict';

  RPG.config = {
    CHUNK_SIZE: 640,
    MACRO_SIZE: 5, // 5x5 區塊 = 3200px，保證聚落最小安全距離 >= 2500px
    MIN_SETTLEMENT_DIST: 2500,
    SAVE_KEY: 'glimmer_isle_rpg_v9',
    DEFAULT_WORLD_SEED: 20261210,

    BIOMES: {
      meadow: { name: '翠綠草原', bg: '#2f6f44', tree: '#1e5631' },
      forest: { name: '迷霧森林', bg: '#1f4d3a', tree: '#133829' },
      desert: { name: '炙熱荒漠', bg: '#b48a4e', tree: '#7c5d30' },
      tundra: { name: '霜雪苔原', bg: '#8fb4c9', tree: '#4e6f82' },
      swamp:  { name: '幽暗沼澤', bg: '#324a3e', tree: '#21332a' },
      ruins:  { name: '遠古遺跡', bg: '#474c5c', tree: '#2f3440' }
    },

    SETTLEMENT_NAMES: ['星語', '微風', '晨曦', '銀葉', '暖爐', '青石', '月泉', '楓林', '沙海', '雪松']
  };
})(window.RPG = window.RPG || {});
