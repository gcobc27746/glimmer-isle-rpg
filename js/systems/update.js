(function (RPG) {
  'use strict';

  // 主更新迴圈（含緩衝消費、隊長光環、敵人前搖與破防硬直重置）
  RPG.update = function (dt) {
    const st = RPG.state;
    const player = st.player;
    const camera = st.camera;
    const $ = RPG.$;
    const SoundFX = RPG.SoundFX;
    const vfx = RPG.vfx;
    const combat = RPG.combat;

    st.gameTime += dt;
    st.frameFloatCount = 0;
    if (st.isModalOpen) return;

    // 形變回彈與玩家狀態計時
    const pLerp = 1 - Math.exp(-14 * dt);
    player.scaleX += (1 - player.scaleX) * pLerp;
    player.scaleY = 1 / player.scaleX;
    if (player.hitShakeTimer > 0) player.hitShakeTimer = Math.max(0, player.hitShakeTimer - dt);
    if (player.hitstunTimer > 0) player.hitstunTimer = Math.max(0, player.hitstunTimer - dt);
    if (player.atkTimer > 0) player.atkTimer -= dt;
    if (player.atkCd > 0) player.atkCd -= dt;
    if ((player.castAnimTimer || 0) > 0) player.castAnimTimer = Math.max(0, player.castAnimTimer - dt);
    if (player.spinTimer > 0) player.spinTimer -= dt;
    if (player.invulnTimer > 0) player.invulnTimer -= dt;
    if (player.bufferRingTimer > 0) player.bufferRingTimer -= dt;
    if (player.comboResetTimer > 0) {
      player.comboResetTimer -= dt;
      if (player.comboResetTimer <= 0) player.comboStep = 0;
    }
    if (player.shieldTimer > 0) { player.shieldTimer -= dt; if (player.shieldTimer <= 0) player.shield = 0; }
    Object.keys(player.buffs).forEach(k => { if (player.buffs[k] > 0) player.buffs[k] = Math.max(0, player.buffs[k] - dt); });
    Object.keys(player.cds).forEach(k => { if (player.cds[k] > 0) player.cds[k] = Math.max(0, player.cds[k] - dt); });
    if (player.affixCds) {
      Object.keys(player.affixCds).forEach(k => { if (player.affixCds[k] > 0) player.affixCds[k] = Math.max(0, player.affixCds[k] - dt); });
    }

    // 消費輸入緩衝（當動作可銜接且無受擊硬直時無縫釋放）
    if (player.hitstunTimer <= 0 && player.dodgeTimer <= 0) {
      const buf = RPG.InputBuffer.peekValid();
      if (buf) {
        if (buf.type === 'dodge' && player.cds.dodge <= 0) {
          RPG.InputBuffer.consume(); player.bufferRingTimer = 0.25; combat.executeDodge();
        } else if (buf.type === 'skill' && player.atkCd <= 0 && !player.cds[player.equippedSkills[buf.slot]]) {
          RPG.InputBuffer.consume(); player.bufferRingTimer = 0.25; combat.executeSkillSlot(buf.slot);
        } else if (buf.type === 'attack' && player.atkCd <= 0) {
          RPG.InputBuffer.consume(); player.bufferRingTimer = 0.25; combat.executeMainAction();
        }
      } else if (st.attackHeld && player.atkCd <= 0 && !combat.getNearbyInteractable()) {
        combat.executeMainAction();
      }
    }

    // 閃避衝刺位移或常規移動
    player.isMoving = false;
    if (player.dodgeTimer > 0) {
      const elapsed = Math.min(dt, player.dodgeTimer);
      player.dodgeTimer -= dt;
      if (Math.random() < 0.7) st.afterimages.push({ x: player.x, y: player.y, r: player.r, life: 0.18, maxLife: 0.18 });
      player.isMoving = RPG.world.movePlayer(player.dodgeVx * elapsed, player.dodgeVy * elapsed);
    } else if (player.hitstunTimer <= 0) {
      const strength = RPG.input.readMovement();
      if (strength) {
        const surface = RPG.terrain.getSurface(player.x, player.y);
        const spd = player.speed * (player.buffs.haste > 0 ? 1.4 : 1.0) * surface.speed * strength;
        player.isMoving = RPG.world.movePlayer(player.dirX * spd * dt, player.dirY * spd * dt);
        if (player.isMoving) {
          player.stepTimer -= dt * spd / player.baseSpeed;
          if (player.stepTimer <= 0) { player.stepTimer = 0.28; SoundFX.play('step'); }
        }
      }
    }

    // 聚落營火回血與重生點更新
    const safe = RPG.world.getSafeSettlementAt(player.x, player.y);
    if (safe && Math.hypot(player.x - safe.x, player.y - safe.y) < 55) {
      if (player.respawnName !== safe.name) {
        player.respawnX = safe.x; player.respawnY = safe.y + RPG.config.CAMP_SPAWN_Y; player.respawnName = safe.name;
        RPG.save.saveGame();
        vfx.showToast('🔥 已將重生點設於【' + safe.name + '】', '#fde047');
      }
      if (player.hp < player.maxHp) {
        player.hp = player.maxHp; SoundFX.play('heal');
        vfx.spawnFloat(player.x, player.y - 24, '營火回滿 HP!', '#4ade80', { isHeal: true });
        RPG.ui.updateHUD();
      }
    }

    // 智慧主鈕切換（以 SVG 線條圖示呈現，僅於模式變更時更新 DOM）
    const near = combat.getNearbyInteractable();
    const mb = $('main-act-btn');
    const actMode = near ? near.type : 'atk';
    if (mb.dataset.mode !== actMode) {
      mb.dataset.mode = actMode;
      const icoEl = $('main-act-ico');
      if (actMode === 'npc') {
        mb.className = 'act-btn btn-main-talk';
        icoEl.innerHTML = '<svg class="ui-ico ui-ico-lg" viewBox="0 0 24 24"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';
        $('main-act-lbl').textContent = '對話';
      } else if (actMode === 'chest') {
        mb.className = 'act-btn btn-main-chest';
        icoEl.innerHTML = '<svg class="ui-ico ui-ico-lg" viewBox="0 0 24 24"><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/></svg>';
        $('main-act-lbl').textContent = '開啟';
      } else {
        mb.className = 'act-btn btn-main-atk';
        icoEl.innerHTML = '<svg class="ui-ico ui-ico-lg" viewBox="0 0 24 24"><path d="M14.5 17.5 3 6V3h3l11.5 11.5"/><path d="M13 19l6-6"/><path d="M16 16l4 4"/><path d="M19 21l2-2"/></svg>';
      }
    }
    if (actMode === 'atk') {
      $('main-act-lbl').textContent = player.comboStep === 2 ? '重擊3段' : '攻擊';
    }

    const activeChunks = RPG.world.getActiveChunks(2);
    const enemies = [];
    activeChunks.forEach(ch => ch.enemies.forEach(e => enemies.push(e)));

    // 技能與閃避冷卻更新（含由下往上液態掃描進度與 18 招全連攜就緒提示）
    let hasPoisonPool = false, hasTornado = false, hasPoisonTornado = false, hasStorm = false, hasFireZone = false;
    for (let hIdx = 0; hIdx < st.hazards.length; hIdx++) {
      const hz = st.hazards[hIdx];
      if (Math.hypot(hz.x - player.x, hz.y - player.y) > 420) continue;
      if (hz.type === 'poison_pool') hasPoisonPool = true;
      else if (hz.type === 'tornado') {
        if (!hz.dyedElement) hasTornado = true;
        else if (hz.dyedElement === 'poison') hasPoisonTornado = true;
      } else if (hz.type === 'storm' && !hz.plasma) hasStorm = true;
      else if (hz.type === 'fire_zone') hasFireZone = true;
    }
    let hasPillar = false, hasUntransformedPillar = false, hasFreshPillar = false, hasNearPillar = false;
    for (let pIdx = 0; pIdx < st.pillars.length; pIdx++) {
      const pl = st.pillars[pIdx];
      const pd = Math.hypot(pl.x - player.x, pl.y - player.y);
      if (pd <= 380) {
        hasPillar = true;
        if (!pl.transformed) hasUntransformedPillar = true;
        if ((pl.maxLife - pl.life) <= 2.2) hasFreshPillar = true;
        if (pd <= 135) hasNearPillar = true;
      }
    }
    let nearFrozen = false, nearSlowed = false, nearBurning = false, nearPoisoned = false, nearStunned = false;
    for (let eIdx = 0; eIdx < enemies.length; eIdx++) {
      const ce = enemies[eIdx];
      if (!ce.alive || Math.hypot(ce.x - player.x, ce.y - player.y) > 300) continue;
      if (ce.freezeTimer > 0) nearFrozen = true;
      if (ce.slowTimer > 0) nearSlowed = true;
      if (ce.burnTimer > 0) nearBurning = true;
      if ((ce.poisonTimer || 0) > 0) nearPoisoned = true;
      if (ce.stunTimer > 0) nearStunned = true;
    }

    const n = player.nodes || {};
    for (let i = 0; i < 3; i++) {
      const sk = player.equippedSkills[i], mask = $('skill-cd-' + i), sBtn = $('skill-btn-' + i);
      const cd = sk ? (player.cds[sk] || 0) : 0;
      const meta = sk ? RPG.skills.getSkillMeta(sk) : null;
      const maxCd = meta ? meta.cd : 4.0;
      mask.classList.toggle('show', cd > 0);
      if (cd > 0) {
        mask.textContent = cd.toFixed(1);
        mask.style.setProperty('--cd-pct', Math.min(100, Math.round((cd / maxCd) * 100)) + '%');
      }
      let comboReady = false;
      if (sk && cd <= 0) {
        if (sk === 'flame' && (
          ((n.f_syn_core || 0) > 0 && (hasPoisonPool || hasPoisonTornado || nearPoisoned)) ||
          ((n.f_syn_a || 0) > 0 && hasUntransformedPillar) ||
          ((n.f_syn_b || 0) > 0 && (nearFrozen || nearSlowed)) ||
          ((n.w_syn_core || 0) > 0 && hasTornado) ||
          ((n.l_syn_a || 0) > 0 && hasStorm) ||
          ((n.f_a3 || 0) > 0 && (((n.i_syn_core || 0) > 0 && nearFrozen) || ((n.e_syn_core || 0) > 0 && hasPillar)))
        )) comboReady = true;
        else if (sk === 'lightning' && (
          ((n.l_syn_core || 0) > 0 && nearBurning) ||
          ((n.l_syn_a || 0) > 0 && hasUntransformedPillar) ||
          ((n.l_syn_b || 0) > 0 && (nearFrozen || nearSlowed)) ||
          ((n.p_syn_a || 0) > 0 && nearPoisoned) ||
          ((n.w_syn_a || 0) > 0 && hasTornado) ||
          ((n.l_b3 || 0) > 0 && (((n.i_syn_core || 0) > 0 && nearFrozen) || ((n.e_syn_core || 0) > 0 && hasPillar) || nearStunned))
        )) comboReady = true;
        else if (sk === 'frost' && (
          ((n.i_syn_a || 0) > 0 && nearPoisoned) ||
          ((n.i_syn_b || 0) > 0 && nearBurning) ||
          ((n.w_syn_a || 0) > 0 && hasTornado)
        )) comboReady = true;
        else if (sk === 'wind' && (
          ((n.w_syn_core || 0) > 0 && (nearBurning || hasFireZone)) ||
          ((n.w_syn_a || 0) > 0 && (nearFrozen || nearSlowed || nearStunned)) ||
          ((n.w_syn_b || 0) > 0 && (nearPoisoned || hasPoisonPool)) ||
          ((n.w_b3 || 0) > 0 && (((n.i_syn_core || 0) > 0 && nearFrozen) || ((n.e_syn_core || 0) > 0 && hasPillar) || nearStunned)) ||
          (!(n.w_b3 > 0) && (n.e_syn_b || 0) > 0 && hasFreshPillar)
        )) comboReady = true;
        else if (sk === 'poison' && (
          ((n.w_syn_b || 0) > 0 && hasTornado) ||
          ((n.e_syn_b || 0) > 0 && hasFreshPillar) ||
          ((n.p_syn_b || 0) > 0 && nearFrozen)
        )) comboReady = true;
        else if (sk === 'earth' && (
          ((n.e_syn_b || 0) > 0 && (hasPoisonPool || hasTornado)) ||
          ((n.i_syn_core || 0) > 0 && nearFrozen) ||
          nearBurning
        )) comboReady = true;
        else if (sk === 'whirlwind' && (
          ((n.i_syn_core || 0) > 0 && nearFrozen) ||
          ((n.e_syn_core || 0) > 0 && hasPillar) ||
          nearStunned
        )) comboReady = true;
      }
      if (sBtn) sBtn.classList.toggle('combo-ready', comboReady);
    }
    // 普攻鍵連攜提示（碎冰斬 / 碎柱飛石 / 導雷斬 / 3段重擊裂地余燼）
    const atkComboReady = actMode === 'atk' && (
      ((n.i_syn_core || 0) > 0 && nearFrozen) ||
      ((n.e_syn_core || 0) > 0 && hasNearPillar) ||
      nearStunned ||
      (player.comboStep === 2 && nearBurning)
    );
    mb.classList.toggle('combo-ready', atkComboReady);
    const dMask = $('dodge-cd');
    dMask.classList.toggle('show', player.cds.dodge > 0);
    if (player.cds.dodge > 0) {
      dMask.textContent = player.cds.dodge.toFixed(1);
      dMask.style.setProperty('--cd-pct', Math.min(100, Math.round((player.cds.dodge / RPG.config.DODGE_CD) * 100)) + '%');
    }

    // 環身冰刃
    if (player.buffs.iceBlades > 0) {
      enemies.forEach(e => {
        if (!e.alive) return;
        if (Math.hypot(e.x - player.x, e.y - player.y) < 88 + e.r && Math.random() < dt * 3.5) {
          combat.damageEnemy(e, player.atk * 0.55, '#7dd3fc', { isDot: true, poiseDmg: 8, prefix: '💠' });
        }
      });
    }

    // 大地石柱（時效倒數、熔岩噴柱／避雷晶柱自動運作）
    for (let i = st.pillars.length - 1; i >= 0; i--) {
      const pl = st.pillars[i];
      pl.life -= dt;
      if (pl.mode === 'magma' || pl.mode === 'tesla') {
        pl.tick -= dt;
        if (pl.tick <= 0) {
          if (pl.mode === 'magma') {
            pl.tick = (player.nodes.e_syn_a || 0) > 0 ? 0.75 : 1.0;
            let best = null, bd = 260;
            enemies.forEach(e => { if (e.alive) { const d = Math.hypot(e.x - pl.x, e.y - pl.y); if (d < bd) { bd = d; best = e; } } });
            if (best) {
              const a = Math.atan2(best.y - pl.y, best.x - pl.x);
              st.projectiles.push({ fromPlayer: true, element: 'flame', isReaction: true, x: pl.x, y: pl.y, vx: Math.cos(a) * 320, vy: Math.sin(a) * 320, r: 8, color: '#f97316', dmg: player.atk * 0.55, poiseDmg: 12, life: 0.9, burn: true });
            }
          } else {
            pl.tick = (player.nodes.e_syn_a || 0) > 0 ? 0.60 : 0.8;
            enemies.forEach(e => {
              if (e.alive && Math.hypot(e.x - pl.x, e.y - pl.y) <= 155) {
                st.bolts.push({ x1: pl.x, y1: pl.y - 16, x2: e.x, y2: e.y, life: 0.24, maxLife: 0.24, color: '#fde047', kind: 'lightning' });
                if (RPG.pixelfx) RPG.pixelfx.playSkillFx('zap_hit', { x: e.x, y: e.y });
                if (RPG.reactions) RPG.reactions.applyControlledCC(e, 'stunTimer', 0.3);
                combat.damageEnemy(e, player.atk * 0.45, '#fde047', { isReaction: true, isProc: true, canCrit: false, prefix: '⚡' });
              }
            });
          }
        }
      }
      if (pl.life <= 0) {
        if (RPG.reactions) RPG.reactions.spawnShards(pl.x, pl.y, '#94a3b8', 6, 'rock');
        st.pillars.splice(i, 1);
      }
    }

    // 場地特效更新（隕石、絕對零度、雷雲/電漿、毒池、龍捲風、焦土、蒸氣霧）
    for (let i = st.hazards.length - 1; i >= 0; i--) {
      const h = st.hazards[i]; h.life -= dt;
      if ((h.type === 'meteor' || h.type === 'abs_zero') && h.life <= 0) {
        const isMet = h.type === 'meteor';
        vfx.addTrauma(0.55);
        if (RPG.pixelfx) {
          RPG.pixelfx.playSkillFx(isMet ? 'meteor_impact' : 'abs_zero_detonate', { x: h.x, y: h.y, r: h.r });
        }
        if (RPG.reactions) RPG.reactions.interactWithConstructs(h.x, h.y, h.r, isMet ? 'flame' : 'frost', isMet ? 'heavy' : 'aoe');
        enemies.forEach(e => {
          if (e.alive && Math.hypot(e.x - h.x, e.y - h.y) <= h.r + e.r) {
            combat.damageEnemy(e, h.dmg, '#fde047', { isHeavy: true, element: isMet ? 'flame' : 'frost', actionTag: isMet ? 'heavy' : 'aoe', poiseDmg: h.poiseDmg || 60 });
          }
        });
        st.hazards.splice(i, 1);
      } else if (h.type === 'storm') {
        h.tick -= dt;
        if (h.tick <= 0) {
          h.tick = h.plasma ? 0.38 : 0.55;
          enemies.forEach(e => {
            if (e.alive && Math.hypot(e.x - h.x, e.y - h.y) <= h.r) {
              st.bolts.push({ x1: h.x, y1: h.y - 54, x2: e.x, y2: e.y, life: 0.24, maxLife: 0.24, color: h.plasma ? '#e879f9' : '#fde047', kind: h.plasma ? 'plasma' : 'lightning' });
              if (RPG.pixelfx) RPG.pixelfx.playSkillFx('zap_hit', { x: e.x, y: e.y, palette: h.plasma ? RPG.pixelfx.PALETTES.plasma : RPG.pixelfx.PALETTES.lightning });
              if (h.plasma) e.burnTimer = Math.max(e.burnTimer, 3.0);
              combat.damageEnemy(e, h.dmg, h.plasma ? '#e879f9' : '#fde047', { isDot: true, element: 'lightning', poiseDmg: h.poiseDmg || 25, prefix: h.plasma ? '🌩️' : '⚡' });
            }
          });
        }
        if (h.life <= 0) st.hazards.splice(i, 1);
      } else if (h.type === 'poison_pool') {
        h.tick -= dt;
        if (h.tick <= 0) {
          h.tick = 0.7;
          enemies.forEach(e => {
            if (e.alive && Math.hypot(e.x - h.x, e.y - h.y) <= h.r + e.r) {
              e.poisonTimer = Math.max(e.poisonTimer || 0, 4.5 + (player.nodes.p_a2 || 0) * 1.2);
              if (player.nodes.p_a2 > 0) e.slowTimer = Math.max(e.slowTimer, 1.5);
            }
          });
        }
        if (h.life <= 0) st.hazards.splice(i, 1);
      } else if (h.type === 'tornado') {
        // 牽引聚怪 + 沾染附近敵人異常或場地毒池／焦土進行染色
        if (!h.dyedElement && RPG.reactions) {
          for (let oh = 0; oh < st.hazards.length; oh++) {
            const other = st.hazards[oh];
            if (other === h) continue;
            if (Math.hypot(other.x - h.x, other.y - h.y) <= h.r + (other.r || 80)) {
              if (other.type === 'poison_pool' && RPG.reactions.dyeTornado(h, 'poison')) break;
              if (other.type === 'fire_zone' && RPG.reactions.dyeTornado(h, 'flame')) break;
            }
          }
        }
        const pullLv = player.nodes.w_a2 || 0;
        const canPull = pullLv > 0 || h.isVacuum;
        const pullExtraR = pullLv >= 2 ? 55 : 35;
        const pullBaseSpd = pullLv >= 2 ? 165 : (pullLv === 1 ? 125 : 140);
        const pullBossSpd = pullLv >= 2 ? 45 : 32;
        enemies.forEach(e => {
          if (!e.alive || e.isDummy) return;
          const dx = h.x - e.x, dy = h.y - e.y, d = Math.hypot(dx, dy);
          if (canPull && d <= h.r + pullExtraR && d > 12) {
            const pull = (e.isBoss ? pullBossSpd : pullBaseSpd) * dt;
            RPG.world.moveEnemySafe(e, (dx / d) * pull, (dy / d) * pull);
          }
          if (!h.dyedElement && d <= h.r && RPG.reactions) {
            if (e.burnTimer > 0) RPG.reactions.dyeTornado(h, 'flame');
            else if (e.freezeTimer > 0 || e.slowTimer > 0) RPG.reactions.dyeTornado(h, 'frost');
            else if ((e.poisonTimer || 0) > 0) RPG.reactions.dyeTornado(h, 'poison');
            else if (e.stunTimer > 0) RPG.reactions.dyeTornado(h, 'lightning');
          }
        });
        h.tick -= dt;
        if (h.tick <= 0) {
          h.tick = 0.5;
          enemies.forEach(e => {
            if (e.alive && Math.hypot(e.x - h.x, e.y - h.y) <= h.r + e.r) {
              if (h.dyedElement === 'flame') e.burnTimer = Math.max(e.burnTimer, 3.0);
              else if (h.dyedElement === 'frost') e.slowTimer = Math.max(e.slowTimer, 2.5);
              else if (h.dyedElement === 'poison') e.poisonTimer = Math.max(e.poisonTimer || 0, 4.0);
              else if (h.dyedElement === 'lightning') e.stunTimer = Math.max(e.stunTimer, 0.25);
              combat.damageEnemy(e, h.dmg, h.color || '#5eead4', { isDot: true, element: h.dyedElement || 'wind', poiseDmg: 8, prefix: '🌪️' });
            }
          });
        }
        if (h.life <= 0) {
          if (h.isVacuum) {
            if (RPG.pixelfx) RPG.pixelfx.playSkillFx('vacuum_implode', { x: h.x, y: h.y });
            enemies.forEach(e => {
              if (e.alive && Math.hypot(e.x - h.x, e.y - h.y) <= h.r) {
                combat.damageEnemy(e, player.atk * 1.25, '#5eead4', { isReaction: true, isProc: true, canCrit: false, poiseDmg: 38, prefix: '🌀' });
              }
            });
          }
          st.hazards.splice(i, 1);
        }
      } else if (h.type === 'fire_zone') {
        h.tick -= dt;
        if (h.tick <= 0) {
          h.tick = 0.65;
          enemies.forEach(e => {
            if (e.alive && Math.hypot(e.x - h.x, e.y - h.y) <= h.r) {
              combat.damageEnemy(e, h.dmg, '#fb923c', { isDot: true, isReaction: true, isProc: true, canCrit: false, prefix: '🔥' });
            }
          });
        }
        if (h.life <= 0) st.hazards.splice(i, 1);
      } else if (h.type === 'steam_fog') {
        if (h.life <= 0) st.hazards.splice(i, 1);
      }
    }

    // 投射物更新（含石柱阻擋／轉化與火球引爆毒池）
    const spawnPoisonPoolAt = (px, py, rad) => {
      let poolCount = 0, oldestIdx = -1;
      for (let k = 0; k < st.hazards.length; k++) {
        if (st.hazards[k].type === 'poison_pool') { poolCount++; if (oldestIdx === -1) oldestIdx = k; }
      }
      if (poolCount >= 2 && oldestIdx !== -1) st.hazards.splice(oldestIdx, 1);
      const pool = { type: 'poison_pool', x: px, y: py, r: rad || 88, life: 6.0, maxLife: 6.0, tick: 0.1 };
      st.hazards.push(pool);
      if (RPG.pixelfx) RPG.pixelfx.playSkillFx('poison_splash', { x: px, y: py });
      if (RPG.reactions && RPG.reactions.onHazardCreated) RPG.reactions.onHazardCreated(pool);
    };

    for (let i = st.projectiles.length - 1; i >= 0; i--) {
      const p = st.projectiles[i];
      const tx = p.x + p.vx * dt, ty = p.y + p.vy * dt;
      if (RPG.world.crossesBarrier(p.x, p.y, tx, ty, p.r)) {
        vfx.spawnParticles(p.x, p.y, p.color, 4);
        st.projectiles.splice(i, 1);
        continue;
      }
      p.x = tx; p.y = ty; p.life -= dt;
      let hit = false;

      // 投射物與大地石柱碰撞（敵方彈道被石柱格擋；玩家火球／風刃可轉化或震碎石柱）
      for (let k = st.pillars.length - 1; k >= 0; k--) {
        const pl = st.pillars[k];
        if (Math.hypot(pl.x - p.x, pl.y - p.y) <= p.r + pl.r) {
          if (p.fromPlayer && RPG.reactions) {
            RPG.reactions.interactWithConstructs(p.x, p.y, p.r + 12, p.element || 'physical', p.actionTag || 'projectile');
          } else if (!p.fromPlayer) {
            vfx.spawnParticles(p.x, p.y, '#cbd5e1', 5);
          }
          hit = true; break;
        }
      }

      // 玩家火焰／元素投射物飛行中接觸毒池／龍捲／雷雲即觸發交互
      if (!hit && p.fromPlayer && RPG.reactions && p.element) {
        const triggered = RPG.reactions.interactWithConstructs(p.x, p.y, p.r + 8, p.element, p.actionTag || 'projectile');
        if (triggered > 0 && !p.pierce) hit = true;
      }

      if (!hit) {
        if (p.fromPlayer) {
          for (let j = 0; j < enemies.length; j++) {
            const e = enemies[j];
            if (e.alive && (!p.hitSet || !p.hitSet.has(e)) && Math.hypot(e.x - p.x, e.y - p.y) <= p.r + e.r) {
              if (p.burn) e.burnTimer = 3.5;
              if (p.poison) e.poisonTimer = Math.max(e.poisonTimer || 0, 5.0);
              combat.damageEnemy(e, p.dmg, p.color, {
                isHeavy: !p.isReaction, isReaction: !!p.isReaction, isProc: !!p.isReaction,
                canCrit: !p.isReaction,
                element: p.element || 'physical', actionTag: p.actionTag || 'projectile',
                poiseDmg: p.poiseDmg || 35,
                kbX: (p.vx / 360) * (p.kb || 140), kbY: (p.vy / 360) * (p.kb || 140)
              });
              if (p.pierce && p.hitSet) { p.hitSet.add(e); } else { hit = true; break; }
            }
          }
        } else if (Math.hypot(player.x - p.x, player.y - p.y) <= p.r + player.r) {
          combat.damagePlayer(p.dmg); hit = true;
        }
      }

      if (hit || p.life <= 0) {
        if (hit && p.fromPlayer && p.element === 'flame' && RPG.pixelfx) {
          RPG.pixelfx.playSkillFx('fireball_hit', { x: p.x, y: p.y });
        }
        if (p.spawnPoolR) spawnPoisonPoolAt(p.x, p.y, p.spawnPoolR);
        st.projectiles.splice(i, 1);
      }
    }

    // PixelFX 像素爆發動畫更新
    if (st.pixelBursts) {
      for (let i = st.pixelBursts.length - 1; i >= 0; i--) {
        st.pixelBursts[i].life -= dt;
        if (st.pixelBursts[i].life <= 0) st.pixelBursts.splice(i, 1);
      }
    }

    // 計算增益隊長（Leader）光環
    const leaders = enemies.filter(e => e.alive && e.role === 'leader' && e.staggerTimer <= 0);
    enemies.forEach(e => {
      if (!e.alive) return;
      e.buffedByLeader = false;
      if (e.role !== 'leader') {
        for (let i = 0; i < leaders.length; i++) {
          if (Math.hypot(e.x - leaders[i].x, e.y - leaders[i].y) <= leaders[i].auraR) {
            e.buffedByLeader = true; break;
          }
        }
      }
    });

    // 敵人 AI、前搖預警與破防硬直閉環更新
    enemies.forEach(e => {
      if (!e.alive) {
        e.respawnTimer -= dt;
        if (e.respawnTimer <= 0) {
          e.alive = true; e.hp = e.maxHp; e.displayHp = e.maxHp;
          e.poise = e.maxPoise; e.staggerTimer = 0; e.superArmorTimer = 0; e.telegraph = null;
          e.x = e.homeX; e.y = e.homeY; e.provoked = false;
        }
        return;
      }

      const eLerp = 1 - Math.exp(-14 * dt);
      e.scaleX += (1 - e.scaleX) * eLerp; e.scaleY = 1 / e.scaleX;
      if (e.hitShakeTimer > 0) e.hitShakeTimer = Math.max(0, e.hitShakeTimer - dt);
      if (e.hpDelayTimer > 0) e.hpDelayTimer = Math.max(0, e.hpDelayTimer - dt);
      else if (e.displayHp > e.hp) e.displayHp += (e.hp - e.displayHp) * Math.min(1, dt * 6.5);
      if (e.superArmorTimer > 0) e.superArmorTimer = Math.max(0, e.superArmorTimer - dt);

      if (e.burnTimer > 0) {
        e.burnTimer -= dt; e.burnTick -= dt;
        if (e.burnTick <= 0) { e.burnTick = 0.85; combat.damageEnemy(e, Math.max(5, player.atk * 0.35), '#fb923c', { isDot: true, prefix: '🔥' }); if (!e.alive) return; }
      }
      if ((e.poisonTimer || 0) > 0) {
        e.poisonTimer -= dt; e.poisonTick -= dt;
        if (e.poisonTick <= 0) {
          e.poisonTick = 0.80;
          const pMult = (0.30 + (player.nodes.p_a2 || 0) * 0.10) * ((e.freezeTimer > 0 && (player.nodes.p_syn_b || 0) > 0) ? 1.25 : 1.0);
          combat.damageEnemy(e, Math.max(4, player.atk * pMult), '#4ade80', { isDot: true, prefix: '☠️' });
          if (!e.alive) return;
        }
      }
      if (e.slowTimer > 0) e.slowTimer -= dt;
      if ((e.superconductTimer || 0) > 0) e.superconductTimer = Math.max(0, e.superconductTimer - dt);
      if ((e.ccWindowTimer || 0) > 0) e.ccWindowTimer = Math.max(0, e.ccWindowTimer - dt);
      if (e.reactionCds) {
        Object.keys(e.reactionCds).forEach(rk => { if (e.reactionCds[rk] > 0) e.reactionCds[rk] = Math.max(0, e.reactionCds[rk] - dt); });
      }

      // 破防硬直（Stagger）倒數：結束瞬間自動補滿架勢並啟動 2.2s 霸體反擊保護
      if (e.staggerTimer > 0) {
        e.staggerTimer -= dt;
        if (e.staggerTimer <= 0) {
          e.staggerTimer = 0;
          e.poise = e.maxPoise;
          e.superArmorTimer = 2.2;
          if (RPG.pixelfx) RPG.pixelfx.playSkillFx('super_armor', { x: e.x, y: e.y, entityR: e.r });
          vfx.spawnFloat(e.x, e.y - e.r - 22, '🛡️ 霸體反擊!', '#e2e8f0');
          if (Math.hypot(player.x - e.x, player.y - e.y) <= 85) {
            const ang = Math.atan2(player.y - e.y, player.x - e.x);
            RPG.world.movePlayer(Math.cos(ang) * 36, Math.sin(ang) * 36, false);
          }
        }
        return;
      }

      if (e.freezeTimer > 0) { e.freezeTimer -= dt; if (!e.isDummy) return; }
      if (e.stunTimer > 0) { e.stunTimer -= dt; if (!e.isDummy) return; }

      // 傷害測試木樁：固定原地、不攻擊，持續刷新近 5 秒平均 DPS
      if (e.isDummy) {
        e.x = e.homeX; e.y = e.homeY;
        e.knockX = 0; e.knockY = 0;
        RPG.enemies.updateDummyDps(e, st.gameTime);
        return;
      }

      if (Math.hypot(e.knockX, e.knockY) > 5) {
        RPG.world.moveEnemySafe(e, e.knockX * dt, e.knockY * dt);
        e.knockX *= Math.pow(0.05, dt); e.knockY *= Math.pow(0.05, dt);
      }

      // 若正在執行攻擊前搖預警（Pre-Attack Telegraph；身處蒸氣迷霧內前搖變慢 30%）
      e.isMoving = false;
      if ((e.attackAnimTimer || 0) > 0) e.attackAnimTimer = Math.max(0, e.attackAnimTimer - dt);
      if (e.telegraph) {
        const tg = e.telegraph;
        const ptx = player.x - e.x, pty = player.y - e.y, ptd = Math.hypot(ptx, pty) || 1;
        e.facingX = ptx / ptd; e.facingY = pty / ptd;
        const inFog = st.hazards.some(h => h.type === 'steam_fog' && Math.hypot(e.x - h.x, e.y - h.y) <= h.r);
        tg.timer += dt * (e.buffedByLeader ? 1.2 : 1.0) * (inFog ? 0.70 : 1.0);
        // 狙擊線在前搖最後 0.15s 前會追蹤玩家，最後 0.15s 鎖定方向讓玩家閃避
        if ((tg.type === 'line' || tg.type === 'multi_line') && tg.maxTimer - tg.timer > 0.15) {
          tg.ang = Math.atan2(player.y - e.y, player.x - e.x);
        }
        if (tg.timer >= tg.maxTimer) {
          e.attackAnimTimer = 0.30;
          // 前搖結束瞬間結算傷害
          if (tg.type === 'line') {
            st.projectiles.push({
              fromPlayer: false, x: e.x, y: e.y,
              vx: Math.cos(tg.ang) * 410, vy: Math.sin(tg.ang) * 410,
              r: 7, color: '#f0abfc', dmg: e.atk, life: 1.5
            });
          } else if (tg.type === 'multi_line') {
            [-0.28, 0, 0.28].forEach(off => {
              const a = tg.ang + off;
              st.projectiles.push({
                fromPlayer: false, x: e.x, y: e.y,
                vx: Math.cos(a) * 390, vy: Math.sin(a) * 390,
                r: 8, color: '#fbbf24', dmg: Math.round(e.atk * 0.9), life: 1.6
              });
            });
          } else if (tg.type === 'circle') {
            if (RPG.pixelfx) RPG.pixelfx.playSkillFx('boss_slam', { x: tg.x, y: tg.y });
            vfx.addTrauma(0.28);
            if (Math.hypot(player.x - tg.x, player.y - tg.y) <= tg.r + player.r * 0.6 &&
                !RPG.world.crossesBarrier(tg.x, tg.y, player.x, player.y)) combat.damagePlayer(e.atk);
          } else if (tg.type === 'arc') {
            const d = Math.hypot(player.x - e.x, player.y - e.y);
            const halfSpread = tg.spread || 0.85;
            const diff = Math.abs(Math.atan2(Math.sin(Math.atan2(player.y - e.y, player.x - e.x) - tg.ang), Math.cos(Math.atan2(player.y - e.y, player.x - e.x) - tg.ang)));
            if (d <= tg.r + player.r * 0.6 && diff <= halfSpread &&
                !RPG.world.crossesBarrier(e.x, e.y, player.x, player.y)) combat.damagePlayer(e.atk);
          }
          e.telegraph = null;
          e.atkCd = e.isBoss ? 1.05 : 1.15;
        }
        return;
      }

      const dx = player.x - e.x, dy = player.y - e.y, d = Math.hypot(dx, dy);
      const hostile = !safe && (e.behavior === 'aggressive' || e.provoked);
      const spd = e.speed * (e.slowTimer > 0 ? 0.55 : 1.0) * (e.buffedByLeader ? 1.25 : 1.0);
      if (e.atkCd > 0) e.atkCd -= dt;

      if (hostile && d < (e.isBoss ? 460 : 350)) {
        if (d > 4) { e.facingX = dx / d; e.facingY = dy / d; }
        if (e.style === 'boss') {
          // 區域 Boss 多招式輪替 AI
          const pat = e.patterns[e.patternIdx % e.patterns.length];
          const desiredDist = pat === 'multi_line' ? 240 : (pat === 'nova_slam' ? 140 : 112);
          if (d > desiredDist) {
            e.isMoving = true;
            RPG.world.moveEnemySafe(e, (dx / d) * spd * dt, (dy / d) * spd * dt);
          } else if (e.atkCd <= 0) {
            e.patternIdx++;
            SoundFX.play('telegraph');
            vfx.applySquashStretch(e, 1.24);
            if (pat === 'multi_line') {
              e.telegraph = { type: 'multi_line', timer: 0, maxTimer: 0.95, ang: Math.atan2(dy, dx), r: 380 };
            } else if (pat === 'nova_slam') {
              e.telegraph = { type: 'circle', timer: 0, maxTimer: 1.05, x: e.x, y: e.y, r: 155 };
            } else if (pat === 'slam') {
              e.telegraph = { type: 'circle', timer: 0, maxTimer: 0.92, x: e.x, y: e.y, r: 125 };
            } else {
              e.telegraph = { type: 'arc', timer: 0, maxTimer: 0.85, ang: Math.atan2(dy, dx), r: 128, spread: 1.05 };
            }
          }
        } else if (e.style === 'ranged') {
          // 狙擊手（Sniper）：保持拉打距離，距離過近會後撤
          if (d < 150) {
            e.isMoving = true;
            e.facingX = -dx / (d || 1); e.facingY = -dy / (d || 1);
            RPG.world.moveEnemySafe(e, -(dx / d) * spd * 0.9 * dt, -(dy / d) * spd * 0.9 * dt);
          } else if (d > e.atkRange) {
            e.isMoving = true;
            RPG.world.moveEnemySafe(e, (dx / d) * spd * dt, (dy / d) * spd * dt);
          }
          if (d <= e.atkRange + 20 && e.atkCd <= 0) {
            SoundFX.play('telegraph');
            vfx.applySquashStretch(e, 0.78);
            e.telegraph = { type: 'line', timer: 0, maxTimer: e.teleDur, ang: Math.atan2(dy, dx), r: 340 };
          }
        } else {
          // 近戰系（Grunt / Swarm / Tank / Leader）
          if (d > e.atkRange - 10) {
            e.isMoving = true;
            RPG.world.moveEnemySafe(e, (dx / d) * spd * dt, (dy / d) * spd * dt);
          } else if (e.atkCd <= 0) {
            SoundFX.play('telegraph');
            vfx.applySquashStretch(e, 1.26);
            if (e.style === 'slam') {
              e.telegraph = { type: 'circle', timer: 0, maxTimer: e.teleDur, x: e.x, y: e.y, r: e.atkRange };
            } else {
              e.telegraph = { type: 'arc', timer: 0, maxTimer: e.teleDur, ang: Math.atan2(dy, dx), r: e.atkRange };
            }
          }
        }
      } else {
        e.wanderTimer -= dt;
        if (e.wanderTimer <= 0) { e.wanderTimer = 2 + Math.random() * 2; e.wanderAng = Math.random() * Math.PI * 2; }
        const wx = Math.cos(e.wanderAng), wy = Math.sin(e.wanderAng);
        e.facingX = wx; e.facingY = wy; e.isMoving = true;
        const hitWall = RPG.world.moveEnemySafe(e, wx * spd * 0.35 * dt, wy * spd * 0.35 * dt);
        if (hitWall) e.wanderAng += Math.PI * (0.75 + Math.random() * 0.5);
      }
    });

    for (let i = st.particles.length - 1; i >= 0; i--) { const p = st.particles[i]; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; if (p.life <= 0) st.particles.splice(i, 1); }
    for (let i = st.floatingTexts.length - 1; i >= 0; i--) { const f = st.floatingTexts[i]; f.y += f.vy * dt; f.life -= dt; if (f.life <= 0) st.floatingTexts.splice(i, 1); }
    for (let i = st.shockwaves.length - 1; i >= 0; i--) {
      const s = st.shockwaves[i]; s.life -= dt;
      const prog = 1 - Math.max(0, s.life / s.maxLife);
      s.r = s.implode ? Math.max(8, s.maxR * (1 - prog)) : (s.maxR * prog);
      if (s.life <= 0) st.shockwaves.splice(i, 1);
    }
    for (let i = st.bolts.length - 1; i >= 0; i--) { st.bolts[i].life -= dt; if (st.bolts[i].life <= 0) st.bolts.splice(i, 1); }
    for (let i = st.afterimages.length - 1; i >= 0; i--) { st.afterimages[i].life -= dt; if (st.afterimages[i].life <= 0) st.afterimages.splice(i, 1); }

    // 偵測附近存活的區域 Boss，更新頂部 Boss 專屬血條
    let activeBoss = null, bestBossD = 440;
    enemies.forEach(e => {
      if (!e.alive || !e.isBoss) return;
      const d = Math.hypot(e.x - player.x, e.y - player.y);
      if (d < bestBossD) { bestBossD = d; activeBoss = e; }
    });
    st.activeBoss = activeBoss;
    const bHud = $('boss-hud');
    if (bHud) {
      if (activeBoss) {
        bHud.classList.add('show');
        const bLvColor = RPG.render.getLevelColor ? RPG.render.getLevelColor(activeBoss.dangerLv, player.level) : '#fde047';
        const bKey = RPG.sprites ? RPG.sprites.getEnemyKey(activeBoss) : '';
        const bAvatar = bKey ? '<span class="hud-mini-avatar" style="background-image:url(\'' + RPG.sprites.getAvatarUrl(bKey) + '\');"></span>' : '';
        $('boss-hud-name').innerHTML = bAvatar + '<span>' + activeBoss.label + '</span> <span style="color:' + bLvColor + ';">(Lv.' + activeBoss.dangerLv + ')</span>';
        $('boss-hp-bar').style.width = Math.max(0, Math.min(100, (activeBoss.hp / activeBoss.maxHp) * 100)) + '%';
        $('boss-hp-txt').textContent = Math.ceil(activeBoss.hp) + ' / ' + activeBoss.maxHp;
        $('boss-poise-bar').style.width = Math.max(0, Math.min(100, (activeBoss.poise / activeBoss.maxPoise) * 100)) + '%';
      } else {
        bHud.classList.remove('show');
      }
    }

    // 探索時即時更新任務膠囊（顯示最近未擊敗首領距離）
    if (RPG.bosses && Math.floor(st.gameTime * 2) !== Math.floor((st.gameTime - dt) * 2)) {
      const q = RPG.bosses.getQuestStatus(player);
      const qp = $('quest-pill');
      if (qp && qp.textContent !== q.text) qp.textContent = q.text;
    }

    RPG.ui.updateLocation();
    const follow = 1 - Math.exp(-12 * dt);
    camera.x += (player.x - st.viewW / 2 - camera.x) * follow;
    camera.y += (player.y - st.viewH / 2 - camera.y) * follow;

    // 推進 patch-gg/pixelfx 雙緩衝特效與世界循環同步
    if (RPG.pixelfx && RPG.pixelfx.update) RPG.pixelfx.update(dt);
  };
})(window.RPG = window.RPG || {});
