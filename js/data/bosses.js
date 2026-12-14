(function (RPG) {
  'use strict';

  RPG.data = RPG.data || {};
  RPG.bosses = RPG.bosses || {};

  // 12 位區域與外島秘境首領（Lv.20 → Lv.100，皆藏於各區深處乾地，不靠筆直大道直達）
  RPG.data.BOSS_DEFINITIONS = [
    // === 主線 9 大階梯首領 ===
    { id: 'boss_forest',  name: '迷霧古樹王',     ico: '🌲', biome: 'forest',       x: 4280,  y: -3150, dangerLv: 20,  r: 30, color: '#166534', stroke: '#86efac', hp: 1450,  atk: 42,  poise: 180, speed: 90,  defRate: 0.14, gold: 280,  exp: 420,  patterns: ['wide_arc', 'slam'] },
    { id: 'boss_delta',   name: '河谷巨鱷王',     ico: '🐊', biome: 'delta',        x: 4720,  y: -250,  dangerLv: 28,  r: 31, color: '#115e59', stroke: '#5eead4', hp: 2250,  atk: 56,  poise: 200, speed: 96,  defRate: 0.16, gold: 420,  exp: 680,  patterns: ['wide_arc', 'slam', 'multi_line'] },
    { id: 'boss_desert',  name: '炙沙巨蠍王',     ico: '🦂', biome: 'deep_desert',  x: 3420,  y: 2820,  dangerLv: 44,  r: 32, color: '#b45309', stroke: '#fde047', hp: 3900,  atk: 82,  poise: 220, speed: 102, defRate: 0.18, gold: 760,  exp: 1280, patterns: ['multi_line', 'slam'] },
    { id: 'boss_swamp',   name: '腐沼大巫醫',     ico: '🧪', biome: 'swamp',        x: -2920, y: 780,   dangerLv: 50,  r: 30, color: '#6b21a8', stroke: '#d8b4fe', hp: 4700,  atk: 94,  poise: 220, speed: 94,  defRate: 0.16, gold: 920,  exp: 1620, patterns: ['multi_line', 'nova_slam'] },
    { id: 'boss_tundra',  name: '永凍霜巨像',     ico: '❄️', biome: 'tundra',       x: -2950, y: -3280, dangerLv: 65,  r: 34, color: '#0369a1', stroke: '#bae6fd', hp: 6900,  atk: 122, poise: 260, speed: 86,  defRate: 0.24, gold: 1420, exp: 2650, patterns: ['slam', 'multi_line', 'wide_arc'] },
    { id: 'boss_volcano', name: '熔岩炎魔領主',   ico: '🔥', biome: 'volcano',      x: 1680,  y: -3850, dangerLv: 74,  r: 34, color: '#991b1b', stroke: '#fdba74', hp: 8500,  atk: 142, poise: 270, speed: 104, defRate: 0.22, gold: 1850, exp: 3450, patterns: ['nova_slam', 'wide_arc', 'multi_line'] },
    { id: 'boss_ruins',   name: '遠古符文領主',   ico: '👑', biome: 'ruins',        x: -2320, y: 2720,  dangerLv: 80,  r: 35, color: '#6d28d9', stroke: '#fde047', hp: 9800,  atk: 158, poise: 280, speed: 106, defRate: 0.25, gold: 2250, exp: 4200, patterns: ['multi_line', 'nova_slam', 'wide_arc'] },
    { id: 'boss_star',    name: '雷霆星界守衛',   ico: '⚡', biome: 'island_star',  x: 5750,  y: -4920, dangerLv: 90,  r: 36, color: '#0369a1', stroke: '#7dd3fc', hp: 12400, atk: 186, poise: 300, speed: 112, defRate: 0.26, gold: 3100, exp: 5800, patterns: ['multi_line', 'nova_slam', 'wide_arc'] },
    { id: 'boss_dragon',  name: '深淵古龍・微光吞噬者', ico: '🐉', biome: 'island_abyss', x: 950, y: -5920, dangerLv: 100, r: 40, color: '#4c1d95', stroke: '#fde047', hp: 16500, atk: 220, poise: 340, speed: 115, defRate: 0.28, gold: 5000, exp: 8800, patterns: ['nova_slam', 'multi_line', 'wide_arc'] },

    // === 3 位外島支線／隱藏秘境首領 ===
    { id: 'boss_pirate',  name: '紅鬍子船長',     ico: '☠️', biome: 'pirate_isle',  x: 6520,  y: 1180,  dangerLv: 34,  r: 31, color: '#b45309', stroke: '#fde047', hp: 2950,  atk: 68,  poise: 210, speed: 105, defRate: 0.16, gold: 680,  exp: 980,  isSecret: true, patterns: ['wide_arc', 'multi_line'] },
    { id: 'boss_ghost',   name: '幽靈船長',       ico: '👻', biome: 'ghost_reef',   x: -4580, y: 2880,  dangerLv: 62,  r: 32, color: '#0f766e', stroke: '#6ee7b7', hp: 6400,  atk: 118, poise: 240, speed: 108, defRate: 0.20, gold: 1450, exp: 2500, isSecret: true, patterns: ['multi_line', 'nova_slam'] },
    { id: 'boss_void',    name: '虛空凝視者',     ico: '👁️', biome: 'island_void',  x: -3780, y: -5180, dangerLv: 95,  r: 38, color: '#3b0764', stroke: '#e879f9', hp: 14200, atk: 205, poise: 320, speed: 112, defRate: 0.28, gold: 4200, exp: 7200, isSecret: true, patterns: ['nova_slam', 'multi_line', 'wide_arc'] }
  ];

  RPG.bosses.createBossInstance = function (def) {
    return {
      id: def.id,
      bossId: def.id,
      x: def.x, y: def.y, homeX: def.x, homeY: def.y,
      role: 'boss', squadId: def.id + '_sq',
      isBoss: true, isElite: true, isSecret: !!def.isSecret,
      r: def.r, color: def.color, stroke: def.stroke, badge: def.ico, label: def.name,
      dangerLv: def.dangerLv, behavior: 'aggressive', style: 'boss',
      facingX: 1, facingY: 0, isMoving: false, attackAnimTimer: 0, animPhase: Math.random() * 6.28,
      defRate: def.defRate, auraR: 0,
      provoked: false, alive: true, respawnTimer: 0,
      hp: def.hp, maxHp: def.hp, displayHp: def.hp, hpDelayTimer: 0,
      poise: def.poise, maxPoise: def.poise, staggerTimer: 0, superArmorTimer: 0,
      telegraph: null, teleDur: 0.85, atkRange: 115,
      buffedByLeader: false,
      atk: def.atk, speed: def.speed, gold: def.gold, exp: def.exp,
      atkCd: 0.9, knockX: 0, knockY: 0, pendingKbX: 0, pendingKbY: 0,
      scaleX: 1, scaleY: 1, hitFlashFrames: 0, hitShakeTimer: 0,
      burnTimer: 0, burnTick: 0, slowTimer: 0, freezeTimer: 0, stunTimer: 0,
      poisonTimer: 0, poisonTick: 0, superconductTimer: 0, toxicIce: false,
      reactionCds: {}, ccWindowTimer: 0, ccCount: 0,
      wanderAng: 0, wanderTimer: 2.0,
      patterns: def.patterns.slice(), patternIdx: 0
    };
  };

  function getDirectionArrow(dx, dy) {
    const deg = Math.atan2(dy, dx) * 180 / Math.PI;
    if (deg >= -22.5 && deg < 22.5) return '→';
    if (deg >= 22.5 && deg < 67.5) return '↘';
    if (deg >= 67.5 && deg < 112.5) return '↓';
    if (deg >= 112.5 && deg < 157.5) return '↙';
    if (deg >= 157.5 || deg < -157.5) return '←';
    if (deg >= -157.5 && deg < -112.5) return '↖';
    if (deg >= -112.5 && deg < -67.5) return '↑';
    return '↗';
  }

  // 優先導引等級最接近且尚未擊敗的主線首領
  RPG.bosses.getNearestUndefeatedBoss = function (player) {
    const p = player || RPG.state.player;
    const defeated = new Set(p.defeatedBosses || []);
    const candidates = RPG.data.BOSS_DEFINITIONS.filter(def => !defeated.has(def.id));
    if (candidates.length === 0) return null;
    // 優先選主線首領中建議等級最低者，若全破則導引隱藏首領
    const mainLeft = candidates.filter(d => !d.isSecret);
    const pool = mainLeft.length > 0 ? mainLeft : candidates;
    pool.sort((a, b) => a.dangerLv - b.dangerLv);
    const def = pool[0];
    return { def, dist: Math.round(Math.hypot(def.x - p.x, def.y - p.y)), arrow: getDirectionArrow(def.x - p.x, def.y - p.y) };
  };

  // 漸進式任務狀態機（Stage 1 -> Stage 2 -> Stage 3 (12 首領) -> Stage 4）
  RPG.bosses.getQuestStatus = function (player) {
    const p = player || RPG.state.player;
    const defeated = Array.isArray(p.defeatedBosses) ? p.defeatedBosses : [];
    const totalBosses = RPG.data.BOSS_DEFINITIONS.length;

    if (defeated.length >= totalBosses) {
      return { stage: 4, text: '🏆 微光紀元傳奇：已討伐全部 12 位首領！' };
    }

    const kills = p.totalKills || 0;
    if (kills < 1) {
      return { stage: 1, text: '🧭 試煉：出微光村擊敗 1 名野外敵人' };
    }

    const hasElementSkill = (p.nodes && (p.nodes.f_core > 0 || p.nodes.i_core > 0 || p.nodes.l_core > 0));
    const hasAffixGear = RPG.equipment ? RPG.equipment.getActiveAffixes(p).size > 0 : false;
    if (!hasElementSkill && !hasAffixGear) {
      return { stage: 2, text: '🧭 流派啟蒙：按✨解鎖元素技能，或裝備詞條裝' };
    }

    const target = RPG.bosses.getNearestUndefeatedBoss(p);
    if (target) {
      return {
        stage: 3,
        text: '💀 首領(' + defeated.length + '/' + totalBosses + ')：' + target.def.ico + target.def.name + ' Lv.' + target.def.dangerLv + ' ' + target.arrow + target.dist + 'm'
      };
    }
    return { stage: 3, text: '💀 討伐區域首領（' + defeated.length + '/' + totalBosses + '）' };
  };
})(window.RPG = window.RPG || {});
