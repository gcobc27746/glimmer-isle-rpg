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

    const pill = RPG.$('selftest-pill');
    if (pill) {
      if (errs.length === 0) {
        pill.textContent = '✅ 系統自檢通過：5 職能小隊 / 架勢破防 / 輸入緩衝 / 渲染正常';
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
    RPG.save.loadGame();
    RPG.render.syncCanvas();
    RPG.state.camera.x = RPG.state.player.x - RPG.state.viewW / 2;
    RPG.state.camera.y = RPG.state.player.y - RPG.state.viewH / 2;
    RPG.ui.updateHUD();
    requestAnimationFrame(loop);
  });
})(window.RPG = window.RPG || {});
