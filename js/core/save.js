(function (RPG) {
  'use strict';

  function saveGame() {
    const st = RPG.state;
    const p = st.player;
    try {
      localStorage.setItem(RPG.config.SAVE_KEY, JSON.stringify({
        seed: st.worldSeed,
        a11y: st.a11y,
        explored: Array.from(st.exploredChunks),
        discoveredSettlements: Array.from(st.discoveredSettlements.keys()),
        player: {
          x: p.x, y: p.y, respawnX: p.respawnX, respawnY: p.respawnY, respawnName: p.respawnName,
          level: p.level, exp: p.exp, maxExp: p.maxExp, hp: p.hp, maxHp: p.maxHp,
          atk: p.atk, def: p.def, gold: p.gold, sp: p.sp,
          baseMaxHp: p.baseMaxHp, baseAtk: p.baseAtk, baseDef: p.baseDef, baseCrit: p.baseCrit, baseSpeed: p.baseSpeed,
          weaponLv: p.weaponLv, armorLv: p.armorLv,
          equipment: p.equipment, inventory: p.inventory,
          defeatedBosses: p.defeatedBosses || [],
          initiated: !!p.initiated,
          totalKills: p.totalKills || 0,
          openedChests: p.openedChests, nodes: p.nodes,
          equippedSkills: p.equippedSkills, potions: p.potions, equippedPotions: p.equippedPotions
        }
      }));
    } catch (e) {}
  }

  function loadGame() {
    const st = RPG.state;
    try {
      const raw = localStorage.getItem(RPG.config.SAVE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (data.seed) st.worldSeed = data.seed;
      if (data.a11y) st.a11y = Object.assign({}, st.a11y, data.a11y);
      if (Array.isArray(data.explored)) data.explored.forEach(k => st.exploredChunks.add(k));
      if (Array.isArray(data.discoveredSettlements) && RPG.worldData && RPG.worldData.SETTLEMENTS) {
        data.discoveredSettlements.forEach(k => {
          const found = RPG.worldData.SETTLEMENTS.find(s => s.key === k);
          if (found) st.discoveredSettlements.set(k, found);
        });
      }
      if (data.player) {
        const dp = data.player;
        const defaultNodes = RPG.createDefaultPlayer().nodes;
        const defaultCds = RPG.createDefaultPlayer().cds;
        Object.assign(st.player, dp);
        st.player.nodes = Object.assign(defaultNodes, dp.nodes || {});
        st.player.cds = Object.assign(defaultCds, st.player.cds || {});
        // 向下相容舊存檔：若缺少基礎屬性或裝備欄欄位則自動遷移
        if (typeof dp.baseMaxHp !== 'number') st.player.baseMaxHp = dp.maxHp || 100;
        if (typeof dp.baseAtk !== 'number') st.player.baseAtk = dp.atk || 18;
        if (typeof dp.baseDef !== 'number') st.player.baseDef = dp.def || 2;
        if (typeof dp.baseCrit !== 'number') st.player.baseCrit = dp.critChance || 0.18;
        if (typeof dp.baseSpeed !== 'number') st.player.baseSpeed = dp.speed || 230;
        if (!dp.equipment || typeof dp.equipment !== 'object') {
          st.player.equipment = { weapon: null, armor: null, accessory: null };
        } else {
          st.player.equipment = {
            weapon: dp.equipment.weapon || null,
            armor: dp.equipment.armor || null,
            accessory: dp.equipment.accessory || null
          };
        }
        if (!Array.isArray(dp.inventory)) st.player.inventory = [];
        const cleared = new Set(Array.isArray(dp.defeatedBosses) ? dp.defeatedBosses : []);
        st.player.defeatedBosses = RPG.data.BOSS_DEFINITIONS.filter(b => cleared.has(b.id)).map(b => b.id);
        if (typeof dp.totalKills !== 'number') st.player.totalKills = 0;
        if (RPG.equipment) RPG.equipment.recalcPlayerStats(st.player);
        RPG.story.recordProgress(st.player);
        RPG.world.restorePosition();
      }
    } catch (e) {}
  }

  function resetSaveConfirm() {
    try { localStorage.removeItem(RPG.config.SAVE_KEY); } catch (e) {}
    location.reload();
  }

  function exportSaveString() {
    saveGame();
    const raw = localStorage.getItem(RPG.config.SAVE_KEY) || '';
    const area = RPG.$('save-io-area');
    area.value = raw;
    area.select();
    try { document.execCommand('copy'); } catch (e) {}
    RPG.vfx.showToast('📤 已匯出存檔字串（並嘗試複製到剪貼簿）', '#7dd3fc');
  }

  function importSaveString() {
    try {
      const raw = RPG.$('save-io-area').value.trim();
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.player) throw new Error('格式無效');
      localStorage.setItem(RPG.config.SAVE_KEY, raw);
      location.reload();
    } catch (e) {
      RPG.vfx.showToast('❌ 存檔字串格式錯誤，無法匯入', '#fca5a5');
    }
  }

  RPG.save = {
    saveGame,
    loadGame,
    resetSaveConfirm,
    exportSaveString,
    importSaveString
  };

  window.resetSaveConfirm = resetSaveConfirm;
  window.exportSaveString = exportSaveString;
  window.importSaveString = importSaveString;
})(window.RPG = window.RPG || {});
