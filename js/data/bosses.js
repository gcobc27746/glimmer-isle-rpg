(function (RPG) {
  'use strict';

  RPG.data = RPG.data || {};
  RPG.bosses = RPG.bosses || {};

  // 4 隻固定方位的生態系區域 Boss（確定性座標，避開微光村與聚落安全區）
  RPG.data.BOSS_DEFINITIONS = [
    {
      id: 'boss_forest',
      name: '迷霧古樹王',
      ico: '🌲',
      biome: 'forest',
      x: 1050,
      y: -1020,
      dangerLv: 3,
      r: 30,
      color: '#166534',
      stroke: '#86efac',
      hp: 460,
      atk: 20,
      poise: 180,
      speed: 88,
      defRate: 0.14,
      gold: 160,
      exp: 180,
      patterns: ['wide_arc', 'slam']
    },
    {
      id: 'boss_desert',
      name: '炙沙巨蠍王',
      ico: '🦂',
      biome: 'desert',
      x: 1520,
      y: 1480,
      dangerLv: 4,
      r: 31,
      color: '#b45309',
      stroke: '#fde047',
      hp: 640,
      atk: 26,
      poise: 210,
      speed: 98,
      defRate: 0.16,
      gold: 230,
      exp: 260,
      patterns: ['multi_line', 'slam']
    },
    {
      id: 'boss_tundra',
      name: '永凍霜巨像',
      ico: '❄️',
      biome: 'tundra',
      x: -1980,
      y: -1950,
      dangerLv: 5,
      r: 33,
      color: '#0369a1',
      stroke: '#bae6fd',
      hp: 860,
      atk: 32,
      poise: 240,
      speed: 82,
      defRate: 0.22,
      gold: 320,
      exp: 360,
      patterns: ['slam', 'multi_line', 'wide_arc']
    },
    {
      id: 'boss_ruins',
      name: '遠古符文領主',
      ico: '👑',
      biome: 'ruins',
      x: -2480,
      y: 2450,
      dangerLv: 6,
      r: 34,
      color: '#6d28d9',
      stroke: '#fde047',
      hp: 1120,
      atk: 38,
      poise: 260,
      speed: 102,
      defRate: 0.24,
      gold: 450,
      exp: 500,
      patterns: ['multi_line', 'nova_slam', 'wide_arc']
    }
  ];

  RPG.bosses.createBossInstance = function (def) {
    return {
      id: def.id,
      bossId: def.id,
      x: def.x,
      y: def.y,
      homeX: def.x,
      homeY: def.y,
      role: 'boss',
      squadId: def.id + '_sq',
      isBoss: true,
      isElite: true,
      r: def.r,
      color: def.color,
      stroke: def.stroke,
      badge: def.ico,
      label: def.name,
      dangerLv: def.dangerLv,
      behavior: 'aggressive',
      style: 'boss',
      defRate: def.defRate,
      auraR: 0,
      provoked: false,
      alive: true,
      respawnTimer: 0,
      hp: def.hp,
      maxHp: def.hp,
      displayHp: def.hp,
      hpDelayTimer: 0,
      poise: def.poise,
      maxPoise: def.poise,
      staggerTimer: 0,
      superArmorTimer: 0,
      telegraph: null,
      teleDur: 0.85,
      atkRange: 110,
      buffedByLeader: false,
      atk: def.atk,
      speed: def.speed,
      gold: def.gold,
      exp: def.exp,
      atkCd: 0.9,
      knockX: 0,
      knockY: 0,
      pendingKbX: 0,
      pendingKbY: 0,
      scaleX: 1,
      scaleY: 1,
      hitFlashFrames: 0,
      hitShakeTimer: 0,
      burnTimer: 0,
      burnTick: 0,
      slowTimer: 0,
      freezeTimer: 0,
      stunTimer: 0,
      wanderAng: 0,
      wanderTimer: 2.0,
      patterns: def.patterns.slice(),
      patternIdx: 0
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

  // 尋找距離玩家最近的未擊敗區域 Boss
  RPG.bosses.getNearestUndefeatedBoss = function (player) {
    const p = player || RPG.state.player;
    const defeated = new Set(p.defeatedBosses || []);
    let best = null, bestD = Infinity;
    RPG.data.BOSS_DEFINITIONS.forEach(def => {
      if (defeated.has(def.id)) return;
      const d = Math.hypot(def.x - p.x, def.y - p.y);
      if (d < bestD) { bestD = d; best = { def, dist: Math.round(d), arrow: getDirectionArrow(def.x - p.x, def.y - p.y) }; }
    });
    return best;
  };

  // 漸進式任務狀態機（Stage 1 -> Stage 2 -> Stage 3 -> Stage 4）
  RPG.bosses.getQuestStatus = function (player) {
    const p = player || RPG.state.player;
    const defeated = Array.isArray(p.defeatedBosses) ? p.defeatedBosses : [];
    const totalBosses = RPG.data.BOSS_DEFINITIONS.length;

    if (defeated.length >= totalBosses) {
      return { stage: 4, text: '🏆 微光島傳奇：已討伐全部 4 隻區域首領！' };
    }

    const kills = p.totalKills || 0;
    if (kills < 1) {
      return { stage: 1, text: '🧭 試煉：出村擊敗 1 名野外敵人' };
    }

    const hasElementSkill = (p.nodes && (p.nodes.f_core > 0 || p.nodes.i_core > 0 || p.nodes.l_core > 0));
    const hasAffixGear = RPG.equipment ? RPG.equipment.getActiveAffixes(p).size > 0 : false;
    if (!hasElementSkill && !hasAffixGear) {
      return { stage: 2, text: '🧭 流派啟蒙：按✨解鎖元素技能，或裝備詞條裝' };
    }

    const nearest = RPG.bosses.getNearestUndefeatedBoss(p);
    if (nearest) {
      return {
        stage: 3,
        text: '💀 討伐首領(' + defeated.length + '/' + totalBosses + ')：' + nearest.def.ico + nearest.def.name + ' ' + nearest.arrow + nearest.dist + 'm'
      };
    }
    return { stage: 3, text: '💀 討伐區域首領（' + defeated.length + '/' + totalBosses + '）' };
  };
})(window.RPG = window.RPG || {});
