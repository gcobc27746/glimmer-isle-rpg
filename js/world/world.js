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

  // 同一個區塊可能跨越幾個區域。升章只更新可互動的實體，保留原物件血量與開箱紀錄。
  function activateChunk(ch, progress) {
    if (ch.progress === progress) return ch;
    const accessible = obj => !RPG.story.lockAt(obj.homeX ?? obj.x, obj.homeY ?? obj.y, progress);
    ch.enemies = ch.content.enemies.filter(accessible);
    ch.chests = ch.content.chests.filter(accessible);
    ch.npcs = ch.content.npcs.filter(accessible);
    ch.settlement = ch.content.settlement && accessible(ch.content.settlement) ? ch.content.settlement : null;
    ch.progress = progress;
    return ch;
  }

  function getChunk(cx, cy, progress = RPG.story.chapter()) {
    const st = RPG.state;
    const cfg = RPG.config;
    const hash2D = RPG.noise.hash2D;
    const createEnemyByRole = RPG.enemies.createEnemyByRole;
    const seed = st.worldSeed;

    const key = cx + ',' + cy;
    if (st.chunks.has(key)) return activateChunk(st.chunks.get(key), progress);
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
    const bosses = RPG.data.BOSS_DEFINITIONS || [];
    bosses.forEach(def => {
      if (def.x >= ox && def.x < ox + cfg.CHUNK_SIZE && def.y >= oy && def.y < oy + cfg.CHUNK_SIZE) {
        enemies.push(RPG.bosses.createBossInstance(def));
      }
    });

    // 3. 生態系障礙物（絕不生成在海域／河流／橋樑／道路／山脈／據點／Boss 競技場內）
    const propCount = 4 + Math.floor(hash2D(cx, cy, seed + 11) * 4);
    for (let i = 0; i < propCount; i++) {
      const px = ox + 45 + hash2D(cx * 31 + i, cy, seed + 21) * (cfg.CHUNK_SIZE - 90);
      const py = oy + 45 + hash2D(cx, cy * 31 + i, seed + 22) * (cfg.CHUNK_SIZE - 90);
      if (getSafeSettlementAt(px, py, 28)) continue;
      if (RPG.terrain.isTerrainBlocked(px, py, 27) || RPG.terrain.isOnRoad(px, py, 24) || RPG.terrain.isOnBridge(px, py)) continue;
      if (RPG.terrain.getPatchAt(px, py, 22) || bosses.some(b => Math.hypot(px - b.x, py - b.y) < 145)) continue;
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
      if (RPG.terrain.getPatchAt(dx, dy)) continue;
      if (RPG.terrain && (RPG.terrain.isTerrainBlocked(dx, dy, 12) || RPG.terrain.isOnRoad(dx, dy) || RPG.terrain.isOnBridge(dx, dy))) continue;
      const dBiome = RPG.noise.getBiomeAt(dx, dy);
      if (dBiome === 'ocean') continue;
      decor.push({ x: dx, y: dy, r: 13 + hash2D(i, cx * 5 + cy, seed + 51) * 7, kind: 'bush', biome: dBiome });
    }

    // 4. 寶箱（僅生成在陸地乾處）
    if (hash2D(cx, cy, seed + 31) > 0.56) {
      const bx = ox + 85 + hash2D(cx, cy, seed + 32) * (cfg.CHUNK_SIZE - 170);
      const by = oy + 85 + hash2D(cx, cy, seed + 33) * (cfg.CHUNK_SIZE - 170);
      if (!getSafeSettlementAt(bx, by, 28) && !RPG.terrain.isTerrainBlocked(bx, by, 24) &&
          !RPG.terrain.isOnBridge(bx, by) && !props.some(p => Math.hypot(p.x - bx, p.y - by) < p.r + 30)) {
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
      !bosses.some(b => Math.hypot(sx - b.x, sy - b.y) < 220);

    if (canSpawnHere) {
      const squadId = 'sq_' + cx + '_' + cy;
      const dist = Math.hypot(sx, sy);
      const compRoll = hash2D(cx, cy, seed + 63);
      const isNeutralWild = dist < 950 && compRoll < 0.28;
      const eliteHere = dist > 850 && hash2D(cx, cy, seed + 64) > 0.78;

      const tryPush = (ex, ey, role, neut, elit) => {
        const mob = createEnemyByRole(ex, ey, role, squadId, neut, elit);
        if (RPG.terrain.isTerrainBlocked(ex, ey, mob.r) || RPG.terrain.isOnBridge(ex, ey)) return;
        if (getSafeSettlementAt(ex, ey, mob.r + 14) || props.some(p => Math.hypot(p.x - ex, p.y - ey) < p.r + mob.r)) return;
        enemies.push(mob);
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

    const ch = { cx, cy, key, ox, oy, biome, props, decor, content: { settlement, chests, enemies, npcs } };
    st.chunks.set(key, ch);
    return activateChunk(ch, progress);
  }

  function getActiveChunks(rad) {
    const st = RPG.state;
    const cs = RPG.config.CHUNK_SIZE;
    const pcx = Math.floor(st.player.x / cs), pcy = Math.floor(st.player.y / cs);
    const progress = RPG.story.chapter();
    const list = [];
    for (let dx = -rad; dx <= rad; dx++) {
      for (let dy = -rad; dy <= rad; dy++) {
        const ch = getChunk(pcx + dx, pcy + dy, progress);
        if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1) {
          st.exploredChunks.add(ch.key);
          if (ch.settlement && Math.hypot(st.player.x - ch.settlement.x, st.player.y - ch.settlement.y) <= ch.settlement.radius + 80) {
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

  function blockerAt(nx, ny, r, progress) {
    const barrier = RPG.terrain.obstacleAt(nx, ny, r) || RPG.story.lockAt(nx, ny, progress);
    if (barrier) return barrier;
    // 大地石柱實體阻隔地形
    const pillars = RPG.state.pillars;
    if (pillars && pillars.length > 0) {
      for (let i = 0; i < pillars.length; i++) {
        const pl = pillars[i];
        if (Math.hypot(nx - pl.x, ny - pl.y) < r + pl.r) return pl;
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
          if (Math.hypot(nx - p.x, ny - p.y) < r + p.r * 0.72) return p;
        }
      }
    }
    return null;
  }

  function isBlocked(x, y, r = 0) {
    return !!blockerAt(x, y, r);
  }

  // 水面可施法，實牆與未解封的邊界會攔下直線攻擊與互動。
  function clearFraction(x, y, tx, ty, r = 0) {
    const steps = Math.max(1, Math.ceil(Math.hypot(tx - x, ty - y) / 10));
    const progress = RPG.story.chapter();
    for (let i = 1; i <= steps; i++) {
      const px = x + (tx - x) * i / steps, py = y + (ty - y) * i / steps;
      if (RPG.terrain.getWallAt(px, py, r) || RPG.story.lockAt(px, py, progress)) return (i - 1) / steps;
    }
    return 1;
  }

  function crossesBarrier(x, y, tx, ty, r) {
    return clearFraction(x, y, tx, ty, r) < 1;
  }

  function aimPoint(range) {
    const p = RPG.state.player;
    const dx = p.dirX * range, dy = p.dirY * range;
    const t = clearFraction(p.x, p.y, p.x + dx, p.y + dy);
    return { x: p.x + t * dx, y: p.y + t * dy };
  }

  // 小步前進避免突進、撞退穿過薄牆。斜撞牆身時保留切線分量，端點與樹石可滑繞。
  function moveActor(actor, dx, dy, slide, enemy) {
    const steps = Math.ceil(Math.hypot(dx, dy) / 6);
    if (!steps) return false;
    const stepX = dx / steps, stepY = dy / steps;
    const distance = Math.hypot(stepX, stepY);
    const progress = RPG.story.chapter();
    const hitAt = (x, y) => blockerAt(x, y, actor.r, progress) ||
      (enemy && getSafeSettlementAt(x, y, actor.r + 14));
    let blocked = false;
    for (let i = 0; i < steps; i++) {
      const x = actor.x, y = actor.y;
      let vx = stepX, vy = stepY;
      // 斜橋的橋頭伸入乾地。沿橋行走時靠近欄杆就順著橋面走，橫向輸入仍可離橋。
      const bridge = !enemy && slide && RPG.terrain.getBridgeAt(x, y);
      if (bridge) {
        const len = Math.hypot(bridge.x2 - bridge.x1, bridge.y2 - bridge.y1);
        const ux = (bridge.x2 - bridge.x1) / len, uy = (bridge.y2 - bridge.y1) / len;
        const along = (x - bridge.x1) * ux + (y - bridge.y1) * uy;
        const side = (y - bridge.y1) * ux - (x - bridge.x1) * uy;
        const forward = vx * ux + vy * uy, lateral = vy * ux - vx * uy;
        if (along > 0 && along < len && Math.abs(forward) >= distance * 0.55 &&
            side * lateral > 0 && Math.abs(side + lateral) > bridge.halfW - actor.r) {
          vx = Math.sign(forward) * distance * ux;
          vy = Math.sign(forward) * distance * uy;
        }
      }
      const hit = hitAt(x + vx, y + vy);
      if (!hit) { actor.x += vx; actor.y += vy; continue; }
      blocked = true;
      if (!enemy) {
        RPG.state.lastObstacle = hit;
        RPG.state.obstacleUntil = RPG.state.gameTime + 0.8;
      }
      if (!slide) break;
      let nx = 0, ny = 0;
      if (hit.halfW) {
        const ax = hit.x2 - hit.x1, ay = hit.y2 - hit.y1;
        const t = Math.max(0, Math.min(1, ((x - hit.x1) * ax + (y - hit.y1) * ay) / (ax * ax + ay * ay)));
        nx = x - hit.x1 - t * ax;
        ny = y - hit.y1 - t * ay;
      } else if (!hit.id || hit.mode) {
        nx = x - hit.x; ny = y - hit.y;
      }
      if (!hit.id && hit.rx) {
        nx /= hit.rx * hit.rx;
        ny /= hit.ry * hit.ry;
      }
      if (nx || ny) {
        const dot = (vx * nx + vy * ny) / (nx * nx + ny * ny);
        const sx = vx - dot * nx, sy = vy - dot * ny;
        if (Math.hypot(sx, sy) < 0.001) break;
        if (!hitAt(x + sx, y + sy)) { actor.x += sx; actor.y += sy; continue; }
      }
      if (vx && !hitAt(x + vx, y)) actor.x += vx;
      else if (vy && !hitAt(x, y + vy)) actor.y += vy;
      else break;
    }
    return blocked;
  }

  function movePlayer(dx, dy, slide = true) {
    const p = RPG.state.player, x = p.x, y = p.y;
    moveActor(p, dx, dy, slide, false);
    return Math.hypot(p.x - x, p.y - y) > 0.001;
  }

  function moveEnemySafe(e, dx, dy) {
    if (!e || e.isDummy) return false;
    return moveActor(e, dx, dy, true, true);
  }

  // 舊存檔可能位於新增的障礙上或尚未開放的地區。只修正失效的位置與營火。
  function restorePosition(respawn = false) {
    const p = RPG.state.player;
    const camp = getSafeSettlementAt(p.respawnX, p.respawnY);
    if (!camp || isBlocked(camp.x, camp.y + RPG.config.CAMP_SPAWN_Y, p.r)) {
      p.respawnX = 0; p.respawnY = RPG.config.CAMP_SPAWN_Y; p.respawnName = '微光村';
    } else {
      p.respawnX = camp.x; p.respawnY = camp.y + RPG.config.CAMP_SPAWN_Y; p.respawnName = camp.name;
    }
    const cs = RPG.config.CHUNK_SIZE;
    const valid = Number.isFinite(p.x) && Number.isFinite(p.y);
    if (!respawn && valid) getChunk(Math.floor(p.x / cs), Math.floor(p.y / cs));
    if (respawn || !valid || isBlocked(p.x, p.y, p.r)) {
      p.x = p.respawnX; p.y = p.respawnY;
      p.dodgeTimer = 0;
      RPG.state.camera.x = p.x - RPG.state.viewW / 2;
      RPG.state.camera.y = p.y - RPG.state.viewH / 2;
      if (!respawn) RPG.vfx.showToast('原位置無法通行，已返回' + p.respawnName, '#fde68a');
    }
  }

  RPG.world = {
    getAllSettlements,
    getSafeSettlementAt,
    getChunk,
    getActiveChunks,
    isBlocked,
    crossesBarrier,
    aimPoint,
    movePlayer,
    restorePosition,
    moveEnemySafe
  };
})(window.RPG = window.RPG || {});
