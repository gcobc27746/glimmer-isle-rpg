(function (RPG) {
  'use strict';

  RPG.ui = RPG.ui || {};

  function closeAllModals() {
    RPG.state.isModalOpen = false;
    RPG.state.selectedGearRef = null;
    RPG.InputBuffer.clear();
    if (RPG.input && RPG.input.resetJoy) RPG.input.resetJoy();
    ['help-modal', 'skill-modal', 'dialog-modal', 'potion-modal', 'map-modal', 'gear-modal', 'gear-detail-modal'].forEach(id => {
      const el = RPG.$(id);
      if (el) el.classList.remove('open');
    });
  }

  function renderSkillModal() {
    const $ = RPG.$;
    const st = RPG.state;
    const player = st.player;
    const SKILL_TREES = RPG.data.SKILL_TREES;

    const tab = st.currentSkillTab;
    $('modal-sp').textContent = player.sp;
    ['flame', 'frost', 'lightning', 'wind', 'poison', 'earth'].forEach(t => {
      const el = $('tab-' + t);
      if (!el) return;
      el.classList.toggle('active', t === tab);
      const pts = RPG.skills.getTreePoints(t, player);
      const ptsEl = el.querySelector('.tab-pts');
      if (ptsEl) {
        ptsEl.textContent = pts.spent + '/' + pts.max;
        ptsEl.classList.toggle('has-pts', pts.spent > 0);
      }
    });

    // 動態「本系連攜」膠囊列
    const comboEl = $('skill-combo-bar');
    if (comboEl) {
      const combos = RPG.skills.getElementCombos(tab);
      const elemCol = RPG.skills.getSkillColor(tab);
      comboEl.style.borderLeftColor = elemCol;
      comboEl.innerHTML =
        '<div class="combo-bar-head">本系可觸發連攜</div>' +
        '<div class="combo-pill-row">' +
        combos.map(c => '<span class="combo-pill" style="color:' + c.color + ';background:' + c.bg + ';">' + c.text + '</span>').join('') +
        '</div>';
    }

    const tree = SKILL_TREES[tab];
    const keys = Object.keys(tree.nodes);
    const t1 = keys[0], t2a = keys[1], t2b = keys[2], t3a = keys[3], t3b = keys[4];
    const meta = RPG.skills.getSkillMeta(tab);
    const coreUnlocked = (player.nodes[t1] || 0) > 0;

    const mkCard = (id, isCore) => {
      const nd = tree.nodes[id], lv = player.nodes[id] || 0;
      const isMutexBlocked = !!(nd.mutex && (player.nodes[nd.mutex] || 0) > 0);
      const locked = (nd.req && !(player.nodes[nd.req] > 0)) || isMutexBlocked;
      const cls = lv >= nd.max ? 'maxed' : (lv > 0 ? 'unlocked' : (locked ? 'locked' : ''));

      let extraHtml = '';
      if (isCore) {
        const cdBadge = meta ? '<span class="node-cd">CD ' + meta.cd.toFixed(1) + 's</span>' : '';
        const slotKeys = ['A', 'S', 'D'];
        const equipBar = coreUnlocked
          ? '<div class="quick-equip-row" onclick="event.stopPropagation()">' +
              '<span class="qe-lbl">裝備至</span>' +
              [0, 1, 2].map(si => {
                const eq = player.equippedSkills[si] === tab;
                return '<button class="qe-btn' + (eq ? ' equipped' : '') + '" onclick="assignSkillToSlot(' + si + ',\'' + tab + '\')">' + slotKeys[si] + ' 槽' + (eq ? ' ✓' : '') + '</button>';
              }).join('') +
            '</div>'
          : '';
        return '<div class="node-card node-core ' + cls + '" onclick="upgradeNode(\'' + id + '\')">' +
          '<div class="node-head-line">' +
            '<span class="node-ico" style="color:' + RPG.skills.getSkillColor(tab) + ';">' + RPG.skills.getSkillSvg(tab) + '</span>' +
            '<span class="node-name">' + nd.name + '</span><span class="node-lv">(' + lv + '/' + nd.max + ')</span>' + cdBadge +
          '</div>' +
          '<div class="node-desc">' + nd.desc + '</div>' + equipBar + '</div>';
      }
      if (isMutexBlocked) {
        extraHtml = '<div class="mutex-locked-tag">已選另一分支</div>';
      }
      return '<div class="node-card ' + cls + '" onclick="upgradeNode(\'' + id + '\')">' +
        '<div class="node-name">' + nd.name + '<span class="node-lv">(' + lv + '/' + nd.max + ')</span></div>' +
        '<div class="node-desc">' + nd.desc + '</div>' + extraHtml + '</div>';
    };

    const t2aOn = (player.nodes[t2a] || 0) > 0;
    const t2bOn = (player.nodes[t2b] || 0) > 0;
    const t3aOn = (player.nodes[t3a] || 0) > 0;
    const t3bOn = (player.nodes[t3b] || 0) > 0;

    $('skill-tree-content').innerHTML =
      '<svg class="tree-svg" viewBox="0 0 300 190" preserveAspectRatio="none">' +
      '<line x1="150" y1="36" x2="75" y2="88" stroke="' + (t2aOn ? 'rgba(224,164,75,0.65)' : 'rgba(239,233,222,0.16)') + '" stroke-width="1.6"/>' +
      '<line x1="150" y1="36" x2="225" y2="88" stroke="' + (t2bOn ? 'rgba(224,164,75,0.65)' : 'rgba(239,233,222,0.16)') + '" stroke-width="1.6"/>' +
      '<line x1="75" y1="104" x2="75" y2="152" stroke="' + (t3aOn ? 'rgba(224,164,75,0.75)' : 'rgba(239,233,222,0.16)') + '" stroke-width="1.6"/>' +
      '<line x1="225" y1="104" x2="225" y2="152" stroke="' + (t3bOn ? 'rgba(224,164,75,0.75)' : 'rgba(239,233,222,0.16)') + '" stroke-width="1.6"/>' +
      '</svg><div class="tree-grid">' +
      '<div class="tree-tier" style="justify-content:center;">' + mkCard(t1, true) + '</div>' +
      '<div class="tree-tier">' + mkCard(t2a, false) + mkCard(t2b, false) + '</div>' +
      '<div class="tree-tier tree-tier-mutex">' + mkCard(t3a, false) + '<span class="mutex-pill">二選一</span>' + mkCard(t3b, false) + '</div></div>';

    const slotKeyLabels = ['A', 'S', 'D'];
    $('skill-slot-bar').innerHTML = player.equippedSkills.map((sk, i) => {
      const m = sk ? RPG.skills.getSkillMeta(sk) : null;
      const col = m ? m.color : 'transparent';
      return '<button class="slot-chip" style="--slot-col:' + col + ';" onclick="cycleSkillSlot(' + i + ')">' +
        '<span class="keycap">' + slotKeyLabels[i] + '</span>' +
        (m ? '<span class="slot-svg" style="color:' + m.color + ';">' + m.svg + '</span><span>' + m.name + '</span>' : '<span style="color:var(--text-muted);">空槽</span>') +
      '</button>';
    }).join('');
  }

  function openNpcDialog(npc) {
    const $ = RPG.$;
    const player = RPG.state.player;
    const POTIONS = RPG.data.POTIONS;

    closeAllModals();
    RPG.state.isModalOpen = true;
    RPG.SoundFX.play('ui');
    $('dialog-title').textContent = npc.name;
    const body = $('dialog-body'), acts = $('dialog-actions');
    acts.innerHTML = '';
    if (npc.role === 'elder') {
      body.textContent = '野外敵人已組成五職能戰術小隊。優先擊破金色光環的增益隊長，並利用普攻第 3 段重擊與技能削空重甲坦克或精英的架勢條，創造 1.8 秒破防易傷。';
      acts.innerHTML = '<button class="btn-primary" onclick="closeAllModals()">明白，出發</button>';
    } else if (npc.role === 'smith') {
      RPG.equipment.getShopStock(false);
      if (!RPG.state.selectedShopGearId && RPG.state.shopGearStock.length > 0) {
        RPG.state.selectedShopGearId = RPG.state.shopGearStock[0].id;
      }
      renderSmithShopSection();
    } else {
      body.textContent = '目前持有金幣：' + player.gold + 'G。';
      Object.keys(POTIONS).forEach(k => {
        const p = POTIONS[k];
        acts.innerHTML += '<button class="btn-secondary" style="width:100%;justify-content:space-between;" onclick="buyPotion(\'' + k + '\')"><span>' + p.ico + ' 購買 ' + p.name + '（持有 ' + (player.potions[k] || 0) + '）</span><span class="num" style="color:var(--accent);">' + p.price + 'G</span></button>';
      });
    }
    $('dialog-modal').classList.add('open');
  }

  // 全域事件處理器（供 HTML onclick 呼叫）
  window.closeAllModals = closeAllModals;

  window.toggleMinimap = function () {
    RPG.$('minimap-box').classList.toggle('collapsed');
    RPG.SoundFX.play('ui');
  };

  window.openHelpModal = function () {
    closeAllModals();
    RPG.state.isModalOpen = true;
    RPG.SoundFX.play('ui');
    RPG.$('opt-shake').checked = !!RPG.state.a11y.screenShake;
    RPG.$('opt-reduced').checked = !!RPG.state.a11y.reducedMotion;
    RPG.$('help-modal').classList.add('open');
  };

  window.setA11y = function (key, val) {
    RPG.state.a11y[key] = !!val;
    if (key === 'screenShake' && !val) RPG.state.camera.trauma = 0;
    RPG.SoundFX.play('ui');
    RPG.save.saveGame();
  };

  window.toggleMute = function () {
    RPG.SoundFX.muted = !RPG.SoundFX.muted;
    RPG.$('mute-btn').innerHTML = RPG.SoundFX.muted
      ? '<svg class="ui-ico" viewBox="0 0 24 24"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>'
      : '<svg class="ui-ico" viewBox="0 0 24 24"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>';
  };

  window.openSkillModal = function () {
    closeAllModals();
    RPG.state.isModalOpen = true;
    RPG.SoundFX.play('ui');
    renderSkillModal();
    RPG.$('skill-modal').classList.add('open');
  };

  window.switchSkillTab = function (tab) {
    RPG.state.currentSkillTab = tab;
    RPG.SoundFX.play('ui');
    renderSkillModal();
  };

  window.upgradeNode = function (nid) {
    const st = RPG.state;
    const player = st.player;
    const tree = RPG.data.SKILL_TREES[st.currentSkillTab], nd = tree.nodes[nid];
    const cur = player.nodes[nid] || 0;
    if (player.sp <= 0 || cur >= nd.max) return;
    if (nd.req && (player.nodes[nd.req] || 0) <= 0) { RPG.vfx.showToast('請先點亮前置技能！', '#fca5a5'); return; }
    if (nd.mutex && (player.nodes[nd.mutex] || 0) > 0) { RPG.vfx.showToast('同階終極質變僅能二選一！', '#fca5a5'); return; }
    player.sp--; player.nodes[nid] = cur + 1;
    if (nd.tier === 1 && !player.equippedSkills.includes(st.currentSkillTab)) {
      const emptyIdx = player.equippedSkills.indexOf(null);
      if (emptyIdx !== -1) player.equippedSkills[emptyIdx] = st.currentSkillTab;
    }
    RPG.SoundFX.play('levelup');
    renderSkillModal();
    RPG.ui.updateHUD();
    RPG.save.saveGame();
  };

  window.assignSkillToSlot = function (slotIdx, skillKey) {
    const player = RPG.state.player;
    // 若該技能已裝在其他槽位，先交換或清掉避免重複
    const existIdx = player.equippedSkills.indexOf(skillKey);
    if (existIdx !== -1 && existIdx !== slotIdx) {
      player.equippedSkills[existIdx] = player.equippedSkills[slotIdx];
    }
    player.equippedSkills[slotIdx] = skillKey;
    RPG.SoundFX.play('ui');
    renderSkillModal();
    RPG.ui.updateHUD();
    RPG.save.saveGame();
  };

  window.cycleSkillSlot = function (slotIdx) {
    const player = RPG.state.player;
    const unlocked = ['whirlwind'];
    if (player.nodes.f_core > 0) unlocked.push('flame');
    if (player.nodes.i_core > 0) unlocked.push('frost');
    if (player.nodes.l_core > 0) unlocked.push('lightning');
    if (player.nodes.w_core > 0) unlocked.push('wind');
    if (player.nodes.p_core > 0) unlocked.push('poison');
    if (player.nodes.e_core > 0) unlocked.push('earth');
    const cur = player.equippedSkills[slotIdx];
    const next = unlocked[(unlocked.indexOf(cur) + 1) % unlocked.length];
    player.equippedSkills[slotIdx] = next;
    RPG.SoundFX.play('ui');
    renderSkillModal();
    RPG.ui.updateHUD();
    RPG.save.saveGame();
  };

  window.resetSkillTree = function () {
    const player = RPG.state.player;
    let refund = 0;
    Object.keys(player.nodes).forEach(k => { refund += player.nodes[k]; player.nodes[k] = 0; });
    player.sp += refund;
    player.equippedSkills = ['whirlwind', null, null];
    RPG.SoundFX.play('ui');
    RPG.vfx.showToast('♻️ 已免費退還 ' + refund + ' 點 SP', '#7dd3fc');
    renderSkillModal();
    RPG.ui.updateHUD();
    RPG.save.saveGame();
  };

  function renderSmithShopSection() {
    const $ = RPG.$;
    const st = RPG.state;
    const player = st.player;
    const RARITIES = RPG.data.RARITIES;
    const SLOTS = RPG.data.EQUIP_SLOTS;
    const wCost = 45 * player.weaponLv, aCost = 40 * player.armorLv;

    $('dialog-body').textContent = '目前基礎強化：武器 Lv.' + player.weaponLv + '（總 ATK ' + player.atk + '）、護甲 Lv.' + player.armorLv + '（總 DEF ' + player.def + '）｜持有金幣：' + player.gold + 'G';

    const stock = RPG.equipment.getShopStock(false);
    const listHtml = stock.length === 0
      ? '<div style="font-size:11px;color:#64748b;text-align:center;padding:6px;">今日鍛造裝備已售罄，可點擊刷新貨架。</div>'
      : stock.map(it => {
          const r = RARITIES[it.rarity] || RARITIES.common;
          const sel = it.id === st.selectedShopGearId ? ' selected' : '';
          const tags = it.affixes.map(a => '<span style="color:' + RPG.data.AFFIXES[a].color + ';">' + RPG.data.AFFIXES[a].tag + '</span>').join(' ');
          return '<div class="inv-item' + sel + '" style="border-color:' + r.color + '88;" onclick="selectShopGear(\'' + it.id + '\')">' +
            '<div><b style="color:' + r.color + ';">' + it.ico + ' ' + it.name + '</b> <span style="font-size:9.5px;color:#94a3b8;">[' + r.name + ' ' + SLOTS[it.slot].name + ']</span>' +
            '<div style="font-size:9.5px;margin-top:2px;">' + (tags || '<span style="color:#64748b;">基礎裝備</span>') + '</div></div>' +
            '<div style="font-size:10.5px;color:#fde047;font-weight:900;white-space:nowrap;">' + it.buyPrice + 'G</div></div>';
        }).join('');

    const selItem = stock.find(it => it.id === st.selectedShopGearId);
    const cmpHtml = selItem ? RPG.ui.buildCompareHtml(player.equipment[selItem.slot], selItem, 'shop') : '';

    $('dialog-actions').innerHTML =
      '<div style="display:flex;gap:8px;">' +
        '<button class="btn-secondary" style="flex:1;" onclick="upgradeGear(\'weapon\',' + wCost + ')">鍛造武器 (+3) <span class="num" style="color:var(--accent);">' + wCost + 'G</span></button>' +
        '<button class="btn-secondary" style="flex:1;" onclick="upgradeGear(\'armor\',' + aCost + ')">鍛造護甲 (+2/+12) <span class="num" style="color:var(--accent);">' + aCost + 'G</span></button>' +
      '</div>' +
      '<div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;color:var(--text-muted);margin-top:4px;">' +
        '<span>鐵匠詞條裝備貨架（點選比對屬性）</span>' +
        '<button class="slot-chip" style="flex:none;padding:0 8px;min-height:28px;" onclick="refreshShopGear()">刷新 (15G)</button>' +
      '</div>' +
      '<div style="display:flex;flex-direction:column;gap:8px;">' + listHtml + '</div>' +
      cmpHtml;
  }

  window.upgradeGear = function (type, cost) {
    const player = RPG.state.player;
    if (player.gold < cost) { RPG.vfx.showToast('金幣不足！', '#fca5a5'); return; }
    player.gold -= cost;
    if (type === 'weapon') { player.weaponLv++; player.baseAtk += 3; }
    else { player.armorLv++; player.baseDef += 2; player.baseMaxHp += 12; }
    RPG.equipment.recalcPlayerStats(player);
    RPG.SoundFX.play('coin');
    RPG.vfx.showToast('⚒️ 裝備強化成功！', '#fde047');
    RPG.ui.updateHUD();
    RPG.save.saveGame();
    renderSmithShopSection();
  };

  window.buyPotion = function (key) {
    const player = RPG.state.player;
    const p = RPG.data.POTIONS[key];
    if (player.gold < p.price) { RPG.vfx.showToast('金幣不足！', '#fca5a5'); return; }
    player.gold -= p.price; player.potions[key] = (player.potions[key] || 0) + 1;
    RPG.SoundFX.play('coin');
    RPG.vfx.showToast('🧪 購買了 ' + p.name, '#6ee7b7');
    RPG.ui.updateHUD();
    RPG.save.saveGame();
    closeAllModals();
  };

  window.openPotionModal = function () {
    const $ = RPG.$;
    const player = RPG.state.player;
    const POTIONS = RPG.data.POTIONS;

    closeAllModals();
    RPG.state.isModalOpen = true;
    RPG.SoundFX.play('ui');
    const list = $('potion-list'); list.innerHTML = '';
    Object.keys(POTIONS).forEach(k => {
      const p = POTIONS[k];
      list.innerHTML += '<div class="a11y-row"><div><b>' + p.ico + ' ' + p.name + '</b> (持有 ' + (player.potions[k] || 0) + ')<div style="font-size:10px;color:#94a3b8;">' + p.desc + '</div></div>' +
        '<div style="display:flex;gap:4px;">' +
        '<button class="slot-chip" onclick="equipPotion(0,\'' + k + '\')">設槽1</button>' +
        '<button class="slot-chip" onclick="equipPotion(1,\'' + k + '\')">設槽2</button></div></div>';
    });
    $('potion-modal').classList.add('open');
  };

  window.equipPotion = function (slot, key) {
    RPG.state.player.equippedPotions[slot] = key;
    RPG.SoundFX.play('ui');
    RPG.ui.updateHUD();
    RPG.save.saveGame();
    closeAllModals();
  };

  let mapInteractBound = false;
  function bindWorldMapInteractions() {
    if (mapInteractBound) return;
    mapInteractBound = true;
    const wc = RPG.dom.worldCanvas;
    if (!wc) return;

    let dragging = false, lastX = 0, lastY = 0, pinchDist = 0;

    // 滑鼠拖曳與滾輪縮放
    wc.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      dragging = true; lastX = e.clientX; lastY = e.clientY;
    });
    window.addEventListener('mousemove', (e) => {
      if (!dragging) return;
      const scale = 0.024 * RPG.state.worldMapZoom;
      RPG.state.worldMapPanX -= (e.clientX - lastX) / scale;
      RPG.state.worldMapPanY -= (e.clientY - lastY) / scale;
      lastX = e.clientX; lastY = e.clientY;
      RPG.render.renderWorldMap();
    });
    window.addEventListener('mouseup', () => { dragging = false; });

    wc.addEventListener('wheel', (e) => {
      e.preventDefault();
      window.zoomWorldMap(e.deltaY < 0 ? 1.18 : 0.85);
    }, { passive: false });

    // 手機單指拖曳 + 雙指捏合縮放
    wc.addEventListener('touchstart', (e) => {
      e.preventDefault();
      if (e.touches.length === 1) {
        dragging = true; pinchDist = 0;
        lastX = e.touches[0].clientX; lastY = e.touches[0].clientY;
      } else if (e.touches.length === 2) {
        dragging = false;
        pinchDist = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
      }
    }, { passive: false });

    wc.addEventListener('touchmove', (e) => {
      e.preventDefault();
      if (e.touches.length === 1 && dragging) {
        const scale = 0.024 * RPG.state.worldMapZoom;
        RPG.state.worldMapPanX -= (e.touches[0].clientX - lastX) / scale;
        RPG.state.worldMapPanY -= (e.touches[0].clientY - lastY) / scale;
        lastX = e.touches[0].clientX; lastY = e.touches[0].clientY;
        RPG.render.renderWorldMap();
      } else if (e.touches.length === 2 && pinchDist > 0) {
        const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
        const factor = d / pinchDist;
        if (Math.abs(factor - 1) > 0.02) {
          RPG.state.worldMapZoom = Math.max(0.45, Math.min(5.5, RPG.state.worldMapZoom * factor));
          pinchDist = d;
          RPG.render.renderWorldMap();
        }
      }
    }, { passive: false });

    wc.addEventListener('touchend', (e) => {
      if (e.touches.length < 2) pinchDist = 0;
      if (e.touches.length === 0) dragging = false;
    });
  }

  window.openWorldMap = function () {
    closeAllModals();
    RPG.state.isModalOpen = true;
    RPG.state.worldMapPanX = 0;
    RPG.state.worldMapPanY = 0;
    RPG.SoundFX.play('ui');
    RPG.$('map-modal').classList.add('open');
    bindWorldMapInteractions();
    renderWaypointBar();
    // 等彈窗顯示取得實際寬高後再精準繪製 1:1 比例地圖
    requestAnimationFrame(() => RPG.render.renderWorldMap());
  };

  window.centerWorldMap = function () {
    RPG.state.worldMapPanX = 0;
    RPG.state.worldMapPanY = 0;
    RPG.SoundFX.play('ui');
    RPG.render.renderWorldMap();
  };

  window.zoomWorldMap = function (f) {
    RPG.state.worldMapZoom = Math.max(0.45, Math.min(5.5, RPG.state.worldMapZoom * f));
    RPG.render.renderWorldMap();
  };

  function renderWaypointBar() {
    const bar = RPG.$('waypoint-bar');
    if (!bar) return;
    RPG.world.getAllSettlements();
    const list = Array.from(RPG.state.discoveredSettlements.values());
    bar.innerHTML = list.map(s =>
      '<button class="slot-chip" style="flex:none;padding:3px 7px;font-size:10px;" onclick="fastTravelTo(\'' + s.key + '\')">🔮 ' + s.name + '</button>'
    ).join('');
  }

  window.fastTravelTo = function (key) {
    const s = RPG.state.discoveredSettlements.get(key);
    if (!s) return;
    const p = RPG.state.player;
    p.x = s.x;
    p.y = s.y + 55;
    p.respawnX = s.x;
    p.respawnY = s.y + 55;
    p.respawnName = s.name;
    RPG.state.camera.x = p.x - RPG.state.viewW / 2;
    RPG.state.camera.y = p.y - RPG.state.viewH / 2;
    RPG.SoundFX.play('heal');
    RPG.vfx.showToast('🔮 已傳送至【' + s.name + '】', '#7dd3fc');
    RPG.ui.updateHUD();
    RPG.save.saveGame();
    closeAllModals();
  };

  RPG.ui.closeAllModals = closeAllModals;
  RPG.ui.renderSkillModal = renderSkillModal;
  RPG.ui.openNpcDialog = openNpcDialog;
  RPG.ui.renderSmithShopSection = renderSmithShopSection;
})(window.RPG = window.RPG || {});
