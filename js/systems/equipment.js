(function (RPG) {
  'use strict';

  let itemSeq = 1;

  function genId() {
    return 'eq_' + Date.now().toString(36) + '_' + (itemSeq++);
  }

  // 依來源與危險等級決定稀有度（近村區不直接掉傳奇，隨探索深度逐步解鎖）
  function rollRarity(source, dangerLv) {
    const lv = Math.max(1, dangerLv || 1);
    const r = Math.random();
    if (source === 'elite') {
      if (lv >= 3 && r < 0.12) return 'legendary';
      if (lv >= 2 && r < 0.04) return 'legendary';
      if (lv >= 2 && r < 0.42) return 'epic';
      if (r < 0.18) return 'epic';
      return 'rare';
    }
    if (source === 'chest') {
      if (lv >= 3 && r < 0.08) return 'legendary';
      if (lv >= 2 && r < 0.30) return 'epic';
      if (r < 0.10) return 'epic';
      if (r < 0.72) return 'rare';
      return 'common';
    }
    if (source === 'shop') {
      if (lv >= 4 && r < 0.08) return 'legendary';
      if (lv >= 2 && r < 0.30) return 'epic';
      if (r < 0.72) return 'rare';
      return 'common';
    }
    // 普通野怪：以普通為主、偶出精良
    if (lv >= 3 && r < 0.04) return 'epic';
    if (r < 0.25) return 'rare';
    return 'common';
  }

  // 生成一件裝備
  function generateItem(opts) {
    const o = opts || {};
    const slots = ['weapon', 'armor', 'accessory'];
    const slot = o.slot || slots[Math.floor(Math.random() * slots.length)];
    const lv = Math.max(1, o.level || RPG.state.player.level || 1);
    const rarityKey = o.rarity || rollRarity(o.source || 'chest', o.dangerLv || lv);
    const rarity = RPG.data.RARITIES[rarityKey] || RPG.data.RARITIES.rare;

    const templates = RPG.data.ITEM_TEMPLATES[slot];
    const tpl = templates[Math.floor(Math.random() * templates.length)];
    const lvScale = 1 + (lv - 1) * 0.14;
    const randVar = 0.92 + Math.random() * 0.16;
    const mult = rarity.mult * lvScale * randVar;

    const stats = {
      atk: tpl.atk ? Math.max(1, Math.round(tpl.atk * mult)) : 0,
      maxHp: tpl.maxHp ? Math.max(5, Math.round(tpl.maxHp * mult)) : 0,
      def: tpl.def ? Math.max(1, Math.round(tpl.def * (1 + (lv - 1) * 0.12) * rarity.mult)) : 0,
      crit: tpl.crit ? Math.round(tpl.crit * rarity.mult * 1000) / 1000 : 0,
      speed: tpl.speed ? Math.round(tpl.speed * (0.85 + rarity.mult * 0.20)) : 0
    };

    // 精良以上抽取規則改變型詞條（不重複）
    const affixKeys = Object.keys(RPG.data.AFFIXES);
    const affixCount = rarity.affixMin + Math.floor(Math.random() * (rarity.affixMax - rarity.affixMin + 1));
    const affixes = [];
    const pool = affixKeys.slice();
    for (let i = 0; i < affixCount && pool.length > 0; i++) {
      const idx = Math.floor(Math.random() * pool.length);
      affixes.push(pool.splice(idx, 1)[0]);
    }

    const prefix = affixes.length > 0 ? RPG.data.AFFIXES[affixes[0]].tag.split(' ')[1].slice(0, 2) + '之' : '';
    const sellPrice = Math.max(10, Math.round((18 + lv * 9) * rarity.priceMult));
    const buyPrice = Math.round(sellPrice * 2.4);

    return {
      id: genId(),
      slot,
      rarity: rarityKey,
      level: lv,
      ico: tpl.ico,
      name: prefix + tpl.name,
      stats,
      affixes,
      sellPrice,
      buyPrice
    };
  }

  // 取得玩家目前所有已裝備的詞條集合
  function getActiveAffixes(p) {
    const eq = (p || RPG.state.player).equipment || {};
    const set = new Set();
    ['weapon', 'armor', 'accessory'].forEach(slot => {
      const item = eq[slot];
      if (item && Array.isArray(item.affixes)) {
        item.affixes.forEach(a => set.add(a));
      }
    });
    return set;
  }

  function hasAffix(affixId) {
    return getActiveAffixes().has(affixId);
  }

  // 重新計算玩家屬性（基礎屬性 + 3 欄位裝備加成），確保穿脫完全無誤差
  function recalcPlayerStats(p) {
    const player = p || RPG.state.player;
    const eq = player.equipment || { weapon: null, armor: null, accessory: null };
    let bonusAtk = 0, bonusHp = 0, bonusDef = 0, bonusCrit = 0, bonusSpd = 0;

    ['weapon', 'armor', 'accessory'].forEach(slot => {
      const item = eq[slot];
      if (!item || !item.stats) return;
      bonusAtk += item.stats.atk || 0;
      bonusHp += item.stats.maxHp || 0;
      bonusDef += item.stats.def || 0;
      bonusCrit += item.stats.crit || 0;
      bonusSpd += item.stats.speed || 0;
    });

    const prevMaxHp = player.maxHp || player.baseMaxHp;
    player.atk = player.baseAtk + bonusAtk;
    player.maxHp = player.baseMaxHp + bonusHp;
    player.def = player.baseDef + bonusDef;
    player.critChance = Math.min(0.85, Math.round((player.baseCrit + bonusCrit) * 1000) / 1000);
    player.speed = player.baseSpeed + bonusSpd;

    // 血量上限變動時按比例/差值平滑調整，避免超過上限
    if (player.maxHp > prevMaxHp) {
      player.hp = Math.min(player.maxHp, player.hp + (player.maxHp - prevMaxHp));
    } else if (player.hp > player.maxHp) {
      player.hp = player.maxHp;
    }
  }

  function addItemToInventory(item, silent) {
    const player = RPG.state.player;
    if (!item) return false;
    if (!Array.isArray(player.inventory)) player.inventory = [];
    if (player.inventory.length >= 24) {
      player.gold += item.sellPrice;
      if (!silent) RPG.vfx.showToast('🎒 背包已滿，自動出售 ' + item.name + ' (+' + item.sellPrice + 'G)', '#fde047');
      return false;
    }
    player.inventory.push(item);
    RPG.state.unseenGearCount = (RPG.state.unseenGearCount || 0) + 1;
    if (!silent) {
      const r = RPG.data.RARITIES[item.rarity] || RPG.data.RARITIES.common;
      RPG.vfx.showToast('🎁 獲得 [' + r.name + '] ' + item.ico + item.name, r.color);
    }
    return true;
  }

  function equipItem(itemId, sellOld) {
    const player = RPG.state.player;
    const idx = player.inventory.findIndex(it => it.id === itemId);
    if (idx === -1) return false;
    const before = RPG.story.chapter(player);
    const item = player.inventory.splice(idx, 1)[0];
    const oldItem = player.equipment[item.slot];
    player.equipment[item.slot] = item;

    if (oldItem) {
      if (sellOld) {
        player.gold += oldItem.sellPrice;
        RPG.SoundFX.play('coin');
        RPG.vfx.showToast('✅ 已裝備 ' + item.name + '，並賣出舊裝 +' + oldItem.sellPrice + 'G', '#6ee7b7');
      } else {
        player.inventory.push(oldItem);
        RPG.SoundFX.play('ui');
        RPG.vfx.showToast('✅ 已裝備 ' + item.name, '#7dd3fc');
      }
    } else {
      RPG.SoundFX.play('ui');
      RPG.vfx.showToast('✅ 已裝備 ' + item.name, '#7dd3fc');
    }

    recalcPlayerStats(player);
    RPG.story.recordProgress(player, before);
    RPG.ui.updateHUD();
    RPG.save.saveGame();
    return true;
  }

  function unequipSlot(slot) {
    const player = RPG.state.player;
    const item = player.equipment[slot];
    if (!item) return false;
    if (player.inventory.length >= 24) {
      RPG.vfx.showToast('🎒 背包已滿，無法卸下裝備！', '#fca5a5');
      return false;
    }
    player.equipment[slot] = null;
    player.inventory.push(item);
    recalcPlayerStats(player);
    RPG.SoundFX.play('ui');
    RPG.ui.updateHUD();
    RPG.save.saveGame();
    return true;
  }

  function sellInventoryItem(itemId) {
    const player = RPG.state.player;
    const idx = player.inventory.findIndex(it => it.id === itemId);
    if (idx === -1) return false;
    const item = player.inventory.splice(idx, 1)[0];
    player.gold += item.sellPrice;
    RPG.SoundFX.play('coin');
    RPG.vfx.showToast('💰 賣出 ' + item.name + ' (+' + item.sellPrice + 'G)', '#fde047');
    RPG.ui.updateHUD();
    RPG.save.saveGame();
    return true;
  }

  // 一鍵賣出背包中所有「普通（白裝）」（不動精良以上與已裝備）
  function sellAllCommon(p, silent) {
    const player = p || RPG.state.player;
    let count = 0, totalGold = 0;
    player.inventory = player.inventory.filter(it => {
      if (it.rarity === 'common') {
        count++;
        totalGold += it.sellPrice || 0;
        return false;
      }
      return true;
    });
    if (count > 0) {
      player.gold += totalGold;
      if (!silent) {
        RPG.SoundFX.play('coin');
        RPG.vfx.showToast('💰 一鍵賣出 ' + count + ' 件普通裝，獲得 +' + totalGold + 'G', '#fde047');
        RPG.ui.updateHUD();
        RPG.save.saveGame();
      }
    }
    return { count, totalGold };
  }

  // 一鍵賣出「低等精良（藍裝）」（等級 <= 玩家等級 - 2，不動史詩／傳奇與當前等級藍裝）
  function sellLowLevelRare(p, silent) {
    const player = p || RPG.state.player;
    const maxLv = (player.level || 1) - 2;
    let count = 0, totalGold = 0;
    player.inventory = player.inventory.filter(it => {
      if (it.rarity === 'rare' && (it.level || 1) <= maxLv) {
        count++;
        totalGold += it.sellPrice || 0;
        return false;
      }
      return true;
    });
    if (count > 0) {
      player.gold += totalGold;
      if (!silent) {
        RPG.SoundFX.play('coin');
        RPG.vfx.showToast('💰 一鍵賣出 ' + count + ' 件低等精良裝，獲得 +' + totalGold + 'G', '#7dd3fc');
        RPG.ui.updateHUD();
        RPG.save.saveGame();
      }
    }
    return { count, totalGold };
  }

  // 取得或生成鐵匠商店裝備清單
  function getShopStock(forceRefresh) {
    const st = RPG.state;
    if (!forceRefresh && Array.isArray(st.shopGearStock) && st.shopGearStock.length > 0) {
      return st.shopGearStock;
    }
    const lv = Math.max(1, st.player.level);
    st.shopGearStock = [
      generateItem({ slot: 'weapon', source: 'shop', level: lv }),
      generateItem({ slot: 'armor', source: 'shop', level: lv }),
      generateItem({ slot: 'accessory', source: 'shop', level: lv })
    ];
    return st.shopGearStock;
  }

  // 寒冰護佑（低血量觸發冰盾與周身凍結）
  function tryTriggerCryoAegis() {
    const player = RPG.state.player;
    if (!hasAffix('cryo_aegis')) return false;
    if (player.hp / player.maxHp > 0.45) return false;
    if ((player.affixCds.cryo_aegis || 0) > 0) return false;

    player.affixCds.cryo_aegis = 12.0;
    player.shield = Math.max(player.shield, 55);
    player.shieldTimer = Math.max(player.shieldTimer, 8);
    RPG.SoundFX.play('ice');
    if (RPG.pixelfx) RPG.pixelfx.playSkillFx('cryo_aegis', { x: player.x, y: player.y });
    RPG.vfx.spawnFloat(player.x, player.y - 34, '🧊 寒冰護佑! +55盾', '#7dd3fc');
    RPG.world.getActiveChunks(1).forEach(ch => ch.enemies.forEach(e => {
      if (e.alive && Math.hypot(e.x - player.x, e.y - player.y) <= 130 + e.r) {
        e.freezeTimer = Math.max(e.freezeTimer, 1.2);
      }
    }));
    return true;
  }

  // 元素連攜詞條觸發中樞（嚴格防無限遞迴：僅 procDepth === 0 且 !isProc 時觸發）
  function onHitEnemyAffixes(e, opts, isCrit) {
    const o = opts || {};
    if (o.isProc || (o.procDepth || 0) > 0) return { triggered: 0, maxDepth: o.procDepth || 0 };

    const st = RPG.state;
    const player = st.player;
    const affixes = getActiveAffixes();
    if (affixes.size === 0) return { triggered: 0, maxDepth: 0 };

    const vfx = RPG.vfx;
    const procOptsBase = { isProc: true, procDepth: 1, canCrit: false };
    let triggered = 0;

    // 1. 🔥 餘燼爆裂：攻擊燃燒目標必觸發小型爆裂
    if (affixes.has('ember_burst') && e.burnTimer > 0 && (player.affixCds.ember_burst || 0) <= 0) {
      player.affixCds.ember_burst = 0.35;
      triggered++;
      if (RPG.pixelfx) RPG.pixelfx.playSkillFx('ember_burst', { x: e.x, y: e.y });
      RPG.SoundFX.play('fire');
      RPG.world.getActiveChunks(2).forEach(ch => ch.enemies.forEach(t => {
        if (t.alive && Math.hypot(t.x - e.x, t.y - e.y) <= 82 + t.r) {
          RPG.combat.damageEnemy(t, player.atk * 0.65, '#fb923c', Object.assign({ poiseDmg: 18, prefix: '🔥爆裂 ' }, procOptsBase));
        }
      }));
    }

    // 2. 🌋 野火蔓延：暴擊或重擊命中燃燒目標時擴散燃燒
    if (affixes.has('wildfire_spread') && e.burnTimer > 0 && (isCrit || o.isHeavy)) {
      e.burnTimer = Math.max(e.burnTimer, 4.5);
      let spreadCnt = 0;
      RPG.world.getActiveChunks(2).forEach(ch => ch.enemies.forEach(t => {
        if (t !== e && t.alive && Math.hypot(t.x - e.x, t.y - e.y) <= 145) {
          t.burnTimer = Math.max(t.burnTimer, 3.5);
          spreadCnt++;
        }
      }));
      if (spreadCnt > 0) {
        triggered++;
        if (RPG.pixelfx) RPG.pixelfx.playSkillFx('wildfire_spread', { x: e.x, y: e.y });
        vfx.spawnFloat(e.x, e.y - e.r - 36, '🌋 野火蔓延 x' + spreadCnt, '#f97316');
      }
    }

    // 3. ❄️ 碎冰回流：攻擊凍結/減速目標附加碎冰傷並返還 30% 冷卻
    if (affixes.has('shatter_cd') && (e.freezeTimer > 0 || e.slowTimer > 0)) {
      triggered++;
      RPG.combat.damageEnemy(e, player.atk * 0.35, '#7dd3fc', Object.assign({ prefix: '❄️碎冰 ' }, procOptsBase));
      if ((player.affixCds.shatter_cd || 0) <= 0) {
        player.affixCds.shatter_cd = 1.5;
        Object.keys(player.cds).forEach(k => {
          if (k !== 'dodge' && player.cds[k] > 0) player.cds[k] = Math.max(0, player.cds[k] * 0.70);
        });
        vfx.spawnFloat(player.x, player.y - 34, '❄️ 冷卻 -30%!', '#38bdf8');
      }
    }

    // 4. ⚡ 雷霆召引：暴擊時 45% 機率（測試模式可強制）召喚額外落雷
    if (affixes.has('storm_caller') && isCrit && (player.affixCds.storm_caller || 0) <= 0 && (o.forceProc || Math.random() < 0.45)) {
      player.affixCds.storm_caller = 0.40;
      triggered++;
      st.bolts.push({ x1: e.x, y1: e.y - 95, x2: e.x, y2: e.y, life: 0.26, maxLife: 0.26, color: '#fde047', kind: 'lightning' });
      if (RPG.pixelfx) RPG.pixelfx.playSkillFx('lightning_strike', { x: e.x, y: e.y });
      RPG.SoundFX.play('thunder');
      e.stunTimer = Math.max(e.stunTimer, 0.45);
      RPG.combat.damageEnemy(e, player.atk * 0.85, '#fde047', Object.assign({ poiseDmg: 16, prefix: '⚡落雷 ' }, procOptsBase));
    }

    // 5. 🌩️ 電弧過載：施放技能後 4s 內普攻觸發連鎖電弧
    if (affixes.has('volt_overdrive') && player.buffs.voltOverdrive > 0 && o.isBasicAttack) {
      let curX = e.x, curY = e.y;
      const hit = new Set([e]);
      for (let j = 0; j < 2; j++) {
        let best = null, bd = 180;
        RPG.world.getActiveChunks(2).forEach(ch => ch.enemies.forEach(t => {
          if (!t.alive || hit.has(t)) return;
          const d = Math.hypot(t.x - curX, t.y - curY);
          if (d < bd) { bd = d; best = t; }
        }));
        if (!best) break;
        hit.add(best);
        triggered++;
        st.bolts.push({ x1: curX, y1: curY, x2: best.x, y2: best.y, life: 0.24, maxLife: 0.24, color: '#facc15', kind: 'lightning' });
        if (RPG.pixelfx) RPG.pixelfx.playSkillFx('zap_hit', { x: best.x, y: best.y });
        RPG.combat.damageEnemy(best, player.atk * 0.45, '#facc15', Object.assign({ prefix: '🌩️電弧 ' }, procOptsBase));
        curX = best.x; curY = best.y;
      }
    }

    // 6. 💥 破防處決：命中破防目標時回復 8% 最大生命（傷害倍率於 damageEnemy 內計算）
    if (affixes.has('breaker_surge') && e.staggerTimer > 0 && (player.affixCds.breaker_surge || 0) <= 0) {
      player.affixCds.breaker_surge = 0.6;
      triggered++;
      const heal = Math.max(4, Math.floor(player.maxHp * 0.08));
      player.hp = Math.min(player.maxHp, player.hp + heal);
      if (RPG.pixelfx) RPG.pixelfx.playSkillFx('heal', { x: player.x, y: player.y, follow: player });
      vfx.spawnFloat(player.x, player.y - 26, '+' + heal + ' HP', '#4ade80', { isHeal: true });
    }

    return { triggered, maxDepth: triggered > 0 ? 1 : 0 };
  }

  RPG.equipment = {
    generateItem,
    getActiveAffixes,
    hasAffix,
    recalcPlayerStats,
    addItemToInventory,
    equipItem,
    unequipSlot,
    sellInventoryItem,
    sellAllCommon,
    sellLowLevelRare,
    getShopStock,
    tryTriggerCryoAegis,
    onHitEnemyAffixes
  };
})(window.RPG = window.RPG || {});
