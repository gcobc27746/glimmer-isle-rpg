(function (RPG) {
  'use strict';

  RPG.ui = RPG.ui || {};

  function formatStatDiff(label, oldVal, newVal, isPercent) {
    const diff = newVal - oldVal;
    const fmt = (v) => isPercent ? Math.round(v * 100) + '%' : Math.round(v);
    let diffHtml = '';
    if (diff > 0.0001) diffHtml = ' <span class="diff-up">(+' + fmt(diff) + ')</span>';
    else if (diff < -0.0001) diffHtml = ' <span class="diff-down">(' + fmt(diff) + ')</span>';
    return '<div class="compare-stat-row"><span>' + label + '</span><span>' + fmt(newVal) + diffHtml + '</span></div>';
  }

  function formatSingleStat(label, val, isPercent) {
    if (!val) return '';
    const fmt = isPercent ? Math.round(val * 100) + '%' : Math.round(val);
    return '<div class="compare-stat-row"><span>' + label + '</span><span>' + fmt + '</span></div>';
  }

  function renderAffixList(affixes, otherAffixes, isNewSide) {
    if (!affixes || affixes.length === 0) {
      return '<div style="font-size:9.5px;color:#64748b;">無特殊詞條</div>';
    }
    const otherSet = new Set(otherAffixes || []);
    return affixes.map(id => {
      const a = RPG.data.AFFIXES[id];
      if (!a) return '';
      const cls = isNewSide ? (otherSet.has(id) ? '' : 'gain') : (otherSet.has(id) ? '' : 'loss');
      const mark = isNewSide ? (otherSet.has(id) ? '' : '＋ ') : (otherSet.has(id) ? '' : '－ ');
      return '<div class="affix-chip ' + cls + '"><b style="color:' + a.color + ';">' + mark + a.tag + '</b><div style="color:#cbd5e1;">' + a.desc + '</div></div>';
    }).join('');
  }

  // 共用並排比對卡片（背包與鐵匠商店共用）
  function buildCompareHtml(curItem, newItem, mode) {
    const RARITIES = RPG.data.RARITIES;
    const SLOTS = RPG.data.EQUIP_SLOTS;
    const nr = RARITIES[newItem.rarity] || RARITIES.common;
    const cr = curItem ? (RARITIES[curItem.rarity] || RARITIES.common) : null;
    const slotName = SLOTS[newItem.slot].ico + SLOTS[newItem.slot].name;

    const cs = curItem ? curItem.stats : { atk: 0, maxHp: 0, def: 0, crit: 0, speed: 0 };
    const ns = newItem.stats || { atk: 0, maxHp: 0, def: 0, crit: 0, speed: 0 };

    const leftCol = curItem
      ? '<div class="compare-col" style="border-color:' + cr.color + '55;">' +
          '<div class="compare-head">目前裝備（' + slotName + '）</div>' +
          '<div style="font-weight:900;color:' + cr.color + ';">' + curItem.ico + ' ' + curItem.name + ' <span style="font-size:9.5px;">[' + cr.name + ' Lv.' + curItem.level + ']</span></div>' +
          formatSingleStat('⚔️ 攻擊', cs.atk) +
          formatSingleStat('❤️ 生命', cs.maxHp) +
          formatSingleStat('🛡️ 防禦', cs.def) +
          formatSingleStat('💥 暴擊', cs.crit, true) +
          formatSingleStat('💨 移速', cs.speed) +
          renderAffixList(curItem.affixes, newItem.affixes, false) +
        '</div>'
      : '<div class="compare-col">' +
          '<div class="compare-head">目前裝備（' + slotName + '）</div>' +
          '<div style="color:#64748b;padding:12px 0;text-align:center;">（此欄位目前空置）</div>' +
        '</div>';

    const statRows = [];
    if (ns.atk || cs.atk) statRows.push(formatStatDiff('⚔️ 攻擊', cs.atk, ns.atk));
    if (ns.maxHp || cs.maxHp) statRows.push(formatStatDiff('❤️ 生命', cs.maxHp, ns.maxHp));
    if (ns.def || cs.def) statRows.push(formatStatDiff('🛡️ 防禦', cs.def, ns.def));
    if (ns.crit || cs.crit) statRows.push(formatStatDiff('💥 暴擊', cs.crit, ns.crit, true));
    if (ns.speed || cs.speed) statRows.push(formatStatDiff('💨 移速', cs.speed, ns.speed));

    const rightCol =
      '<div class="compare-col" style="border-color:' + nr.color + '99;background:' + nr.bg + ';">' +
        '<div class="compare-head">' + (mode === 'shop' ? '商店新裝備' : '選中裝備') + '</div>' +
        '<div style="font-weight:900;color:' + nr.color + ';">' + newItem.ico + ' ' + newItem.name + ' <span style="font-size:9.5px;">[' + nr.name + ' Lv.' + newItem.level + ']</span></div>' +
        statRows.join('') +
        renderAffixList(newItem.affixes, curItem ? curItem.affixes : [], true) +
      '</div>';

    let actionsHtml = '';
    if (mode === 'inventory') {
      actionsHtml = '<div class="compare-actions">' +
        '<button class="btn-primary" onclick="doEquipGear(\'' + newItem.id + '\', false)">✅ 裝備</button>' +
        (curItem ? '<button class="btn-primary" style="background:linear-gradient(135deg,#059669,#10b981);" onclick="doEquipGear(\'' + newItem.id + '\', true)">💰 裝備並賣舊 (+' + curItem.sellPrice + 'G)</button>' : '') +
        '<button class="btn-danger" onclick="doSellGear(\'' + newItem.id + '\')">🗑️ 賣出 (+' + newItem.sellPrice + 'G)</button>' +
      '</div>';
    } else if (mode === 'shop') {
      actionsHtml = '<div class="compare-actions">' +
        '<button class="btn-primary" onclick="buyShopGear(\'' + newItem.id + '\', true, false)">⚔️ 購買並裝備 (-' + newItem.buyPrice + 'G)</button>' +
        (curItem ? '<button class="btn-primary" style="background:linear-gradient(135deg,#059669,#10b981);" onclick="buyShopGear(\'' + newItem.id + '\', true, true)">💰 買裝並賣舊 (淨花 ' + Math.max(0, newItem.buyPrice - curItem.sellPrice) + 'G)</button>' : '') +
        '<button class="btn-secondary" onclick="buyShopGear(\'' + newItem.id + '\', false, false)">🎒 僅買入背包</button>' +
      '</div>';
    }

    return '<div class="compare-box"><div class="compare-grid">' + leftCol + rightCol + '</div>' + actionsHtml + '</div>';
  }

  function renderGearModal() {
    const $ = RPG.$;
    const st = RPG.state;
    const player = st.player;
    const RARITIES = RPG.data.RARITIES;
    const SLOTS = RPG.data.EQUIP_SLOTS;

    // 玩家總屬性摘要
    $('gear-summary').textContent =
      '⚔️ATK ' + player.atk + ' ｜ ❤️HP ' + player.maxHp + ' ｜ 🛡️DEF ' + player.def +
      ' ｜ 💥暴擊 ' + Math.round(player.critChance * 100) + '% ｜ 💰' + player.gold + 'G';

    // 1. 三個裝備欄
    $('equip-slots-row').innerHTML = ['weapon', 'armor', 'accessory'].map(slot => {
      const sInfo = SLOTS[slot];
      const item = player.equipment[slot];
      if (!item) {
        return '<div class="equip-slot-card"><div class="eq-ico" style="opacity:0.4;">' + sInfo.ico + '</div>' +
          '<div class="eq-name" style="color:#64748b;">' + sInfo.name + '空置</div><div class="eq-sub">點選下方裝備</div></div>';
      }
      const r = RARITIES[item.rarity] || RARITIES.common;
      const afTag = item.affixes.length > 0 ? RPG.data.AFFIXES[item.affixes[0]].tag : '基礎屬性';
      return '<div class="equip-slot-card" style="border-color:' + r.color + ';background:' + r.bg + ';" onclick="doUnequipSlot(\'' + slot + '\')" title="點擊卸下至背包">' +
        '<div class="eq-ico">' + item.ico + '</div>' +
        '<div class="eq-name" style="color:' + r.color + ';">' + item.name + '</div>' +
        '<div class="eq-sub">' + afTag + ' (點卸下)</div></div>';
    }).join('');

    // 2. 並排數值比對卡片
    const selItem = player.inventory.find(it => it.id === st.selectedGearId);
    const cmpBox = $('gear-compare-area');
    if (selItem) {
      cmpBox.innerHTML = buildCompareHtml(player.equipment[selItem.slot], selItem, 'inventory');
    } else {
      cmpBox.innerHTML = '<div style="font-size:11px;color:#94a3b8;text-align:center;padding:6px;">👇 點選下方背包裝備，查看「目前裝備 vs 新裝備」數值與詞條比對</div>';
    }

    // 3. 背包清單
    $('inv-count').textContent = player.inventory.length + ' / 24';
    const invEl = $('gear-inv-list');
    if (player.inventory.length === 0) {
      invEl.innerHTML = '<div style="font-size:11.5px;color:#64748b;text-align:center;padding:12px;">背包目前為空，擊敗精英怪、開寶箱或找鐵匠購買裝備！</div>';
    } else {
      invEl.innerHTML = player.inventory.map(it => {
        const r = RARITIES[it.rarity] || RARITIES.common;
        const sel = it.id === st.selectedGearId ? ' selected' : '';
        const tags = it.affixes.map(a => '<span style="color:' + RPG.data.AFFIXES[a].color + ';">' + RPG.data.AFFIXES[a].tag + '</span>').join(' ');
        return '<div class="inv-item' + sel + '" style="border-color:' + r.color + '88;" onclick="selectInvGear(\'' + it.id + '\')">' +
          '<div><b style="color:' + r.color + ';">' + it.ico + ' ' + it.name + '</b> <span style="font-size:9.5px;color:#94a3b8;">[' + r.name + ' ' + SLOTS[it.slot].name + ']</span>' +
          '<div style="font-size:9.5px;margin-top:2px;">' + (tags || '<span style="color:#64748b;">基礎裝備</span>') + '</div></div>' +
          '<div style="font-size:10px;color:#fde047;font-weight:800;white-space:nowrap;">' + it.sellPrice + 'G</div></div>';
      }).join('');
    }
  }

  window.openGearModal = function () {
    RPG.ui.closeAllModals();
    RPG.state.isModalOpen = true;
    RPG.state.unseenGearCount = 0;
    RPG.SoundFX.play('ui');
    if (!RPG.state.selectedGearId && RPG.state.player.inventory.length > 0) {
      RPG.state.selectedGearId = RPG.state.player.inventory[0].id;
    }
    renderGearModal();
    RPG.ui.updateHUD();
    RPG.$('gear-modal').classList.add('open');
  };

  window.selectInvGear = function (id) {
    RPG.state.selectedGearId = id;
    RPG.SoundFX.play('ui');
    renderGearModal();
  };

  window.doEquipGear = function (id, sellOld) {
    RPG.equipment.equipItem(id, !!sellOld);
    RPG.state.selectedGearId = RPG.state.player.inventory.length > 0 ? RPG.state.player.inventory[0].id : null;
    renderGearModal();
  };

  window.doUnequipSlot = function (slot) {
    if (RPG.equipment.unequipSlot(slot)) {
      renderGearModal();
    }
  };

  window.doSellGear = function (id) {
    RPG.equipment.sellInventoryItem(id);
    RPG.state.selectedGearId = RPG.state.player.inventory.length > 0 ? RPG.state.player.inventory[0].id : null;
    renderGearModal();
  };

  // 鐵匠商店裝備選取、購買與刷新
  window.selectShopGear = function (id) {
    RPG.state.selectedShopGearId = id;
    RPG.SoundFX.play('ui');
    RPG.ui.renderSmithShopSection();
  };

  window.refreshShopGear = function () {
    const player = RPG.state.player;
    const cost = 15;
    if (player.gold < cost) { RPG.vfx.showToast('刷新需要 ' + cost + 'G，金幣不足！', '#fca5a5'); return; }
    player.gold -= cost;
    RPG.equipment.getShopStock(true);
    RPG.state.selectedShopGearId = RPG.state.shopGearStock[0] ? RPG.state.shopGearStock[0].id : null;
    RPG.SoundFX.play('ui');
    RPG.ui.updateHUD();
    RPG.save.saveGame();
    RPG.ui.renderSmithShopSection();
  };

  window.buyShopGear = function (id, equipNow, sellOld) {
    const st = RPG.state;
    const player = st.player;
    const idx = st.shopGearStock.findIndex(it => it.id === id);
    if (idx === -1) return;
    const item = st.shopGearStock[idx];
    const curItem = player.equipment[item.slot];
    const netCost = (equipNow && sellOld && curItem) ? Math.max(0, item.buyPrice - curItem.sellPrice) : item.buyPrice;

    if (player.gold < netCost) {
      RPG.vfx.showToast('金幣不足！需要 ' + netCost + 'G', '#fca5a5');
      return;
    }
    if (!equipNow && player.inventory.length >= 24) {
      RPG.vfx.showToast('🎒 背包已滿！', '#fca5a5');
      return;
    }

    player.gold -= item.buyPrice;
    st.shopGearStock.splice(idx, 1);

    if (equipNow) {
      player.equipment[item.slot] = item;
      if (curItem) {
        if (sellOld) {
          player.gold += curItem.sellPrice;
          RPG.vfx.showToast('⚒️ 買入並裝備 ' + item.name + '，舊裝賣出 +' + curItem.sellPrice + 'G', '#6ee7b7');
        } else {
          RPG.equipment.addItemToInventory(curItem, true);
          RPG.vfx.showToast('⚒️ 買入並裝備 ' + item.name, '#7dd3fc');
        }
      } else {
        RPG.vfx.showToast('⚒️ 買入並裝備 ' + item.name, '#7dd3fc');
      }
      RPG.equipment.recalcPlayerStats(player);
    } else {
      RPG.equipment.addItemToInventory(item, true);
      RPG.vfx.showToast('🎒 已購買 ' + item.name + ' 放入背包', '#7dd3fc');
    }

    RPG.SoundFX.play('coin');
    st.selectedShopGearId = st.shopGearStock[0] ? st.shopGearStock[0].id : null;
    RPG.ui.updateHUD();
    RPG.save.saveGame();
    RPG.ui.renderSmithShopSection();
  };

  RPG.ui.buildCompareHtml = buildCompareHtml;
  RPG.ui.renderGearModal = renderGearModal;
})(window.RPG = window.RPG || {});
