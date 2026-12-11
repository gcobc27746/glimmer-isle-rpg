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
      const cls = isNewSide === null ? '' : (isNewSide ? (otherSet.has(id) ? '' : 'gain') : (otherSet.has(id) ? '' : 'loss'));
      const mark = isNewSide === null ? '' : (isNewSide ? (otherSet.has(id) ? '' : '＋ ') : (otherSet.has(id) ? '' : '－ '));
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
          '<div class="compare-head">目前裝備（' + SLOTS[newItem.slot].name + '）</div>' +
          '<div style="font-weight:700;color:' + cr.color + ';">' + curItem.ico + ' ' + curItem.name + ' <span class="num" style="font-size:10px;color:var(--text-muted);">[' + cr.name + ' Lv.' + curItem.level + ']</span></div>' +
          formatSingleStat('攻擊', cs.atk) +
          formatSingleStat('生命', cs.maxHp) +
          formatSingleStat('防禦', cs.def) +
          formatSingleStat('暴擊', cs.crit, true) +
          formatSingleStat('移速', cs.speed) +
          renderAffixList(curItem.affixes, newItem.affixes, false) +
        '</div>'
      : '<div class="compare-col">' +
          '<div class="compare-head">目前裝備（' + SLOTS[newItem.slot].name + '）</div>' +
          '<div style="color:var(--text-muted);padding:12px 0;text-align:center;">此欄位目前空置</div>' +
        '</div>';

    const statRows = [];
    if (ns.atk || cs.atk) statRows.push(formatStatDiff('攻擊', cs.atk, ns.atk));
    if (ns.maxHp || cs.maxHp) statRows.push(formatStatDiff('生命', cs.maxHp, ns.maxHp));
    if (ns.def || cs.def) statRows.push(formatStatDiff('防禦', cs.def, ns.def));
    if (ns.crit || cs.crit) statRows.push(formatStatDiff('暴擊', cs.crit, ns.crit, true));
    if (ns.speed || cs.speed) statRows.push(formatStatDiff('移速', cs.speed, ns.speed));

    const rightCol =
      '<div class="compare-col" style="border-color:' + nr.color + '88;background:' + nr.bg + ';">' +
        '<div class="compare-head">' + (mode === 'shop' ? '商店新裝備' : '選中裝備') + '</div>' +
        '<div style="font-weight:700;color:' + nr.color + ';">' + newItem.ico + ' ' + newItem.name + ' <span class="num" style="font-size:10px;color:var(--text-muted);">[' + nr.name + ' Lv.' + newItem.level + ']</span></div>' +
        statRows.join('') +
        renderAffixList(newItem.affixes, curItem ? curItem.affixes : [], true) +
      '</div>';

    let actionsHtml = '';
    if (mode === 'inventory') {
      actionsHtml = '<div class="compare-actions">' +
        '<button class="btn-primary" onclick="doEquipGear(\'' + newItem.id + '\', false)">裝備</button>' +
        (curItem ? '<button class="btn-positive" onclick="doEquipGear(\'' + newItem.id + '\', true)">裝備並賣舊 (+' + curItem.sellPrice + 'G)</button>' : '') +
        '<button class="btn-danger" onclick="doSellGear(\'' + newItem.id + '\')">賣出 (+' + newItem.sellPrice + 'G)</button>' +
      '</div>';
    } else if (mode === 'shop') {
      actionsHtml = '<div class="compare-actions">' +
        '<button class="btn-primary" onclick="buyShopGear(\'' + newItem.id + '\', true, false)">購買並裝備 (-' + newItem.buyPrice + 'G)</button>' +
        (curItem ? '<button class="btn-positive" onclick="buyShopGear(\'' + newItem.id + '\', true, true)">買裝並賣舊 (淨花 ' + Math.max(0, newItem.buyPrice - curItem.sellPrice) + 'G)</button>' : '') +
        '<button class="btn-secondary" onclick="buyShopGear(\'' + newItem.id + '\', false, false)">僅買入背包</button>' +
      '</div>';
    }

    return '<div class="compare-box"><div class="compare-grid">' + leftCol + rightCol + '</div>' + actionsHtml + '</div>';
  }

  function renderEquippedDetail(item, slot) {
    const r = RPG.data.RARITIES[item.rarity] || RPG.data.RARITIES.common;
    const sInfo = RPG.data.EQUIP_SLOTS[slot];
    const st = item.stats || {};
    return '<div class="detail-header">' +
        '<div class="detail-title" style="color:' + r.color + ';">' + item.ico + ' ' + item.name +
          ' <span class="detail-badge" style="color:' + r.color + ';">' + r.name + ' ' + sInfo.name + ' Lv.' + item.level + '</span></div>' +
        '<span style="font-size:10px;color:#94a3b8;">已裝備</span>' +
      '</div>' +
      '<div style="display:flex;flex-direction:column;gap:4px;">' +
        formatSingleStat('攻擊', st.atk) +
        formatSingleStat('生命', st.maxHp) +
        formatSingleStat('防禦', st.def) +
        formatSingleStat('暴擊', st.crit, true) +
        formatSingleStat('移速', st.speed) +
      '</div>' +
      renderAffixList(item.affixes, null, null) +
      '<div class="compare-actions">' +
        '<button class="btn-secondary" onclick="doUnequipSlot(\'' + slot + '\')">卸下至背包</button>' +
      '</div>';
  }

  function renderGearDetailModal() {
    const $ = RPG.$;
    const st = RPG.state;
    const player = st.player;
    const RARITIES = RPG.data.RARITIES;
    const SLOTS = RPG.data.EQUIP_SLOTS;
    const sel = st.selectedGearRef;
    const modal = $('gear-detail-modal');
    const card = $('gear-detail-card');

    const closeSvg = '<svg class="ui-ico" viewBox="0 0 24 24"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
    if (sel && sel.source === 'equipped' && player.equipment[sel.slot]) {
      card.innerHTML =
        '<div class="modal-head"><div class="modal-title">已裝備詳情</div><button class="close-btn" onclick="closeGearDetailModal()" aria-label="關閉">' + closeSvg + '</button></div>' +
        renderEquippedDetail(player.equipment[sel.slot], sel.slot);
      modal.classList.add('open');
      return;
    }

    if (sel && sel.source === 'inventory') {
      const invItem = player.inventory.find(it => it.id === sel.id);
      if (invItem) {
        const curItem = player.equipment[invItem.slot];
        let bodyHtml = '';
        if (curItem) {
          bodyHtml = buildCompareHtml(curItem, invItem, 'inventory');
        } else {
          const r = RARITIES[invItem.rarity] || RARITIES.common;
          const sInfo = SLOTS[invItem.slot];
          const is = invItem.stats || {};
          bodyHtml =
            '<div class="detail-header">' +
              '<div class="detail-title" style="color:' + r.color + ';">' + invItem.ico + ' ' + invItem.name +
                ' <span class="detail-badge" style="color:' + r.color + ';">' + r.name + ' ' + sInfo.name + ' Lv.' + invItem.level + '</span></div>' +
              '<span class="num" style="font-size:11px;color:var(--accent);font-weight:700;">售價 ' + invItem.sellPrice + 'G</span>' +
            '</div>' +
            '<div style="display:flex;flex-direction:column;gap:4px;">' +
              formatSingleStat('攻擊', is.atk) +
              formatSingleStat('生命', is.maxHp) +
              formatSingleStat('防禦', is.def) +
              formatSingleStat('暴擊', is.crit, true) +
              formatSingleStat('移速', is.speed) +
            '</div>' +
            renderAffixList(invItem.affixes, null, null) +
            '<div class="compare-actions">' +
              '<button class="btn-primary" onclick="doEquipGear(\'' + invItem.id + '\', false)">裝備</button>' +
              '<button class="btn-danger" onclick="doSellGear(\'' + invItem.id + '\')">賣出 (+' + invItem.sellPrice + 'G)</button>' +
            '</div>';
        }
        card.innerHTML =
          '<div class="modal-head"><div class="modal-title">' + (curItem ? '裝備數值比對' : '裝備詳情') + '</div><button class="close-btn" onclick="closeGearDetailModal()" aria-label="關閉">' + closeSvg + '</button></div>' +
          bodyHtml;
        modal.classList.add('open');
        return;
      }
    }

    modal.classList.remove('open');
    card.innerHTML = '';
  }

  function renderGearModal() {
    const $ = RPG.$;
    const st = RPG.state;
    const player = st.player;
    const RARITIES = RPG.data.RARITIES;
    const SLOTS = RPG.data.EQUIP_SLOTS;
    const sel = st.selectedGearRef;

    // 1. 左上：已裝備 3 格（橫排純圖示 + 稀有度邊框）
    $('equip-slots-row').innerHTML = ['weapon', 'armor', 'accessory'].map(slot => {
      const sInfo = SLOTS[slot];
      const item = player.equipment[slot];
      const isSel = sel && sel.source === 'equipped' && sel.slot === slot;
      if (!item) {
        return '<div class="gear-tile empty" title="' + sInfo.name + '（空置）">' +
          '<span class="tile-ico">' + sInfo.ico + '</span>' +
          '<span class="tile-slot-lbl">' + sInfo.name + '</span></div>';
      }
      const r = RARITIES[item.rarity] || RARITIES.common;
      const dot = item.affixes && item.affixes.length > 0 ? '<span class="tile-affix-dot" style="color:' + r.color + ';">✦</span>' : '';
      return '<div class="gear-tile' + (isSel ? ' selected' : '') + '" style="border-color:' + r.color + ';background:' + r.bg + ';" onclick="selectEquippedGear(\'' + slot + '\')" title="' + item.name + '">' +
        dot +
        '<span class="tile-ico">' + item.ico + '</span>' +
        '<span class="tile-slot-lbl">' + sInfo.name + '</span>' +
        '<span class="tile-lv">Lv' + item.level + '</span></div>';
    }).join('');

    // 2. 左下：角色總數值狀態（含裝備加成綠字）
    const bAtk = player.atk - player.baseAtk;
    const bHp = player.maxHp - player.baseMaxHp;
    const bDef = player.def - player.baseDef;
    const bCrit = Math.round((player.critChance - player.baseCrit) * 100);
    const bSpd = player.speed - player.baseSpeed;
    const mkStat = (lbl, val, bonus, suffix) =>
      '<div class="stat-line"><span class="s-lbl">' + lbl + '</span><span class="s-val">' + val + (suffix || '') +
      (bonus > 0 ? '<span class="s-bonus">+' + bonus + (suffix || '') + '</span>' : '') + '</span></div>';

    $('gear-stats-list').innerHTML =
      mkStat('攻擊', player.atk, bAtk) +
      mkStat('生命', player.maxHp, bHp) +
      mkStat('防禦', player.def, bDef) +
      mkStat('暴擊', Math.round(player.critChance * 100), bCrit, '%') +
      mkStat('移速', player.speed, bSpd) +
      '<div class="stat-line"><span class="s-lbl">金幣</span><span class="s-val" style="color:var(--accent);">' + player.gold + '</span></div>';

    // 3. 右側：背包分類頁籤
    const filter = st.gearFilter || 'all';
    const counts = {
      all: player.inventory.length,
      weapon: player.inventory.filter(i => i.slot === 'weapon').length,
      armor: player.inventory.filter(i => i.slot === 'armor').length,
      accessory: player.inventory.filter(i => i.slot === 'accessory').length
    };
    const tabs = [
      { key: 'all', label: '全部 (' + counts.all + ')' },
      { key: 'weapon', label: '武器 (' + counts.weapon + ')' },
      { key: 'armor', label: '護甲 (' + counts.armor + ')' },
      { key: 'accessory', label: '飾品 (' + counts.accessory + ')' }
    ];
    $('bag-filter-tabs').innerHTML = tabs.map(t =>
      '<button class="bag-tab' + (filter === t.key ? ' active' : '') + '" onclick="setBagFilter(\'' + t.key + '\')">' + t.label + '</button>'
    ).join('');

    // 4. 右側：背包純圖示網格 + 一鍵賣裝按鈕狀態
    $('inv-count').textContent = player.inventory.length + ' / 24';
    const commonCnt = player.inventory.filter(it => it.rarity === 'common').length;
    const lowRareCnt = player.inventory.filter(it => it.rarity === 'rare' && (it.level || 1) <= (player.level || 1) - 2).length;
    const btnCommon = $('sell-common-btn');
    if (btnCommon) {
      btnCommon.disabled = commonCnt === 0;
      btnCommon.textContent = commonCnt > 0 ? ('賣白裝 (' + commonCnt + ')') : '賣白裝';
    }
    const btnLowRare = $('sell-low-rare-btn');
    if (btnLowRare) {
      btnLowRare.disabled = lowRareCnt === 0;
      btnLowRare.textContent = lowRareCnt > 0 ? ('賣低等藍 (' + lowRareCnt + ')') : '賣低等藍裝';
    }
    const filtered = filter === 'all' ? player.inventory : player.inventory.filter(it => it.slot === filter);
    const gridEl = $('gear-inv-grid');
    if (filtered.length === 0) {
      gridEl.innerHTML = '<div class="inv-empty-msg">' +
        (player.inventory.length === 0 ? '背包目前為空，擊敗精英怪、開寶箱或找鐵匠購買裝備。' : '此分類目前沒有裝備。') +
        '</div>';
    } else {
      gridEl.innerHTML = filtered.map(it => {
        const r = RARITIES[it.rarity] || RARITIES.common;
        const isSel = sel && sel.source === 'inventory' && sel.id === it.id;
        const dot = it.affixes && it.affixes.length > 0 ? '<span class="tile-affix-dot" style="color:' + r.color + ';">✦</span>' : '';
        return '<div class="gear-tile' + (isSel ? ' selected' : '') + '" style="border-color:' + r.color + ';background:' + r.bg + ';" onclick="selectInvGear(\'' + it.id + '\')" title="' + it.name + '">' +
          dot +
          '<span class="tile-ico">' + it.ico + '</span>' +
          '<span class="tile-lv">Lv' + it.level + '</span></div>';
      }).join('');
    }

    // 5. 同步第二層裝備詳情彈窗
    renderGearDetailModal();
  }

  window.closeGearDetailModal = function () {
    RPG.state.selectedGearRef = null;
    const modal = RPG.$('gear-detail-modal');
    if (modal) modal.classList.remove('open');
    renderGearModal();
  };

  window.openGearModal = function () {
    RPG.ui.closeAllModals();
    RPG.state.isModalOpen = true;
    RPG.state.unseenGearCount = 0;
    RPG.state.selectedGearRef = null; // 預設不展開詳情，點到裝備圖示才顯示
    RPG.SoundFX.play('ui');
    renderGearModal();
    RPG.ui.updateHUD();
    RPG.$('gear-modal').classList.add('open');
  };

  window.setBagFilter = function (cat) {
    RPG.state.gearFilter = cat;
    RPG.SoundFX.play('ui');
    renderGearModal();
  };

  window.selectEquippedGear = function (slot) {
    if (!RPG.state.player.equipment[slot]) return;
    const cur = RPG.state.selectedGearRef;
    if (cur && cur.source === 'equipped' && cur.slot === slot) {
      RPG.state.selectedGearRef = null;
    } else {
      RPG.state.selectedGearRef = { source: 'equipped', slot };
    }
    RPG.SoundFX.play('ui');
    renderGearModal();
  };

  window.selectInvGear = function (id) {
    const cur = RPG.state.selectedGearRef;
    if (cur && cur.source === 'inventory' && cur.id === id) {
      RPG.state.selectedGearRef = null;
    } else {
      RPG.state.selectedGearRef = { source: 'inventory', id };
    }
    RPG.SoundFX.play('ui');
    renderGearModal();
  };

  window.doEquipGear = function (id, sellOld) {
    RPG.equipment.equipItem(id, !!sellOld);
    RPG.state.selectedGearRef = null;
    renderGearModal();
  };

  window.doUnequipSlot = function (slot) {
    if (RPG.equipment.unequipSlot(slot)) {
      RPG.state.selectedGearRef = null;
      renderGearModal();
    }
  };

  window.doSellGear = function (id) {
    RPG.equipment.sellInventoryItem(id);
    RPG.state.selectedGearRef = null;
    renderGearModal();
  };

  window.doSellAllCommon = function () {
    RPG.equipment.sellAllCommon();
    RPG.state.selectedGearRef = null;
    renderGearModal();
  };

  window.doSellLowRare = function () {
    RPG.equipment.sellLowLevelRare();
    RPG.state.selectedGearRef = null;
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
