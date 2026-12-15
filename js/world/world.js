(function (RPG) {
  'use strict';

  // 固定 9 座大世界據點與動態 Chunk 物件生成（嚴格遵守海洋／河流／橋樑／山脈邊界）
  function getAllSettlements() {
    const list = (RPG.worldData && RPG.worldData.SETTLEMENTS) || [];
    // 確保微光村預設已探索
    list.forEach(s => {
      if (s.discoveredDefault && !RPG.state.discoveredSettlements.has(s.key)) {
        RPG.state.discoveredSettlements.set(s.key, s);
      }
    });
    return list;
  }

  function getSafeSettlementAt(wx, wy, extraPad) {
    const pad = extraPad || 0;
    const list = getAllSettlements();
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      if (Math.hypot(wx - s.x, wy - s.y) <= s.radius + pad) return s;
    }
    return null;
  }

  // 怪物安全移動：禁止穿過樹木／山脈／河水／外海，且禁止進入聚落安全區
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
    const props = [], decor = [], chests = [], enemies = [], npcs = [];
    let settlement = null;

    // 1. 檢查是否有固定據點落在此 Chunk 內
    const allS = getAllSettlements();
    for (let i = 0; i < allS.length; i++) {
      const ms = allS[i];
      if (ms.x >= ox && ms.x < ox + cfg.CHUNK_SIZE && ms.y >= oy && ms.y < oy + cfg.CHUNK_SIZE) {
        settlement = ms;
        npcs.push(
          { id: ms.key + '_elder', x: ms.x - 55, y: ms.y - 35, r: 17, emoji: '🧙', name: ms.name + '長老', role: 'elder' },
          { id: ms.key + '_smith', x: ms.x + 58, y: ms.y - 30, r: 17, emoji: '⚒️', name: '鍛造鐵匠', role: 'smith' },
          { id: ms.key + '_shop',  x: ms.x + 55, y: ms.y + 45, r: 17, emoji: '🧪', name: '藥水商人', role: 'shop' }
        );
        if (ms.hasDummy) {
          enemies.push(RPG.enemies.createTrainingDummy(ms.x - 68, ms.y + 42, ms.key + '_dummy'));
        }
        break;
      }
    }

    // 2. 區域首領生成（清除周圍 145px 障礙物作為競技場）
    const chunkBosses = [];
    if (RPG.data.BOSS_DEFINITIONS) {
      RPG.data.BOSS_DEFINITIONS.forEach(def => {
        if (def.x >= ox && def.x < ox + cfg.CHUNK_SIZE && def.y >= oy && def.y < oy + cfg.CHUNK_SIZE) {
          enemies.push(RPG.bosses.createBossInstance(def));
          chunkBosses.push(def);
        }
      });
    }

    // 3. 生態系障礙物（絕不生成在海域／河流／橋樑／道路／山脈／據點／Boss 競技場內）
    const propCount = 4 + Math.floor(hash2D(cx, cy, seed + 11) * 4);
    for (let i = 0; i < propCount; i++) {
      const px = ox + 45 + hash2D(cx * 31 + i, cy, seed + 21) * (cfg.CHUNK_SIZE - 90);
      const py = oy + 45 + hash2D(cx, cy * 31 + i, seed + 22) * (cfg.CHUNK_SIZE - 90);
      if (getSafeSettlementAt(px, py, 28)) continue;
      if (RPG.terrain && (RPG.terrain.isTerrainBlocked(px, py, 24) || RPG.terrain.isOnRoad(px, py) || RPG.terrain.isOnBridge(px, py))) continue;
      if (chunkBosses.some(b => Math.hypot(px - b.x, py - b.y) < 145)) continue;
      const pBiome = RPG.noise.getBiomeAt(px, py);
      if (pBiome === 'ocean') continue;
      const kindRoll = hash2D(cx * 13 + i, cy * 7 + i, seed + 29);
      const propKind = pBiome === 'ruins' && kindRoll > 0.55 ? 'ruin_wall' : (kindRoll > 0.72 ? 'rock' : 'tree');
      props.push({ x: px, y: py, r: 18 + hash2D(i, cx + cy, seed + 23) * 9, kind: propKind, biome: pBiome });
    }

    // 3.5 非阻擋地面草叢／野花／過渡帶灌木（豐富地表與生態交界層次，完全不卡位）
    const decorCount = 3 + Math.floor(hash2D(cx, cy, seed + 41) * 4);
    for (let i = 0; i < decorCount; i++) {
      const dx = ox + 30 + hash2D(cx * 23 + i, cy, seed + 43) * (cfg.CHUNK_SIZE - 60);
      const dy = oy + 30 + hash2D(cx, cy * 23 + i, seed + 47) * (cfg.CHUNK_SIZE - 60);
      if (getSafeSettlementAt(dx, dy, -10)) continue;
      if (RPG.terrain && (RPG.terrain.isTerrainBlocked(dx, dy, 12) || RPG.terrain.isOnRoad(dx, dy) || RPG.terrain.isOnBridge(dx, dy))) continue;
      const dBiome = RPG.noise.getBiomeAt(dx, dy);
      if (dBiome === 'ocean') continue;
      decor.push({ x: dx, y: dy, r: 13 + hash2D(i, cx * 5 + cy, seed + 51) * 7, kind: 'bush', biome: dBiome });
    }

    // 4. 寶箱（僅生成在陸地乾處）
    if (hash2D(cx, cy, seed + 31) > 0.56) {
      const bx = ox + 85 + hash2D(cx, cy, seed + 32) * (cfg.CHUNK_SIZE - 170);
      const by = oy + 85 + hash2D(cx, cy, seed + 33) * (cfg.CHUNK_SIZE - 170);
      if (!getSafeSettlementAt(bx, by, 28) && !(RPG.terrain && RPG.terrain.isTerrainBlocked(bx, by, 20))) {
        const cid = 'ch_' + cx + '_' + cy;
        chests.push({ id: cid, x: bx, y: by, r: 16, opened: st.player.openedChests.includes(cid) });
      }
    }

    // 5. 野外混編戰術小隊生成（僅限乾地且避開據點與 Boss 競技場）
    const sx = ox + 140 + hash2D(cx, cy, seed + 61) * (cfg.CHUNK_SIZE - 280);
    const sy = oy + 140 + hash2D(cx, cy, seed + 62) * (cfg.CHUNK_SIZE - 280);
    const canSpawnHere = !getSafeSettlementAt(sx, sy, 42) &&
      Math.hypot(sx, sy) > 290 &&
      !(RPG.terrain && RPG.terrain.isTerrainBlocked(sx, sy, 55)) &&
      !chunkBosses.some(b => Math.hypot(sx - b.x, sy - b.y) < 220);

    if (canSpawnHere) {
      const squadId = 'sq_' + cx + '_' + cy;
      const dist = Math.hypot(sx, sy);
      const compRoll = hash2D(cx, cy, seed + 63);
      const isNeutralWild = dist < 950 && compRoll < 0.28;
      const eliteHere = dist > 850 && hash2D(cx, cy, seed + 64) > 0.78;

      const tryPush = (ex, ey, role, neut, elit) => {
        if (RPG.terrain && RPG.terrain.isTerrainBlocked(ex, ey, 22)) return;
        if (getSafeSettlementAt(ex, ey, 24)) return;
        enemies.push(createEnemyByRole(ex, ey, role, squadId, neut, elit));
      };

      if (isNeutralWild) {
        tryPush(sx - 25, sy, 'grunt', true, false);
        tryPush(sx + 25, sy + 18, 'swarm', true, false);
      } else if (compRoll < 0.34) {
        tryPush(sx, sy, 'tank', false, eliteHere);
        tryPush(sx - 55, sy - 45, 'sniper', false, false);
        tryPush(sx + 55, sy - 45, 'grunt', false, false);
      } else if (compRoll < 0.67) {
        tryPush(sx, sy, 'leader', false, eliteHere);
        tryPush(sx - 42, sy + 30, 'swarm', false, false);
        tryPush(sx + 42, sy + 30, 'swarm', false, false);
      } else {
        tryPush(sx, sy, 'leader', false, false);
        tryPush(sx - 45, sy + 20, 'grunt', false, eliteHere);
        tryPush(sx + 45, sy - 35, 'sniper', false, false);
      }
    }

    const ch = { cx, cy, key, ox, oy, biome, settlement, props, decor, chests, enemies, npcs };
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
          if (ch.settlement) {
            const isNew = !st.discoveredSettlements.has(ch.settlement.key);
            st.discoveredSettlements.set(ch.settlement.key, ch.settlement);
            if (isNew && RPG.vfx) {
              RPG.vfx.showToast('🔮 發現據點【' + ch.settlement.name + '】！可於世界全圖快速傳送', '#7dd3fc');
            }
          }
        }
        list.push(ch);
      }
    }
    return list;
  }

  function isBlocked(nx, ny, r) {
    if (RPG.terrain && RPG.terrain.isTerrainBlocked(nx, ny, r)) return true;
    // 大地石柱實體阻隔地形
    const pillars = RPG.state.pillars;
    if (pillars && pillars.length > 0) {
      for (let i = 0; i < pillars.length; i++) {
        const pl = pillars[i];
        if (Math.hypot(nx - pl.x, ny - pl.y) < r + pl.r) return true;
      }
    }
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
    getAllSettlements,
    getSafeSettlementAt,
    getChunk,
    getActiveChunks,
    isBlocked,
    moveEnemySafe
  };
})(window.RPG = window.RPG || {});
