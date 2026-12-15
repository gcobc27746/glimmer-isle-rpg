(function (RPG) {
  'use strict';

  RPG.ui = RPG.ui || {};

  function closeAllModals() {
    RPG.state.isModalOpen = false;
    RPG.state.selectedGearRef = null;
    RPG.state.pinnedSkillTooltipId = null;
    const tt = RPG.$('skill-tooltip');
    if (tt) { tt.classList.remove('show', 'pinned'); }
    RPG.input.resetControls();
    ['help-modal', 'skill-modal', 'dialog-modal', 'potion-modal', 'map-modal', 'gear-modal', 'gear-detail-modal'].forEach(id => {
      const el = RPG.$(id);
      if (el) el.classList.remove('open');
    });
  }

  // ==================== v1.4.0 Grand Chase 圖示節點式技能樹 ====================
  const TREE_NODE_POS = {
    core:    { x: 24,  y: 146 },
    synCore: { x: 24,  y: 266 },
    synA:    { x: 164, y: 12  },
    passA:   { x: 164, y: 104 },
    passB:   { x: 164, y: 192 },
    synB:    { x: 164, y: 284 },
    ultA:    { x: 422, y: 104 },
    ultB:    { x: 422, y: 192 }
  };

  function positionTooltip(tt, anchorEl) {
    if (!tt || !anchorEl) return;
    const rect = anchorEl.getBoundingClientRect();
    const vw = window.innerWidth, vh = window.innerHeight;
    const tw = Math.min(296, vw * 0.86);
    tt.style.visibility = 'hidden';
    tt.classList.add('show');
    const th = tt.offsetHeight || 180;
    let left = rect.right + 10;
    if (left + tw > vw - 10) left = rect.left - tw - 10;
    if (left < 10) left = Math.max(10, (vw - tw) / 2);
    let top = rect.top - 10;
    if (top + th > vh - 10) top = vh - th - 10;
    if (top < 10) top = 10;
    tt.style.left = Math.round(left) + 'px';
    tt.style.top = Math.round(top) + 'px';
    tt.style.visibility = 'visible';
  }

  function showSkillTooltip(nid, anchorEl, pin) {
    const tt = RPG.$('skill-tooltip');
    if (!tt) return;
    const player = RPG.state.player;
    const info = RPG.skills.getNodeInfo(nid);
    if (!info) return;
    const nd = info.node;
    const lv = player.nodes[nid] || 0;
    const reqChk = RPG.skills.checkNodeReqs(nid, player);
    const downChk = RPG.skills.canDowngradeNode(nid, player);
    const canUp = reqChk.ok && lv < nd.max && player.sp > 0;

    if (pin) RPG.state.pinnedSkillTooltipId = nid;
    tt.classList.toggle('pinned', !!RPG.state.pinnedSkillTooltipId);

    let statusCls = 'avail', statusTxt = '可學習';
    if (lv >= nd.max) { statusCls = 'ok'; statusTxt = '已滿級'; }
    else if (reqChk.isMutexBlocked) { statusCls = 'lock'; statusTxt = '二選一鎖定'; }
    else if (!reqChk.ok) { statusCls = 'lock'; statusTxt = '前置未滿足'; }
    else if (lv > 0) { statusCls = 'ok'; statusTxt = '已學習'; }

    const reqHtml = reqChk.items.length > 0
      ? '<div class="gc-tt-reqs">' + reqChk.items.map(it =>
          '<div class="' + (it.met ? 'gc-req-met' : 'gc-req-miss') + '">' +
          (it.met ? '✓ 已滿足：' : (it.isMutex ? '✗ ' : '✗ 缺少前置：')) + it.label +
          '</div>'
        ).join('') + '</div>'
      : '';

    const kindLabel = nd.isSynergy ? '連攜支線' : (nd.isUlt ? '終極質變（二選一）' : (nd.role === 'core' ? '核心主動技' : '主幹強化'));
    const cdHtml = nd.cd ? '<span class="num">CD ' + nd.cd.toFixed(1) + 's</span>' : '';

    let actionsHtml = '';
    if (RPG.state.pinnedSkillTooltipId === nid) {
      const slotKeys = ['A', 'S', 'D'];
      const equipBtns = (nd.role === 'core' || nd.isUlt) && (player.nodes[RPG.data.SKILL_TREES[info.elemKey].slotKeys[0]] > 0)
        ? [0, 1, 2].map(si => {
            const eq = player.equippedSkills[si] === info.elemKey;
            return '<button class="' + (eq ? 'btn-primary' : 'btn-secondary') + '" onclick="assignSkillToSlot(' + si + ',\'' + info.elemKey + '\')">裝 ' + slotKeys[si] + (eq ? '✓' : '') + '</button>';
          }).join('')
        : '';
      actionsHtml = '<div class="gc-tt-actions">' +
        '<button class="btn-primary" ' + (canUp ? '' : 'disabled') + ' onclick="upgradeNode(\'' + nid + '\')">+ 升級</button>' +
        '<button class="btn-secondary" ' + (downChk.ok ? '' : 'disabled') + ' onclick="downgradeNode(\'' + nid + '\')">- 退點</button>' +
        equipBtns +
      '</div>';
    }

    tt.innerHTML =
      '<div class="gc-tt-head">' +
        '<span class="gc-tt-title">' + nd.name + ' <span class="num" style="color:var(--accent);font-size:11px;">(' + lv + '/' + nd.max + ')</span></span>' +
        '<span class="gc-tt-status ' + statusCls + '">' + statusTxt + '</span>' +
      '</div>' +
      '<div class="gc-tt-body">' +
        '<div class="gc-tt-meta"><span>' + info.elemName + '系・' + kindLabel + '</span>' + cdHtml + '</div>' +
        reqHtml +
        '<div class="gc-tt-desc">' + nd.desc + '</div>' +
        actionsHtml +
        '<div class="gc-tt-hint">' + (RPG.state.pinnedSkillTooltipId ? '點擊浮窗外任意處關閉' : '點擊圖示可固定並操作，或直接點下方 +/-') + '</div>' +
      '</div>';

    positionTooltip(tt, anchorEl);
  }

  window.hideSkillTooltip = function (force) {
    if (!force && RPG.state.pinnedSkillTooltipId) return;
    RPG.state.pinnedSkillTooltipId = null;
    const tt = RPG.$('skill-tooltip');
    if (tt) tt.classList.remove('show', 'pinned');
  };

  window.onSkillNodeHover = function (nid, el) {
    if (RPG.state.pinnedSkillTooltipId) return;
    showSkillTooltip(nid, el, false);
  };

  window.onSkillNodeTap = function (nid, el, evt) {
    if (evt) evt.stopPropagation();
    if (RPG.state.pinnedSkillTooltipId === nid) {
      window.hideSkillTooltip(true);
    } else {
      showSkillTooltip(nid, el, true);
    }
  };

  function renderSkillModal() {
    const $ = RPG.$;
    const st = RPG.state;
    const player = st.player;
    const SKILL_TREES = RPG.data.SKILL_TREES;
    const tab = st.currentSkillTab;
    const tree = SKILL_TREES[tab];

    if ($('sk-lv-badge')) $('sk-lv-badge').textContent = 'Lv.' + player.level;
    if ($('sk-elem-title')) {
      $('sk-elem-title').textContent = tree.name + '系技能樹';
      $('sk-elem-title').style.color = tree.color;
    }
    if ($('sk-elem-sub')) $('sk-elem-sub').textContent = tree.subtitle;
    $('modal-sp').textContent = player.sp;
    if ($('modal-sp-used')) $('modal-sp-used').textContent = RPG.skills.getTotalSpentSp(player);

    // 1. 左側 6 大元素直排頁籤
    const leftTabsEl = $('gc-left-tabs');
    if (leftTabsEl) {
      leftTabsEl.innerHTML = ['flame', 'frost', 'lightning', 'wind', 'poison', 'earth'].map(t => {
        const tr = SKILL_TREES[t];
        const pts = RPG.skills.getTreePoints(t, player);
        return '<button id="tab-' + t + '" class="gc-vtab' + (t === tab ? ' active' : '') + '" style="--tab-col:' + tr.color + ';" onclick="switchSkillTab(\'' + t + '\')">' +
          '<span class="gc-vtab-dot" style="background:' + tr.color + ';"></span>' +
          '<span class="gc-vtab-name">' + tr.name + '</span>' +
          '<span class="gc-vtab-pts' + (pts.spent > 0 ? ' has-pts' : '') + '">' + pts.spent + '/' + pts.max + '</span>' +
        '</button>';
      }).join('');
    }

    // 2. 中央 508x364 精簡圖像連線樹（實線主幹匯集二選一 ＋ 金虛線岔出連攜）
    const ks = tree.slotKeys;
    const coreId = ks[0], synCoreId = ks[1], a2Id = ks[2], synAId = ks[3], b2Id = ks[4], synBId = ks[5], a3Id = ks[6], b3Id = ks[7];
    const coreOn = (player.nodes[coreId] || 0) > 0;
    const a2On = (player.nodes[a2Id] || 0) > 0;
    const b2On = (player.nodes[b2Id] || 0) > 0;
    const a3On = (player.nodes[a3Id] || 0) > 0;
    const b3On = (player.nodes[b3Id] || 0) > 0;
    const anyPassOn = a2On || b2On;

    const cSpineOn = tree.color;
    const cSpineOff = 'rgba(239,233,222,0.16)';
    const cForkOn = '#e0a44b';
    const cForkOff = 'rgba(224,164,75,0.34)';

    const synCoreChk = RPG.skills.checkNodeReqs(synCoreId, player);
    const synAChk = RPG.skills.checkNodeReqs(synAId, player);
    const synBChk = RPG.skills.checkNodeReqs(synBId, player);

    const svgLines =
      '<svg class="gc-conn-svg" viewBox="0 0 508 364">' +
        // 主幹背景淡區
        '<rect x="10" y="96" width="488" height="170" rx="8" fill="' + tree.color + '" opacity="0.05"/>' +
        // 核心 -> 強化A / 強化B
        '<path d="M76 172 H120 V130 H164" fill="none" stroke="' + (coreOn ? cSpineOn : cSpineOff) + '" stroke-width="2.5"/>' +
        '<path d="M76 172 H120 V218 H164" fill="none" stroke="' + (coreOn ? cSpineOn : cSpineOff) + '" stroke-width="2.5"/>' +
        // 強化A & 強化B 雙線匯集至中央「二選一」菱形 (318, 174)
        '<path d="M216 130 H272 V174 H292" fill="none" stroke="' + (a2On ? cSpineOn : cSpineOff) + '" stroke-width="2.5"/>' +
        '<path d="M216 218 H272 V174 H292" fill="none" stroke="' + (b2On ? cSpineOn : cSpineOff) + '" stroke-width="2.5"/>' +
        // 二選一菱形 -> 終極A / 終極B（選定一邊後另一邊改虛線變暗）
        '<path d="M344 174 H384 V130 H422" fill="none" stroke="' + (b3On ? cSpineOff : (a3On ? '#fde047' : (anyPassOn ? cSpineOn : cSpineOff))) + '" stroke-width="' + (a3On ? '3' : '2.2') + '"' + (b3On ? ' stroke-dasharray="4 4"' : '') + '/>' +
        '<path d="M344 174 H384 V218 H422" fill="none" stroke="' + (a3On ? cSpineOff : (b3On ? '#fde047' : (anyPassOn ? cSpineOn : cSpineOff))) + '" stroke-width="' + (b3On ? '3' : '2.2') + '"' + (a3On ? ' stroke-dasharray="4 4"' : '') + '/>' +
        // 中央二選一菱形
        '<polygon points="318,154 346,174 318,194 290,174" fill="#1b1916" stroke="' + (anyPassOn ? '#e0a44b' : '#52525b') + '" stroke-width="1.8"/>' +
        '<text x="318" y="178" text-anchor="middle" style="font:700 9.5px Noto Sans TC,sans-serif;fill:' + (anyPassOn ? '#fde047' : '#827b70') + ';">二選一</text>' +
        // 3 條金虛線連攜支線（從核心下岔、強化A上岔、強化B下岔）
        '<line x1="50" y1="216" x2="50" y2="266" stroke="' + (synCoreChk.ok ? cForkOn : cForkOff) + '" stroke-width="2" stroke-dasharray="4 3"/>' +
        '<line x1="190" y1="104" x2="190" y2="82" stroke="' + (synAChk.ok ? cForkOn : cForkOff) + '" stroke-width="2" stroke-dasharray="4 3"/>' +
        '<line x1="190" y1="262" x2="190" y2="284" stroke="' + (synBChk.ok ? cForkOn : cForkOff) + '" stroke-width="2" stroke-dasharray="4 3"/>' +
      '</svg>';

    const nodesHtml = ks.map(nid => {
      const nd = tree.nodes[nid];
      const pos = TREE_NODE_POS[nd.role];
      const lv = player.nodes[nid] || 0;
      const reqChk = RPG.skills.checkNodeReqs(nid, player);
      const downChk = RPG.skills.canDowngradeNode(nid, player);
      const disabled = (!reqChk.ok && lv === 0) || reqChk.isMutexBlocked;
      const canPlus = reqChk.ok && lv < nd.max && player.sp > 0;
      const borderCol = nd.isSynergy ? '#e0a44b' : (nd.isUlt ? '#fde047' : tree.color);
      const bgCol = nd.isSynergy ? '#241c11' : tree.bg;
      const lvText = nd.max > 1 ? (lv + '/' + nd.max) : (lv > 0 ? 'Lv1' : '0/1');

      return '<div id="gc-node-' + nid + '" class="gc-node' + (disabled ? ' disabled' : '') + (lv > 0 ? ' invested' : '') + '" style="left:' + pos.x + 'px;top:' + pos.y + 'px;--node-bg:' + bgCol + ';--node-border:' + borderCol + ';">' +
        '<div class="gc-node-tile" onmouseenter="onSkillNodeHover(\'' + nid + '\',this)" onmouseleave="hideSkillTooltip(false)" onclick="onSkillNodeTap(\'' + nid + '\',this,event)">' +
          RPG.skills.getNodePictorialSvg(nid) +
          (nd.isSynergy ? '<span class="gc-syn-tag">連攜</span>' : '') +
          '<span class="gc-lv-badge">' + lvText + '</span>' +
        '</div>' +
        '<div class="gc-pm-row">' +
          '<button class="gc-pm-btn plus" ' + (canPlus ? '' : 'disabled') + ' onclick="event.stopPropagation();upgradeNode(\'' + nid + '\')" title="投入 1 點 SP">+</button>' +
          '<button class="gc-pm-btn" ' + (downChk.ok ? '' : 'disabled') + ' onclick="event.stopPropagation();downgradeNode(\'' + nid + '\')" title="退回 1 點 SP">-</button>' +
        '</div>' +
      '</div>';
    }).join('');

    $('skill-tree-content').innerHTML = '<div class="gc-canvas-inner">' + svgLines + nodesHtml + '</div>';

    // 3. 右側直排 A / S / D 技能配置欄
    const slotKeyLabels = ['A', 'S', 'D'];
    $('skill-slot-bar').innerHTML = player.equippedSkills.map((sk, i) => {
      const m = sk ? RPG.skills.getSkillMeta(sk) : null;
      const col = m ? m.color : 'rgba(239,233,222,0.16)';
      const pic = sk ? RPG.skills.getActiveSkillPictorialSvg(sk, player) : '<span style="color:var(--text-muted);font-size:18px;">＋</span>';
      return '<button class="gc-slot-item" style="--slot-col:' + col + ';" onclick="cycleSkillSlot(' + i + ')" title="點選切換 ' + slotKeyLabels[i] + ' 槽技能">' +
        '<div class="gc-slot-box"><span class="gc-slot-key">' + slotKeyLabels[i] + '</span>' + pic + '</div>' +
        '<span class="gc-slot-name">' + (m ? m.name : '空槽') + '</span>' +
      '</button>';
    }).join('');

    // 若手機版固定著某個 Tooltip，同步刷新它的數字與按鈕狀態
    if (st.pinnedSkillTooltipId) {
      const anchor = $('gc-node-' + st.pinnedSkillTooltipId);
      if (anchor) showSkillTooltip(st.pinnedSkillTooltipId, anchor.querySelector('.gc-node-tile'), true);
      else window.hideSkillTooltip(true);
    }
  }

  function openNpcDialog(npc) {
    const $ = RPG.$;
    const player = RPG.state.player;
    const POTIONS = RPG.data.POTIONS;

    closeAllModals();
    RPG.state.isModalOpen = true;
    RPG.SoundFX.play('ui');
    const npcKey = RPG.sprites ? RPG.sprites.getNpcKey(npc) : '';
    const npcAv = npcKey ? '<span class="hud-mini-avatar" style="background-image:url(\'' + RPG.sprites.getAvatarUrl(npcKey) + '\');"></span>' : '';
    $('dialog-title').innerHTML = npcAv + '<span>' + npc.name + '</span>';
    const body = $('dialog-body'), acts = $('dialog-actions');
    acts.innerHTML = '';
    if (npc.role === 'elder') {
      const chapter = RPG.story.chapters[RPG.story.chapter(player)];
      body.textContent = '【' + chapter.title + '】' + chapter.hint + ' 遇上成群的敵人，記得先找帶金色光環的隊長。';
      acts.innerHTML = '<button class="btn-secondary" onclick="openWorldMap()">查看路線</button><button class="btn-primary" onclick="closeAllModals()">明白，出發</button>';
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

  // ==================== 可隱藏開發者測試點數區 ====================
  const DEV_HIDDEN_KEY = 'glimmer_dev_panel_hidden';
  let helpTapCount = 0;
  let helpTapResetTimer = null;

  function syncDevPanelVisibility() {
    const el = RPG.$('dev-test-panel');
    if (!el) return;
    const isHidden = localStorage.getItem(DEV_HIDDEN_KEY) === '1';
    el.classList.toggle('hidden', isHidden);
  }

  window.hideDevPanel = function () {
    localStorage.setItem(DEV_HIDDEN_KEY, '1');
    syncDevPanelVisibility();
    RPG.SoundFX.play('ui');
    RPG.vfx.showToast('已隱藏測試點數區（連點指南標題 5 次可再次顯示）', '#e0a44b');
  };

  window.onHelpTitleTap = function () {
    helpTapCount++;
    if (helpTapResetTimer) clearTimeout(helpTapResetTimer);
    helpTapResetTimer = setTimeout(() => { helpTapCount = 0; }, 2200);
    if (helpTapCount >= 5) {
      helpTapCount = 0;
      const wasHidden = localStorage.getItem(DEV_HIDDEN_KEY) === '1';
      localStorage.setItem(DEV_HIDDEN_KEY, wasHidden ? '0' : '1');
      syncDevPanelVisibility();
      RPG.SoundFX.play('levelup');
      RPG.vfx.showToast(wasHidden ? '已重新開啟測試點數工具' : '已隱藏測試點數工具', '#fde047');
    }
  };

  window.devGrantSp = function (amount) {
    RPG.state.player.sp += amount;
    RPG.SoundFX.play('coin');
    RPG.vfx.showToast('測試獲得 +' + amount + ' SP（目前 ' + RPG.state.player.sp + ' SP）', '#fde047');
    RPG.ui.updateHUD();
    RPG.save.saveGame();
  };

  window.devGrantGold = function (amount) {
    RPG.state.player.gold += amount;
    RPG.SoundFX.play('coin');
    RPG.vfx.showToast('測試獲得 +' + amount + ' 金幣', '#fde047');
    RPG.ui.updateHUD();
    RPG.save.saveGame();
  };

  window.devLevelUp = function (levels) {
    const p = RPG.state.player;
    for (let i = 0; i < levels; i++) {
      if (p.level >= 100) break;
      p.level++;
      p.sp += 1;
      p.baseMaxHp += 18;
      p.baseAtk += 4;
      p.baseDef += 1;
      p.maxExp = Math.round(55 + Math.pow(p.level, 2.05) * 14);
    }
    RPG.equipment.recalcPlayerStats(p);
    p.hp = p.maxHp;
    RPG.SoundFX.play('levelup');
    RPG.vfx.showToast('測試升級至 Lv.' + p.level + '（+' + levels + ' SP）', '#4cc38a');
    RPG.ui.updateHUD();
    RPG.save.saveGame();
  };

  window.devUnlockAllSkills = function () {
    const p = RPG.state.player;
    const before = RPG.story.chapter(p);
    Object.keys(RPG.data.SKILL_TREES).forEach(ek => {
      const tr = RPG.data.SKILL_TREES[ek];
      Object.keys(tr.nodes).forEach(nid => {
        const nd = tr.nodes[nid];
        // 終極二選一預設解鎖 A 分支，留 B 互斥示範（玩家可自由退點改選 B）
        if (nd.role === 'ultB') { p.nodes[nid] = 0; return; }
        p.nodes[nid] = nd.max;
      });
    });
    if (!p.equippedSkills[1]) p.equippedSkills[1] = 'flame';
    if (!p.equippedSkills[2]) p.equippedSkills[2] = 'poison';
    RPG.story.recordProgress(p, before);
    RPG.SoundFX.play('levelup');
    RPG.vfx.showToast('已一鍵解鎖全部 6 元素核心、強化與 18 項連攜！', '#4cc38a');
    RPG.ui.updateHUD();
    RPG.save.saveGame();
  };

  window.openHelpModal = function () {
    closeAllModals();
    RPG.state.isModalOpen = true;
    RPG.SoundFX.play('ui');
    RPG.$('opt-shake').checked = !!RPG.state.a11y.screenShake;
    RPG.$('opt-reduced').checked = !!RPG.state.a11y.reducedMotion;
    syncDevPanelVisibility();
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
    window.hideSkillTooltip(true);
    RPG.SoundFX.play('ui');
    renderSkillModal();
  };

  window.upgradeNode = function (nid) {
    const st = RPG.state;
    const player = st.player;
    const info = RPG.skills.getNodeInfo(nid);
    if (!info) return;
    const nd = info.node;
    const cur = player.nodes[nid] || 0;
    if (cur >= nd.max) return;
    const reqChk = RPG.skills.checkNodeReqs(nid, player);
    if (!reqChk.ok) {
      const miss = reqChk.items.find(it => !it.met);
      RPG.vfx.showToast(miss ? ('尚未滿足：' + miss.label) : '請先點亮前置技能', '#fca5a5');
      return;
    }
    if (player.sp <= 0) {
      RPG.vfx.showToast('剩餘 SP 不足', '#fca5a5');
      return;
    }
    const before = RPG.story.chapter(player);
    player.sp--;
    player.nodes[nid] = cur + 1;
    RPG.story.recordProgress(player, before);
    if (nd.role === 'core' && !player.equippedSkills.includes(info.elemKey)) {
      const emptyIdx = player.equippedSkills.indexOf(null);
      if (emptyIdx !== -1) player.equippedSkills[emptyIdx] = info.elemKey;
    }
    RPG.SoundFX.play('levelup');
    renderSkillModal();
    RPG.ui.updateHUD();
    RPG.save.saveGame();
  };

  window.downgradeNode = function (nid) {
    const player = RPG.state.player;
    const info = RPG.skills.getNodeInfo(nid);
    if (!info) return;
    const chk = RPG.skills.canDowngradeNode(nid, player);
    if (!chk.ok) {
      RPG.vfx.showToast('無法退點：' + chk.reason, '#fca5a5');
      return;
    }
    player.nodes[nid] = Math.max(0, (player.nodes[nid] || 0) - 1);
    player.sp++;
    // 若把核心技退回 0 級，自動從 A/S/D 槽位卸除該技能
    if (info.node.role === 'core' && player.nodes[nid] === 0) {
      for (let i = 0; i < 3; i++) {
        if (player.equippedSkills[i] === info.elemKey) player.equippedSkills[i] = null;
      }
    }
    RPG.SoundFX.play('ui');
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

  function showMapRegion(x, y) {
    const rg = RPG.story.travelRegion(x, y);
    const readout = RPG.$('map-readout');
    if (rg.id === 'ocean') {
      readout.textContent = '無盡海域 · 由跨海橋前往外島';
      return;
    }
    const locked = RPG.story.lockAt(x, y);
    const block = RPG.terrain.obstacleAt(x, y);
    const surface = RPG.terrain.getSurface(x, y);
    let status = '✓ 可通行';
    if (locked) status = '🔒 ' + RPG.story.requirement(rg);
    else if (block) {
      const feature = RPG.terrain.walls[block.style] || RPG.terrain.surfaces[block.style];
      status = feature ? feature.name + ' · 請繞行' : '水域 · 請找橋梁';
    } else if (surface.name) {
      const delta = Math.round((surface.speed - 1) * 100);
      status = surface.name + ' · 移速 ' + (delta > 0 ? '+' : '') + delta + '%';
    }
    readout.textContent = rg.name + ' Lv.' + rg.minLv + '–' + rg.maxLv +
      '　' + status;
  }

  function renderMapQuest() {
    const st = RPG.state, p = st.player;
    st.mapSelection = null;
    const progress = RPG.story.chapter();
    const ch = RPG.story.chapters[progress];
    const target = RPG.bosses.getNearestUndefeatedBoss(p);
    const goal = ch.goal || (target ? '尋找' + target.def.name : '已討伐全部首領');
    RPG.$('map-goal').textContent = ch.title + ' · ' + goal;
    RPG.$('map-guide').textContent = !target && progress > 1 ? '十二位首領皆已討伐。所有區域都可自由探索。' : ch.hint;
    const focus = RPG.$('map-focus');
    focus.hidden = !target && progress > 1;
    focus.textContent = progress === 1 ? '技能樹' : target ? '定位首領' : '定位敵人';
    focus.onclick = () => {
      if (progress === 1) { window.openSkillModal(); return; }
      const dest = target ? target.def : RPG.world.getActiveChunks(2)
        .flatMap(c => c.enemies).filter(e => e.alive && !e.isDummy)
        .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
      if (!dest) return;
      st.worldMapPanX = dest.x - p.x;
      st.worldMapPanY = dest.y - p.y;
      st.mapSelection = { x: dest.x, y: dest.y, boss: !!target };
      st.worldMapZoom = Math.max(st.worldMapZoom, target ? 2.4 : 4.2);
      showMapRegion(dest.x, dest.y);
      RPG.render.renderWorldMap();
    };
    showMapRegion(p.x, p.y);
  }

  let mapInteractBound = false;
  function bindWorldMapInteractions() {
    if (mapInteractBound) return;
    mapInteractBound = true;
    const wc = RPG.dom.worldCanvas;
    if (!wc) return;

    let dragging = false, lastX = 0, lastY = 0, pinchDist = 0;
    let tap = null;
    wc.addEventListener('pointerdown', e => {
      tap = e.isPrimary ? { x: e.clientX, y: e.clientY } : null;
    });
    wc.addEventListener('pointerup', e => {
      if (!tap || Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 6) return;
      const rect = wc.getBoundingClientRect(), st = RPG.state;
      const scale = 0.024 * st.worldMapZoom;
      const x = st.player.x + st.worldMapPanX + (e.clientX - rect.left - rect.width / 2) / scale;
      const y = st.player.y + st.worldMapPanY + (e.clientY - rect.top - rect.height / 2) / scale;
      st.mapSelection = { x, y };
      showMapRegion(x, y);
      RPG.render.renderWorldMap();
      tap = null;
    });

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
    // 預設以 1.35x 開啟，讓玩家周遭地貌、橋樑、聚落與鄰近首領清晰展開而不擁擠
    if (!RPG.state.worldMapZoom || RPG.state.worldMapZoom < 1.0) {
      RPG.state.worldMapZoom = 1.35;
    }
    RPG.SoundFX.play('ui');
    RPG.$('map-modal').classList.add('open');
    bindWorldMapInteractions();
    renderMapQuest();
    renderWaypointBar();
    // 預載 12 位區域 Boss 頭像，任一載入完成時若全圖仍開啟即即時補繪
    if (RPG.sprites && RPG.data && RPG.data.BOSS_DEFINITIONS) {
      RPG.data.BOSS_DEFINITIONS.forEach(b => {
        const ent = RPG.sprites.getEntry(b.id);
        if (ent && !ent.loaded && !ent._mapHooked && ent.img) {
          ent._mapHooked = true;
          const prevOnload = ent.img.onload;
          ent.img.onload = function () {
            if (prevOnload) prevOnload.apply(this, arguments);
            const m = RPG.$('map-modal');
            if (m && m.classList.contains('open')) RPG.render.renderWorldMap();
          };
        }
      });
    }
    // 等彈窗顯示取得實際寬高後再精準繪製 1:1 比例地圖
    requestAnimationFrame(() => RPG.render.renderWorldMap());
  };

  window.centerWorldMap = function () {
    RPG.state.mapSelection = null;
    RPG.state.worldMapPanX = 0;
    RPG.state.worldMapPanY = 0;
    showMapRegion(RPG.state.player.x, RPG.state.player.y);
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
    bar.innerHTML = list.map(s => {
      const lock = RPG.story.lockAt(s.x, s.y);
      const attrs = lock ? 'disabled title="' + RPG.story.requirement(lock) + '"' : 'onclick="fastTravelTo(\'' + s.key + '\')"';
      return '<button class="slot-chip" ' + attrs + '>' + (lock ? '🔒 ' : '🔮 ') + s.name + '</button>';
    }).join('');
  }

  window.fastTravelTo = function (key) {
    const s = RPG.state.discoveredSettlements.get(key);
    if (!s) return;
    const p = RPG.state.player;
    const arrivalY = s.y + RPG.config.CAMP_SPAWN_Y;
    const lock = RPG.story.lockAt(s.x, arrivalY);
    if (lock || RPG.world.isBlocked(s.x, arrivalY, p.r)) {
      RPG.vfx.showToast(lock ? '🔒 ' + RPG.story.requirement(lock) : '傳送點有障礙物，稍後再試', '#fde68a');
      return;
    }
    p.dodgeTimer = 0;
    p.x = s.x;
    p.y = arrivalY;
    p.respawnX = s.x;
    p.respawnY = arrivalY;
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
