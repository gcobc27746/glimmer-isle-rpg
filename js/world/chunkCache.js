(function (RPG) {
  'use strict';

  // 手繪無縫地磚與透明造景物件載入器 + Chunk 512×512 離屏平滑過渡快取（100% 離線 file:// 相容）
  const TERRAIN_BASE = 'assets/terrain/';
  const PROP_BASE = 'assets/props/';
  const CACHE_TAG = '?v=1.6.0';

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

  // 可重複使用之柔邊羽化筆刷離屏畫布（零逐像素迴圈，單一 Chunk 烘培 < 2ms）
  const BRUSH_SZ = 128;
  const brushCanvas = document.createElement('canvas');
  brushCanvas.width = BRUSH_SZ;
  brushCanvas.height = BRUSH_SZ;
  const brushCtx = brushCanvas.getContext('2d');

  // 預製圓形柔邊遮罩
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

  // Chunk 離屏地表快取（LRU 上限 42 塊以節省手機記憶體）
  const chunkCache = new Map();
  const MAX_CACHED_CHUNKS = 42;

  function preloadAssets() {
    TERRAIN_KEYS.forEach(k => {
      if (terrainImgs[k]) return;
      const img = new Image();
      const rec = { key: k, img, loaded: false, failed: false, pattern: null };
      img.onload = function () {
        rec.loaded = true;
        loadedTerrainCount++;
        terrainAssetVersion++;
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

  // 平滑 2D 噪點（純確定性，供有機生態邊界與斑塊羽化使用）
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

  // 計算任意世界座標的「主生態＋次要過渡生態權重」（具低頻有機曲線擾動）
  function sampleBiomeBlend(wx, wy) {
    const wd = RPG.worldData;
    if (!wd) return { primary: 'meadow', secondary: null, weight: 0 };
    const isl = RPG.terrain ? RPG.terrain.getIslandAt(wx, wy) : null;
    if (isl) return { primary: isl.biome || 'meadow', secondary: null, weight: 0 };

    // 施加低頻有機扭曲，讓生態交界呈現自然蜿蜒曲線而非幾何圓弧或直線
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
    // 過渡帶寬度（歸一化差值 <= 0.24 約對應 220~340px 柔邊混合帶）
    const band = 0.24;
    if (diff >= band) return { primary: b1.biome, secondary: null, weight: 0 };

    const baseW = (1 - diff / band) * 0.54;
    const blotch = (smoothNoise2D(wx * 0.0095, wy * 0.0095, 97) - 0.5) * 0.42;
    const w = Math.max(0, Math.min(0.88, baseW + blotch));
    return { primary: b1.biome, secondary: b2.biome, weight: w };
  }

  // 在目標畫布以世界對齊的無縫材質打上一筆柔邊羽化斑塊
  function splatTexture(targetCtx, worldX, worldY, localX, localY, rad, texKey, alpha) {
    if (alpha <= 0.02) return;
    const rec = getTerrainRec(texKey);
    const BIOMES = RPG.config.BIOMES;
    const fallbackCol = texKey === 'dirt' ? '#a08256' : (texKey === 'plaza' ? '#b3a388' : ((BIOMES[texKey] || BIOMES.meadow).bg));

    brushCtx.save();
    brushCtx.globalCompositeOperation = 'source-over';
    brushCtx.clearRect(0, 0, BRUSH_SZ, BRUSH_SZ);
    if (rec && rec.loaded && !rec.failed) {
      if (!rec.pattern) rec.pattern = brushCtx.createPattern(rec.img, 'repeat');
      const scale = (rad * 2) / BRUSH_SZ;
      // 鎖定世界像素對齊（正模數處理負座標，確保相鄰 Chunk 與重複筆刷完全無縫）
      const modX = (((worldX - rad) % 256) + 256) % 256;
      const modY = (((worldY - rad) % 256) + 256) % 256;
      const patOffX = -modX / scale;
      const patOffY = -modY / scale;
      brushCtx.save();
      brushCtx.translate(patOffX, patOffY);
      brushCtx.scale(1 / scale, 1 / scale);
      brushCtx.fillStyle = rec.pattern;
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

  // 烘培單一 512×512 Chunk 離屏地表（含無縫底紋＋噪點柔邊生態過渡＋羽化泥土小徑＋聚落暖石板廣場）
  function bakeChunkTerrain(ch) {
    const CS = RPG.config.CHUNK_SIZE;
    const BIOMES = RPG.config.BIOMES;
    const wd = RPG.worldData;
    const ox = ch.ox, oy = ch.oy;

    let entry = chunkCache.get(ch.key);
    let cv, c;
    if (entry) {
      cv = entry.canvas;
      c = cv.getContext('2d');
      c.clearRect(0, 0, CS, CS);
    } else {
      cv = document.createElement('canvas');
      cv.width = CS;
      cv.height = CS;
      c = cv.getContext('2d');
    }

    // 1. 鋪滿主生態無縫手繪底紋（世界座標鎖定對齊）
    const baseBiome = (ch.biome === 'ocean') ? 'meadow' : (ch.biome || 'meadow');
    const baseRec = getTerrainRec(baseBiome);
    if (baseRec && baseRec.loaded && !baseRec.failed) {
      const pat = c.createPattern(baseRec.img, 'repeat');
      c.save();
      c.translate(-(ox % 256), -(oy % 256));
      c.fillStyle = pat;
      c.fillRect((ox % 256) - 256, (oy % 256) - 256, CS + 512, CS + 512);
      c.restore();
    } else {
      c.fillStyle = (BIOMES[baseBiome] || BIOMES.meadow).bg;
      c.fillRect(0, 0, CS, CS);
    }

    // 2. 8×8 子網格採樣連續生態權重：在交界帶以柔邊斑塊無縫疊加相鄰生態手繪紋理！
    const step = 64;
    for (let gy = -step; gy <= CS + step; gy += step) {
      for (let gx = -step; gx <= CS + step; gx += step) {
        const wx = ox + gx, wy = oy + gy;
        const sample = sampleBiomeBlend(wx, wy);
        // 若該點主生態與本 Chunk 預設生態不同（例如曲線切入），直接高權重鋪蓋
        if (sample.primary !== baseBiome && sample.primary !== 'ocean') {
          splatTexture(c, wx, wy, gx, gy, 74, sample.primary, 0.92);
        }
        // 若處於兩生態交界過渡帶，疊加柔邊斑塊（雪斑／黃沙紋／苔原）
        if (sample.secondary && sample.secondary !== 'ocean' && sample.weight > 0.06) {
          const jx = (smoothNoise2D(wx * 0.02, wy * 0.02, 211) - 0.5) * 26;
          const jy = (smoothNoise2D(wx * 0.02, wy * 0.02, 223) - 0.5) * 26;
          const rJit = 56 + smoothNoise2D(wx * 0.015, wy * 0.015, 229) * 34;
          splatTexture(c, wx + jx, wy + jy, gx + jx, gy + jy, rJit, sample.secondary, sample.weight);
        }
      }
    }

    // 3. 自然羽化踩踏泥土小徑（取代生硬虛線馬路！）
    if (wd) {
      const stampTrailList = (trails, baseRad, baseAlpha, broken) => {
        for (let t = 0; t < trails.length; t++) {
          const pts = trails[t];
          if (!pts || pts.length < 2) continue;
          // 建立平順中點折線
          for (let i = 0; i < pts.length - 1; i++) {
            const x1 = pts[i][0], y1 = pts[i][1], x2 = pts[i + 1][0], y2 = pts[i + 1][1];
            const pad = baseRad + 40;
            if (Math.max(x1, x2) < ox - pad || Math.min(x1, x2) > ox + CS + pad ||
                Math.max(y1, y2) < oy - pad || Math.min(y1, y2) > oy + CS + pad) continue;
            const segLen = Math.hypot(x2 - x1, y2 - y1);
            const steps = Math.max(1, Math.ceil(segLen / 22));
            for (let s = 0; s <= steps; s++) {
              const u = s / steps;
              const wx = x1 + (x2 - x1) * u;
              const wy = y1 + (y2 - y1) * u;
              if (wx < ox - pad || wx > ox + CS + pad || wy < oy - pad || wy > oy + CS + pad) continue;
              const wob = (smoothNoise2D(wx * 0.014, wy * 0.014, 307) - 0.5) * 16;
              const nBreak = broken ? smoothNoise2D(wx * 0.012, wy * 0.012, 317) : 1.0;
              if (broken && nBreak < 0.36) continue;
              const rad = baseRad * (0.84 + smoothNoise2D(wx * 0.02, wy * 0.02, 331) * 0.34);
              const al = baseAlpha * (broken ? (0.55 + nBreak * 0.45) : 1.0);
              splatTexture(c, wx + wob, wy - wob * 0.6, (wx + wob) - ox, (wy - wob * 0.6) - oy, rad, 'dirt', al);
            }
          }
        }
      };
      stampTrailList(wd.MAIN_TRAILS, 34, 0.86, false);
      stampTrailList(wd.SIDE_TRAILS, 24, 0.64, true);

      // 4. 聚落暖石板廣場（柔邊滲入草地，邊緣不僵硬）
      const settlements = RPG.world ? RPG.world.getAllSettlements() : (wd.SETTLEMENTS || []);
      for (let i = 0; i < settlements.length; i++) {
        const s = settlements[i];
        const sr = s.radius * 0.94;
        if (s.x + sr < ox - 40 || s.x - sr > ox + CS + 40 || s.y + sr < oy - 40 || s.y - sr > oy + CS + 40) continue;
        // 中心主石板＋外環柔邊微擴
        splatTexture(c, s.x, s.y, s.x - ox, s.y - oy, sr, 'plaza', 0.94);
        splatTexture(c, s.x, s.y, s.x - ox, s.y - oy, sr * 0.72, 'plaza', 0.78);
      }
    }

    // 5. 微量地面碎石與草點細節（增加手工自然感，不干擾戰場視線）
    const h = RPG.noise.hash2D;
    for (let i = 0; i < 16; i++) {
      const lx = 18 + h(ch.cx * 29 + i, ch.cy * 13, 501) * (CS - 36);
      const ly = 18 + h(ch.cx * 11, ch.cy * 29 + i, 509) * (CS - 36);
      const r = 1.6 + h(i, ch.cx + ch.cy, 521) * 2.2;
      c.fillStyle = (i % 2 === 0) ? 'rgba(255,248,225,0.14)' : 'rgba(18,24,18,0.16)';
      c.beginPath(); c.arc(lx, ly, r, 0, Math.PI * 2); c.fill();
    }

    if (!entry) {
      if (chunkCache.size >= MAX_CACHED_CHUNKS) {
        const oldestKey = chunkCache.keys().next().value;
        chunkCache.delete(oldestKey);
      }
      entry = { canvas: cv, version: terrainAssetVersion };
      chunkCache.set(ch.key, entry);
    } else {
      entry.version = terrainAssetVersion;
    }
    return cv;
  }

  function getChunkTerrainCanvas(ch) {
    const entry = chunkCache.get(ch.key);
    if (entry && entry.version === terrainAssetVersion) {
      return entry.canvas;
    }
    return bakeChunkTerrain(ch);
  }

  // 依座標與生態過渡帶挑選最自然的手繪 Prop 圖片（實現雪地↔草原半覆雪松樹、砂石↔沙漠枯灌木！）
  function resolvePropAssetKey(prop) {
    const b = prop.biome || 'meadow';
    if (prop.kind === 'ruin_wall') return 'ruin_wall';
    if (prop.kind === 'bush') {
      const blend = sampleBiomeBlend(prop.x, prop.y);
      if (b === 'tundra' || blend.secondary === 'tundra') return 'bush_snow';
      if (b === 'desert' || b === 'deep_desert' || b === 'wasteland' || blend.secondary === 'desert') return 'bush_dry';
      return 'bush_flower';
    }
    if (prop.kind === 'rock') {
      if (b === 'tundra') return 'rock_ice';
      if (b === 'desert' || b === 'deep_desert' || b === 'pirate_isle') return 'rock_desert';
      if (b === 'volcano' || b === 'island_abyss') return 'rock_volcano';
      if (b === 'ruins' || b === 'island_star' || b === 'island_void') return 'ruin_wall';
      return 'rock_moss';
    }
    // 樹木（含生態交界帶過渡半覆雪松樹！）
    const blend = sampleBiomeBlend(prop.x, prop.y);
    if (b === 'tundra') {
      return (blend.secondary && blend.secondary !== 'tundra' && blend.weight > 0.16) ? 'tree_half_snow' : 'tree_snow';
    }
    if (blend.secondary === 'tundra' && blend.weight > 0.14) {
      return 'tree_half_snow';
    }
    if (b === 'desert' || b === 'deep_desert') return 'cactus';
    if (b === 'swamp' || b === 'wasteland' || b === 'ghost_reef' || b === 'volcano' || b === 'island_void' || b === 'island_abyss') return 'tree_swamp';
    if (b === 'forest' || b === 'hills') return 'tree_pine';
    return 'tree_oak';
  }

  function getStats() {
    return {
      terrainLoaded: loadedTerrainCount,
      terrainTotal: TERRAIN_KEYS.length,
      propsLoaded: loadedPropCount,
      propsTotal: PROP_KEYS.length,
      cachedChunks: chunkCache.size
    };
  }

  RPG.mapAssets = {
    preloadAssets,
    getTerrainRec,
    getPropImg,
    sampleBiomeBlend,
    getChunkTerrainCanvas,
    resolvePropAssetKey,
    getStats
  };
})(window.RPG = window.RPG || {});
