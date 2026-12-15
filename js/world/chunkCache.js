(function (RPG) {
  'use strict';

  // 地表與造景素材在本機檔案和網頁中共用同一條繪製路徑。
  const TERRAIN_BASE = 'assets/terrain/';
  const PROP_BASE = 'assets/props/';
  const CACHE_TAG = '?v=' + document.querySelector('meta[name="app-version"]').content.replace(/^v/, '');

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

  // 限制離屏畫布的常駐記憶體，將最舊的畫布直接回收重用。
  const chunkCache = new Map();
  let cacheLimit = 32;
  let bakesThisFrame = 0;

  // 草地等材質每半張都有拼貼邊。沿兩軸分別以錯開四分之一週期的紋理蓋過接縫。
  // 只在首次使用時建立，不需要讀取跨來源像素。石板刻意保留磚縫。
  function seamlessTile(img) {
    const n = img.naturalWidth;
    if (n !== img.naturalHeight || n % 4) return img;
    const period = n / 2;
    let source = img;
    for (const vertical of [false, true]) {
      const tile = document.createElement('canvas');
      tile.width = tile.height = n;
      const c = tile.getContext('2d');
      c.drawImage(source, 0, 0);
      for (let i = 0; i < n; i++) {
        const d = Math.min(i % period + 0.5, period - i % period - 0.5);
        if (d >= 22) continue;
        c.globalAlpha = RPG.noise.smoothstep(1 - d / 22);
        const offset = (i + n / 4) % n;
        if (vertical) c.drawImage(source, 0, offset, n, 1, 0, i, n, 1);
        else c.drawImage(source, offset, 0, 1, n, i, 0, 1, n);
      }
      source = tile;
    }
    return source;
  }

  const mainPatterns = new WeakMap();
  function getMainPattern(ctx, key, scale = 1) {
    const rec = getTerrainRec(key);
    if (!rec || !rec.loaded || rec.failed) return null;
    let map = mainPatterns.get(ctx);
    if (!map) { map = {}; mainPatterns.set(ctx, map); }
    const id = rec.key + '@' + scale;
    if (!map[id]) {
      rec.tile ??= key === 'plaza' || key === 'ruins' ? rec.img : seamlessTile(rec.img);
      let tile = rec.tile;
      // 先縮放一張地磚再重複，避免 WebKit 每次填滿畫布時重新縮放整層。
      if (scale !== 1) {
        tile = document.createElement('canvas');
        tile.width = tile.height = Math.max(1, Math.round(rec.tile.width * scale));
        tile.getContext('2d').drawImage(rec.tile, 0, 0, tile.width, tile.height);
      }
      map[id] = ctx.createPattern(tile, 'repeat');
    }
    return map[id];
  }

  function beginFrame() {
    bakesThisFrame = 0;
    // 4K 等大視窗需要容納整個可見範圍，避免同一幀內反覆淘汰。
    const cols = Math.ceil(RPG.state.viewW / CS) + 1;
    const rows = Math.ceil(RPG.state.viewH / CS) + 1;
    cacheLimit = Math.max(32, cols * rows + 4);
  }

  function preloadAssets() {
    TERRAIN_KEYS.forEach(k => {
      if (terrainImgs[k]) return;
      const img = new Image();
      const rec = { key: k, img, loaded: false, failed: false };
      img.onload = function () {
        rec.loaded = true;
        loadedTerrainCount++;
        terrainAssetVersion++;
        for (const entry of chunkCache.values()) {
          if (entry.pending.has(k)) entry.dirty = true;
        }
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

  // 混合半徑用各區域的相對距離表示。所有相近的地貌都參與，三岔邊界不會突然換掉第二種材質。
  const CS = RPG.config.CHUNK_SIZE;
  const step = 20, side = CS / step + 1;
  const detailStep = 8, detailSide = CS / detailStep + 1;
  const band = 0.3;
  const biomeOrder = [...RPG.worldData.REGIONS, ...RPG.worldData.ISLANDS].map(r => r.biome);

  function biomeWeights(x, y, mainlandOnly = false) {
    const island = !mainlandOnly && RPG.terrain.getIslandAt(x, y, -32);
    if (island) return [{ key: island.biome, weight: 1 }];
    const noise = RPG.noise.fbm2D;
    const wx = x + (noise(x / 245, y / 245, 17) - 0.5) * 170;
    const wy = y + (noise(x / 245, y / 245, 53) - 0.5) * 170;
    const regions = RPG.worldData.REGIONS;
    const distances = [];
    let nearest = Infinity;
    for (const r of regions) {
      const d = Math.sqrt((wx - r.x) ** 2 + (wy - r.y) ** 2) / r.r;
      distances.push(d);
      nearest = Math.min(nearest, d);
    }
    const weights = [];
    let sum = 0;
    for (let i = 0; i < regions.length; i++) {
      const t = 1 - (distances[i] - nearest) / band;
      if (t <= 0) continue;
      const weight = t * t;
      weights.push({ key: regions[i].biome, weight });
      sum += weight;
    }
    for (const w of weights) w.weight /= sum;
    return weights;
  }

  function sampleBiomeBlend(x, y) {
    const sorted = biomeWeights(x, y).sort((a, b) => b.weight - a.weight);
    return { primary: sorted[0].key, secondary: sorted[1]?.key || null, weight: sorted[1]?.weight || 0 };
  }

  const atlasSide = CS / 4 + 1;
  const makeGrid = n => ({ n, alpha: new Uint8ClampedArray(n * n) });

  // 只讀取小張地磚一次。地形、道路、石板各自保有權重，直到整塊像素完成。
  function tilePixels(rec, scale) {
    rec.pixels ??= new Map();
    if (!rec.pixels.has(scale)) {
      const cv = document.createElement('canvas');
      cv.width = cv.height = Math.max(1, Math.round(rec.img.naturalWidth * scale));
      const c = cv.getContext('2d', { willReadFrequently: true });
      c.fillStyle = getMainPattern(c, rec.key, scale);
      c.fillRect(0, 0, cv.width, cv.height);
      const tile = c.getImageData(0, 0, cv.width, cv.height);
      if (!tile.data[3]) return null;
      rec.pixels.set(scale, tile);
    }
    return rec.pixels.get(scale);
  }

  // 先填一張地磚的範圍，再成列複製，避免底層逐像素混色。
  function fillPixels(dst, tile, ox, oy) {
    const w = tile.width;
    const x = ((ox % w) + w) % w, y = ((oy % w) + w) % w;
    const src = new Uint32Array(tile.data.buffer);
    const out = new Uint32Array(dst.buffer);
    if (w === 1) { out.fill(src[0]); return; }
    for (let j = 0; j < Math.min(w, CS); j++) {
      const start = (j + y) % w * w;
      const row = j * CS;
      const first = Math.min(w - x, CS);
      out.set(src.subarray(start + x, start + x + first), row);
      for (let i = first; i < CS; i += w) {
        out.set(src.subarray(start, start + Math.min(w, CS - i)), row + i);
      }
    }
    for (let i = w; i < CS; i += w) out.copyWithin(i * CS, 0, Math.min(w, CS - i) * CS);
  }

  // 每格以四角的權重做雙線性內插，略過空格。底層已不透明，僅需混合 RGB。
  function mixPixels(dst, tile, grid, ox, oy) {
    const src = tile.data, w = tile.width;
    const src32 = new Uint32Array(src.buffer), dst32 = new Uint32Array(dst.buffer);
    const col = ((ox % w) + w) % w, row = ((oy % w) + w) % w;
    const { n, alpha } = grid;
    const step = CS / (n - 1);
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
      const k = j * n + i;
      const a = alpha[k], b = alpha[k + 1], c = alpha[k + n], d = alpha[k + n + 1];
      if (!(a || b || c || d)) continue;
      const x0 = i * step, x1 = x0 + step;
      if (a + b + c + d === 1020) {
        for (let y = j * step; y < (j + 1) * step; y++) {
          const start = ((y + row) % w) * w;
          let tx = (col + x0) % w;
          for (let x = x0; x < x1; x++) {
            dst32[y * CS + x] = src32[start + tx];
            if (++tx === w) tx = 0;
          }
        }
        continue;
      }
      for (let y = j * step; y < (j + 1) * step; y++) {
        const v = (y - j * step + 0.5) / step;
        const left = a + (c - a) * v, right = b + (d - b) * v;
        const slope = (right - left) * 256 / (step * 255);
        let opacity = left * 256 / 255 + slope * 0.5 + 0.5;
        const start = ((y + row) % w) * w;
        let tx = (col + x0) % w;
        let out = (y * CS + x0) * 4;
        for (let x = x0; x < x1; x++, out += 4, opacity += slope) {
          const p = (start + tx) * 4;
          const t = opacity | 0;
          dst[out] += ((src[p] - dst[out]) * t + 128) >> 8;
          dst[out + 1] += ((src[p + 1] - dst[out + 1]) * t + 128) >> 8;
          dst[out + 2] += ((src[p + 2] - dst[out + 2]) * t + 128) >> 8;
          if (++tx === w) tx = 0;
        }
      }
    }
  }

  // file:// 等環境可能禁止讀回圖片。此時每層使用獨立且只寫一次的遮罩。
  function paintIsolated(c, layers, ox, oy) {
    for (const { key, scale, grid, color } of layers) {
      const dest = grid ? document.createElement('canvas') : c.canvas;
      if (grid) dest.width = dest.height = CS;
      const ctx = dest.getContext('2d');
      ctx.save();
      ctx.translate(-ox, -oy);
      ctx.fillStyle = getMainPattern(ctx, key, scale) || color;
      ctx.fillRect(ox, oy, CS, CS);
      ctx.restore();
      if (!grid) continue;
      const mask = document.createElement('canvas');
      mask.width = mask.height = grid.n;
      const weights = new ImageData(grid.n, grid.n);
      for (let i = 0; i < grid.alpha.length; i++) weights.data[i * 4 + 3] = grid.alpha[i];
      mask.getContext('2d').putImageData(weights, 0, 0);
      const step = CS / (grid.n - 1);
      ctx.globalCompositeOperation = 'destination-in';
      ctx.drawImage(mask, -step / 2, -step / 2, CS + step, CS + step);
      c.drawImage(dest, 0, 0);
    }
  }

  let canReadPixels = true;
  function paintTerrain(c, layers, ox, oy, pending) {
    for (const layer of layers) {
      const { key, scale } = layer;
      const rec = getTerrainRec(key);
      layer.color = key === 'dirt' ? '#9c7c50' : key === 'plaza' ? '#b3a388' : RPG.config.BIOMES[key].bg;
      if (!rec?.loaded) {
        pending?.add(key);
        const rgb = parseInt(layer.color.slice(1), 16);
        layer.tile = { width: 1, data: new Uint8ClampedArray([rgb >> 16, (rgb >> 8) & 255, rgb & 255, 255]) };
      } else if (canReadPixels) {
        try {
          layer.tile = tilePixels(rec, scale);
          if (!layer.tile) canReadPixels = false;
        } catch (e) {
          if (e.name !== 'SecurityError') throw e;
          canReadPixels = false;
        }
      }
    }
    if (!canReadPixels) return paintIsolated(c, layers, ox, oy);
    const frame = c.createImageData(CS, CS);
    const dst = new Uint8Array(frame.data.buffer);
    for (const { tile, grid } of layers) {
      if (grid) mixPixels(dst, tile, grid, ox, oy);
      else fillPixels(dst, tile, ox, oy);
    }
    c.putImageData(frame, 0, 0);
  }

  // 相鄰塊共用最外圈樣點和固定圖層順序。全圖也以相同世界座標取樣。
  function drawBiomeLayers(c, ox, oy, mapScale = 1, pending) {
    const layers = new Map();
    const n = mapScale === 1 ? side : atlasSide;
    const stride = CS / (n - 1) / mapScale;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const samples = biomeWeights(ox + i * stride, oy + j * stride, mapScale !== 1);
      const idx = j * n + i;
      // 一般 source-over 疊色時，將絕對權重換算為相對於下方所有圖層的透明度。
      let sum = 0;
      for (const { key, weight } of samples) {
        sum += weight;
        if (!layers.has(key)) layers.set(key, makeGrid(n));
        layers.get(key).alpha[idx] = Math.round(255 * weight / sum);
      }
    }
    const scale = mapScale === 1 ? 1 : 3.2 * mapScale;
    const stack = [];
    for (const key of biomeOrder) {
      if (!layers.has(key)) continue;
      stack.push({ key, scale, grid: stack.length ? layers.get(key) : null });
    }
    if (mapScale === 1) appendPaths(stack, ox, oy);
    paintTerrain(c, stack, Math.round(ox * mapScale), Math.round(oy * mapScale), pending);
  }

  // 只取樣與本塊相交的路段或廣場。路緣的磨損與草地缺口使用世界座標，
  // 在區塊交界或道路交叉處都維持同一寬度與濃度。
  function appendPaths(stack, ox, oy) {
    const wd = RPG.worldData;
    const noise = RPG.noise.valueNoise2D;
    let dirt, stone;
    function paint(bounds, opacity, plaza = false) {
      const [left, top, right, bottom] = bounds;
      if (right < ox || left > ox + CS || bottom < oy || top > oy + CS) return;
      const i0 = Math.max(0, Math.ceil((left - ox) / detailStep));
      const j0 = Math.max(0, Math.ceil((top - oy) / detailStep));
      const i1 = Math.min(detailSide - 1, Math.floor((right - ox) / detailStep));
      const j1 = Math.min(detailSide - 1, Math.floor((bottom - oy) / detailStep));
      const grid = plaza ? (stone ??= makeGrid(detailSide))
        : (dirt ??= makeGrid(detailSide));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = ox + i * detailStep, y = oy + j * detailStep;
        const idx = j * detailSide + i;
        grid.alpha[idx] = Math.max(grid.alpha[idx], opacity(x, y) * 255);
      }
    }
    function fade(distance, inner, outer) {
      return RPG.noise.smoothstep(Math.max(0, Math.min(1, (outer - distance) / (outer - inner))));
    }
    function trail(points, width, strength) {
      const pad = width + 12;
      for (let i = 1; i < points.length; i++) {
        const [a, b] = points[i - 1], [u, v] = points[i];
        paint([Math.min(a, u) - pad, Math.min(b, v) - pad, Math.max(a, u) + pad, Math.max(b, v) + pad], (x, y) => {
          const d = RPG.terrain.distToSegment(x, y, a, b, u, v);
          if (d > pad) return 0;
          const wear = noise(x / 19, y / 19, 67);
          const edge = (noise(x / 64, y / 64, 101) - 0.5) * 12 + (wear - 0.5) * 10;
          return fade(d + edge, width * 0.3, width + 1) * strength * (0.78 + 0.22 * wear);
        });
      }
    }
    for (const route of wd.MAIN_TRAILS) trail(route, 36, 0.97);
    for (const route of wd.SIDE_TRAILS) trail(route, 28, 0.74);
    for (const route of wd.FOOTPATHS) {
      const [x, y] = route[0];
      trail([[x, y - 25], ...route], 21, 0.94);
    }
    for (const s of wd.SETTLEMENTS) {
      const r = s.radius;
      if (s.x + r < ox || s.y + r < oy || s.x - r > ox + CS || s.y - r > oy + CS) continue;
      const town = s.type === 'town', camp = s.type === 'camp';
      paint([s.x - r, s.y - r, s.x + r, s.y + r], (x, y) => {
        const dx = Math.abs(x - s.x), dy = Math.abs(y - s.y);
        const d = town ? Math.max(dx, dy) * 0.72 + Math.hypot(dx, dy) * 0.28 : Math.hypot(dx, dy * 1.08);
        const edge = (noise(x / 37, y / 37, 73) - 0.5) * 28 + (noise(x / 14, y / 14, 93) - 0.5) * 14;
        return fade(d + edge, r * 0.42, r * (town ? 0.68 : 0.74)) * (camp ? 0.86 : 0.96);
      }, !camp);
    }
    if (dirt) stack.push({ key: 'dirt', scale: 1, grid: dirt });
    if (stone) stack.push({ key: 'plaza', scale: 0.625, grid: stone });
  }

  function bakeChunkTerrain(ch) {
    const ox = ch.ox, oy = ch.oy;
    let entry = chunkCache.get(ch.key);
    if (!entry && chunkCache.size >= cacheLimit) {
      const oldest = chunkCache.keys().next().value;
      entry = chunkCache.get(oldest);
      chunkCache.delete(oldest);
    }
    const cv = entry ? entry.canvas : document.createElement('canvas');
    if (!entry) cv.width = cv.height = CS;
    const c = cv.getContext('2d', { alpha: false });
    const pendingTiles = new Set();
    drawBiomeLayers(c, ox, oy, 1, pendingTiles);

    // 5. 微量地面碎石點綴
    const h = RPG.noise.hash2D;
    for (let i = 0; i < 12; i++) {
      const lx = 18 + h(ch.cx * 29 + i, ch.cy * 13, 501) * (CS - 36);
      const ly = 18 + h(ch.cx * 11, ch.cy * 29 + i, 509) * (CS - 36);
      const r = 1.5 + h(i, ch.cx + ch.cy, 521) * 2.0;
      c.fillStyle = (i % 2 === 0) ? 'rgba(255,248,225,0.13)' : 'rgba(18,24,18,0.14)';
      c.beginPath(); c.arc(lx, ly, r, 0, Math.PI * 2); c.fill();
    }

    chunkCache.set(ch.key, { canvas: cv, pending: pendingTiles, dirty: false });
    bakesThisFrame++;
    return cv;
  }

  // 畫面內的區塊必須在同一幀使用同一套素材，避免等待時閃出整格單色底圖。
  function getChunkTerrainCanvas(ch, allowBake = true) {
    const entry = chunkCache.get(ch.key);
    if (entry) {
      chunkCache.delete(ch.key);
      chunkCache.set(ch.key, entry);
      if (!entry.dirty) return entry.canvas;
    }
    return allowBake ? bakeChunkTerrain(ch) : entry?.canvas;
  }

  // 平常移動時，每幀最多預先準備一塊視野外的地表。
  function prebakeOneAhead(activeChunks, px, py) {
    if (bakesThisFrame) return;
    let bestCh = null, bestD = Infinity;
    for (let i = 0; i < activeChunks.length; i++) {
      const ch = activeChunks[i];
      if (ch.biome === 'ocean') continue;
      const ent = chunkCache.get(ch.key);
      if (ent && !ent.dirty) continue;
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
    drawBiomeLayers,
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
