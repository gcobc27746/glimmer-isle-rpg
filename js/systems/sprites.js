(function (RPG) {
  'use strict';

  // 全角色透明小圖與多方向／招式動作條管理器（100% 支援本機 file:// 雙擊執行）
  const cache = new Map();
  const SPRITE_BASE = 'assets/sprites/';
  const CACHE_TAG = '?v=1.5.0';

  function getEntry(key) {
    if (!key) return null;
    let ent = cache.get(key);
    if (ent) return ent;
    const img = new Image();
    ent = { key, img, loaded: false, failed: false, cols: 1, fw: 0, fh: 0 };
    img.onload = function () {
      ent.loaded = true;
      ent.fh = img.naturalHeight || 96;
      ent.cols = Math.max(1, Math.round((img.naturalWidth || ent.fh) / ent.fh));
      ent.fw = Math.round((img.naturalWidth || ent.fh) / ent.cols);
    };
    img.onerror = function () {
      ent.failed = true;
    };
    img.src = SPRITE_BASE + key + '.png' + CACHE_TAG;
    cache.set(key, ent);
    return ent;
  }

  function getEnemyKey(e) {
    if (!e) return null;
    if (e.role === 'dummy' || e.isDummy) return 'dummy';
    if (e.role === 'boss' || e.isBoss) return e.bossId || e.id || 'boss_forest';
    if (e.themeKey) return e.themeKey + '_' + (e.role || 'grunt');
    return 'starter_' + (e.role || 'grunt');
  }

  function getNpcKey(npc) {
    if (!npc) return 'npc_elder';
    if (npc.role === 'smith') return 'npc_smith';
    if (npc.role === 'shop') return 'npc_shop';
    return 'npc_elder';
  }

  function getAvatarUrl(key) {
    return SPRITE_BASE + key + '.png' + CACHE_TAG;
  }

  // 解析目前應繪製之動作影格與鏡像翻轉
  // 6 欄動作條（主角／Boss）：0=右待機, 1=朝下正面, 2=朝上背面, 3=右跨步, 4=蓄力前搖, 5=招式出手
  // 5 欄動作條（野外小怪）：   0=右待機, 1=朝下正面, 2=朝上背面, 3=右跨步, 4=招式出手
  function resolveFrame(ent, cols, opts) {
    const o = opts || {};
    const gameTime = RPG.state.gameTime || 0;
    const dx = o.dx !== undefined ? o.dx : 1;
    const dy = o.dy !== undefined ? o.dy : 0;
    const isMoving = !!o.isMoving;
    const isAttacking = !!o.isAttacking;
    const isWindup = !!o.isWindup;
    const flipSide = dx < -0.12;

    if (cols <= 1) {
      const bob = isMoving ? Math.abs(Math.sin(gameTime * 11 + (o.phase || 0))) * 3.2 : Math.sin(gameTime * 3.2 + (o.phase || 0)) * 1.0;
      return { frame: 0, flipX: flipSide, bobY: -bob };
    }

    // 1. 攻擊出手瞬間（最高優先）
    if (isAttacking) {
      return { frame: cols >= 6 ? 5 : 4, flipX: flipSide, bobY: -2.0 };
    }
    // 2. 招式前搖蓄力（6 欄 Boss／主角專用蓄力幀；5 欄小怪以待機壓扁震動表現）
    if (isWindup && cols >= 6) {
      return { frame: 4, flipX: flipSide, bobY: -1.5 };
    }
    // 3. 四向移動與待機
    if (Math.abs(dy) > Math.abs(dx) * 1.18 && Math.abs(dy) > 0.35) {
      const bob = isMoving ? Math.abs(Math.sin(gameTime * 11 + (o.phase || 0))) * 3.0 : Math.sin(gameTime * 3.0 + (o.phase || 0)) * 0.8;
      if (dy > 0) return { frame: 1, flipX: false, bobY: -bob }; // 朝下正面
      return { frame: 2, flipX: false, bobY: -bob };             // 朝上背面
    }
    if (isMoving) {
      const step = Math.floor(gameTime * 7.2 + (o.phase || 0)) % 2;
      const bob = step === 1 ? 3.0 : 0.4;
      return { frame: step === 1 ? 3 : 0, flipX: flipSide, bobY: -bob };
    }
    const idleBob = Math.sin(gameTime * 3.0 + (o.phase || 0)) * 1.0;
    return { frame: 0, flipX: flipSide, bobY: -idleBob };
  }

  // 繪製角色透明小圖（已於外層套用 translate(x, y+r) / scaleX / scaleY）
  function drawSprite(ctx, key, drawSize, opts) {
    const ent = getEntry(key);
    if (!ent || !ent.loaded || ent.failed) return false;
    const o = opts || {};
    const anim = resolveFrame(ent, ent.cols, o);
    const frameIdx = Math.min(ent.cols - 1, Math.max(0, anim.frame));
    const sx = frameIdx * ent.fw;
    const sy = 0;

    ctx.save();
    if (anim.flipX) ctx.scale(-1, 1);
    if (o.flash && !RPG.state.a11y.reducedMotion) {
      ctx.filter = 'brightness(2.8) contrast(0.55)';
    }
    const halfW = drawSize * 0.5;
    // 圖片已採底部對齊，故以腳底錨點往上繪製
    ctx.drawImage(
      ent.img,
      sx, sy, ent.fw, ent.fh,
      -halfW, -drawSize + (o.footOffset || 6) + anim.bobY, drawSize, drawSize
    );
    ctx.restore();
    return true;
  }

  // 預載主角、聚落與常用新手角色，啟動畫面秒現圖
  function preloadCore() {
    [
      'player', 'npc_elder', 'npc_smith', 'npc_shop', 'dummy',
      'starter_grunt', 'starter_swarm', 'starter_tank', 'starter_sniper', 'starter_leader',
      'boss_forest'
    ].forEach(getEntry);
  }

  RPG.sprites = {
    getEntry,
    getEnemyKey,
    getNpcKey,
    getAvatarUrl,
    drawSprite,
    preloadCore
  };
})(window.RPG = window.RPG || {});
