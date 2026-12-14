(function (RPG) {
  'use strict';

  RPG.data = RPG.data || {};
  RPG.enemies = RPG.enemies || {};

  // 五種職能敵人模型（Grunt/Swarm/Tank/Sniper/Leader）
  RPG.data.ENEMY_ROLES = {
    grunt:  { label: '雜兵', badge: '🛡️', color: '#ea580c', stroke: '#fed7aa', r: 16, hpMult: 1.0,  atkMult: 1.0,  spd: 112, poise: 0,   defRate: 0.0,  style: 'melee',  teleDur: 0.65, range: 64 },
    swarm:  { label: '群聚', badge: '⚡', color: '#10b981', stroke: '#a7f3d0', r: 12, hpMult: 0.55, atkMult: 0.72, spd: 175, poise: 0,   defRate: 0.0,  style: 'melee',  teleDur: 0.45, range: 52 },
    tank:   { label: '坦克', badge: '🏰', color: '#1d4ed8', stroke: '#93c5fd', r: 23, hpMult: 2.35, atkMult: 1.35, spd: 72,  poise: 100, defRate: 0.25, style: 'slam',   teleDur: 0.90, range: 92 },
    sniper: { label: '狙擊', badge: '🎯', color: '#c026d3', stroke: '#f5d0fe', r: 15, hpMult: 0.85, atkMult: 1.25, spd: 95,  poise: 0,   defRate: 0.0,  style: 'ranged', teleDur: 0.95, range: 310 },
    leader: { label: '隊長', badge: '👑', color: '#eab308', stroke: '#fef08a', r: 19, hpMult: 1.65, atkMult: 1.15, spd: 102, poise: 80,  defRate: 0.12, style: 'melee',  teleDur: 0.72, range: 72, auraR: 190 }
  };

  // 區域主題怪物外觀與名稱（新手微光村周邊為「史萊姆與哥布林斥候」主題，各生態系有專屬族群）
  RPG.data.BIOME_ENEMY_THEMES = {
    starter: {
      grunt:  { label: '草地史萊姆', badge: '🟢', color: '#22c55e', stroke: '#bbf7d0' },
      swarm:  { label: '哥布林斥候', badge: '👺', color: '#65a30d', stroke: '#d9f99d' },
      tank:   { label: '鐵牙野豬',   badge: '🐗', color: '#9a3412', stroke: '#fed7aa' },
      sniper: { label: '哥布林投石手', badge: '🏹', color: '#4d7c0f', stroke: '#bef264' },
      leader: { label: '哥布林旗手', badge: '🚩', color: '#ca8a04', stroke: '#fef08a' }
    },
    meadow: {
      grunt:  { label: '綠野史萊姆', badge: '🟢', color: '#16a34a', stroke: '#bbf7d0' },
      swarm:  { label: '荒原哥布林', badge: '👺', color: '#65a30d', stroke: '#d9f99d' },
      tank:   { label: '巨角野豬王', badge: '🐗', color: '#9a3412', stroke: '#fed7aa' },
      sniper: { label: '荒原遊俠',   badge: '🏹', color: '#0d9488', stroke: '#99f6e4' },
      leader: { label: '部落旗手',   badge: '🚩', color: '#d97706', stroke: '#fde68a' }
    },
    forest: {
      grunt:  { label: '迷霧影狼',   badge: '🐺', color: '#334155', stroke: '#cbd5e1' },
      swarm:  { label: '毒孢蘑菇精', badge: '🍄', color: '#be185d', stroke: '#fbcfe8' },
      tank:   { label: '古樹守衛',   badge: '🌳', color: '#166534', stroke: '#86efac' },
      sniper: { label: '林間妖精弓手', badge: '🧚', color: '#7e22ce', stroke: '#e9d5ff' },
      leader: { label: '林地鹿靈',   badge: '🦌', color: '#b45309', stroke: '#fde68a' }
    },
    desert: {
      grunt:  { label: '赤砂毒蠍',   badge: '🦂', color: '#c2410c', stroke: '#fed7aa' },
      swarm:  { label: '沙丘響尾蛇', badge: '🐍', color: '#a16207', stroke: '#fef08a' },
      tank:   { label: '砂岩魔像',   badge: '🗿', color: '#78716c', stroke: '#e7e5e4' },
      sniper: { label: '沙盜弩手',   badge: '🏹', color: '#b91c1c', stroke: '#fecaca' },
      leader: { label: '沙海頭目',   badge: '👳', color: '#eab308', stroke: '#fef08a' }
    },
    tundra: {
      grunt:  { label: '霜原雪熊',   badge: '🐻', color: '#475569', stroke: '#e2e8f0' },
      swarm:  { label: '冰牙雪狼',   badge: '🐺', color: '#0284c7', stroke: '#bae6fd' },
      tank:   { label: '永凍冰巨魔', badge: '🧊', color: '#0369a1', stroke: '#7dd3fc' },
      sniper: { label: '霜晶術士',   badge: '❄️', color: '#2563eb', stroke: '#bfdbfe' },
      leader: { label: '寒冰薩滿',   badge: '👑', color: '#0891b2', stroke: '#a5f3fc' }
    },
    swamp: {
      grunt:  { label: '劇毒巨蛙',   badge: '🐸', color: '#15803d', stroke: '#86efac' },
      swarm:  { label: '腐沼毒蜂',   badge: '🦟', color: '#4d7c0f', stroke: '#d9f99d' },
      tank:   { label: '泥潭巨鱷',   badge: '🐊', color: '#1e3a2f', stroke: '#6ee7b7' },
      sniper: { label: '沼澤巫醫',   badge: '🧪', color: '#7e22ce', stroke: '#d8b4fe' },
      leader: { label: '毒霧祭司',   badge: '🧙', color: '#6b21a8', stroke: '#f3e8ff' }
    },
    ruins: {
      grunt:  { label: '遺跡骷髏兵', badge: '💀', color: '#475569', stroke: '#f1f5f9' },
      swarm:  { label: '暗翼石像鬼', badge: '🦇', color: '#3b0764', stroke: '#d8b4fe' },
      tank:   { label: '黑曜石守衛', badge: '⚔️', color: '#1e293b', stroke: '#93c5fd' },
      sniper: { label: '符文魔砲',   badge: '🔮', color: '#a21caf', stroke: '#f5d0fe' },
      leader: { label: '亡靈指揮官', badge: '👑', color: '#b45309', stroke: '#fde047' }
    },
    hills: {
      grunt:  { label: '丘陵野狼',   badge: '🐺', color: '#4d7c0f', stroke: '#d9f99d' },
      swarm:  { label: '哥布林突襲兵', badge: '👺', color: '#65a30d', stroke: '#ecfccb' },
      tank:   { label: '巨岩山豬',   badge: '🐗', color: '#92400e', stroke: '#fed7aa' },
      sniper: { label: '丘陵獵手',   badge: '🏹', color: '#15803d', stroke: '#bbf7d0' },
      leader: { label: '丘陵戰酋',   badge: '🚩', color: '#d97706', stroke: '#fde68a' }
    },
    delta: {
      grunt:  { label: '河岸魚人',   badge: '🐟', color: '#0f766e', stroke: '#99f6e4' },
      swarm:  { label: '泥潭水蛭',   badge: '🪱', color: '#115e59', stroke: '#5eead4' },
      tank:   { label: '河谷巨鱷',   badge: '🐊', color: '#134e4a', stroke: '#6ee7b7' },
      sniper: { label: '毒鏢漁妖',   badge: '🎯', color: '#0e7490', stroke: '#a5f3fc' },
      leader: { label: '潮汐祭司',   badge: '🔱', color: '#0284c7', stroke: '#bae6fd' }
    },
    deep_desert: {
      grunt:  { label: '黃金沙蠍',   badge: '🦂', color: '#b45309', stroke: '#fde047' },
      swarm:  { label: '烈焰沙蛇',   badge: '🐍', color: '#c2410c', stroke: '#fdba74' },
      tank:   { label: '神殿砂魔像', badge: '🗿', color: '#78350f', stroke: '#fef08a' },
      sniper: { label: '太陽神官',   badge: '☀️', color: '#d97706', stroke: '#fef9c3' },
      leader: { label: '沙海法老衛', badge: '👑', color: '#eab308', stroke: '#fffbeb' }
    },
    wasteland: {
      grunt:  { label: '枯骨戰士',   badge: '🦴', color: '#57534e', stroke: '#e7e5e4' },
      swarm:  { label: '荒原禿鷲',   badge: '🦅', color: '#44403c', stroke: '#d6d3d1' },
      tank:   { label: '骸骨巨獸',   badge: '🦬', color: '#292524', stroke: '#a8a29e' },
      sniper: { label: '骨弓遊魂',   badge: '🏹', color: '#78716c', stroke: '#f5f5f4' },
      leader: { label: '白骨督軍',   badge: '💀', color: '#991b1b', stroke: '#fca5a5' }
    },
    volcano: {
      grunt:  { label: '熔岩火靈',   badge: '🔥', color: '#dc2626', stroke: '#fed7aa' },
      swarm:  { label: '灰燼小鬼',   badge: '😈', color: '#991b1b', stroke: '#fca5a5' },
      tank:   { label: '黑曜熔岩像', badge: '🌋', color: '#450a0a', stroke: '#fb923c' },
      sniper: { label: '炎爆術士',   badge: '☄️', color: '#ea580c', stroke: '#fde047' },
      leader: { label: '烈焰督軍',   badge: '👑', color: '#b91c1c', stroke: '#fef08a' }
    },
    pirate_isle: {
      grunt:  { label: '海盜水手',   badge: '🏴‍☠️', color: '#92400e', stroke: '#fde68a' },
      swarm:  { label: '海灣鸚鵡怪', badge: '🦜', color: '#15803d', stroke: '#bbf7d0' },
      tank:   { label: '鐵鉤大副',   badge: '⚓', color: '#1e293b', stroke: '#cbd5e1' },
      sniper: { label: '火槍海盜',   badge: '🔫', color: '#b45309', stroke: '#fef08a' },
      leader: { label: '海盜舵手',   badge: '🧭', color: '#ca8a04', stroke: '#fef9c3' }
    },
    ghost_reef: {
      grunt:  { label: '幽靈水手',   badge: '👻', color: '#0f766e', stroke: '#99f6e4' },
      swarm:  { label: '怨靈海霧',   badge: '🌫️', color: '#1e293b', stroke: '#5eead4' },
      tank:   { label: '沉船錨魔',   badge: '⚓', color: '#134e4a', stroke: '#6ee7b7' },
      sniper: { label: '咒燈幽魂',   badge: '🏮', color: '#0e7490', stroke: '#a5f3fc' },
      leader: { label: '幽靈大副',   badge: '💀', color: '#115e59', stroke: '#fde047' }
    },
    island_star: {
      grunt:  { label: '星界哨兵',   badge: '✨', color: '#1d4ed8', stroke: '#bae6fd' },
      swarm:  { label: '雷光精靈',   badge: '⚡', color: '#0284c7', stroke: '#fde047' },
      tank:   { label: '天穹泰坦',   badge: '🛡️', color: '#1e3a8a', stroke: '#93c5fd' },
      sniper: { label: '星隕法師',   badge: '🌠', color: '#4338ca', stroke: '#c7d2fe' },
      leader: { label: '星界執政官', badge: '👑', color: '#0369a1', stroke: '#fef08a' }
    },
    island_void: {
      grunt:  { label: '虛空行者',   badge: '👾', color: '#581c87', stroke: '#e879f9' },
      swarm:  { label: '裂隙幼蟲',   badge: '🕷️', color: '#3b0764', stroke: '#f0abfc' },
      tank:   { label: '深淵吞噬魔', badge: '🐙', color: '#2e1065', stroke: '#c084fc' },
      sniper: { label: '虛空凝視眼', badge: '👁️', color: '#701a75', stroke: '#f5d0fe' },
      leader: { label: '裂隙先知',   badge: '🔮', color: '#86198f', stroke: '#fde047' }
    },
    island_abyss: {
      grunt:  { label: '龍裔親衛',   badge: '🐲', color: '#4c1d95', stroke: '#fde047' },
      swarm:  { label: '深淵幼龍',   badge: '🦇', color: '#5b21b6', stroke: '#ddd6fe' },
      tank:   { label: '黑龍重甲衛', badge: '🛡️', color: '#1e1b4b', stroke: '#a78bfa' },
      sniper: { label: '龍息祭司',   badge: '🔥', color: '#7e22ce', stroke: '#fdba74' },
      leader: { label: '古龍騎士長', badge: '👑', color: '#6d28d9', stroke: '#fef08a' }
    }
  };

  RPG.enemies.createEnemyByRole = function (x, y, role, squadId, isNeutral, isElite) {
    const cfg = RPG.data.ENEMY_ROLES[role] || RPG.data.ENEMY_ROLES.grunt;
    const dist = Math.hypot(x, y);
    const dangerLv = RPG.terrain ? RPG.terrain.getDangerLevelAt(x, y) : Math.max(1, Math.floor(dist / 650) + 1);
    // Lv.1 → Lv.100 平滑線性+輕微二階成長，配合漸近線防禦與多項式經驗曲線
    const scale = 1 + (dangerLv - 1) * 0.24 + Math.pow(dangerLv - 1, 1.32) * 0.04;
    const eliteMult = isElite ? 1.85 : 1.0;
    const maxHp = Math.floor(54 * scale * cfg.hpMult * eliteMult);
    const maxPoise = isElite ? Math.max(115, Math.floor(cfg.poise * 1.45)) : cfg.poise;

    // 依距離與生態系套用主題怪物外觀（微光村周邊 < 950px 專屬史萊姆與哥布林主題）
    const biome = RPG.noise ? RPG.noise.getBiomeAt(x, y) : 'meadow';
    const themeKey = dist < 950 ? 'starter' : (RPG.data.BIOME_ENEMY_THEMES[biome] ? biome : 'meadow');
    const theme = RPG.data.BIOME_ENEMY_THEMES[themeKey][role] || cfg;

    return {
      x, y, homeX: x, homeY: y,
      role, themeKey, squadId,
      r: isElite ? cfg.r + 4 : cfg.r,
      color: isElite ? '#7e22ce' : theme.color,
      stroke: isElite ? '#fde047' : theme.stroke,
      badge: isElite ? '👹' : theme.badge,
      label: (isElite ? '精英' : '') + theme.label,
      dangerLv, isElite: !!isElite,
      facingX: 1, facingY: 0, isMoving: false, attackAnimTimer: 0, animPhase: Math.random() * 6.28,
      behavior: isNeutral ? 'neutral' : 'aggressive',
      style: cfg.style,
      defRate: cfg.defRate,
      auraR: cfg.auraR || 0,
      provoked: false, alive: true, respawnTimer: 0,
      hp: maxHp, maxHp, displayHp: maxHp, hpDelayTimer: 0,
      // 架勢條與破防霸體狀態
      poise: maxPoise, maxPoise,
      staggerTimer: 0, superArmorTimer: 0,
      // 公平攻擊前搖狀態
      telegraph: null, // { type:'arc'|'circle'|'line', timer, maxTimer, ang, x, y, r }
      teleDur: cfg.teleDur,
      atkRange: cfg.range,
      // 光環增益（由附近 Leader 提供）
      buffedByLeader: false,
      atk: Math.floor(9 * scale * cfg.atkMult * (isElite ? 1.35 : 1)),
      speed: cfg.spd * (isElite ? 1.06 : 1),
      gold: Math.floor(11 * scale * (isElite ? 2.0 : 1)),
      exp: Math.floor(17 * scale * (isElite ? 2.0 : 1)),
      atkCd: 0.7, knockX: 0, knockY: 0, pendingKbX: 0, pendingKbY: 0,
      scaleX: 1, scaleY: 1, hitFlashFrames: 0, hitShakeTimer: 0,
      burnTimer: 0, burnTick: 0, slowTimer: 0, freezeTimer: 0, stunTimer: 0,
      poisonTimer: 0, poisonTick: 0, superconductTimer: 0, toxicIce: false,
      reactionCds: {}, ccWindowTimer: 0, ccCount: 0,
      wanderAng: Math.random() * Math.PI * 2, wanderTimer: 1.5
    };
  };

  // 村莊與城鎮營火旁的「傷害測試木樁（Training Dummy）」
  RPG.enemies.createTrainingDummy = function (x, y, id) {
    return {
      id: id || 'dummy',
      x, y, homeX: x, homeY: y,
      role: 'dummy', squadId: null,
      isDummy: true,
      r: 20,
      color: '#92400e',
      stroke: '#fde68a',
      badge: '🎯',
      label: '傷害測試木樁',
      dangerLv: 1, isElite: false,
      behavior: 'neutral', style: 'none',
      defRate: 0, auraR: 0,
      provoked: false, alive: true, respawnTimer: 0,
      hp: 999999, maxHp: 999999, displayHp: 999999, hpDelayTimer: 0,
      poise: 120, maxPoise: 120,
      staggerTimer: 0, superArmorTimer: 0,
      telegraph: null, teleDur: 99, atkRange: 0,
      buffedByLeader: false,
      atk: 0, speed: 0, gold: 0, exp: 0,
      atkCd: 99, knockX: 0, knockY: 0, pendingKbX: 0, pendingKbY: 0,
      scaleX: 1, scaleY: 1, hitFlashFrames: 0, hitShakeTimer: 0,
      burnTimer: 0, burnTick: 0, slowTimer: 0, freezeTimer: 0, stunTimer: 0,
      poisonTimer: 0, poisonTick: 0, superconductTimer: 0, toxicIce: false,
      reactionCds: {}, ccWindowTimer: 0, ccCount: 0,
      wanderAng: 0, wanderTimer: 99,
      // DPS 統計視窗（近 5 秒滑動平均）
      hitLog: [],
      lastHit: 0,
      dps5s: 0,
      lastHitTime: -99
    };
  };

  // 更新木樁近 5 秒平均 DPS（亦供開機自檢呼叫）
  RPG.enemies.updateDummyDps = function (dummy, now) {
    if (!dummy || !dummy.hitLog) return 0;
    const cutoff = now - 5.0;
    while (dummy.hitLog.length > 0 && dummy.hitLog[0].t < cutoff) {
      dummy.hitLog.shift();
    }
    let sum = 0;
    for (let i = 0; i < dummy.hitLog.length; i++) sum += dummy.hitLog[i].dmg;
    dummy.dps5s = sum / 5.0;
    return dummy.dps5s;
  };
})(window.RPG = window.RPG || {});
