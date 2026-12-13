(function (RPG) {
  'use strict';

  // 7 大系別技能交互與場地物件反應中樞（嚴格防傷害爆炸、防無限遞迴、控場遞減）
  const REACTION_OPTS = { isReaction: true, isProc: true, procDepth: 1, canCrit: false };

  function getNearbyEnemies(x, y, rad) {
    const out = [];
    RPG.world.getActiveChunks(2).forEach(ch => ch.enemies.forEach(e => {
      if (e.alive && Math.hypot(e.x - x, e.y - y) <= rad + e.r) out.push(e);
    }));
    return out;
  }

  // Boss 與精英控場遞減（10s 內 100% -> 50% -> 免疫）
  function applyControlledCC(e, field, baseDur) {
    if (!e || !e.alive) return false;
    let dur = baseDur;
    if (e.isBoss || e.isElite) {
      if ((e.ccWindowTimer || 0) <= 0) { e.ccCount = 0; e.ccWindowTimer = 10.0; }
      if (e.ccCount >= 2) {
        RPG.vfx.spawnFloat(e.x, e.y - e.r - 22, '🛡️ 控場免疫', '#94a3b8');
        return false;
      }
      if (e.ccCount === 1) dur *= 0.5;
      e.ccCount++;
    }
    e[field] = Math.max(e[field] || 0, dur);
    return true;
  }

  function canReact(e, key) {
    if (!e.reactionCds) e.reactionCds = {};
    return (e.reactionCds[key] || 0) <= 0;
  }

  function setReactCd(e, key, sec) {
    if (!e.reactionCds) e.reactionCds = {};
    e.reactionCds[key] = sec;
  }

  function spawnShards(x, y, color, count, shape) {
    const parts = RPG.state.particles;
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 / count) * i + (Math.random() - 0.5) * 0.4;
      const spd = 90 + Math.random() * 140;
      parts.push({
        x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd,
        r: 4.5 + Math.random() * 3, color, life: 0.42, maxLife: 0.42,
        shape: shape || 'shard', rot: a
      });
    }
  }

  // 【連攜支線】裂地聚能 / 裂地毒湧：石柱與附近毒池／龍捲共鳴，將敵人強力彈入中心並造成聚能震傷
  function triggerEarthPullSynergy(px, py, targetHaz) {
    const st = RPG.state;
    const player = st.player;
    if (!targetHaz || (player.nodes.e_syn_b || 0) <= 0) return false;
    if (targetHaz.lastEarthPullAt && (st.gameTime - targetHaz.lastEarthPullAt) < 0.45) return false;
    targetHaz.lastEarthPullAt = st.gameTime;

    const isPoison = targetHaz.type === 'poison_pool';
    const col = isPoison ? '#4ade80' : '#5eead4';
    const pullRad = (targetHaz.r || 90) + 140;

    if (isPoison) {
      targetHaz.life = Math.min((targetHaz.maxLife || 6.0) + 2.0, targetHaz.life + 2.0);
    }

    RPG.SoundFX.play('stagger');
    RPG.vfx.addTrauma(0.30);
    // 能量地脈連線（石柱 -> 毒池／龍捲中心）
    st.bolts.push({ x1: px, y1: py, x2: targetHaz.x, y2: targetHaz.y, life: 0.42, color: col });
    // 外圈向內收縮的聚能環 + 中心爆閃環
    RPG.vfx.addShockwave(targetHaz.x, targetHaz.y, pullRad, col, 7, { implode: true, duration: 0.42 });
    RPG.vfx.addShockwave(targetHaz.x, targetHaz.y, (targetHaz.r || 90) + 24, '#fde68a', 5, { duration: 0.32 });
    if (RPG.pixelfx && isPoison) {
      RPG.pixelfx.spawnBurst(targetHaz.x, targetHaz.y, 'poison_blast', 2.8, '#4ade80');
    }

    // 向中心聚攏的粒子流
    for (let i = 0; i < 14; i++) {
      const a = (Math.PI * 2 / 14) * i + Math.random() * 0.25;
      const dist = pullRad * (0.75 + Math.random() * 0.25);
      const sx = targetHaz.x + Math.cos(a) * dist;
      const sy = targetHaz.y + Math.sin(a) * dist;
      const spd = dist / 0.38;
      st.particles.push({
        x: sx, y: sy,
        vx: -Math.cos(a) * spd, vy: -Math.sin(a) * spd,
        r: 4, color: col, life: 0.38, maxLife: 0.38, star: i % 2 === 0
      });
    }

    RPG.vfx.spawnFloat(
      targetHaz.x,
      targetHaz.y - 34,
      isPoison ? '🪨☠️ 裂地毒湧!' : '🪨🌪️ 裂地聚能!',
      col,
      { isCrit: true }
    );

    getNearbyEnemies(targetHaz.x, targetHaz.y, pullRad).forEach(e => {
      const dx = targetHaz.x - e.x, dy = targetHaz.y - e.y, d = Math.hypot(dx, dy) || 1;
      if (!e.isDummy && d > 18) {
        const pullV = Math.min(480, Math.max(260, d * 2.9));
        e.knockX += (dx / d) * pullV;
        e.knockY += (dy / d) * pullV;
      }
      if (isPoison) {
        e.poisonTimer = Math.max(e.poisonTimer || 0, 5.0 + (player.nodes.p_a2 || 0) * 1.2);
      }
      RPG.combat.damageEnemy(
        e,
        player.atk * 0.85,
        col,
        Object.assign({ poiseDmg: 20, prefix: isPoison ? '🪨☠️' : '🪨🌪️' }, REACTION_OPTS)
      );
    });
    return true;
  }

  // 當毒池剛落地或龍捲剛生成時，若附近已有近期升起的石柱，也自動銜接觸發「裂地聚能」
  function onHazardCreated(hazard) {
    const st = RPG.state;
    const player = st.player;
    if (!hazard || (hazard.type !== 'poison_pool' && hazard.type !== 'tornado')) return false;
    if ((player.nodes.e_syn_b || 0) <= 0) return false;
    const nearPillar = st.pillars.find(pl =>
      Math.hypot(pl.x - hazard.x, pl.y - hazard.y) <= 280 &&
      (pl.maxLife - pl.life) <= 2.2
    );
    if (nearPillar) return triggerEarthPullSynergy(nearPillar.x, nearPillar.y, hazard);
    return false;
  }

  // 1. 召喚大地石柱（場上最多同時 2 根，持續 8 秒，可擋怪擋箭；含「裂地聚能」連攜支線）
  function spawnPillar(x, y, r) {
    const st = RPG.state;
    const player = st.player;
    if (st.pillars.length >= 2) st.pillars.shift();
    const baseLife = 8.0 + (player.nodes.e_a2 || 0) * 1.5;
    const p = {
      id: 'pil_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
      x, y, r: r || 24, life: baseLife, maxLife: baseLife,
      mode: 'rock', // 'rock' | 'magma' | 'tesla'
      tick: 0.4,
      transformed: false
    };
    st.pillars.push(p);
    RPG.vfx.addShockwave(x, y, 58, '#94a3b8', 5);
    spawnShards(x, y, '#cbd5e1', 7, 'rock');

    // 【連攜支線】裂地聚能：在龍捲風或毒池附近（280px）升起石柱時，將周圍敵人彈向該場地中心集中並觸發震波
    if ((player.nodes.e_syn_b || 0) > 0) {
      let bestHaz = null, bestD = 280;
      st.hazards.forEach(h => {
        if (h.type === 'tornado' || h.type === 'poison_pool') {
          const d = Math.hypot(h.x - x, h.y - y);
          if (d <= bestD) { bestD = d; bestHaz = h; }
        }
      });
      if (bestHaz) triggerEarthPullSynergy(x, y, bestHaz);
    }
    return p;
  }

  // 2. 主動震碎石柱 -> 🪨💥 碎柱濺射（1.25× ATK + 3 秒緩速 + 25 削韌）
  function shatterPillar(pillar) {
    const st = RPG.state;
    const idx = st.pillars.indexOf(pillar);
    if (idx === -1) return false;
    st.pillars.splice(idx, 1);

    const player = st.player;
    const bonus = 1 + (player.nodes.e_a2 || 0) * 0.18;
    const rad = 135;
    RPG.SoundFX.play('stagger');
    RPG.vfx.addTrauma(0.36);
    RPG.vfx.addShockwave(pillar.x, pillar.y, rad, '#d6d3d1', 7);
    if (RPG.pixelfx) RPG.pixelfx.spawnBurst(pillar.x, pillar.y, 'rock_shatter', 3.4, '#a8a29e');
    spawnShards(pillar.x, pillar.y, '#a8a29e', 12, 'rock');
    RPG.vfx.spawnFloat(pillar.x, pillar.y - 26, '🪨💥 碎柱濺射!', '#fde68a', { isCrit: true });

    getNearbyEnemies(pillar.x, pillar.y, rad).forEach(e => {
      e.slowTimer = Math.max(e.slowTimer, 3.0 + (player.nodes.e_a2 || 0) * 0.6);
      RPG.combat.damageEnemy(e, player.atk * 1.25 * bonus, '#d6d3d1', Object.assign({ poiseDmg: 25, prefix: '🪨' }, REACTION_OPTS));
    });
    return true;
  }

  // 3. 引爆毒池 -> ☠️🔥 毒氣爆燃（1.45× ATK + 35 削韌；離爆心過近會自傷 12% MaxHP）
  function detonatePoisonPool(pool) {
    const st = RPG.state;
    const idx = st.hazards.indexOf(pool);
    if (idx === -1) return false;
    st.hazards.splice(idx, 1);

    const player = st.player;
    const cat = (player.nodes.p_syn_core || 0) > 0;
    const rad = (pool.r || 90) + 35 + (cat ? 28 : 0);
    const poiseDmg = 35 + (cat ? 12 : 0);
    RPG.SoundFX.play('fire');
    RPG.vfx.addTrauma(0.55);
    RPG.vfx.addShockwave(pool.x, pool.y, rad, '#4ade80', 9);
    RPG.vfx.addShockwave(pool.x, pool.y, rad * 0.7, '#fde047', 5);
    if (RPG.pixelfx) RPG.pixelfx.spawnBurst(pool.x, pool.y, 'poison_blast', 4.4, '#4ade80');
    RPG.vfx.spawnParticles(pool.x, pool.y, '#4ade80', 22);
    RPG.vfx.spawnFloat(pool.x, pool.y - 28, '☠️🔥 毒氣爆燃!', '#4ade80', { isCrit: true });

    getNearbyEnemies(pool.x, pool.y, rad).forEach(e => {
      e.poisonTimer = 0;
      RPG.combat.damageEnemy(e, player.atk * 1.45, '#4ade80', Object.assign({ poiseDmg, prefix: '☠️🔥' }, REACTION_OPTS));
    });

    // 風險與報酬：若玩家距離引爆點 <= 110px，自己也會受 12% MaxHP 爆燃傷害（閃避無敵幀可規避；點出「爆燃催化」再返還 30% 劇毒冷卻）
    if (Math.hypot(player.x - pool.x, player.y - pool.y) <= 110) {
      if (player.invulnTimer > 0 && cat) {
        player.cds.poison = Math.max(0, (player.cds.poison || 0) * 0.7);
        RPG.vfx.spawnFloat(player.x, player.y - 36, '💨 閃避催化 -30%CD!', '#86efac', { isCrit: true });
      } else {
        const selfRaw = Math.max(8, Math.round(player.maxHp * 0.12));
        RPG.vfx.spawnFloat(player.x, player.y - 36, '⚠️ 爆燃波及!', '#fb7185');
        RPG.combat.damagePlayer(selfRaw);
      }
    }
    return true;
  }

  // 4. 染色龍捲（每個龍捲最多僅染色 1 次；需解鎖對應疾風連攜支線才會染色！）
  function canDyeElement(elem, player) {
    const n = (player || RPG.state.player).nodes || {};
    if (elem === 'flame') return (n.w_syn_core || 0) > 0;
    if (elem === 'frost' || elem === 'lightning') return (n.w_syn_a || 0) > 0;
    if (elem === 'poison') return (n.w_syn_b || 0) > 0;
    return false;
  }

  function dyeTornado(tornado, elem) {
    if (!tornado || tornado.dyedElement) return false;
    if (!canDyeElement(elem, RPG.state.player)) return false;
    const meta = {
      flame:     { color: '#f97316', label: '🔥🌪️ 烈焰龍捲!' },
      frost:     { color: '#7dd3fc', label: '❄️🌪️ 暴風雪域!' },
      lightning: { color: '#fde047', label: '⚡🌪️ 雷暴氣旋!' },
      poison:    { color: '#4ade80', label: '☠️🌪️ 毒霧氣旋!' }
    }[elem];
    if (!meta) return false;
    tornado.dyedElement = elem;
    tornado.color = meta.color;
    RPG.vfx.addShockwave(tornado.x, tornado.y, tornado.r, meta.color, 6);
    RPG.vfx.spawnFloat(tornado.x, tornado.y - 30, meta.label, meta.color, { isCrit: true });
    return true;
  }

  // 5. 檢查技能／攻擊與場地物件（石柱／毒池／龍捲／雷雲）的交互（嚴格依已解鎖連攜節點判定）
  function interactWithConstructs(x, y, rad, element, actionTag) {
    const st = RPG.state;
    const n = st.player.nodes || {};
    const resBonusLife = (n.e_syn_a || 0) > 0 ? 2.0 : 0;
    let count = 0;

    // 石柱交互（碎柱飛石 / 熔岩灌注 / 高壓導柱）
    for (let i = st.pillars.length - 1; i >= 0; i--) {
      const p = st.pillars[i];
      if (Math.hypot(p.x - x, p.y - y) > rad + p.r) continue;
      if ((actionTag === 'slash' || actionTag === 'heavy' || element === 'earth') && (n.e_syn_core || 0) > 0) {
        if (shatterPillar(p)) count++;
      } else if (element === 'flame' && !p.transformed && (n.f_syn_a || 0) > 0) {
        p.transformed = true; p.mode = 'magma'; p.life = Math.max(p.life, 5.0 + resBonusLife); p.tick = 0.2;
        RPG.vfx.spawnFloat(p.x, p.y - 28, '🪨🔥 熔岩噴柱!', '#fb923c', { isCrit: true });
        RPG.vfx.addShockwave(p.x, p.y, 75, '#f97316', 5);
        count++;
      } else if (element === 'lightning' && !p.transformed && (n.l_syn_a || 0) > 0) {
        p.transformed = true; p.mode = 'tesla'; p.life = Math.max(p.life, 6.0 + resBonusLife); p.tick = 0.15;
        RPG.vfx.spawnFloat(p.x, p.y - 28, '🪨⚡ 避雷晶柱!', '#fde047', { isCrit: true });
        RPG.vfx.addShockwave(p.x, p.y, 75, '#fde047', 5);
        count++;
      }
    }

    // 場地特效交互（毒氣引燃 / 疾風染色 / 高壓導柱電漿風暴）
    for (let i = st.hazards.length - 1; i >= 0; i--) {
      const h = st.hazards[i];
      if (Math.hypot(h.x - x, h.y - y) > rad + h.r) continue;
      if (h.type === 'poison_pool' && element === 'flame' && (n.f_syn_core || 0) > 0) {
        if (detonatePoisonPool(h)) count++;
      } else if (h.type === 'tornado' && h.dyedElement === 'poison' && element === 'flame' && (n.f_syn_core || 0) > 0) {
        if (detonatePoisonPool(h)) count++;
      } else if (h.type === 'tornado' && ['flame', 'frost', 'lightning', 'poison'].includes(element)) {
        if (dyeTornado(h, element)) count++;
      } else if (h.type === 'storm' && element === 'flame' && !h.plasma && (n.l_syn_a || 0) > 0) {
        h.plasma = true;
        RPG.vfx.spawnFloat(h.x, h.y - 32, '🌩️ 電漿風暴!', '#e879f9', { isCrit: true });
        RPG.vfx.addShockwave(h.x, h.y, h.r, '#e879f9', 7);
        count++;
      }
    }

    return count;
  }

  // 6. 敵人受擊技能交互判定（每個連攜均須點亮對應連攜支線節點才生效）
  function evaluateHitReaction(e, opts) {
    const o = opts || {};
    if (!e || !e.alive || o.isReaction || o.isProc || o.isDot) return { additiveBonus: 0, reacted: null };

    const st = RPG.state;
    const player = st.player;
    const n = player.nodes || {};
    const elem = o.element || 'physical';
    const tag = o.actionTag || (o.isHeavy ? 'heavy' : (o.isBasicAttack ? 'slash' : 'aoe'));

    // 優先級 1：💎 碎冰斬（凍結 + 劈砍/重擊；需解鎖「碎冰共振」i_syn_core）
    if (e.freezeTimer > 0 && (tag === 'slash' || tag === 'heavy') && (n.i_syn_core || 0) > 0 && canReact(e, 'shatter')) {
      setReactCd(e, 'shatter', 1.5);
      e.freezeTimer = 0;
      RPG.SoundFX.play('crit');
      RPG.vfx.triggerHitStop(0.085);
      RPG.vfx.addTrauma(0.38);
      if (RPG.pixelfx) RPG.pixelfx.spawnBurst(e.x, e.y, 'shatter', 3.6, '#38bdf8');
      spawnShards(e.x, e.y, '#bae6fd', 10, 'ice');
      RPG.vfx.spawnFloat(e.x, e.y - e.r - 28, '💎 碎冰斬!', '#7dd3fc', { isCrit: true });
      RPG.combat.damageEnemy(e, player.atk * 1.15, '#bae6fd', Object.assign({ poiseDmg: 24, prefix: '💎' }, REACTION_OPTS));
      getNearbyEnemies(e.x, e.y, 105).forEach(t => {
        if (t !== e) RPG.combat.damageEnemy(t, player.atk * 0.55, '#7dd3fc', Object.assign({ prefix: '❄️' }, REACTION_OPTS));
      });
      if (e.toxicIce) {
        e.toxicIce = false;
        const spreadR = (n.p_syn_b || 0) > 0 ? 162 : 125;
        getNearbyEnemies(e.x, e.y, spreadR).forEach(t => { t.poisonTimer = Math.max(t.poisonTimer || 0, 4.5); });
        RPG.vfx.spawnFloat(e.x, e.y - e.r - 44, '☠️ 毒霧擴散!', '#4ade80');
      }
      return { additiveBonus: 0, reacted: 'shatter' };
    }

    // 優先級 2：☠️🔥 毒氣爆燃（敵人中毒 + 烈焰；需解鎖「毒氣引燃」f_syn_core）
    if ((e.poisonTimer || 0) > 0 && elem === 'flame' && (n.f_syn_core || 0) > 0 && canReact(e, 'toxic_burn')) {
      setReactCd(e, 'toxic_burn', 2.0);
      e.poisonTimer = 0;
      const cat = (n.p_syn_core || 0) > 0;
      const bRad = cat ? 142 : 115;
      RPG.SoundFX.play('fire');
      RPG.vfx.addTrauma(0.45);
      RPG.vfx.addShockwave(e.x, e.y, bRad, '#4ade80', 8);
      if (RPG.pixelfx) RPG.pixelfx.spawnBurst(e.x, e.y, 'poison_blast', 4.0, '#4ade80');
      RPG.vfx.spawnParticles(e.x, e.y, '#4ade80', 18);
      RPG.vfx.spawnFloat(e.x, e.y - e.r - 28, '☠️🔥 毒氣爆燃!', '#4ade80', { isCrit: true });
      getNearbyEnemies(e.x, e.y, bRad).forEach(t => {
        RPG.combat.damageEnemy(t, player.atk * 1.45, '#4ade80', Object.assign({ poiseDmg: cat ? 47 : 35, prefix: '☠️🔥' }, REACTION_OPTS));
      });
      if (Math.hypot(player.x - e.x, player.y - e.y) <= 110) {
        if (player.invulnTimer > 0 && cat) {
          player.cds.poison = Math.max(0, (player.cds.poison || 0) * 0.7);
          RPG.vfx.spawnFloat(player.x, player.y - 36, '💨 閃避催化 -30%CD!', '#86efac', { isCrit: true });
        } else {
          const selfRaw = Math.max(8, Math.round(player.maxHp * 0.12));
          RPG.vfx.spawnFloat(player.x, player.y - 36, '⚠️ 爆燃波及!', '#fb7185');
          RPG.combat.damagePlayer(selfRaw);
        }
      }
      return { additiveBonus: 0, reacted: 'toxic_burn' };
    }

    // 優先級 3：💣 超載爆破（燃燒 + 雷霆；需解鎖「過載爆破」l_syn_core）
    if (e.burnTimer > 0 && elem === 'lightning' && (n.l_syn_core || 0) > 0 && canReact(e, 'overload')) {
      setReactCd(e, 'overload', 1.5);
      e.burnTimer = 0;
      RPG.SoundFX.play('thunder');
      RPG.vfx.addTrauma(0.42);
      RPG.vfx.addShockwave(e.x, e.y, 110, '#f43f5e', 7);
      RPG.vfx.addShockwave(e.x, e.y, 82, '#fde047', 4);
      if (RPG.pixelfx) RPG.pixelfx.spawnBurst(e.x, e.y, 'overload', 3.8, '#f97316');
      RPG.vfx.spawnFloat(e.x, e.y - e.r - 28, '💣 超載破防!', '#f43f5e', { isCrit: true });
      getNearbyEnemies(e.x, e.y, 110).forEach(t => {
        const dx = t.x - e.x, dy = t.y - e.y, d = Math.hypot(dx, dy) || 1;
        RPG.combat.damageEnemy(t, player.atk * 0.95, '#fb7185', Object.assign({ poiseDmg: 42, kbX: (dx / d) * 180, kbY: (dy / d) * 180, prefix: '💣' }, REACTION_OPTS));
      });
      return { additiveBonus: 0, reacted: 'overload' };
    }

    // 優先級 4：💨 融化增幅（凍結/減速 + 烈焰；需解鎖「熾焰融化」f_syn_b）
    if ((e.freezeTimer > 0 || e.slowTimer > 0) && elem === 'flame' && (n.f_syn_b || 0) > 0 && canReact(e, 'melt')) {
      setReactCd(e, 'melt', 1.5);
      e.freezeTimer = 0; e.slowTimer = 0;
      RPG.vfx.addShockwave(e.x, e.y, 72, '#fef3c7', 5);
      RPG.vfx.spawnFloat(e.x, e.y - e.r - 28, '💨 融化 +45%!', '#fde047', { isCrit: true });
      return { additiveBonus: 0.45, reacted: 'melt' };
    }

    // 優先級 5：🧲 超導破甲（凍結/減速 + 雷霆；需解鎖「超導破甲」l_syn_b）
    if ((e.freezeTimer > 0 || e.slowTimer > 0) && elem === 'lightning' && (n.l_syn_b || 0) > 0 && canReact(e, 'superconduct')) {
      setReactCd(e, 'superconduct', 2.0);
      e.slowTimer = 0;
      e.superconductTimer = 6.0;
      RPG.vfx.addShockwave(e.x, e.y, 85, '#38bdf8', 5);
      if (RPG.pixelfx) RPG.pixelfx.spawnBurst(e.x, e.y, 'superconduct', 3.2, '#38bdf8');
      RPG.vfx.spawnFloat(e.x, e.y - e.r - 28, '🧲 超導破甲!', '#7dd3fc', { isCrit: true });
      return { additiveBonus: 0, reacted: 'superconduct' };
    }

    // 優先級 6：☁️ 蒸氣迷霧（燃燒 + 寒冰；需解鎖「蒸氣迷霧」i_syn_b）
    if (e.burnTimer > 0 && elem === 'frost' && (n.i_syn_b || 0) > 0 && canReact(e, 'steam')) {
      setReactCd(e, 'steam', 3.0);
      e.burnTimer = 0;
      st.hazards.push({ type: 'steam_fog', x: e.x, y: e.y, r: 120, life: 4.0, maxLife: 4.0 });
      RPG.vfx.spawnFloat(e.x, e.y - e.r - 28, '☁️ 蒸氣迷霧!', '#e2e8f0');
      return { additiveBonus: 0, reacted: 'steam' };
    }

    // 優先級 7：☠️⚡ 神經癱瘓（中毒 + 雷霆；需解鎖「神經癱瘓」p_syn_a）
    if ((e.poisonTimer || 0) > 0 && elem === 'lightning' && (n.p_syn_a || 0) > 0 && canReact(e, 'neuro')) {
      setReactCd(e, 'neuro', 2.5);
      e.telegraph = null;
      applyControlledCC(e, 'stunTimer', 1.1);
      e.poisonTick = 0;
      RPG.vfx.spawnParticles(e.x, e.y, '#a855f7', 10);
      RPG.vfx.spawnFloat(e.x, e.y - e.r - 28, '☠️⚡ 神經癱瘓!', '#c084fc', { isCrit: true });
      return { additiveBonus: 0, reacted: 'neuro' };
    }

    // 優先級 8：☠️❄️ 凝毒冰晶（中毒 + 寒冰；需解鎖「凝毒冰晶」i_syn_a）
    if ((e.poisonTimer || 0) > 0 && elem === 'frost' && (n.i_syn_a || 0) > 0 && canReact(e, 'toxic_ice')) {
      setReactCd(e, 'toxic_ice', 2.5);
      applyControlledCC(e, 'freezeTimer', 1.4);
      e.toxicIce = true;
      RPG.vfx.spawnFloat(e.x, e.y - e.r - 28, '☠️❄️ 凝毒冰晶!', '#6ee7b7', { isCrit: true });
      return { additiveBonus: 0, reacted: 'toxic_ice' };
    }

    // 優先級 9：🌀 元素擴散（任意元素狀態 + 疾風；需解鎖對應疾風染色連攜）
    if (elem === 'wind' && canReact(e, 'swirl')) {
      const spreadElem = e.burnTimer > 0 ? 'flame' : ((e.poisonTimer || 0) > 0 ? 'poison' : ((e.freezeTimer > 0 || e.slowTimer > 0) ? 'frost' : (e.stunTimer > 0 ? 'lightning' : null)));
      if (spreadElem && canDyeElement(spreadElem, player)) {
        setReactCd(e, 'swirl', 1.2);
        const rad = 140 + (player.nodes.w_b2 || 0) * 28;
        const swColor = { flame: '#fb923c', frost: '#7dd3fc', lightning: '#fde047', poison: '#4ade80' }[spreadElem];
        RPG.vfx.addShockwave(e.x, e.y, rad, swColor, 6);
        RPG.vfx.spawnFloat(e.x, e.y - e.r - 28, '🌀 元素擴散!', swColor, { isCrit: true });
        const mult = 0.5 + (player.nodes.w_b2 || 0) * 0.12;
        getNearbyEnemies(e.x, e.y, rad).forEach(t => {
          if (spreadElem === 'flame') t.burnTimer = Math.max(t.burnTimer, 3.5);
          else if (spreadElem === 'frost') t.slowTimer = Math.max(t.slowTimer, 3.5);
          else if (spreadElem === 'poison') t.poisonTimer = Math.max(t.poisonTimer || 0, 4.5);
          else if (spreadElem === 'lightning') t.stunTimer = Math.max(t.stunTimer, 0.35);
          RPG.combat.damageEnemy(t, player.atk * mult, swColor, Object.assign({ prefix: '🌀' }, REACTION_OPTS));
        });
        return { additiveBonus: 0, reacted: 'swirl' };
      }
    }

    // 優先級 10：🌋 裂地余燼（燃燒 + 重擊/震地）
    if (e.burnTimer > 0 && tag === 'heavy' && canReact(e, 'cinder')) {
      setReactCd(e, 'cinder', 2.0);
      e.burnTimer = 0;
      st.hazards.push({ type: 'fire_zone', x: e.x, y: e.y, r: 85, life: 3.0, maxLife: 3.0, tick: 0.4, dmg: player.atk * 0.25 });
      RPG.vfx.addShockwave(e.x, e.y, 90, '#f97316', 6);
      RPG.vfx.spawnFloat(e.x, e.y - e.r - 28, '🌋 裂地余燼!', '#fb923c', { isCrit: true });
      RPG.combat.damageEnemy(e, player.atk * 0.90, '#fb923c', Object.assign({ prefix: '🌋' }, REACTION_OPTS));
      return { additiveBonus: 0, reacted: 'cinder' };
    }

    // 優先級 11：⚡ 導雷斬擊（感電/麻痺 + 劈砍）
    if (e.stunTimer > 0 && tag === 'slash' && canReact(e, 'conduct')) {
      setReactCd(e, 'conduct', 1.0);
      let jumped = 0;
      getNearbyEnemies(e.x, e.y, 165).forEach(t => {
        if (t !== e && jumped < 2) {
          jumped++;
          st.bolts.push({ x1: e.x, y1: e.y, x2: t.x, y2: t.y, life: 0.22, color: '#7dd3fc' });
          RPG.combat.damageEnemy(t, player.atk * 0.45, '#fde047', Object.assign({ prefix: '⚡' }, REACTION_OPTS));
        }
      });
      if (jumped > 0) RPG.vfx.spawnFloat(e.x, e.y - e.r - 28, '⚡ 導雷斬!', '#7dd3fc');
      return { additiveBonus: 0, reacted: 'conduct' };
    }

    return { additiveBonus: 0, reacted: null };
  }

  RPG.reactions = {
    applyControlledCC,
    spawnShards,
    triggerEarthPullSynergy,
    onHazardCreated,
    spawnPillar,
    shatterPillar,
    detonatePoisonPool,
    dyeTornado,
    interactWithConstructs,
    evaluateHitReaction
  };
})(window.RPG = window.RPG || {});
