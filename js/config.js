(function (RPG) {
  'use strict';

  RPG.config = {
    CHUNK_SIZE: 640,
    DODGE_CD: 1.15,
    CAMP_SPAWN_Y: 100, // 營火以南，避開商人的互動範圍
    INTERACT_RANGE: 72,
    MACRO_SIZE: 5,
    MIN_SETTLEMENT_DIST: 2500,
    SAVE_KEY: 'glimmer_isle_rpg_v9',
    DEFAULT_WORLD_SEED: 20261210,

    BIOMES: {
      meadow:       { name: '微光原野', bg: '#2f6f44', tree: '#1e5631' },
      hills:        { name: '晨露丘陵', bg: '#3b7d4a', tree: '#235c34' },
      forest:       { name: '迷霧幽林', bg: '#194a34', tree: '#103424' },
      delta:        { name: '微光三角洲', bg: '#28685a', tree: '#184b40' },
      desert:       { name: '赤砂峽谷', bg: '#b48a4e', tree: '#7c5d30' },
      deep_desert:  { name: '流沙神殿', bg: '#9a6b32', tree: '#6e491f' },
      swamp:        { name: '幽暗腐沼', bg: '#2a4438', tree: '#1a2e25' },
      wasteland:    { name: '枯骨荒原', bg: '#57534e', tree: '#3f3b37' },
      tundra:       { name: '霜雪高地', bg: '#7aa6be', tree: '#4e6f82' },
      volcano:      { name: '黑曜火山帶', bg: '#3f2323', tree: '#291515' },
      ruins:        { name: '遠古沉沒遺跡', bg: '#464b5e', tree: '#2f3440' },
      pirate_isle:  { name: '翡翠海盜灣', bg: '#1e7a46', tree: '#14532d' },
      ghost_reef:   { name: '沉船霧礁', bg: '#1e293b', tree: '#0f172a' },
      island_star:  { name: '星墜浮空島', bg: '#172554', tree: '#1e3a8a' },
      island_void:  { name: '裂隙深谷', bg: '#1a1033', tree: '#2e1065' },
      island_abyss: { name: '深淵龍脊', bg: '#1e1b4b', tree: '#312e81' },
      ocean:        { name: '無盡海域', bg: '#082f49', tree: '#0c4a6e' }
    },

    SETTLEMENT_NAMES: ['星語', '微風', '晨曦', '銀葉', '暖爐', '青石', '月泉', '楓林', '沙海', '雪松']
  };
})(window.RPG = window.RPG || {});
