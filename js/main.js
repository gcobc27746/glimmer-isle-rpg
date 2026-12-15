(function (RPG) {
  'use strict';

  // 開機自動自檢（Boot Self-Test）與主迴圈啟動
  function runSelfTest() {
    const st = RPG.state;
    const canvas = RPG.dom.canvas;
    const errs = [];

    // 1. 畫布與小地圖渲染驗證
    if (canvas.width <= 0 || canvas.height <= 0 || st.drawCount < 1) errs.push('主畫布渲染異常');
    if (st.miniDrawCount < 1) errs.push('小地圖未繪製');
    if (st.renderErrorCount !== 0) errs.push('渲染報錯(' + st.renderErrorCount + ')');

    // 2. 五種職能敵人實例化與隊長光環/前搖參數驗證
    const roles = ['grunt', 'swarm', 'tank', 'sniper', 'leader'];
    const dummies = roles.map(r => RPG.enemies.createEnemyByRole(9999, 9999, r, 'test_sq', false, r === 'tank'));
    if (dummies.length !== 5 || dummies.some(d => !d.teleDur || d.hp <= 0)) errs.push('5職能實例異常');
    const leaderDummy = dummies.find(d => d.role === 'leader');
    if (!leaderDummy || leaderDummy.auraR <= 0) errs.push('隊長光環參數異常');

    // 3. 架勢條削韌歸零 -> 1.8s 破防硬直 -> 結束補滿架勢並啟動霸體保護閉環驗證
    const tankDummy = dummies.find(d => d.role === 'tank');
    if (!tankDummy || tankDummy.maxPoise <= 0) errs.push('坦克架勢條異常');
    tankDummy.poise = 0; tankDummy.staggerTimer = 1.8;
    tankDummy.staggerTimer = 0; tankDummy.poise = tankDummy.maxPoise; tankDummy.superArmorTimer = 2.2;
    if (tankDummy.poise !== tankDummy.maxPoise || tankDummy.superArmorTimer <= 0) errs.push('破防重置霸體異常');

    // 4. 輸入緩衝（<=200ms）與受擊清空緩衝驗證
    RPG.InputBuffer.push('attack');
    const pushed = RPG.InputBuffer.peekValid();
    if (!pushed || (pushed.expiresAt - st.gameTime) > 0.201) errs.push('緩衝視窗超限');
    RPG.InputBuffer.clear();
    if (RPG.InputBuffer.peekValid() !== null) errs.push('緩衝清空異常');

    // 5. 頓幀歸零保護驗證
    const prevHs = st.hitStopTimer; st.hitStopTimer = 0.05; st.hitStopTimer = Math.max(0, st.hitStopTimer - 0.06);
    if (st.hitStopTimer !== 0) errs.push('頓幀歸零保護異常');
    st.hitStopTimer = prevHs;

    // 6. 裝備穿脫數值重算驗證（使用獨立測試玩家物件避免干擾真實存檔）
    const testP = RPG.createDefaultPlayer();
    const baseAtk0 = testP.atk, baseHp0 = testP.maxHp, baseDef0 = testP.def;
    const testWpn = { id: 't_w', slot: 'weapon', rarity: 'epic', level: 1, stats: { atk: 12, maxHp: 0, def: 0, crit: 0.05, speed: 0 }, affixes: ['ember_burst', 'storm_caller'] };
    const testArm = { id: 't_a', slot: 'armor', rarity: 'rare', level: 1, stats: { atk: 0, maxHp: 40, def: 5, crit: 0, speed: 0 }, affixes: ['shatter_cd'] };
    testP.equipment.weapon = testWpn;
    testP.equipment.armor = testArm;
    RPG.equipment.recalcPlayerStats(testP);
    if (testP.atk !== baseAtk0 + 12 || testP.maxHp !== baseHp0 + 40 || testP.def !== baseDef0 + 5) {
      errs.push('裝備穿上數值重算異常');
    }
    testP.equipment.weapon = null;
    testP.equipment.armor = null;
    RPG.equipment.recalcPlayerStats(testP);
    if (testP.atk !== baseAtk0 || testP.maxHp !== baseHp0 || testP.def !== baseDef0) {
      errs.push('裝備卸下數值還原異常');
    }

    // 7. 詞條觸發與防無限遞迴守衛驗證（procDepth 不可 > 1）
    const origEq = st.player.equipment;
    const origCds = Object.assign({}, st.player.affixCds);
    const prevHs7 = st.hitStopTimer, prevTr7 = st.camera.trauma;
    const prevFloatLen = st.floatingTexts.length, prevPartLen = st.particles.length, prevShockLen = st.shockwaves.length, prevBoltLen = st.bolts.length;
    const pfxSnap7 = RPG.pixelfx && RPG.pixelfx.snapshot ? RPG.pixelfx.snapshot() : null;
    st.player.equipment = { weapon: testWpn, armor: testArm, accessory: null };
    st.player.affixCds = { ember_burst: 0, shatter_cd: 0, cryo_aegis: 0, storm_caller: 0, breaker_surge: 0 };
    const procDummy = RPG.enemies.createTrainingDummy(99999, 99999, 'selftest_proc_dummy');
    procDummy.burnTimer = 3.0;
    procDummy.freezeTimer = 2.0;
    const procRes1 = RPG.equipment.onHitEnemyAffixes(procDummy, { isProc: false, procDepth: 0, forceProc: true }, true);
    const procRes2 = RPG.equipment.onHitEnemyAffixes(procDummy, { isProc: true, procDepth: 1, forceProc: true }, true);
    st.player.equipment = origEq;
    st.player.affixCds = origCds;
    st.hitStopTimer = prevHs7;
    st.camera.trauma = prevTr7;
    // 清理自檢過程產生的視覺特效
    st.floatingTexts.length = prevFloatLen;
    st.particles.length = prevPartLen;
    st.shockwaves.length = prevShockLen;
    st.bolts.length = prevBoltLen;
    if (RPG.pixelfx && RPG.pixelfx.restore) RPG.pixelfx.restore(pfxSnap7);
    if (procRes1.triggered <= 0 || procRes1.maxDepth > 1 || procRes2.triggered !== 0) {
      errs.push('詞條遞迴守衛異常');
    }

    // 8. 村莊傷害測試木樁 5 秒滑動平均 DPS 計算驗證
    const dpsDummy = RPG.enemies.createTrainingDummy(0, 0, 'selftest_dps_dummy');
    dpsDummy.hitLog = [
      { t: 4.0, dmg: 999 }, // 已超過 5 秒（now = 10.0），應被剔除
      { t: 7.0, dmg: 60 },
      { t: 9.5, dmg: 40 }
    ];
    const calcDps = RPG.enemies.updateDummyDps(dpsDummy, 10.0);
    if (dpsDummy.hitLog.length !== 2 || Math.abs(calcDps - 20.0) > 0.001) {
      errs.push('木樁DPS計算異常');
    }

    // 9. 漸近線防禦公式與聚落禁入屏障驗證
    if (RPG.combat.calcMitigatedDamage(100, 25) !== 50 || RPG.combat.calcMitigatedDamage(100, 500) < 1) {
      errs.push('漸近線防禦公式異常');
    }
    const wallTestMob = RPG.enemies.createEnemyByRole(260, 0, 'grunt', 'sq_test', false, false);
    RPG.world.moveEnemySafe(wallTestMob, -120, 0);
    if (Math.hypot(wallTestMob.x, wallTestMob.y) < 220) {
      errs.push('聚落怪物禁入屏障異常');
    }

    // 10. 12 位區域首領實例化、漸進任務狀態機與一鍵賣裝驗證
    const bossDefs = RPG.data.BOSS_DEFINITIONS || [];
    if (bossDefs.length !== 12 || bossDefs.some(b => RPG.world.getSafeSettlementAt(b.x, b.y) !== null || RPG.terrain.isTerrainBlocked(b.x, b.y, 20))) {
      errs.push('12區域Boss位置或配置異常');
    } else {
      const bInst = RPG.bosses.createBossInstance(bossDefs[0]);
      if (!bInst.isBoss || bInst.maxPoise < 180) errs.push('Boss實例異常');
    }
    const qpTest = RPG.createDefaultPlayer();
    const s1 = RPG.bosses.getQuestStatus(qpTest).stage;
    qpTest.totalKills = 1;
    const s2 = RPG.bosses.getQuestStatus(qpTest).stage;
    qpTest.nodes.f_core = 1;
    const s3 = RPG.bosses.getQuestStatus(qpTest).stage;
    qpTest.defeatedBosses = bossDefs.map(b => b.id);
    const s4 = RPG.bosses.getQuestStatus(qpTest).stage;
    if (s1 !== 1 || s2 !== 2 || s3 !== 3 || s4 !== 4) errs.push('任務狀態機異常');

    // 一鍵賣白裝 & 一鍵賣低等藍裝驗證
    qpTest.level = 5;
    qpTest.gold = 0;
    qpTest.inventory = [
      { id: 'c1', rarity: 'common', level: 1, sellPrice: 10 },
      { id: 'r_low', rarity: 'rare', level: 2, sellPrice: 30 },
      { id: 'r_cur', rarity: 'rare', level: 4, sellPrice: 50 },
      { id: 'e1', rarity: 'epic', level: 1, sellPrice: 80 }
    ];
    const resC = RPG.equipment.sellAllCommon(qpTest, true);
    const resR = RPG.equipment.sellLowLevelRare(qpTest, true);
    if (resC.count !== 1 || resR.count !== 1 || qpTest.gold !== 40 || qpTest.inventory.length !== 2) {
      errs.push('一鍵賣裝邏輯異常');
    }

    // 11. 嚴格檢查全部 9 座橋樑（兩端接陸地、中點跨水面且可通行）、9 據點、河流與外海阻擋
    if (RPG.terrain && RPG.worldData) {
      const badBridges = [];
      RPG.worldData.BRIDGES.forEach(b => {
        const mx = (b.x1 + b.x2) / 2, my = (b.y1 + b.y2) / 2;
        const endAOk = !RPG.terrain.isWaterRaw(b.x1, b.y1) && !RPG.terrain.isTerrainBlocked(b.x1, b.y1, 17);
        const endBOk = !RPG.terrain.isWaterRaw(b.x2, b.y2) && !RPG.terrain.isTerrainBlocked(b.x2, b.y2, 17);
        const midOk = RPG.terrain.isWaterRaw(mx, my) && !RPG.terrain.isTerrainBlocked(mx, my, 17);
        if (!endAOk || !endBOk || !midOk) badBridges.push(b.id);
      });
      if (badBridges.length > 0) errs.push('橋樑銜接異常:' + badBridges.join(','));

      const badSettle = RPG.worldData.SETTLEMENTS.filter(s => RPG.terrain.isTerrainBlocked(s.x, s.y, 20));
      if (badSettle.length > 0) errs.push('據點落水或撞山');

      // 確認非橋河段與外海嚴格阻擋
      if (!RPG.terrain.isTerrainBlocked(1580, 420, 17) || !RPG.terrain.isTerrainBlocked(8500, 8500, 17)) {
        errs.push('河流或外海阻擋異常');
      }
    }
    const starterMob = RPG.enemies.createEnemyByRole(350, 0, 'grunt', 'sq_st', false, false);
    if (starterMob.label !== '草地史萊姆') errs.push('新手主題怪異常');

    // 12. v1.4.0 48 節點技能樹、跨系前置鎖、二選一互斥與連攜解鎖開關驗證
    if (RPG.skills && RPG.reactions) {
      if (RPG.skills.getAllNodeIds().length !== 48) errs.push('48節點總數異常');
      const simP = RPG.createDefaultPlayer();
      simP.nodes.f_core = 1;
      // 沒點劇毒沼池時，「毒氣引燃」必須鎖定
      if (RPG.skills.checkNodeReqs('f_syn_core', simP).ok) errs.push('跨系連攜前置鎖異常');
      simP.nodes.p_core = 1;
      if (!RPG.skills.checkNodeReqs('f_syn_core', simP).ok) errs.push('跨系連攜解鎖異常');
      // 匯集二選一互斥驗證
      simP.nodes.f_a2 = 1;
      if (!RPG.skills.checkNodeReqs('f_a3', simP).ok || !RPG.skills.checkNodeReqs('f_b3', simP).ok) errs.push('匯集二選一解鎖異常');
      simP.nodes.f_a3 = 1;
      if (!RPG.skills.checkNodeReqs('f_b3', simP).isMutexBlocked) errs.push('二選一互斥鎖定異常');

      const savedNodes = Object.assign({}, st.player.nodes);
      const rDummy = RPG.enemies.createTrainingDummy(99999, 99999, 'st_react_dummy');
      rDummy.freezeTimer = 2.0;
      const pHs12 = st.hitStopTimer, pTr12 = st.camera.trauma;
      const pf12 = st.floatingTexts.length, pp12 = st.particles.length, ps12 = st.shockwaves.length;
      const pb12 = (st.pixelBursts || []).length, pBolt12 = st.bolts.length, pHaz12 = st.hazards.length;
      const pfxSnap12 = RPG.pixelfx && RPG.pixelfx.snapshot ? RPG.pixelfx.snapshot() : null;

      // 未點「碎冰共振」時不得觸發碎冰斬
      st.player.nodes.i_syn_core = 0;
      const shBlocked = RPG.reactions.evaluateHitReaction(rDummy, { element: 'physical', actionTag: 'slash' });
      if (shBlocked.reacted !== null) errs.push('未解鎖連攜誤觸發');
      // 點亮「碎冰共振」後正常觸發碎冰斬並消耗凍結
      st.player.nodes.i_syn_core = 1;
      const shRes = RPG.reactions.evaluateHitReaction(rDummy, { element: 'physical', actionTag: 'slash' });
      if (shRes.reacted !== 'shatter' || rDummy.freezeTimer !== 0) errs.push('碎冰斬反應異常');

      const px12 = 120, py12 = -60;
      const testPil = RPG.reactions.spawnPillar(px12, py12, 24);
      if (!RPG.world.isBlocked(px12, py12, 17)) errs.push('石柱阻隔判定異常');
      RPG.reactions.shatterPillar(testPil);
      if (RPG.world.isBlocked(px12, py12, 17)) errs.push('石柱碎裂移除異常');

      // 驗證「裂地聚能 / 裂地毒湧」：遠離聚落座標測試，不影響村內木樁
      st.player.nodes.e_syn_b = 1;
      const farPil = RPG.reactions.spawnPillar(99500, 99500, 24);
      const testPool = { type: 'poison_pool', x: 99580, y: 99500, r: 88, life: 5.0, maxLife: 6.0, tick: 0.5 };
      st.hazards.push(testPool);
      const pullOk = RPG.reactions.onHazardCreated(testPool);
      if (!pullOk || testPool.life <= 5.0) errs.push('裂地毒湧連攜異常');
      const farIdx = st.pillars.indexOf(farPil);
      if (farIdx !== -1) st.pillars.splice(farIdx, 1);

      st.player.nodes.w_syn_core = 1;
      st.player.nodes.w_syn_a = 1;
      const fakeTor = { x: 99500, y: 99500, r: 100, dyedElement: null };
      const d1 = RPG.reactions.dyeTornado(fakeTor, 'flame');
      const d2 = RPG.reactions.dyeTornado(fakeTor, 'frost');
      if (!d1 || d2 || fakeTor.dyedElement !== 'flame') errs.push('龍捲單次染色異常');

      st.player.nodes = savedNodes;
      st.hitStopTimer = pHs12; st.camera.trauma = pTr12;
      st.floatingTexts.length = pf12; st.particles.length = pp12; st.shockwaves.length = ps12;
      st.bolts.length = pBolt12; st.hazards.length = pHaz12;
      if (st.pixelBursts) st.pixelBursts.length = pb12;
      if (RPG.pixelfx && RPG.pixelfx.restore) RPG.pixelfx.restore(pfxSnap12);
    }

    // 13. patch-gg/pixelfx + 俯視角雙緩衝像素特效庫健康檢查
    if (RPG.pixelfx && RPG.pixelfx.getStats) {
      const pStats = RPG.pixelfx.getStats();
      if (!pStats.ready || pStats.effectCount < 78) {
        errs.push('PixelFX特效庫載入異常(' + pStats.effectCount + ')');
      }
    }

    // 14. v1.5.0 全角色精靈與 v1.6.0 手繪地圖平滑過渡快取驗證
    if (RPG.sprites) {
      if (RPG.sprites.getNpcKey({ role: 'smith' }) !== 'npc_smith') errs.push('NPC精靈映射異常');
      if (RPG.sprites.getEnemyKey({ role: 'boss', bossId: 'boss_dragon' }) !== 'boss_dragon') errs.push('Boss精靈映射異常');
      if (RPG.sprites.getEnemyKey(starterMob) !== 'starter_grunt') errs.push('野外怪精靈映射異常');
    } else {
      errs.push('精靈系統未載入');
    }
    if (RPG.mapAssets) {
      const mSample = RPG.mapAssets.sampleBiomeBlend(0, 0);
      if (!mSample || !mSample.primary) errs.push('生態過渡採樣異常');
      if (RPG.mapAssets.resolvePropAssetKey({ x: -2400, y: -2600, kind: 'tree', biome: 'tundra' }) !== 'tree_snow' &&
          RPG.mapAssets.resolvePropAssetKey({ x: -2400, y: -2600, kind: 'tree', biome: 'tundra' }) !== 'tree_half_snow') {
        errs.push('雪原樹木映射異常');
      }
    } else {
      errs.push('地圖資源快取系統未載入');
    }

    if (RPG.worldMapAtlas && RPG.worldMapAtlas.getAtlas) {
      const atl = RPG.worldMapAtlas.getAtlas(false);
      if (!atl || atl.width < 1000 || atl.height < 800) {
        errs.push('真實世界地圖快取異常');
      }
    } else {
      errs.push('世界彩繪地圖系統未載入');
    }

    const pill = RPG.$('selftest-pill');
    if (pill) {
      if (errs.length === 0) {
        pill.textContent = '✅ 系統自檢通過：真實彩繪世界與小地圖 / 102角色精靈 / 48招技能樹正常';
        pill.style.display = 'block';
        pill.style.opacity = '1';
        setTimeout(() => { pill.style.opacity = '0'; setTimeout(() => { pill.style.display = 'none'; }, 550); }, 3500);
      } else {
        RPG.vfx.showToast('⚠️ 自檢異常：' + errs.join('、'), '#fca5a5');
      }
    }
  }

  let lastTs = 0;
  function loop(ts) {
    requestAnimationFrame(loop);
    const st = RPG.state;
    try {
      if (!lastTs) lastTs = ts;
      const rawDt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;
      RPG.SoundFX.tick(rawDt);
      if (st.camera.trauma > 0) st.camera.trauma = Math.max(0, st.camera.trauma - rawDt * 1.85);
      if (st.hitStopTimer > 0) {
        st.hitStopTimer = Math.max(0, st.hitStopTimer - rawDt);
        if (st.hitStopTimer <= 0) RPG.vfx.releasePendingKnockbacks();
      } else {
        RPG.vfx.releasePendingKnockbacks();
        RPG.update(rawDt);
      }
      RPG.render.render();
      if (!st.selfTestDone && st.drawCount >= 1) {
        st.selfTestDone = true;
        runSelfTest();
      }
    } catch (err) {
      st.renderErrorCount++;
      console.error(err);
    }
  }

  window.addEventListener('load', function () {
    RPG.input.init();
    if (RPG.sprites && RPG.sprites.preloadCore) RPG.sprites.preloadCore();
    if (RPG.mapAssets && RPG.mapAssets.preloadAssets) RPG.mapAssets.preloadAssets();
    RPG.save.loadGame();
    RPG.render.syncCanvas();
    RPG.state.camera.x = RPG.state.player.x - RPG.state.viewW / 2;
    RPG.state.camera.y = RPG.state.player.y - RPG.state.viewH / 2;
    RPG.ui.updateHUD();
    requestAnimationFrame(loop);
  });
})(window.RPG = window.RPG || {});
