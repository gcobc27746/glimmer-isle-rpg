(function (RPG) {
  'use strict';

  // 傷害、削韌破防硬直（Poise / Stagger）、連擊、閃避無敵幀、主動技能與藥水
  function provokeSquad(squadId) {
    if (!squadId) return;
    RPG.world.getActiveChunks(2).forEach(ch => ch.enemies.forEach(m => {
      if (m.alive && m.squadId === squadId) m.provoked = true;
    }));
  }

  // 漸近線防禦公式（EHP 線性成長，永遠不會撞 1 點傷害牆或無敵）：Damage = ATK * K / (K + DEF)
  function calcMitigatedDamage(rawAmount, def) {
    const K = 25;
    const safeDef = Math.max(0, def || 0);
    return Math.max(1, Math.round(rawAmount * (K / (K + safeDef))));
  }

  // 平滑多項式升級經驗曲線（避免前期連升與後期肝度牆）
  function getMaxExpForLevel(lv) {
    const n = Math.max(0, (lv || 1) - 1);
    return Math.round(55 + n * 35 + n * n * 14);
  }

  function damageEnemy(e, rawDmg, color, opts) {
    if (!e || !e.alive) return;
    if (RPG.story.lockAt(e.x, e.y)) return;
    const st = RPG.state;
    const player = st.player;
    const vfx = RPG.vfx;
    const SoundFX = RPG.SoundFX;
    const o = opts || {};

    if (!e.isDummy) {
      if (e.behavior === 'neutral' && !e.provoked) {
        e.provoked = true;
        provokeSquad(e.squadId);
        vfx.spawnFloat(e.x, e.y - e.r - 24, '💢 小隊警戒!', '#fb7185');
      } else {
        provokeSquad(e.squadId);
      }
    }

    // === 模組化傷害計算管線（Damage Pipeline）===
    // ① 基礎傷害 + 適度區間浮動（±8%）
    const variance = o.noVariance ? 1.0 : (0.92 + Math.random() * 0.16);

    // ①.5 技能交互反應判定（嚴格單擊單反應，增幅歸入加算桶）
    const reactRes = RPG.reactions ? RPG.reactions.evaluateHitReaction(e, o) : { additiveBonus: 0, reacted: null };

    // ② 加算增傷桶（狂暴藥水、元素共鳴、破防處決、融化反應歸入同一加算桶，防止指數爆炸）
    const activeAffixes = RPG.equipment ? RPG.equipment.getActiveAffixes() : new Set();
    let statusCount = 0;
    if (e.burnTimer > 0) statusCount++;
    if (e.slowTimer > 0) statusCount++;
    if (e.freezeTimer > 0) statusCount++;
    if (e.stunTimer > 0) statusCount++;
    if ((e.poisonTimer || 0) > 0) statusCount++;
    const hasFusion = activeAffixes.has('elemental_fusion') && (statusCount >= 2 || e.staggerTimer > 0);
    const bonusCrit = hasFusion ? 0.12 : 0;

    let additiveBonus = reactRes.additiveBonus || 0;
    if (player.buffs.fury > 0) additiveBonus += 0.35;
    if (hasFusion) additiveBonus += 0.22;
    if (e.staggerTimer > 0 && activeAffixes.has('breaker_surge')) additiveBonus += 0.25;
    const additiveMult = 1 + additiveBonus;

    // ③ 獨立乘算區（僅保留給暴擊與破防硬直易傷）
    const isCrit = o.canCrit !== false && (o.forceCrit || Math.random() < Math.min(0.85, player.critChance + bonusCrit));
    const critMult = isCrit ? 1.60 : 1.0;
    const staggerMult = e.staggerTimer > 0 ? 1.35 : 1.0;

    // ④ 敵方減傷與抗性採「乘算疊加」（超導破甲提供 1.22x 承傷）
    const supercondMult = (e.superconductTimer || 0) > 0 ? 1.22 : 1.0;
    const takenMult = (1 - (e.defRate || 0)) * (e.buffedByLeader ? 0.72 : 1.0) * supercondMult;

    // ⑤ 最終最低傷害鉗制（1）
    const dmg = Math.max(1, Math.round(rawDmg * variance * additiveMult * critMult * staggerMult * takenMult));

    e.hp -= dmg;
    e.hitFlashFrames = 3;
    e.hitShakeTimer = 0.14;
    e.hpDelayTimer = 0.30;
    vfx.applySquashStretch(e, 1.32);

    // 傷害測試木樁記錄單擊傷害與近 5 秒滑動 DPS
    if (e.isDummy) {
      e.lastHit = dmg;
      e.lastHitTime = st.gameTime;
      e.hitLog.push({ t: st.gameTime, dmg });
      RPG.enemies.updateDummyDps(e, st.gameTime);
      if (e.hp < 500000) { e.hp = e.maxHp; e.displayHp = e.maxHp; }
    }

    // 架勢條削韌處理（霸體保護 superArmorTimer > 0 時免疫削韌與擊退）
    const poiseDmg = o.poiseDmg || 0;
    const immuneKb = e.superArmorTimer > 0;
    if (e.maxPoise > 0 && poiseDmg > 0 && e.staggerTimer <= 0 && !immuneKb) {
      e.poise = Math.max(0, e.poise - poiseDmg);
      if (e.poise <= 0) {
        // 觸發 1.8 秒破防硬直（Stagger），打斷前搖
        e.staggerTimer = 1.8;
        e.telegraph = null;
        SoundFX.play('stagger');
        vfx.addTrauma(0.55);
        if (RPG.pixelfx) RPG.pixelfx.playSkillFx('stagger_break', { x: e.x, y: e.y });
        vfx.spawnFloat(e.x, e.y - e.r - 30, '💫 破防硬直! 易傷+40%', '#fbbf24', { isCrit: true });
      }
    }

    if (!immuneKb && !e.isDummy && (o.kbX || o.kbY)) {
      const s = (e.isElite || e.role === 'tank') ? 0.45 : 1.0;
      if (st.hitStopTimer > 0 || o.isHeavy || isCrit) {
        e.pendingKbX += (o.kbX || 0) * s;
        e.pendingKbY += (o.kbY || 0) * s;
      } else {
        e.knockX += (o.kbX || 0) * s;
        e.knockY += (o.kbY || 0) * s;
      }
    }

    if (isCrit) {
      vfx.triggerHitStop(0.090); vfx.addTrauma(0.45); SoundFX.play('crit');
      if (RPG.pixelfx) RPG.pixelfx.playSkillFx('crit_hit', { x: e.x, y: e.y });
    } else if (o.isHeavy) {
      vfx.triggerHitStop(0.070); vfx.addTrauma(0.32); SoundFX.play('hit');
      if (RPG.pixelfx && !o.isReaction) RPG.pixelfx.playSkillFx('hit_spark', { x: e.x, y: e.y, angle: Math.atan2(e.y - player.y, e.x - player.x) });
    } else if (!o.isDot) {
      vfx.triggerHitStop(0.035); vfx.addTrauma(0.16); SoundFX.play('hit');
      if (RPG.pixelfx && !o.isReaction) RPG.pixelfx.playSkillFx('hit_spark', { x: e.x, y: e.y, angle: Math.atan2(e.y - player.y, e.x - player.x) });
    }

    const tag = (e.staggerTimer > 0 ? '💥' : '') + (isCrit ? '★' : '') + (o.prefix || '');
    vfx.spawnFloat(e.x, e.y - e.r - 8, tag + '-' + dmg, e.staggerTimer > 0 ? '#fbbf24' : (isCrit ? '#fde047' : (color || '#fef08a')), { isCrit: isCrit || e.staggerTimer > 0 });

    // 觸發裝備元素連攜詞條（具 procDepth === 0 防無限遞迴守衛）
    if (RPG.equipment && !o.isProc && (o.procDepth || 0) === 0 && !o.isDot) {
      RPG.equipment.onHitEnemyAffixes(e, o, isCrit);
    }

    if (!e.isDummy && e.alive && e.hp <= 0) {
      const before = RPG.story.chapter(player);
      // ☠️ 凝毒冰晶或瘟疫散播死亡時向周圍傳染中毒
      if (e.toxicIce || ((e.poisonTimer || 0) > 0 && player.nodes.p_a3 > 0)) {
        if (RPG.pixelfx) RPG.pixelfx.playSkillFx('plague_burst', { x: e.x, y: e.y });
        RPG.world.getActiveChunks(2).forEach(ch => ch.enemies.forEach(t => {
          if (t !== e && t.alive && Math.hypot(t.x - e.x, t.y - e.y) <= 125) {
            t.poisonTimer = Math.max(t.poisonTimer || 0, 5.0);
          }
        }));
      }
      e.alive = false; e.provoked = false; e.telegraph = null; e.toxicIce = false;
      e.respawnTimer = e.isBoss ? 90 : (e.isElite ? 35 : 22);
      player.gold += e.gold;
      player.totalKills = (player.totalKills || 0) + 1;
      SoundFX.play('coin');
      if (e.isBoss) {
        vfx.addTrauma(0.85);
        player.sp += 2;
        if (!Array.isArray(player.defeatedBosses)) player.defeatedBosses = [];
        const firstClear = !player.defeatedBosses.includes(e.bossId);
        if (firstClear) player.defeatedBosses.push(e.bossId);
        vfx.showToast('👑 討伐區域首領【' + e.label + '】！獲得 +2 SP（90s 後可再挑戰）', '#fde047');
        if (RPG.equipment) {
          const bossRarity = Math.random() < 0.45 ? 'legendary' : 'epic';
          RPG.equipment.addItemToInventory(RPG.equipment.generateItem({ source: 'elite', rarity: bossRarity, level: Math.max(player.level, e.dangerLv), dangerLv: e.dangerLv }));
        }
      } else if (e.isElite) {
        vfx.addTrauma(0.75); player.sp += 1;
        vfx.showToast('🏆 擊敗精英敵人！獲得 +1 SP', '#fde047');
        if (RPG.equipment) {
          RPG.equipment.addItemToInventory(RPG.equipment.generateItem({ source: 'elite', level: Math.max(player.level, e.dangerLv), dangerLv: e.dangerLv }));
        }
      } else if (RPG.equipment && Math.random() < 0.05) {
        RPG.equipment.addItemToInventory(RPG.equipment.generateItem({ source: 'mob', level: Math.max(player.level, e.dangerLv), dangerLv: e.dangerLv }));
      }
      if (RPG.pixelfx && (e.isBoss || e.isElite)) RPG.pixelfx.playSkillFx('chest_open', { x: e.x, y: e.y });
      vfx.spawnFloat(e.x, e.y - 24, '+' + e.gold + 'G', '#fbbf24');
      gainExp(e.exp);
      RPG.story.recordProgress(player, before);
      RPG.ui.updateHUD();
      RPG.save.saveGame();
    }
  }

  function damagePlayer(amount) {
    const player = RPG.state.player;
    const vfx = RPG.vfx;
    if (player.invulnTimer > 0) return;

    let dmg = calcMitigatedDamage(amount, player.def);
    if (player.shield > 0) {
      const abs = Math.min(player.shield, dmg);
      player.shield -= abs; dmg -= abs;
      vfx.spawnFloat(player.x, player.y - 30, '🛡️吸收 ' + Math.ceil(abs), '#7dd3fc');
    }
    if (dmg > 0) {
      player.hp = Math.max(0, player.hp - dmg);
      player.hitFlashFrames = 3; player.hitShakeTimer = 0.16;
      // 進入受擊硬直並強制清空所有輸入緩衝，杜絕挨打後失控連按
      player.hitstunTimer = 0.22;
      RPG.InputBuffer.clear();
      vfx.applySquashStretch(player, 1.32);
      vfx.spawnParticles(player.x, player.y, '#f43f5e', 10);
      vfx.spawnFloat(player.x, player.y - 22, '-' + dmg, '#fb7185');
    }
    player.invulnTimer = 0.65;
    if (RPG.equipment) RPG.equipment.tryTriggerCryoAegis();
    vfx.addTrauma(0.42);
    RPG.SoundFX.play('hurt');
    if (player.hp <= 0) {
      player.hp = player.maxHp;
      RPG.world.restorePosition(true);
      RPG.input.resetControls();
      vfx.showToast('💫 體力耗盡，已返回【' + player.respawnName + '】營火休養', '#fca5a5');
    }
    RPG.ui.updateHUD();
  }

  function gainExp(val) {
    const player = RPG.state.player;
    player.exp += val;
    while (player.exp >= player.maxExp) {
      player.exp -= player.maxExp;
      player.level++;
      player.maxExp = getMaxExpForLevel(player.level);
      player.baseMaxHp += 15;
      player.baseAtk += 3;
      player.baseDef += 1;
      if (RPG.equipment) RPG.equipment.recalcPlayerStats(player);
      // 升級回復 50% 最大生命（保留藥水與營火的戰術價值）
      player.hp = Math.min(player.maxHp, player.hp + Math.round(player.maxHp * 0.5));
      player.sp += 1;
      RPG.SoundFX.play('levelup');
      if (RPG.pixelfx) RPG.pixelfx.playSkillFx('level_up', { x: player.x, y: player.y, follow: player });
      RPG.vfx.showToast('🎉 升級至 Lv.' + player.level + '！獲得 +1 SP', '#fde047');
    }
  }

  function getNearbyInteractable() {
    const player = RPG.state.player;
    const active = RPG.world.getActiveChunks(1);
    let best = null, bestD = RPG.config.INTERACT_RANGE;
    active.forEach(ch => {
      ch.npcs.forEach(n => {
        const d = Math.hypot(n.x - player.x, n.y - player.y);
        if (d < bestD && !RPG.world.crossesBarrier(player.x, player.y, n.x, n.y)) { bestD = d; best = { type: 'npc', obj: n }; }
      });
      ch.chests.forEach(c => {
        if (c.opened) return;
        const d = Math.hypot(c.x - player.x, c.y - player.y);
        if (d < bestD && !RPG.world.crossesBarrier(player.x, player.y, c.x, c.y)) { bestD = d; best = { type: 'chest', obj: c }; }
      });
    });
    return best;
  }

  function executeDodge() {
    const player = RPG.state.player;
    if (player.cds.dodge > 0 || player.hitstunTimer > 0) return;
    RPG.input.readMovement();
    player.cds.dodge = RPG.config.DODGE_CD;
    player.dodgeTimer = 0.20;
    player.invulnTimer = Math.max(player.invulnTimer, 0.24);
    const len = Math.hypot(player.dirX, player.dirY) || 1;
    player.dodgeVx = (player.dirX / len) * 520;
    player.dodgeVy = (player.dirY / len) * 520;
    RPG.vfx.applySquashStretch(player, 0.72);
    RPG.SoundFX.play('dodge');
    if (RPG.equipment) RPG.equipment.tryTriggerCryoAegis();
  }

  function executeMainAction() {
    const player = RPG.state.player;
    const vfx = RPG.vfx;
    const near = getNearbyInteractable();
    if (near) {
      if (near.type === 'npc') { RPG.ui.openNpcDialog(near.obj); return; }
      if (near.type === 'chest') {
        near.obj.opened = true;
        if (!player.openedChests.includes(near.obj.id)) player.openedChests.push(near.obj.id);
        const gold = 30 + Math.floor(Math.hypot(near.obj.x, near.obj.y) / 40);
        player.gold += gold; player.sp += 1;
        RPG.SoundFX.play('coin');
        if (RPG.pixelfx) RPG.pixelfx.playSkillFx('chest_open', { x: near.obj.x, y: near.obj.y });
        vfx.showToast('🎁 開啟寶箱！獲得 ' + gold + 'G 與 +1 SP', '#e9d5ff');
        if (RPG.equipment && Math.random() < 0.65) {
          const chestDanger = Math.max(1, Math.floor(Math.hypot(near.obj.x, near.obj.y) / 650) + 1);
          RPG.equipment.addItemToInventory(RPG.equipment.generateItem({ source: 'chest', level: Math.max(player.level, chestDanger), dangerLv: chestDanger }));
        }
        RPG.ui.updateHUD();
        RPG.save.saveGame();
        return;
      }
    }
    if (player.atkCd > 0 || player.hitstunTimer > 0) return;
    RPG.input.readMovement();

    // 三段連擊循環（第 3 段為重擊斬，高額削韌 35）
    player.comboStep = (player.comboStep % 3) + 1;
    player.comboResetTimer = 0.85;
    const isHeavy3 = player.comboStep === 3;
    player.atkCd = isHeavy3 ? 0.34 : 0.24;
    player.atkTimer = 0.16;
    player.slashAngle = Math.atan2(player.dirY, player.dirX);
    vfx.applySquashStretch(player, isHeavy3 ? 1.28 : 0.82);
    RPG.SoundFX.play(isHeavy3 ? 'heavy_sword' : 'sword');
    if (RPG.pixelfx) {
      RPG.pixelfx.playSkillFx(isHeavy3 ? 'heavy_cleave' : 'sword_slash', {
        x: player.x, y: player.y,
        angle: player.slashAngle,
        flip: player.comboStep === 2,
        follow: player
      });
    }

    const reach = isHeavy3 ? 82 : 68;
    const dmgMult = isHeavy3 ? 1.45 : (player.comboStep === 2 ? 1.12 : 1.0);
    const poiseDmg = isHeavy3 ? 35 : 12;
    const actTag = isHeavy3 ? 'heavy' : 'slash';

    // 普攻劈砍／重擊可主動震碎面前的大地石柱
    if (RPG.reactions) {
      RPG.reactions.interactWithConstructs(player.x + player.dirX * 32, player.y + player.dirY * 32, reach, 'physical', actTag);
    }

    RPG.world.getActiveChunks(1).forEach(ch => ch.enemies.forEach(e => {
      if (!e.alive) return;
      const dx = e.x - player.x, dy = e.y - player.y, d = Math.hypot(dx, dy);
      if (d <= reach + e.r && !RPG.world.crossesBarrier(player.x, player.y, e.x, e.y)) {
        const nx = d > 0 ? dx / d : 0, ny = d > 0 ? dy / d : 0;
        damageEnemy(e, player.atk * dmgMult, isHeavy3 ? '#fb923c' : '#fef08a', {
          isBasicAttack: true,
          isHeavy: isHeavy3,
          element: 'physical',
          actionTag: actTag,
          poiseDmg,
          prefix: isHeavy3 ? '重擊 ' : '',
          kbX: nx * (isHeavy3 ? 210 : 135),
          kbY: ny * (isHeavy3 ? 210 : 135)
        });
      }
    }));
  }

  function executeSkillSlot(idx) {
    const st = RPG.state;
    const player = st.player;
    const vfx = RPG.vfx;
    const SoundFX = RPG.SoundFX;
    RPG.input.readMovement();

    const sk = player.equippedSkills[idx];
    if (!sk || player.cds[sk] > 0 || player.hitstunTimer > 0) return;
    const n = player.nodes;
    // 石柱需要完整落腳空間，無法放置時保留冷卻。
    let pillars;
    if (sk === 'earth') {
      const r = n.e_b3 > 0 ? 23 : n.e_a3 > 0 ? 28 : 24;
      const center = RPG.world.aimPoint(92);
      pillars = (n.e_b3 > 0 ? [-46, 46] : [0]).map(offset => ({
        x: center.x - player.dirY * offset, y: center.y + player.dirX * offset, r
      }));
      if (pillars.some(pl => Math.hypot(pl.x - player.x, pl.y - player.y) < player.r + r ||
          RPG.world.isBlocked(pl.x, pl.y, r) || RPG.world.crossesBarrier(player.x, player.y, pl.x, pl.y))) {
        vfx.showToast('前方沒有足夠空間升起石柱', '#fde68a');
        return;
      }
    }
    const meta = RPG.skills.getSkillMeta(sk);
    player.cds[sk] = meta.cd;
    player.castAnimTimer = 0.26;
    if (RPG.equipment && RPG.equipment.hasAffix('volt_overdrive')) {
      player.buffs.voltOverdrive = 4.0;
    }
    const enemies = [];
    RPG.world.getActiveChunks(2).forEach(ch => ch.enemies.forEach(e => { if (e.alive) enemies.push(e); }));

    if (sk === 'whirlwind') {
      player.spinTimer = 0.34; player.invulnTimer = Math.max(player.invulnTimer, 0.35);
      vfx.applySquashStretch(player, 1.30);
      RPG.world.movePlayer(player.dirX * 45, player.dirY * 45, false);
      SoundFX.play('heavy_sword'); vfx.addTrauma(0.28);
      if (RPG.pixelfx) RPG.pixelfx.playSkillFx('whirlwind', { x: player.x, y: player.y, r: 100, follow: player });
      if (RPG.reactions) RPG.reactions.interactWithConstructs(player.x, player.y, 100, 'physical', 'slash');
      enemies.forEach(e => {
        const dx = e.x - player.x, dy = e.y - player.y, d = Math.hypot(dx, dy);
        if (d <= 100 + e.r && !RPG.world.crossesBarrier(player.x, player.y, e.x, e.y)) damageEnemy(e, player.atk * 1.85, '#38bdf8', { isHeavy: true, element: 'physical', actionTag: 'slash', poiseDmg: 48, kbX: (dx / (d || 1)) * 230, kbY: (dy / (d || 1)) * 230 });
      });
    } else if (sk === 'flame') {
      SoundFX.play('fire');
      if (n.f_a3 > 0) {
        const { x: mx, y: my } = RPG.world.aimPoint(130);
        st.hazards.push({ type: 'meteor', x: mx, y: my, r: 108, life: 0.55, maxLife: 0.55, dmg: player.atk * 2.6, poiseDmg: 70 });
        if (RPG.pixelfx) RPG.pixelfx.playSkillFx('meteor_cast', { x: mx, y: my });
        vfx.spawnFloat(player.x, player.y - 30, '☄️ 隕石天降!', '#fb923c');
      } else if (n.f_b3 > 0) {
        vfx.addTrauma(0.5);
        if (RPG.pixelfx) RPG.pixelfx.playSkillFx('fire_ring', { x: player.x, y: player.y, r: 145 });
        if (RPG.reactions) RPG.reactions.interactWithConstructs(player.x, player.y, 145, 'flame', 'aoe');
        enemies.forEach(e => {
          const dx = e.x - player.x, dy = e.y - player.y, d = Math.hypot(dx, dy);
          if (d <= 145 + e.r) { e.burnTimer = 4; damageEnemy(e, player.atk * 2.0, '#fb923c', { isHeavy: true, element: 'flame', actionTag: 'aoe', poiseDmg: 60, prefix: '🌋', kbX: (dx / (d || 1)) * 240, kbY: (dy / (d || 1)) * 240 }); }
        });
      } else {
        st.projectiles.push({ fromPlayer: true, element: 'flame', actionTag: 'projectile', x: player.x, y: player.y, vx: player.dirX * 370, vy: player.dirY * 370, r: 11 + n.f_a2 * 3, color: '#f97316', dmg: player.atk * (1.45 + n.f_a2 * 0.25), poiseDmg: 42 + n.f_b2 * 10, life: 1.25, burn: true, kb: 150 + n.f_b2 * 50 });
      }
    } else if (sk === 'frost') {
      SoundFX.play('ice');
      if (n.i_b2 > 0) { player.shield = Math.max(player.shield, 35 + n.i_b2 * 20); player.shieldTimer = 8; }
      if (n.i_a3 > 0) {
        player.buffs.iceBlades = 6.5;
        if (RPG.pixelfx) RPG.pixelfx.playSkillFx('ice_blades_cast', { x: player.x, y: player.y });
        if (RPG.reactions) RPG.reactions.interactWithConstructs(player.x, player.y, 115, 'frost', 'aoe');
        enemies.forEach(e => {
          if (Math.hypot(e.x - player.x, e.y - player.y) <= 115 + e.r) {
            e.slowTimer = Math.max(e.slowTimer, 2.5);
            damageEnemy(e, player.atk * 0.75, '#7dd3fc', { element: 'frost', actionTag: 'aoe', poiseDmg: 18, prefix: '💠' });
          }
        });
        vfx.spawnFloat(player.x, player.y - 30, '💠 環身冰刃!', '#7dd3fc');
      } else if (n.i_b3 > 0) {
        if (RPG.pixelfx) RPG.pixelfx.playSkillFx('abs_zero_cast', { x: player.x, y: player.y, r: 165 });
        if (RPG.reactions) RPG.reactions.interactWithConstructs(player.x, player.y, 160, 'frost', 'aoe');
        enemies.forEach(e => {
          if (Math.hypot(e.x - player.x, e.y - player.y) <= 165) {
            if (RPG.reactions) RPG.reactions.applyControlledCC(e, 'freezeTimer', 1.6);
            else e.freezeTimer = 1.6;
          }
        });
        st.hazards.push({ type: 'abs_zero', x: player.x, y: player.y, r: 165, life: 0.85, maxLife: 0.85, dmg: player.atk * 2.3, poiseDmg: 65 });
      } else {
        const rad = 115 + n.i_b2 * 22;
        if (RPG.pixelfx) RPG.pixelfx.playSkillFx('frost_nova', { x: player.x, y: player.y, r: rad });
        if (RPG.reactions) RPG.reactions.interactWithConstructs(player.x, player.y, rad, 'frost', 'aoe');
        enemies.forEach(e => {
          const d = Math.hypot(e.x - player.x, e.y - player.y);
          if (d <= rad + e.r) {
            e.slowTimer = 3.5;
            if (d <= rad * 0.82 && RPG.reactions) RPG.reactions.applyControlledCC(e, 'freezeTimer', 1.1 + n.i_a2 * 0.3);
            damageEnemy(e, player.atk * (1.3 + n.i_a2 * 0.3), '#7dd3fc', { isHeavy: true, element: 'frost', actionTag: 'aoe', poiseDmg: 42 + n.i_a2 * 10, prefix: '❄️' });
          }
        });
      }
    } else if (sk === 'lightning') {
      SoundFX.play('thunder');
      if (n.l_b2 > 0) player.buffs.haste = Math.max(player.buffs.haste, 3 + n.l_b2);
      if (n.l_a3 > 0) {
        const { x: sx, y: sy } = RPG.world.aimPoint(110);
        st.hazards.push({ type: 'storm', x: sx, y: sy, r: 120, life: 4.5, maxLife: 4.5, tick: 0.45, dmg: player.atk * 1.1, poiseDmg: 25, plasma: false });
        if (RPG.reactions) RPG.reactions.interactWithConstructs(sx, sy, 125, 'lightning', 'aoe');
        enemies.forEach(e => {
          if (Math.hypot(e.x - sx, e.y - sy) <= 120 + e.r) {
            st.bolts.push({ x1: sx, y1: sy - 58, x2: e.x, y2: e.y, life: 0.28, maxLife: 0.28, color: '#fde047', kind: 'lightning' });
            if (RPG.pixelfx) RPG.pixelfx.playSkillFx('zap_hit', { x: e.x, y: e.y });
            damageEnemy(e, player.atk * 0.95, '#fde047', { isHeavy: true, element: 'lightning', actionTag: 'aoe', poiseDmg: 28, prefix: '🌩️' });
          }
        });
        vfx.spawnFloat(player.x, player.y - 30, '🌩️ 雷雲風暴!', '#fde047');
      } else if (n.l_b3 > 0) {
        const sx = player.x, sy = player.y;
        RPG.world.movePlayer(player.dirX * 180, player.dirY * 180, false);
        const ex = player.x, ey = player.y;
        vfx.applySquashStretch(player, 0.72); vfx.addTrauma(0.38);
        st.bolts.push({ x1: sx, y1: sy, x2: ex, y2: ey, life: 0.34, maxLife: 0.34, color: '#fde047', kind: 'dash' });
        if (RPG.pixelfx) RPG.pixelfx.playSkillFx('thunder_dash', { x1: sx, y1: sy, x: ex, y: ey });
        if (RPG.reactions) RPG.reactions.interactWithConstructs((sx + ex) / 2, (sy + ey) / 2, 130, 'lightning', 'slash');
        enemies.forEach(e => {
          if (Math.hypot(e.x - (sx + ex) / 2, e.y - (sy + ey) / 2) <= 125 &&
              !RPG.world.crossesBarrier(ex, ey, e.x, e.y)) {
            if (RPG.reactions) RPG.reactions.applyControlledCC(e, 'stunTimer', 0.8);
            damageEnemy(e, player.atk * 2.0, '#fde047', { isHeavy: true, element: 'lightning', actionTag: 'slash', poiseDmg: 60, prefix: '⚡' });
          }
        });
      } else {
        let curX = player.x, curY = player.y;
        if (RPG.reactions) RPG.reactions.interactWithConstructs(player.x, player.y, 210, 'lightning', 'aoe');
        const hit = new Set(), maxJumps = 3 + n.l_a2 * 2;
        for (let j = 0; j < maxJumps; j++) {
          let best = null, bd = 220;
          enemies.forEach(e => {
            if (hit.has(e)) return;
            const d = Math.hypot(e.x - curX, e.y - curY);
            if (d < bd) { bd = d; best = e; }
          });
          if (!best) break;
          hit.add(best);
          st.bolts.push({ x1: curX, y1: curY, x2: best.x, y2: best.y, life: 0.28, maxLife: 0.28, color: '#fde047', kind: 'lightning' });
          if (RPG.pixelfx) RPG.pixelfx.playSkillFx('zap_hit', { x: best.x, y: best.y });
          if (n.l_a2 > 0 && RPG.reactions) RPG.reactions.applyControlledCC(best, 'stunTimer', 0.7);
          damageEnemy(best, player.atk * 1.35, '#fde047', { isHeavy: true, element: 'lightning', actionTag: 'aoe', poiseDmg: 40, prefix: '⚡' });
          curX = best.x; curY = best.y;
        }
      }
    } else if (sk === 'wind') {
      SoundFX.play('dodge');
      if (n.w_b3 > 0) {
        // 🌬️ 蒼穹風刃：三道貫穿劈砍風刃，強制範圍擴散元素
        const baseAng = Math.atan2(player.dirY, player.dirX);
        [-0.26, 0, 0.26].forEach(off => {
          const a = baseAng + off;
          st.projectiles.push({ fromPlayer: true, element: 'wind', actionTag: 'slash', pierce: true, x: player.x, y: player.y, vx: Math.cos(a) * 420, vy: Math.sin(a) * 420, r: 15, color: '#5eead4', dmg: player.atk * 1.3, poiseDmg: 28, life: 0.75, hitSet: new Set() });
        });
        vfx.spawnFloat(player.x, player.y - 30, '🌬️ 蒼穹風刃!', '#5eead4');
      } else {
        // 🌪️ 疾風龍捲 / 🌀 真空風暴（場上最多同時 1 個，可染色 1 次並牽引聚怪）
        for (let i = st.hazards.length - 1; i >= 0; i--) {
          if (st.hazards[i].type === 'tornado') st.hazards.splice(i, 1);
        }
        const { x: tx, y: ty } = RPG.world.aimPoint(115);
        const rad = (n.w_a3 > 0 ? 155 : 120) + n.w_a2 * 18;
        const dur = (n.w_a3 > 0 ? 5.0 : 4.2) + n.w_a2 * 0.5;
        const tor = {
          type: 'tornado', x: tx, y: ty, r: rad, life: dur, maxLife: dur,
          tick: 0.25, dmg: player.atk * 0.35, color: '#5eead4',
          dyedElement: null, isVacuum: n.w_a3 > 0
        };
        st.hazards.push(tor);
        if (RPG.reactions && RPG.reactions.onHazardCreated) RPG.reactions.onHazardCreated(tor);
        vfx.spawnFloat(player.x, player.y - 30, n.w_a3 > 0 ? '🌀 真空風暴!' : '🌪️ 疾風龍捲!', '#5eead4');
      }
    } else if (sk === 'poison') {
      SoundFX.play('ice');
      const poolRad = 88 + n.p_b2 * 18;
      if (n.p_b3 > 0) {
        // 🧪 猛毒連彈：三連發劇毒彈並於落點生成毒池
        const baseAng = Math.atan2(player.dirY, player.dirX);
        [-0.24, 0, 0.24].forEach(off => {
          const a = baseAng + off;
          st.projectiles.push({ fromPlayer: true, element: 'poison', actionTag: 'projectile', spawnPoolR: poolRad * 0.85, x: player.x, y: player.y, vx: Math.cos(a) * 350, vy: Math.sin(a) * 350, r: 10, color: '#4ade80', dmg: player.atk * 1.0, poiseDmg: 18, life: 0.75, poison: true });
        });
        vfx.spawnFloat(player.x, player.y - 30, '🧪 猛毒連彈!', '#4ade80');
      } else {
        // ☠️ 劇毒沼池：投擲毒瓶，落地生成持續 6s 毒池（場上最多 2 片）
        st.projectiles.push({ fromPlayer: true, element: 'poison', actionTag: 'projectile', spawnPoolR: poolRad, x: player.x, y: player.y, vx: player.dirX * 330, vy: player.dirY * 330, r: 12, color: '#22c55e', dmg: player.atk * 0.9, poiseDmg: 20, life: 0.52, poison: true });
        vfx.spawnFloat(player.x, player.y - 30, '☠️ 劇毒沼池!', '#4ade80');
      }
    } else if (sk === 'earth') {
      SoundFX.play('stagger');
      vfx.addTrauma(0.32);
      const bx = (pillars[0].x + pillars[pillars.length - 1].x) / 2;
      const by = (pillars[0].y + pillars[pillars.length - 1].y) / 2;
      if (RPG.reactions) pillars.forEach(pl => RPG.reactions.spawnPillar(pl.x, pl.y, pl.r));
      const title = n.e_b3 > 0 ? '🪨 雙生晶柱!' : n.e_a3 > 0 ? '⛰️ 巨岩崩裂!' : '🪨 大地石柱!';
      vfx.spawnFloat(player.x, player.y - 30, title, '#cbd5e1');
      // 召喚瞬間的震地重擊（受 e_b2 與 e_a3 強化）
      const slamR = n.e_a3 > 0 ? 150 : (85 + n.e_b2 * 22);
      const slamMult = n.e_a3 > 0 ? 1.85 : (0.95 + n.e_b2 * 0.25);
      if (RPG.pixelfx && n.e_a3 > 0) RPG.pixelfx.playSkillFx('earth_quake', { x: bx, y: by });
      enemies.forEach(e => {
        if (Math.hypot(e.x - bx, e.y - by) <= slamR + e.r) {
          damageEnemy(e, player.atk * slamMult, '#d6d3d1', { isHeavy: true, element: 'earth', actionTag: 'heavy', poiseDmg: 45 + n.e_b2 * 12, prefix: '🪨' });
        }
      });
    }
    RPG.ui.updateHUD();
  }

  function useEquippedPotion(slot) {
    const player = RPG.state.player;
    const vfx = RPG.vfx;
    RPG.SoundFX.init();
    const key = player.equippedPotions[slot];
    if (!key || (player.potions[key] || 0) <= 0) { vfx.showToast('藥水不足，可向村莊商人購買！', '#fca5a5'); return; }
    player.potions[key]--;
    RPG.SoundFX.play('heal');
    if (key === 'hp') {
      const h = Math.floor(player.maxHp * 0.65);
      player.hp = Math.min(player.maxHp, player.hp + h);
      if (RPG.pixelfx) RPG.pixelfx.playSkillFx('heal', { x: player.x, y: player.y, follow: player });
      vfx.spawnFloat(player.x, player.y - 24, '+' + h + ' HP', '#4ade80', { isHeal: true });
    } else if (key === 'haste') {
      player.buffs.haste = 8; vfx.spawnFloat(player.x, player.y - 24, '💨 疾風加速!', '#7dd3fc');
    } else if (key === 'fury') {
      player.buffs.fury = 8; vfx.spawnFloat(player.x, player.y - 24, '🔥 狂暴增傷!', '#fb923c');
    } else if (key === 'iron') {
      player.shield += 60; player.shieldTimer = 10; vfx.spawnFloat(player.x, player.y - 24, '🛡️ 護盾 +60', '#93c5fd');
    } else if (key === 'elixir') {
      player.hp = player.maxHp;
      Object.keys(player.cds).forEach(k => player.cds[k] = 0);
      if (RPG.pixelfx) RPG.pixelfx.playSkillFx('heal', { x: player.x, y: player.y, follow: player });
      vfx.spawnFloat(player.x, player.y - 24, '✨ 聖靈全回復!', '#fde047', { isHeal: true });
    }
    RPG.ui.updateHUD();
    RPG.save.saveGame();
  }

  // 緩衝觸發入口（UI 與按鍵統一呼叫）
  window.bufferOrMainAction = function () {
    const player = RPG.state.player;
    RPG.SoundFX.init();
    const near = getNearbyInteractable();
    if (near) { executeMainAction(); return; }
    if (player.atkCd > 0 || player.dodgeTimer > 0) RPG.InputBuffer.push('attack');
    else executeMainAction();
  };

  window.bufferOrDodge = function () {
    const player = RPG.state.player;
    RPG.SoundFX.init();
    if (player.cds.dodge > 0 || player.dodgeTimer > 0) RPG.InputBuffer.push('dodge');
    else executeDodge();
  };

  window.bufferOrCastSkill = function (idx) {
    const player = RPG.state.player;
    RPG.SoundFX.init();
    const sk = player.equippedSkills[idx];
    if (!sk) { window.openSkillModal(); return; }
    if (player.atkCd > 0 || player.dodgeTimer > 0 || player.cds[sk] > 0) RPG.InputBuffer.push('skill', idx);
    else executeSkillSlot(idx);
  };

  window.useEquippedPotion = useEquippedPotion;

  RPG.combat = {
    provokeSquad,
    calcMitigatedDamage,
    getMaxExpForLevel,
    damageEnemy,
    damagePlayer,
    gainExp,
    getNearbyInteractable,
    executeDodge,
    executeMainAction,
    executeSkillSlot,
    useEquippedPotion
  };
})(window.RPG = window.RPG || {});
