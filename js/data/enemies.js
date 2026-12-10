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

  RPG.enemies.createEnemyByRole = function (x, y, role, squadId, isNeutral, isElite) {
    const cfg = RPG.data.ENEMY_ROLES[role] || RPG.data.ENEMY_ROLES.grunt;
    const dist = Math.hypot(x, y);
    const dangerLv = Math.max(1, Math.floor(dist / 650) + 1);
    const scale = 1 + (dangerLv - 1) * 0.38;
    const eliteMult = isElite ? 1.85 : 1.0;
    const maxHp = Math.floor(56 * scale * cfg.hpMult * eliteMult);
    const maxPoise = isElite ? Math.max(115, Math.floor(cfg.poise * 1.45)) : cfg.poise;

    return {
      x, y, homeX: x, homeY: y,
      role, squadId,
      r: isElite ? cfg.r + 4 : cfg.r,
      color: isElite ? '#7e22ce' : cfg.color,
      stroke: isElite ? '#fde047' : cfg.stroke,
      badge: isElite ? '👹' : cfg.badge,
      label: (isElite ? '精英' : '') + cfg.label,
      dangerLv, isElite: !!isElite,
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
