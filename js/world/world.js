(function (RPG) {
  'use strict';

  // 聚落系統（5x5 Macro-Cell + >= 2500px 嚴格間距）與動態 Chunk 生成
  function getMacroSettlement(mx, my) {
    const st = RPG.state;
    const cfg = RPG.config;
    const hash2D = RPG.noise.hash2D;
    const seed = st.worldSeed;

    const key = mx + ',' + my;
    if (st.settlementCache.has(key)) return st.settlementCache.get(key);
    if (mx === 0 && my === 0) {
      const s = { key, x: 0, y: 0, type: 'village', ico: '🏘️', name: '微光村', radius: 220 };
      st.settlementCache.set(key, s);
      st.discoveredSettlements.set(key, s);
      return s;
    }
    const r = hash2D(mx, my, seed + 777);
    if (r < 0.42) { st.settlementCache.set(key, null); return null; }

    const cellSpan = cfg.MACRO_SIZE * cfg.CHUNK_SIZE; // 3200px
    const pad = 420;
    const sx = mx * cellSpan + pad + hash2D(mx, my, seed + 888) * (cellSpan - pad * 2);
    const sy = my * cellSpan + pad + hash2D(mx, my, seed + 999) * (cellSpan - pad * 2);
    if (Math.hypot(sx, sy) < cfg.MIN_SETTLEMENT_DIST) { st.settlementCache.set(key, null); return null; }

    const kindRoll = hash2D(mx, my, seed + 555);
    const type = kindRoll > 0.78 ? 'town' : (kindRoll > 0.4 ? 'village' : 'camp');
    const ico = type === 'town' ? '🏰' : (type === 'village' ? '🏘️' : '🏕️');
    const suffix = type === 'town' ? '城鎮' : (type === 'village' ? '村莊' : '小聚落');
    const name = cfg.SETTLEMENT_NAMES[Math.floor(hash2D(mx, my, seed + 333) * cfg.SETTLEMENT_NAMES.length)] + suffix;
    const radius = type === 'town' ? 270 : (type === 'village' ? 220 : 165);
    const s = { key, x: Math.round(sx), y: Math.round(sy), type, ico, name, radius };
    st.settlementCache.set(key, s);
    return s;
  }

  function getSafeSettlementAt(wx, wy, extraPad) {
    const pad = extraPad || 0;
    const span = RPG.config.MACRO_SIZE * RPG.config.CHUNK_SIZE;
    const mx = Math.floor(wx / span), my = Math.floor(wy / span);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const s = getMacroSettlement(mx + dx, my + dy);
        if (s && Math.hypot(wx - s.x, wy - s.y) <= s.radius + pad) return s;
      }
    }
    return null;
  }

  // 怪物安全移動：禁止穿過樹木／障礙物，且禁止進入聚落安全區
  function moveEnemySafe(e, dx, dy) {
    if (!e || e.isDummy) return false;
    let blocked = false;
    const safePad = e.r + 14;
    if (dx !== 0) {
      const nx = e.x + dx;
      if (!isBlocked(nx, e.y, e.r) && !getSafeSettlementAt(nx, e.y, safePad)) {
        e.x = nx;
      } else {
        blocked = true;
      }
    }
    if (dy !== 0) {
      const ny = e.y + dy;
      if (!isBlocked(e.x, ny, e.r) && !getSafeSettlementAt(e.x, ny, safePad)) {
        e.y = ny;
      } else {
        blocked = true;
      }
    }
    // 若意外落入聚落安全區，將其推離至邊界外
    const inside = getSafeSettlementAt(e.x, e.y, safePad);
    if (inside) {
      const ang = Math.atan2(e.y - inside.y, e.x - inside.x);
      const outR = inside.radius + safePad + 2;
      e.x = inside.x + Math.cos(ang) * outR;
      e.y = inside.y + Math.sin(ang) * outR;
      blocked = true;
    }
    return blocked;
  }

  function getChunk(cx, cy) {
    const st = RPG.state;
    const cfg = RPG.config;
    const hash2D = RPG.noise.hash2D;
    const createEnemyByRole = RPG.enemies.createEnemyByRole;
    const seed = st.worldSeed;

    const key = cx + ',' + cy;
    if (st.chunks.has(key)) return st.chunks.get(key);
    const ox = cx * cfg.CHUNK_SIZE, oy = cy * cfg.CHUNK_SIZE;
    const biome = RPG.noise.getBiomeAt(ox + cfg.CHUNK_SIZE / 2, oy + cfg.CHUNK_SIZE / 2);
    const props = [], chests = [], enemies = [], npcs = [];
    let settlement = null;

    // 聚落中心
    const span = cfg.MACRO_SIZE * cfg.CHUNK_SIZE;
    const mx = Math.floor((ox + cfg.CHUNK_SIZE / 2) / span);
    const my = Math.floor((oy + cfg.CHUNK_SIZE / 2) / span);
    const ms = getMacroSettlement(mx, my);
    if (ms && ms.x >= ox && ms.x < ox + cfg.CHUNK_SIZE && ms.y >= oy && ms.y < oy + cfg.CHUNK_SIZE) {
      settlement = ms;
      npcs.push(
        { id: ms.key + '_elder', x: ms.x - 55, y: ms.y - 35, r: 17, emoji: '🧙', name: ms.name + '村長', role: 'elder' },
        { id: ms.key + '_smith', x: ms.x + 58, y: ms.y - 30, r: 17, emoji: '⚒️', name: '鍛造鐵匠', role: 'smith' },
        { id: ms.key + '_shop',  x: ms.x + 55, y: ms.y + 45, r: 17, emoji: '🧪', name: '藥水商人', role: 'shop' }
      );
      // 初始微光村與大型城鎮營火旁放置傷害測試木樁
      if (ms.key === '0,0' || ms.type === 'town') {
        enemies.push(RPG.enemies.createTrainingDummy(ms.x - 68, ms.y + 42, ms.key + '_dummy'));
      }
    }

    // 區域 Boss 生成（清除周圍 135px 障礙物作為競技場）
    const chunkBosses = [];
    if (RPG.data.BOSS_DEFINITIONS) {
      RPG.data.BOSS_DEFINITIONS.forEach(def => {
        if (def.x >= ox && def.x < ox + cfg.CHUNK_SIZE && def.y >= oy && def.y < oy + cfg.CHUNK_SIZE) {
          enemies.push(RPG.bosses.createBossInstance(def));
          chunkBosses.push(def);
        }
      });
    }

    // 障礙物
    const propCount = 4 + Math.floor(hash2D(cx, cy, seed + 11) * 4);
    for (let i = 0; i < propCount; i++) {
      const px = ox + 45 + hash2D(cx * 31 + i, cy, seed + 21) * (cfg.CHUNK_SIZE - 90);
      const py = oy + 45 + hash2D(cx, cy * 31 + i, seed + 22) * (cfg.CHUNK_SIZE - 90);
      if (getSafeSettlementAt(px, py, 24)) continue;
      if (RPG.terrain && (RPG.terrain.isOnRoad(px, py) || RPG.terrain.getRiverInfo(px, py) || RPG.terrain.isOnBridge(px, py))) continue;
      if (chunkBosses.some(b => Math.hypot(px - b.x, py - b.y) < 135)) continue;
      const kindRoll = hash2D(cx * 13 + i, cy * 7 + i, seed + 29);
      const propKind = biome === 'ruins' && kindRoll > 0.55 ? 'ruin_wall' : (kindRoll > 0.72 ? 'rock' : 'tree');
      props.push({ x: px, y: py, r: 18 + hash2D(i, cx + cy, seed + 23) * 9, kind: propKind });
    }

    // 寶箱（避開安全區與河流）
    if (hash2D(cx, cy, seed + 31) > 0.56) {
      const bx = ox + 85 + hash2D(cx, cy, seed + 32) * (cfg.CHUNK_SIZE - 170);
      const by = oy + 85 + hash2D(cx, cy, seed + 33) * (cfg.CHUNK_SIZE - 170);
      if (!getSafeSettlementAt(bx, by, 24) && !(RPG.terrain && RPG.terrain.isInWater(bx, by))) {
        const cid = 'ch_' + cx + '_' + cy;
        chests.push({ id: cid, x: bx, y: by, r: 16, opened: st.player.openedChests.includes(cid) });
      }
    }

    // 野外混編戰術小隊生成（保持開局點 (0,65) 周圍安全，且不生成在河水裡）
    const sx = ox + 140 + hash2D(cx, cy, seed + 61) * (cfg.CHUNK_SIZE - 280);
    const sy = oy + 140 + hash2D(cx, cy, seed + 62) * (cfg.CHUNK_SIZE - 280);
    if (!getSafeSettlementAt(sx, sy, 36) && Math.hypot(sx, sy) > 270 && !(RPG.terrain && RPG.terrain.isInWater(sx, sy))) {
      const squadId = 'sq_' + cx + '_' + cy;
      const dist = Math.hypot(sx, sy);
      const compRoll = hash2D(cx, cy, seed + 63);
      const isNeutralWild = dist < 950 && compRoll < 0.28;
      const eliteHere = dist > 850 && hash2D(cx, cy, seed + 64) > 0.78;

      if (isNeutralWild) {
        // 中立野生族群（不主動攻擊，受擊反擊）
        enemies.push(createEnemyByRole(sx - 25, sy, 'grunt', squadId, true, false));
        enemies.push(createEnemyByRole(sx + 25, sy + 18, 'swarm', squadId, true, false));
      } else if (compRoll < 0.34) {
        // 陣地小隊：Tank 前排 + Sniper 後排狙擊
        enemies.push(createEnemyByRole(sx, sy, 'tank', squadId, false, eliteHere));
        enemies.push(createEnemyByRole(sx - 55, sy - 45, 'sniper', squadId, false, false));
        enemies.push(createEnemyByRole(sx + 55, sy - 45, 'grunt', squadId, false, false));
      } else if (compRoll < 0.67) {
        // 突擊小隊：Leader 光環隊長 + 2隻 Swarm 高速群聚
        enemies.push(createEnemyByRole(sx, sy, 'leader', squadId, false, eliteHere));
        enemies.push(createEnemyByRole(sx - 42, sy + 30, 'swarm', squadId, false, false));
        enemies.push(createEnemyByRole(sx + 42, sy + 30, 'swarm', squadId, false, false));
      } else {
        // 巡邏小隊：Leader 隊長 + Grunt 雜兵 + Sniper 狙擊
        enemies.push(createEnemyByRole(sx, sy, 'leader', squadId, false, false));
        enemies.push(createEnemyByRole(sx - 45, sy + 20, 'grunt', squadId, false, eliteHere));
        enemies.push(createEnemyByRole(sx + 45, sy - 35, 'sniper', squadId, false, false));
      }
    }

    const ch = { cx, cy, key, ox, oy, biome, settlement, props, chests, enemies, npcs };
    st.chunks.set(key, ch);
    return ch;
  }

  function getActiveChunks(rad) {
    const st = RPG.state;
    const cs = RPG.config.CHUNK_SIZE;
    const pcx = Math.floor(st.player.x / cs), pcy = Math.floor(st.player.y / cs);
    const list = [];
    for (let dx = -rad; dx <= rad; dx++) {
      for (let dy = -rad; dy <= rad; dy++) {
        const ch = getChunk(pcx + dx, pcy + dy);
        if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1) {
          st.exploredChunks.add(ch.key);
          if (ch.settlement) st.discoveredSettlements.set(ch.settlement.key, ch.settlement);
        }
        list.push(ch);
      }
    }
    return list;
  }

  function isBlocked(nx, ny, r) {
    if (RPG.terrain && RPG.terrain.isTerrainBlocked(nx, ny, r)) return true;
    const cs = RPG.config.CHUNK_SIZE;
    const cx = Math.floor(nx / cs), cy = Math.floor(ny / cs);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const ch = RPG.state.chunks.get((cx + dx) + ',' + (cy + dy));
        if (!ch) continue;
        for (let i = 0; i < ch.props.length; i++) {
          const p = ch.props[i];
          if (Math.hypot(nx - p.x, ny - p.y) < r + p.r * 0.72) return true;
        }
      }
    }
    return false;
  }

  RPG.world = {
    getMacroSettlement,
    getSafeSettlementAt,
    getChunk,
    getActiveChunks,
    isBlocked,
    moveEnemySafe
  };
})(window.RPG = window.RPG || {});
