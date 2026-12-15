(function (RPG) {
  'use strict';

  // 手繪無縫地磚與透明造景物件載入器 + 零卡頓分幀 Chunk 離屏快取（100% 離線 file:// 相容）
  const TERRAIN_BASE = 'assets/terrain/';
  const PROP_BASE = 'assets/props/';
  const CACHE_TAG = '?v=1.7.0';

  const TERRAIN_KEYS = [
    'meadow', 'forest', 'plaza', 'hills', 'desert', 'dirt',
    'tundra', 'swamp', 'volcano', 'ruins',
    'delta', 'deep_desert', 'wasteland', 'pirate_isle',
    'ghost_reef', 'island_star', 'island_void', 'island_abyss'
  ];

  const PROP_KEYS = [
    'cottage', 'tower', 'campfire', 'waypoint', 'chest_closed', 'chest_open',
    'tree_oak', 'tree_pine', 'tree_half_snow', 'tree_snow', 'tree_swamp', 'cactus',
    'rock_moss', 'rock_desert', 'rock_ice', 'ruin_wall', 'rock_volcano',
    'bush_flower', 'bush_dry', 'bush_snow'
  ];

  const terrainImgs = {};
  const propImgs = {};
  let terrainAssetVersion = 0;
  let loadedTerrainCount = 0;
  let loadedPropCount = 0;

  // 每幀烘培預算（最多 1 塊／幀，徹底消滅跨 Chunk 邊界時的瞬間卡頓）
  let bakesThisFrame = 0;
  const MAX_BAKES_PER_FRAME = 1;

  // 輕量柔邊筆刷離屏畫布（64×64 比 128×128 快 4 倍，羽化視覺完全一致）
  const BRUSH_SZ = 64;
  const brushCanvas = document.createElement('canvas');
  brushCanvas.width = BRUSH_SZ;
  brushCanvas.height = BRUSH_SZ;
  const brushCtx = brushCanvas.getContext('2d');

  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = BRUSH_SZ;
  maskCanvas.height = BRUSH_SZ;
  const maskCtx = maskCanvas.getContext('2d');
  (function initBrushMask() {
    const g = maskCtx.createRadialGradient(BRUSH_SZ / 2, BRUSH_SZ / 2, BRUSH_SZ * 0.14, BRUSH_SZ / 2, BRUSH_SZ / 2, BRUSH_SZ * 0.5);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(0.52, 'rgba(0,0,0,0.88)');
    g.addColorStop(0.82, 'rgba(0,0,0,0.34)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    maskCtx.fillStyle = g;
    maskCtx.fillRect(0, 0, BRUSH_SZ, BRUSH_SZ);
  })();

  // 真 LRU Chunk 離屏地表快取（上限 64 塊，回頭走完全不重算）
  const chunkCache = new Map();
  const MAX_CACHED_CHUNKS = 64;

  // 主畫布快速即時退回用 Pattern 快取（新 Chunk 排隊等待下一幀烘培的 16ms 內即時呈現無縫紋理，絕不閃屏）
  const mainPatterns = new WeakMap();
  function getMainPattern(ctx, key) {
    const rec = getTerrainRec(key);
    if (!rec || !rec.loaded || rec.failed) return null;
    let map = mainPatterns.get(ctx);
    if (!map) { map = {}; mainPatterns.set(ctx, map); }
    if (!map[rec.key]) map[rec.key] = ctx.createPattern(rec.img, 'repeat');
    return map[rec.key];
  }

  function beginFrame() {
    bakesThisFrame = 0;
  }

  function preloadAssets() {
    TERRAIN_KEYS.forEach(k => {
      if (terrainImgs[k]) return;
      const img = new Image();
      const rec = { key: k, img, loaded: false, failed: false, brushPat: null };
      img.onload = function () {
        rec.loaded = true;
        loadedTerrainCount++;
        terrainAssetVersion++;
        if (loadedTerrainCount >= TERRAIN_KEYS.length && RPG.render && RPG.render.renderWorldMap) {
          const m = RPG.$ && RPG.$('map-modal');
          if (m && m.classList.contains('open')) {
            requestAnimationFrame(() => RPG.render.renderWorldMap());
          }
        }
      };
      img.onerror = function () { rec.failed = true; };
      img.src = TERRAIN_BASE + k + '.jpg' + CACHE_TAG;
      terrainImgs[k] = rec;
    });
    PROP_KEYS.forEach(k => {
      if (propImgs[k]) return;
      const img = new Image();
      const rec = { key: k, img, loaded: false, failed: false };
      img.onload = function () {
        rec.loaded = true;
        loadedPropCount++;
      };
      img.onerror = function () { rec.failed = true; };
      img.src = PROP_BASE + k + '.png' + CACHE_TAG;
      propImgs[k] = rec;
    });
  }

  function getTerrainRec(key) {
    const k = terrainImgs[key] ? key : 'meadow';
    return terrainImgs[k] || null;
  }

  function getPropImg(key) {
    const rec = propImgs[key];
    return (rec && rec.loaded && !rec.failed) ? rec.img : null;
  }

  function smoothNoise2D(x, y, seed) {
    const ix = Math.floor(x), iy = Math.floor(y);
    const fx = x - ix, fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const h = RPG.noise.hash2D;
    const a = h(ix, iy, seed);
    const b = h(ix + 1, iy, seed);
    const c = h(ix, iy + 1, seed);
    const d = h(ix + 1, iy + 1, seed);
    return (a * (1 - ux) + b * ux) * (1 - uy) + (c * (1 - ux) + d * ux) * uy;
  }

  function sampleBiomeBlend(wx, wy) {
    const wd = RPG.worldData;
    if (!wd) return { primary: 'meadow', secondary: null, weight: 0 };
    const isl = RPG.terrain ? RPG.terrain.getIslandAt(wx, wy) : null;
    if (isl) return { primary: isl.biome || 'meadow', secondary: null, weight: 0 };

    const warpX = wx + (smoothNoise2D(wx * 0.0024, wy * 0.0024, 17) - 0.5) * 320;
    const warpY = wy + (smoothNoise2D(wx * 0.0024, wy * 0.0024, 53) - 0.5) * 320;

    const regs = wd.REGIONS;
    let b1 = regs[0], d1 = Infinity;
    let b2 = null, d2 = Infinity;
    for (let i = 0; i < regs.length; i++) {
      const rg = regs[i];
      const nd = Math.hypot(warpX - rg.x, warpY - rg.y) / rg.r;
      if (nd < d1) {
        if (b1 && b1.biome !== rg.biome) { b2 = b1; d2 = d1; }
        b1 = rg; d1 = nd;
      } else if (rg.biome !== b1.biome && nd < d2) {
        b2 = rg; d2 = nd;
      }
    }

    if (!b2) return { primary: b1.biome, secondary: null, weight: 0 };
    const diff = d2 - d1;
    const band = 0.24;
    if (diff >= band) return { primary: b1.biome, secondary: null, weight: 0 };

    const baseW = (1 - diff / band) * 0.54;
    const blotch = (smoothNoise2D(wx * 0.0095, wy * 0.0095, 97) - 0.5) * 0.42;
    const w = Math.max(0, Math.min(0.88, baseW + blotch));
    return { primary: b1.biome, secondary: b2.biome, weight: w };
  }

  function splatTexture(targetCtx, worldX, worldY, localX, localY, rad, texKey, alpha) {
    if (alpha <= 0.02) return;
    const rec = getTerrainRec(texKey);
    const BIOMES = RPG.config.BIOMES;
    const fallbackCol = texKey === 'dirt' ? '#a08256' : (texKey === 'plaza' ? '#b3a388' : ((BIOMES[texKey] || BIOMES.meadow).bg));

    brushCtx.save();
    brushCtx.globalCompositeOperation = 'source-over';
    brushCtx.clearRect(0, 0, BRUSH_SZ, BRUSH_SZ);
    if (rec && rec.loaded && !rec.failed) {
      if (!rec.brushPat) rec.brushPat = brushCtx.createPattern(rec.img, 'repeat');
      const scale = (rad * 2) / BRUSH_SZ;
      const modX = (((worldX - rad) % 256) + 256) % 256;
      const modY = (((worldY - rad) % 256) + 256) % 256;
      const patOffX = -modX / scale;
      const patOffY = -modY / scale;
      brushCtx.save();
      brushCtx.translate(patOffX, patOffY);
      brushCtx.scale(1 / scale, 1 / scale);
      brushCtx.fillStyle = rec.brushPat;
      brushCtx.fillRect(-patOffX * scale - 256, -patOffY * scale - 256, rad * 2 + 512, rad * 2 + 512);
      brushCtx.restore();
    } else {
      brushCtx.fillStyle = fallbackCol;
      brushCtx.fillRect(0, 0, BRUSH_SZ, BRUSH_SZ);
    }
    brushCtx.globalCompositeOperation = 'destination-in';
    brushCtx.drawImage(maskCanvas, 0, 0);
    brushCtx.restore();

    targetCtx.save();
    targetCtx.globalAlpha = Math.min(1, alpha);
    targetCtx.drawImage(brushCanvas, localX - rad, localY - rad, rad * 2, rad * 2);
    targetCtx.restore();
  }

  // 區塊邊緣共用世界座標取樣點。先在小畫布建立權重，再以完整解析度混合地磚。
  const CS = RPG.config.CHUNK_SIZE;
  const blendStep = 32, gridSize = CS / blendStep + 1;
  const weightsCanvas = document.createElement('canvas');
  weightsCanvas.width = weightsCanvas.height = gridSize;
  const weightsCtx = weightsCanvas.getContext('2d');
  const layerCanvas = document.createElement('canvas');
  layerCanvas.width = layerCanvas.height = CS;
  const layerCtx = layerCanvas.getContext('2d');

  function terrainFill(ctx, key, ox, oy) {
    const rec = getTerrainRec(key);
    if (!rec || !rec.loaded || rec.failed) return key === 'dirt' ? '#9c7c50' : RPG.config.BIOMES[key].bg;
    const pat = ctx.createPattern(rec.img, 'repeat');
    pat.setTransform(new DOMMatrix().translate(-ox, -oy));
    return pat;
  }

  function drawBiomeLayers(c, ox, oy) {
    const layers = new Map();
    function setWeight(key, index, alpha) {
      if (!layers.has(key)) layers.set(key, weightsCtx.createImageData(gridSize, gridSize));
      layers.get(key).data[index] = alpha;
    }
    for (let j = 0; j < gridSize; j++) for (let i = 0; i < gridSize; i++) {
      const sample = sampleBiomeBlend(ox + i * blendStep, oy + j * blendStep);
      const idx = (j * gridSize + i) * 4 + 3;
      const alpha = Math.round(sample.weight * 255);
      setWeight(sample.primary, idx, 255 - alpha);
      if (alpha) setWeight(sample.secondary, idx, alpha);
    }
    c.save();
    for (const [key, weights] of layers) {
      if (layers.size === 1) {
        c.fillStyle = terrainFill(c, key, ox, oy);
        c.fillRect(0, 0, CS, CS);
        break;
      }
      weightsCtx.putImageData(weights, 0, 0);
      layerCtx.globalCompositeOperation = 'copy';
      layerCtx.drawImage(weightsCanvas, -blendStep / 2, -blendStep / 2, CS + blendStep, CS + blendStep);
      layerCtx.globalCompositeOperation = 'source-in';
      layerCtx.fillStyle = terrainFill(layerCtx, key, ox, oy);
      layerCtx.fillRect(0, 0, CS, CS);
      c.globalCompositeOperation = 'lighter';
      c.drawImage(layerCanvas, 0, 0);
    }
    c.restore();
  }

  function bakeChunkTerrain(ch) {
    const wd = RPG.worldData;
    const ox = ch.ox, oy = ch.oy;
    let entry = chunkCache.get(ch.key);
    const cv = entry ? entry.canvas : document.createElement('canvas');
    if (!entry) cv.width = cv.height = CS;
    const c = cv.getContext('2d');
    c.clearRect(0, 0, CS, CS);
    drawBiomeLayers(c, ox, oy);
    // 3. 極速無縫泥土小徑（直接以 dirt.jpg CanvasPattern 雙層柔邊筆劃繪製，比逐點蓋章快 50 倍且無顆粒感！）
    if (wd) {
      const dirtFill = terrainFill(c, 'dirt', ox, oy);

      const drawTrailGroup = (trails, outerW, innerW, outerAlpha, innerAlpha, dashed) => {
        c.save();
        c.lineCap = 'round';
        c.lineJoin = 'round';
        c.strokeStyle = dirtFill;
        for (let t = 0; t < trails.length; t++) {
          const pts = trails[t];
          if (!pts || pts.length < 2) continue;
          // 快速包圍盒過濾：不經過本 Chunk 的路線直接略過
          let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
          for (let i = 0; i < pts.length; i++) {
            if (pts[i][0] < minX) minX = pts[i][0];
            if (pts[i][0] > maxX) maxX = pts[i][0];
            if (pts[i][1] < minY) minY = pts[i][1];
            if (pts[i][1] > maxY) maxY = pts[i][1];
          }
          const pad = outerW + 20;
          if (maxX < ox - pad || minX > ox + CS + pad || maxY < oy - pad || minY > oy + CS + pad) continue;

          traceTrail(c, pts, ox, oy, 1);

          if (dashed) c.setLineDash([42, 26]);
          c.globalAlpha = outerAlpha;
          c.lineWidth = outerW;
          c.stroke();

          c.globalAlpha = innerAlpha;
          c.lineWidth = innerW;
          c.stroke();
          if (dashed) c.setLineDash([]);
        }
        c.restore();
      };

      drawTrailGroup(wd.MAIN_TRAILS, 64, 42, 0.40, 0.86, false);
      drawTrailGroup(wd.SIDE_TRAILS, 44, 28, 0.30, 0.62, true);

      // 4. 聚落暖石板廣場（柔邊滲入草地）
      const settlements = RPG.world ? RPG.world.getAllSettlements() : (wd.SETTLEMENTS || []);
      for (let i = 0; i < settlements.length; i++) {
        const s = settlements[i];
        const sr = s.radius * 0.94;
        if (s.x + sr < ox - 40 || s.x - sr > ox + CS + 40 || s.y + sr < oy - 40 || s.y - sr > oy + CS + 40) continue;
        splatTexture(c, s.x, s.y, s.x - ox, s.y - oy, sr, 'plaza', 0.94);
        splatTexture(c, s.x, s.y, s.x - ox, s.y - oy, sr * 0.72, 'plaza', 0.78);
      }
    }

    // 5. 微量地面碎石點綴
    const h = RPG.noise.hash2D;
    for (let i = 0; i < 12; i++) {
      const lx = 18 + h(ch.cx * 29 + i, ch.cy * 13, 501) * (CS - 36);
      const ly = 18 + h(ch.cx * 11, ch.cy * 29 + i, 509) * (CS - 36);
      const r = 1.5 + h(i, ch.cx + ch.cy, 521) * 2.0;
      c.fillStyle = (i % 2 === 0) ? 'rgba(255,248,225,0.13)' : 'rgba(18,24,18,0.14)';
      c.beginPath(); c.arc(lx, ly, r, 0, Math.PI * 2); c.fill();
    }

    if (entry) {
      chunkCache.delete(ch.key);
      entry.version = terrainAssetVersion;
      chunkCache.set(ch.key, entry);
    } else {
      if (chunkCache.size >= MAX_CACHED_CHUNKS) {
        const oldestKey = chunkCache.keys().next().value;
        chunkCache.delete(oldestKey);
      }
      entry = { canvas: cv, version: terrainAssetVersion };
      chunkCache.set(ch.key, entry);
    }
    bakesThisFrame++;
    return cv;
  }

  // 分幀取得 Chunk 離屏地表：若本幀已達烘培預算，暫返舊版快取或 null（由呼叫端用 0.1ms 無縫底紋順暢頂替 1 幀）
  function getChunkTerrainCanvas(ch, allowBake) {
    const entry = chunkCache.get(ch.key);
    if (entry) {
      // 真 LRU 提升最近使用順序
      chunkCache.delete(ch.key);
      chunkCache.set(ch.key, entry);
      if (entry.version === terrainAssetVersion) return entry.canvas;
      if (allowBake !== false && bakesThisFrame < MAX_BAKES_PER_FRAME) {
        return bakeChunkTerrain(ch);
      }
      return entry.canvas; // 先用舊版頂著，下幀自動無縫更新！
    }
    if (allowBake !== false && bakesThisFrame < MAX_BAKES_PER_FRAME) {
      return bakeChunkTerrain(ch);
    }
    return null;
  }

  // 在閒置幀預先烘培 1 塊視野外的相鄰 Chunk，玩家走到邊界前早已準備好（0ms 卡頓！）
  function prebakeOneAhead(activeChunks, px, py) {
    if (bakesThisFrame >= MAX_BAKES_PER_FRAME) return;
    let bestCh = null, bestD = Infinity;
    const CS = RPG.config.CHUNK_SIZE;
    for (let i = 0; i < activeChunks.length; i++) {
      const ch = activeChunks[i];
      if (ch.biome === 'ocean') continue;
      const ent = chunkCache.get(ch.key);
      if (ent && ent.version === terrainAssetVersion) continue;
      const d = Math.hypot(ch.ox + CS / 2 - px, ch.oy + CS / 2 - py);
      if (d < bestD) { bestD = d; bestCh = ch; }
    }
    if (bestCh) bakeChunkTerrain(bestCh);
  }

  // 只將轉彎處略作圓角，避免彎道切過牆角或脫離道路加速範圍。
  function traceTrail(c, pts, ox, oy, scale) {
    c.beginPath();
    c.moveTo((pts[0][0] - ox) * scale, (pts[0][1] - oy) * scale);
    for (let i = 1; i < pts.length - 1; i++) {
      const [x, y] = pts[i];
      const from = pts[i - 1], to = pts[i + 1];
      const a = Math.min(0.5, 48 / Math.hypot(from[0] - x, from[1] - y));
      const b = Math.min(0.5, 48 / Math.hypot(to[0] - x, to[1] - y));
      c.lineTo((x - ox + (from[0] - x) * a) * scale, (y - oy + (from[1] - y) * a) * scale);
      c.quadraticCurveTo((x - ox) * scale, (y - oy) * scale,
        (x - ox + (to[0] - x) * b) * scale, (y - oy + (to[1] - y) * b) * scale);
    }
    const last = pts[pts.length - 1];
    c.lineTo((last[0] - ox) * scale, (last[1] - oy) * scale);
  }

  function resolvePropAssetKey(prop) {
    if (prop._assetKey) return prop._assetKey;
    const b = prop.biome || 'meadow';
    let key = 'tree_oak';
    if (prop.kind === 'ruin_wall') key = 'ruin_wall';
    else if (prop.kind === 'bush') {
      const blend = sampleBiomeBlend(prop.x, prop.y);
      if (b === 'tundra' || blend.secondary === 'tundra') key = 'bush_snow';
      else if (b === 'desert' || b === 'deep_desert' || b === 'wasteland' || blend.secondary === 'desert') key = 'bush_dry';
      else key = 'bush_flower';
    } else if (prop.kind === 'rock') {
      if (b === 'tundra') key = 'rock_ice';
      else if (b === 'desert' || b === 'deep_desert' || b === 'pirate_isle') key = 'rock_desert';
      else if (b === 'volcano' || b === 'island_abyss') key = 'rock_volcano';
      else if (b === 'ruins' || b === 'island_star' || b === 'island_void') key = 'ruin_wall';
      else key = 'rock_moss';
    } else {
      const blend = sampleBiomeBlend(prop.x, prop.y);
      if (b === 'tundra') {
        key = (blend.secondary && blend.secondary !== 'tundra' && blend.weight > 0.16) ? 'tree_half_snow' : 'tree_snow';
      } else if (blend.secondary === 'tundra' && blend.weight > 0.14) {
        key = 'tree_half_snow';
      } else if (b === 'desert' || b === 'deep_desert') key = 'cactus';
      else if (b === 'swamp' || b === 'wasteland' || b === 'ghost_reef' || b === 'volcano' || b === 'island_void' || b === 'island_abyss') key = 'tree_swamp';
      else if (b === 'forest' || b === 'hills') key = 'tree_pine';
      else key = 'tree_oak';
    }
    prop._assetKey = key;
    return key;
  }

  function getStats() {
    return {
      terrainLoaded: loadedTerrainCount,
      terrainTotal: TERRAIN_KEYS.length,
      propsLoaded: loadedPropCount,
      propsTotal: PROP_KEYS.length,
      cachedChunks: chunkCache.size,
      assetVersion: terrainAssetVersion
    };
  }

  function getAssetVersion() {
    return terrainAssetVersion;
  }

  RPG.mapAssets = {
    traceTrail,
    beginFrame,
    preloadAssets,
    getTerrainRec,
    getMainPattern,
    getPropImg,
    sampleBiomeBlend,
    getChunkTerrainCanvas,
    prebakeOneAhead,
    resolvePropAssetKey,
    getAssetVersion,
    getStats
  };
})(window.RPG = window.RPG || {});
