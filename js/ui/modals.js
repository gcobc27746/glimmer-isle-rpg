(function (RPG) {
  'use strict';

  RPG.ui = RPG.ui || {};

  function closeAllModals() {
    RPG.state.isModalOpen = false;
    RPG.InputBuffer.clear();
    ['help-modal', 'skill-modal', 'dialog-modal', 'potion-modal', 'map-modal'].forEach(id => RPG.$(id).classList.remove('open'));
  }

  function renderSkillModal() {
    const $ = RPG.$;
    const st = RPG.state;
    const player = st.player;
    const SKILL_TREES = RPG.data.SKILL_TREES;

    $('modal-sp').textContent = player.sp;
    ['flame', 'frost', 'lightning'].forEach(t => $('tab-' + t).classList.toggle('active', t === st.currentSkillTab));
    const tree = SKILL_TREES[st.currentSkillTab];
    const keys = Object.keys(tree.nodes);
    const t1 = keys[0], t2a = keys[1], t2b = keys[2], t3a = keys[3], t3b = keys[4];
    const mkCard = (id) => {
      const nd = tree.nodes[id], lv = player.nodes[id] || 0;
      const locked = (nd.req && !(player.nodes[nd.req] > 0)) || (nd.mutex && player.nodes[nd.mutex] > 0);
      const cls = lv >= nd.max ? 'maxed' : (lv > 0 ? 'unlocked' : (locked ? 'locked' : ''));
      return '<div class="node-card ' + cls + '" onclick="upgradeNode(\'' + id + '\')">' +
        '<div style="font-weight:800;color:#fff;">' + nd.name + ' (' + lv + '/' + nd.max + ')</div>' +
        '<div style="font-size:10px;color:#cbd5e1;margin-top:2px;">' + nd.desc + '</div></div>';
    };
    $('skill-tree-content').innerHTML =
      '<svg class="tree-svg" viewBox="0 0 300 180" preserveAspectRatio="none">' +
      '<line x1="150" y1="30" x2="75" y2="85" stroke="rgba(125,211,252,0.45)" stroke-width="2"/>' +
      '<line x1="150" y1="30" x2="225" y2="85" stroke="rgba(125,211,252,0.45)" stroke-width="2"/>' +
      '<line x1="75" y1="95" x2="75" y2="150" stroke="rgba(251,191,36,0.5)" stroke-width="2"/>' +
      '<line x1="225" y1="95" x2="225" y2="150" stroke="rgba(251,191,36,0.5)" stroke-width="2"/>' +
      '</svg><div class="tree-grid">' +
      '<div class="tree-tier" style="justify-content:center;">' + mkCard(t1) + '</div>' +
      '<div class="tree-tier">' + mkCard(t2a) + mkCard(t2b) + '</div>' +
      '<div class="tree-tier">' + mkCard(t3a) + mkCard(t3b) + '</div></div>';

    $('skill-slot-bar').innerHTML = player.equippedSkills.map((sk, i) => {
      const m = sk ? RPG.skills.getSkillMeta(sk) : null;
      return '<button class="slot-chip" onclick="cycleSkillSlot(' + i + ')">槽' + (i + 1) + '：' + (m ? m.ico + m.name : '空(點選)') + '</button>';
    }).join('');
  }

  function openNpcDialog(npc) {
    const $ = RPG.$;
    const player = RPG.state.player;
    const POTIONS = RPG.data.POTIONS;

    closeAllModals();
    RPG.state.isModalOpen = true;
    RPG.SoundFX.play('ui');
    $('dialog-title').textContent = npc.emoji + ' ' + npc.name;
    const body = $('dialog-body'), acts = $('dialog-actions');
    acts.innerHTML = '';
    if (npc.role === 'elder') {
      body.textContent = '野外敵人已組成五職能戰術小隊！優先擊破金色光環的「增益隊長」，並利用普攻第3段重擊與技能削空「重甲坦克/精英」的架勢條創造 1.8 秒破防易傷！';
      acts.innerHTML = '<button class="btn-primary" onclick="closeAllModals()">明白，出發！</button>';
    } else if (npc.role === 'smith') {
      const wCost = 35 * player.weaponLv, aCost = 30 * player.armorLv;
      body.textContent = '目前武器 Lv.' + player.weaponLv + '（ATK ' + player.atk + '），護甲 Lv.' + player.armorLv + '（DEF ' + player.def + '）。';
      acts.innerHTML =
        '<button class="btn-primary" onclick="upgradeGear(\'weapon\',' + wCost + ')">⚔️ 強化武器 (+6 ATK) - ' + wCost + 'G</button>' +
        '<button class="btn-primary" onclick="upgradeGear(\'armor\',' + aCost + ')">🛡️ 強化護甲 (+2 DEF / +15 HP) - ' + aCost + 'G</button>';
    } else {
      body.textContent = '歡迎光臨藥水鋪！目前金幣：' + player.gold + 'G。';
      Object.keys(POTIONS).forEach(k => {
        const p = POTIONS[k];
        acts.innerHTML += '<button class="btn-primary" style="background:rgba(30,41,59,0.9);border:1px solid rgba(255,255,255,0.18);" onclick="buyPotion(\'' + k + '\')">' + p.ico + ' 購買 ' + p.name + ' (' + p.price + 'G)｜持有 ' + (player.potions[k] || 0) + '</button>';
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
    RPG.$('mute-btn').textContent = RPG.SoundFX.muted ? '🔇' : '🔊';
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

  window.cycleSkillSlot = function (slotIdx) {
    const player = RPG.state.player;
    const unlocked = ['whirlwind'];
    if (player.nodes.f_core > 0) unlocked.push('flame');
    if (player.nodes.i_core > 0) unlocked.push('frost');
    if (player.nodes.l_core > 0) unlocked.push('lightning');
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

  window.upgradeGear = function (type, cost) {
    const player = RPG.state.player;
    if (player.gold < cost) { RPG.vfx.showToast('金幣不足！', '#fca5a5'); return; }
    player.gold -= cost;
    if (type === 'weapon') { player.weaponLv++; player.atk += 6; }
    else { player.armorLv++; player.def += 2; player.maxHp += 15; player.hp += 15; }
    RPG.SoundFX.play('coin');
    RPG.vfx.showToast('⚒️ 裝備強化成功！', '#fde047');
    RPG.ui.updateHUD();
    RPG.save.saveGame();
    closeAllModals();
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

  window.openWorldMap = function () {
    closeAllModals();
    RPG.state.isModalOpen = true;
    RPG.SoundFX.play('ui');
    RPG.$('map-modal').classList.add('open');
    RPG.render.renderWorldMap();
  };

  window.zoomWorldMap = function (f) {
    RPG.state.worldMapZoom = Math.max(0.4, Math.min(3.0, RPG.state.worldMapZoom * f));
    RPG.render.renderWorldMap();
  };

  RPG.ui.closeAllModals = closeAllModals;
  RPG.ui.renderSkillModal = renderSkillModal;
  RPG.ui.openNpcDialog = openNpcDialog;
})(window.RPG = window.RPG || {});
