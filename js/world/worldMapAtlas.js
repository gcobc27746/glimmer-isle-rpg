(function (RPG) {
  'use strict';

  // 真實世界離屏彩繪地圖快取（由實際 worldMapData + sampleBiomeBlend + 手繪無縫地磚 1:1 烘培）
  // 同時供應「右上 HUD 小地圖」與「世界全圖彈窗」，100% 離線 file:// 相容（零 getImageData / toDataURL）
  const BOUNDS = {
    minX: -6200,
    maxX: 8200,
    minY: -7400,
    maxY: 4600
  };
  const WORLD_W = BOUNDS.maxX - BOUNDS.minX; // 14400
  const WORLD_H = BOUNDS.maxY - BOUNDS.minY; // 12000
  const SCALE = 0.1;                         // 1 px = 10 world units => 1440 × 1200
  const ATLAS_W = Math.round(WORLD_W * SCALE);
  const ATLAS_H = Math.round(WORLD_H * SCALE);

  let atlasCanvas = null;
  let bakedVersion = -1;
  let lastBakeTime = 0;

  // 專用柔邊紋理筆刷（48×48，快速且 100% file:// 安全）
  const BRUSH_SZ = 48;
  const brushCv = document.createElement('canvas');
  brushCv.width = BRUSH_SZ;
  brushCv.height = BRUSH_SZ;
  const brushCtx = brushCv.getContext('2d');

  const maskCv = document.createElement('canvas');
  maskCv.width = BRUSH_SZ;
  maskCv.height = BRUSH_SZ;
  const maskCtx = maskCv.getContext('2d');
  (function initMask() {
    const g = maskCtx.createRadialGradient(BRUSH_SZ / 2, BRUSH_SZ / 2, BRUSH_SZ * 0.12, BRUSH_SZ / 2, BRUSH_SZ / 2, BRUSH_SZ * 0.5);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(0.55, 'rgba(0,0,0,0.85)');
    g.addColorStop(0.84, 'rgba(0,0,0,0.32)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    maskCtx.fillStyle = g;
    maskCtx.fillRect(0, 0, BRUSH_SZ, BRUSH_SZ);
  })();

  const atlasPatterns = {};
  const brushPatterns = {};

  function toAx(wx) { return (wx - BOUNDS.minX) * SCALE; }
  function toAy(wy) { return (wy - BOUNDS.minY) * SCALE; }

  function getScaledPattern(ctx, store, key) {
    const rec = RPG.mapAssets && RPG.mapAssets.getTerrainRec ? RPG.mapAssets.getTerrainRec(key) : null;
    if (!rec || !rec.loaded || rec.failed) return null;
    if (!store[rec.key]) {
      store[rec.key] = ctx.createPattern(rec.img, 'repeat');
    }
    return store[rec.key];
  }

  function splatAtlasTexture(c, ax, ay, rad, key, alpha) {
    if (alpha <= 0.02) return;
    const BIOMES = RPG.config.BIOMES;
    const pat = getScaledPattern(brushCtx, brushPatterns, key);
    const fallback = key === 'plaza' ? '#b3a388' : (key === 'dirt' ? '#9c7c50' : ((BIOMES[key] || BIOMES.meadow).bg));

    brushCtx.save();
    brushCtx.globalCompositeOperation = 'source-over';
    brushCtx.clearRect(0, 0, BRUSH_SZ, BRUSH_SZ);
    if (pat) {
      // 將 256px 原地磚縮放至 0.32 倍（約 82px/磚），在地圖縮放視角呈現細緻手繪肌理
      const texScale = 0.32;
      const tilePx = 256 * texScale;
      const ratio = (rad * 2) / BRUSH_SZ;
      const offX = -((((ax - rad) % tilePx) + tilePx) % tilePx);
      const offY = -((((ay - rad) % tilePx) + tilePx) % tilePx);
      brushCtx.save();
      brushCtx.scale(1 / ratio, 1 / ratio);
      brushCtx.translate(offX, offY);
      brushCtx.scale(texScale, texScale);
      brushCtx.fillStyle = pat;
      brushCtx.fillRect(-offX / texScale - 256, -offY / texScale - 256, (rad * 2) / texScale + 512, (rad * 2) / texScale + 512);
      brushCtx.restore();
    } else {
      brushCtx.fillStyle = fallback;
      brushCtx.fillRect(0, 0, BRUSH_SZ, BRUSH_SZ);
    }
    brushCtx.globalCompositeOperation = 'destination-in';
    brushCtx.drawImage(maskCv, 0, 0);
    brushCtx.restore();

    c.save();
    c.globalAlpha = Math.min(1, alpha);
    c.drawImage(brushCv, ax - rad, ay - rad, rad * 2, rad * 2);
    c.restore();
  }

  function drawOceanAndCoast(c, wd) {
    // 1. 與 #worldMapCanvas 完全無縫一致的深海基底（完全消除外框色差）
    c.fillStyle = '#041625';
    c.fillRect(0, 0, ATLAS_W, ATLAS_H);

    // 島群中央柔光海盆（完全收斂於圖塊內緣，邊緣 alpha 歸 0，縮放零接縫）
    const grad = c.createRadialGradient(ATLAS_W * 0.46, ATLAS_H * 0.56, 60, ATLAS_W * 0.48, ATLAS_H * 0.54, ATLAS_H * 0.48);
    grad.addColorStop(0, 'rgba(14, 72, 108, 0.52)');
    grad.addColorStop(0.62, 'rgba(9, 44, 70, 0.24)');
    grad.addColorStop(1, 'rgba(4, 22, 37, 0)');
    c.fillStyle = grad;
    c.fillRect(0, 0, ATLAS_W, ATLAS_H);

    const allShapes = wd.MAINLAND_SHAPES.concat(wd.ISLANDS);

    // 2. 多層淺海大陸棚等深線（外淺海 -> 淺青礁棚 -> 碎浪泡沫 -> 暖沙灘）
    const shelves = [
      { pad: 340, col: 'rgba(14, 96, 134, 0.24)' },
      { pad: 195, col: 'rgba(20, 128, 162, 0.30)' },
      { pad: 96,  col: 'rgba(42, 168, 194, 0.34)' },
      { pad: 58,  col: 'rgba(186, 234, 248, 0.24)' }
    ];
    for (let si = 0; si < shelves.length; si++) {
      const sh = shelves[si];
      c.fillStyle = sh.col;
      c.beginPath();
      for (let i = 0; i < allShapes.length; i++) {
        const s = allShapes[i];
        c.moveTo(toAx(s.x) + (s.rx + sh.pad) * SCALE, toAy(s.y));
        c.ellipse(toAx(s.x), toAy(s.y), (s.rx + sh.pad) * SCALE, (s.ry + sh.pad) * SCALE, 0, 0, Math.PI * 2);
      }
      c.fill();
    }

    // 3. 暖色海岸沙灘（精準對齊主畫面 +46 wu）
    c.fillStyle = '#cbb692';
    c.beginPath();
    for (let i = 0; i < allShapes.length; i++) {
      const s = allShapes[i];
      c.moveTo(toAx(s.x) + (s.rx + 46) * SCALE, toAy(s.y));
      c.ellipse(toAx(s.x), toAy(s.y), (s.rx + 46) * SCALE, (s.ry + 46) * SCALE, 0, 0, Math.PI * 2);
    }
    c.fill();
  }

  function drawBiomes(c, wd) {
    const BIOMES = RPG.config.BIOMES;
    const ma = RPG.mapAssets;
    const ter = RPG.terrain;

    // 1. 主大陸裁切並填入無縫草原基底 + 真實 noise 生態混合貼圖
    c.save();
    c.beginPath();
    for (let i = 0; i < wd.MAINLAND_SHAPES.length; i++) {
      const s = wd.MAINLAND_SHAPES[i];
      c.moveTo(toAx(s.x) + s.rx * SCALE, toAy(s.y));
      c.ellipse(toAx(s.x), toAy(s.y), s.rx * SCALE, s.ry * SCALE, 0, 0, Math.PI * 2);
    }
    c.clip();

    // 主大陸基底底紋（meadow）
    const basePat = getScaledPattern(c, atlasPatterns, 'meadow');
    if (basePat) {
      c.save();
      c.scale(0.32, 0.32);
      c.fillStyle = basePat;
      c.fillRect(0, 0, ATLAS_W / 0.32, ATLAS_H / 0.32);
      c.restore();
    } else {
      c.fillStyle = BIOMES.meadow.bg;
      c.fillRect(0, 0, ATLAS_W, ATLAS_H);
    }

    // 沿主大陸格網採樣真實 sampleBiomeBlend(wx, wy)，以柔邊手繪地磚 1:1 還原生態過渡帶
    const stepWu = 260;
    const radPx = 28;
    for (let wy = -4900; wy <= 3800; wy += stepWu) {
      for (let wx = -4300; wx <= 5500; wx += stepWu) {
        if (!ter.isOnMainland(wx, wy)) continue;
        const sp = ma.sampleBiomeBlend(wx, wy);
        const ax = toAx(wx), ay = toAy(wy);
        if (sp.primary && sp.primary !== 'meadow' && sp.primary !== 'ocean') {
          splatAtlasTexture(c, ax, ay, radPx, sp.primary, 0.94);
        }
        if (sp.secondary && sp.secondary !== 'ocean' && sp.weight > 0.08) {
          splatAtlasTexture(c, ax, ay, radPx * 0.9, sp.secondary, sp.weight * 0.95);
        }
      }
    }

    // 主大陸內緣輕微海岸暗邊，增加立體陸塊感
    c.strokeStyle = 'rgba(26, 20, 14, 0.24)';
    c.lineWidth = 2.4;
    for (let i = 0; i < wd.MAINLAND_SHAPES.length; i++) {
      const s = wd.MAINLAND_SHAPES[i];
      c.beginPath();
      c.ellipse(toAx(s.x), toAy(s.y), s.rx * SCALE, s.ry * SCALE, 0, 0, Math.PI * 2);
      c.stroke();
    }
    c.restore();

    // 2. 五座跨海外島各自套用真實無縫地磚紋理
    for (let i = 0; i < wd.ISLANDS.length; i++) {
      const isl = wd.ISLANDS[i];
      c.save();
      c.beginPath();
      c.ellipse(toAx(isl.x), toAy(isl.y), isl.rx * SCALE, isl.ry * SCALE, 0, 0, Math.PI * 2);
      c.clip();
      const pat = getScaledPattern(c, atlasPatterns, isl.biome);
      if (pat) {
        c.save();
        c.scale(0.32, 0.32);
        c.fillStyle = pat;
        c.fillRect((toAx(isl.x) - isl.rx * SCALE - 8) / 0.32, (toAy(isl.y) - isl.ry * SCALE - 8) / 0.32, (isl.rx * 2 * SCALE + 16) / 0.32, (isl.ry * 2 * SCALE + 16) / 0.32);
        c.restore();
      } else {
        c.fillStyle = (BIOMES[isl.biome] || BIOMES.meadow).bg;
        c.fillRect(toAx(isl.x) - isl.rx * SCALE, toAy(isl.y) - isl.ry * SCALE, isl.rx * 2 * SCALE, isl.ry * 2 * SCALE);
      }
      c.restore();

      c.strokeStyle = 'rgba(26, 20, 14, 0.28)';
      c.lineWidth = 1.6;
      c.beginPath();
      c.ellipse(toAx(isl.x), toAy(isl.y), isl.rx * SCALE, isl.ry * SCALE, 0, 0, Math.PI * 2);
      c.stroke();
    }
  }

  function drawTrailsAndPlazas(c, wd) {
    const dirtPat = getScaledPattern(c, atlasPatterns, 'dirt');
    const drawGroup = (trails, outerW, innerW, outerAlpha, innerAlpha, dashed) => {
      c.save();
      c.lineCap = 'round';
      c.lineJoin = 'round';
      for (let t = 0; t < trails.length; t++) {
        RPG.mapAssets.traceTrail(c, trails[t], BOUNDS.minX, BOUNDS.minY, SCALE);
        if (dashed) c.setLineDash([6, 5]);
        // 柔和深色外廓，讓道路在任何地貌上都清晰可辨
        c.strokeStyle = 'rgba(42, 30, 18, ' + (outerAlpha * 0.55) + ')';
        c.lineWidth = outerW + 1.8;
        c.stroke();

        c.strokeStyle = dirtPat || '#a8895c';
        c.globalAlpha = outerAlpha;
        c.lineWidth = outerW;
        c.stroke();

        c.globalAlpha = innerAlpha;
        c.lineWidth = innerW;
        c.stroke();

        // 中心亮土脊線
        c.globalAlpha = innerAlpha * 0.45;
        c.strokeStyle = '#d9c29c';
        c.lineWidth = Math.max(1.2, innerW * 0.45);
        c.stroke();

        if (dashed) c.setLineDash([]);
      }
      c.restore();
    };

    drawGroup(wd.MAIN_TRAILS, 7.6, 4.8, 0.55, 0.92, false);
    drawGroup(wd.SIDE_TRAILS, 5.0, 3.0, 0.38, 0.70, true);

    // 9 座安全聚落石板廣場
    const settlements = wd.SETTLEMENTS || [];
    for (let i = 0; i < settlements.length; i++) {
      const s = settlements[i];
      const ax = toAx(s.x), ay = toAy(s.y);
      const r = Math.max(12, s.radius * 0.95 * SCALE);
      splatAtlasTexture(c, ax, ay, r, 'plaza', 0.96);
      c.save();
      c.strokeStyle = 'rgba(232, 214, 178, 0.45)';
      c.lineWidth = 1.4;
      c.beginPath();
      c.arc(ax, ay, r * 0.72, 0, Math.PI * 2);
      c.stroke();
      c.restore();
    }
  }

  // 在地圖上點綴與真實生態一致的微型林冠與岩礫肌理（避開水體、山脈、道路、聚落）
  function drawMicroFlora(c, wd) {
    const ter = RPG.terrain;
    const h = RPG.noise.hash2D;
    const settlements = wd.SETTLEMENTS || [];

    const PALETTE = {
      meadow:      { col: '#2d6a36', hi: '#4fa052', dens: 0.24, r: 3.2 },
      hills:       { col: '#3a7038', hi: '#6ca050', dens: 0.30, r: 3.4 },
      forest:      { col: '#16462d', hi: '#2b7048', dens: 0.62, r: 4.1 },
      delta:       { col: '#22624a', hi: '#439675', dens: 0.34, r: 3.3 },
      swamp:       { col: '#253b29', hi: '#48663d', dens: 0.48, r: 3.6 },
      tundra:      { col: '#4a6b78', hi: '#c9e2ef', dens: 0.36, r: 3.5 },
      desert:      { col: '#8f6b3c', hi: '#c2995f', dens: 0.16, r: 2.6 },
      deep_desert: { col: '#7d502e', hi: '#b87d48', dens: 0.14, r: 2.5 },
      wasteland:   { col: '#453d38', hi: '#6e625a', dens: 0.22, r: 2.8 },
      volcano:     { col: '#3b2422', hi: '#8c3b2b', dens: 0.22, r: 3.0 },
      ruins:       { col: '#3d4c4c', hi: '#78948e', dens: 0.28, r: 3.2 },
      pirate_isle: { col: '#236943', hi: '#4ea86d', dens: 0.42, r: 3.4 },
      ghost_reef:  { col: '#243a40', hi: '#52808a', dens: 0.32, r: 3.2 },
      island_star: { col: '#2d3a70', hi: '#738ae0', dens: 0.32, r: 3.3 },
      island_void: { col: '#3b2357', hi: '#7c4eb3', dens: 0.30, r: 3.2 },
      island_abyss:{ col: '#3b1c26', hi: '#8a3548', dens: 0.26, r: 3.2 }
    };

    const step = 190;
    c.save();
    for (let gy = -6600; gy <= 3800; gy += step) {
      for (let gx = -5400; gx <= 7400; gx += step) {
        const ix = Math.round(gx / step), iy = Math.round(gy / step);
        const wx = gx + (h(ix, iy, 809) - 0.5) * step * 0.85;
        const wy = gy + (h(ix, iy, 821) - 0.5) * step * 0.85;
        if (!ter.isOnLand(wx, wy)) continue;
        if (ter.isWaterRaw(wx, wy) || ter.getWallAt(wx, wy, 40) || ter.getPatchAt(wx, wy) || ter.isOnRoad(wx, wy)) continue;

        let nearSettle = false;
        for (let si = 0; si < settlements.length; si++) {
          const s = settlements[si];
          if (Math.hypot(wx - s.x, wy - s.y) < s.radius + 90) { nearSettle = true; break; }
        }
        if (nearSettle) continue;

        const rg = ter.getRegionAt(wx, wy);
        const pal = PALETTE[rg.biome] || PALETTE.meadow;
        if (h(ix, iy, 827) > pal.dens) continue;

        const ax = toAx(wx), ay = toAy(wy);
        const rad = pal.r * (0.78 + h(ix, iy, 839) * 0.55);

        // 微型樹影 + 樹冠主體 + 左上受光點
        c.fillStyle = 'rgba(10, 14, 12, 0.26)';
        c.beginPath();
        c.ellipse(ax + 1.2, ay + 1.5, rad * 1.05, rad * 0.78, 0, 0, Math.PI * 2);
        c.fill();

        c.fillStyle = pal.col;
        c.beginPath();
        c.arc(ax, ay, rad, 0, Math.PI * 2);
        c.fill();

        c.fillStyle = pal.hi;
        c.globalAlpha = 0.55;
        c.beginPath();
        c.arc(ax - rad * 0.28, ay - rad * 0.28, rad * 0.52, 0, Math.PI * 2);
        c.fill();
        c.globalAlpha = 1;
      }
    }
    c.restore();
  }

  function drawWatersMountainsBridges(c, wd) {
    // 1. 內陸湖泊（三層漸變：沙岸 -> 淺水 -> 深水／冰面反光）
    for (let i = 0; i < wd.LAKES.length; i++) {
      const lk = wd.LAKES[i];
      const lx = toAx(lk.x), ly = toAy(lk.y);
      const rx = lk.rx * SCALE, ry = lk.ry * SCALE;

      c.fillStyle = lk.frozen ? '#94a3b8' : '#b8a27c';
      c.beginPath(); c.ellipse(lx, ly, rx + 2.4, ry + 2.4, 0, 0, Math.PI * 2); c.fill();

      c.fillStyle = lk.frozen ? '#cbd5e1' : '#0ea5e9';
      c.beginPath(); c.ellipse(lx, ly, rx, ry, 0, 0, Math.PI * 2); c.fill();

      c.fillStyle = lk.frozen ? '#e0f2fe' : '#0369a1';
      c.beginPath(); c.ellipse(lx, ly, rx * 0.76, ry * 0.76, 0, 0, Math.PI * 2); c.fill();

      // 水面高光條
      c.fillStyle = lk.frozen ? 'rgba(255,255,255,0.42)' : 'rgba(186,230,253,0.22)';
      c.beginPath(); c.ellipse(lx - rx * 0.22, ly - ry * 0.22, rx * 0.36, ry * 0.18, -0.25, 0, Math.PI * 2); c.fill();
    }

    // 2. 三條主要河流（三層：河岸泥沙 -> 淺水青 -> 深藍主河道）
    c.save();
    c.lineCap = 'round';
    c.lineJoin = 'round';
    for (let i = 0; i < wd.RIVERS.length; i++) {
      const rv = wd.RIVERS[i];
      const hw = rv.halfW * SCALE;
      RPG.mapAssets.traceTrail(c, rv.pts, BOUNDS.minX, BOUNDS.minY, SCALE);
      c.strokeStyle = 'rgba(176, 152, 114, 0.85)';
      c.lineWidth = (hw + 2.2) * 2;
      c.stroke();

      c.strokeStyle = '#0ea5e9';
      c.lineWidth = (hw + 0.6) * 2;
      c.stroke();

      c.strokeStyle = '#0369a1';
      c.lineWidth = Math.max(2.5, (hw - 1.2) * 2);
      c.stroke();

      c.strokeStyle = 'rgba(186, 230, 253, 0.32)';
      c.lineWidth = Math.max(1.2, hw * 0.55);
      c.stroke();
    }
    c.restore();

    // 3. 山脈、赤砂峽谷岩壁、遺跡斷垣（立體受光山脊效果）
    for (let i = 0; i < wd.MOUNTAIN_BARRIERS.length; i++) {
      const m = wd.MOUNTAIN_BARRIERS[i];
      const x1 = toAx(m.x1), y1 = toAy(m.y1);
      const x2 = toAx(m.x2), y2 = toAy(m.y2);
      const w = m.halfW * 2 * SCALE;
      const isCanyon = m.style === 'canyon';
      const isRuin = m.style === 'ruin_wall';

      c.save();
      c.lineCap = 'round';
      // 投射陰影
      c.strokeStyle = 'rgba(10, 12, 16, 0.45)';
      c.lineWidth = w + 3.5;
      c.beginPath(); c.moveTo(x1 + 2.5, y1 + 3.2); c.lineTo(x2 + 2.5, y2 + 3.2); c.stroke();

      // 岩體底座
      c.strokeStyle = isCanyon ? '#6e3f27' : (isRuin ? '#475569' : '#334155');
      c.lineWidth = w;
      c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();

      // 中層山坡
      c.strokeStyle = isCanyon ? '#9a5b38' : (isRuin ? '#64748b' : '#526378');
      c.lineWidth = w * 0.66;
      c.beginPath(); c.moveTo(x1 - 0.8, y1 - 1.0); c.lineTo(x2 - 0.8, y2 - 1.0); c.stroke();

      // 山脊高光與山峰節點
      const len = Math.hypot(x2 - x1, y2 - y1);
      const peaks = Math.max(3, Math.round(len / 18));
      for (let p = 0; p <= peaks; p++) {
        const t = p / peaks;
        const px = x1 + (x2 - x1) * t;
        const py = y1 + (y2 - y1) * t;
        const pr = (w * 0.36) * (0.72 + (p % 2) * 0.35);
        c.fillStyle = isCanyon ? '#b8764c' : (isRuin ? '#94a3b8' : '#8599b0');
        c.beginPath();
        c.moveTo(px, py - pr * 1.05);
        c.lineTo(px + pr * 0.85, py + pr * 0.55);
        c.lineTo(px - pr * 0.85, py + pr * 0.55);
        c.closePath();
        c.fill();
      }
      c.restore();
    }

    // 4. 全部 9 座木橋／石橋（清晰橫跨河流與外海海峽）
    for (let i = 0; i < wd.BRIDGES.length; i++) {
      const b = wd.BRIDGES[i];
      const x1 = toAx(b.x1), y1 = toAy(b.y1);
      const x2 = toAx(b.x2), y2 = toAy(b.y2);
      const len = Math.hypot(x2 - x1, y2 - y1);
      const ang = Math.atan2(y2 - y1, x2 - x1);
      const bw = Math.max(7.5, b.halfW * 1.85 * SCALE);
      const isStone = b.style === 'stone';

      c.save();
      c.translate(x1, y1);
      c.rotate(ang);

      // 橋下水影
      c.fillStyle = 'rgba(4, 15, 28, 0.48)';
      c.fillRect(-1, -bw * 0.5 + 2.2, len + 2, bw + 1);

      // 橋面本體
      c.fillStyle = isStone ? '#b8c4d0' : '#a86b38';
      c.fillRect(0, -bw * 0.5, len, bw);

      // 橫向木板紋／石磚縫
      c.strokeStyle = isStone ? 'rgba(51, 65, 85, 0.52)' : 'rgba(69, 34, 12, 0.52)';
      c.lineWidth = 1;
      for (let px = 4; px < len - 2; px += 5) {
        c.beginPath(); c.moveTo(px, -bw * 0.45); c.lineTo(px, bw * 0.45); c.stroke();
      }

      // 雙側護欄亮邊
      c.strokeStyle = isStone ? '#e2e8f0' : '#f3d098';
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(0, -bw * 0.5); c.lineTo(len, -bw * 0.5);
      c.moveTo(0, bw * 0.5);  c.lineTo(len, bw * 0.5);
      c.stroke();

      c.restore();
    }
  }

  function bakeAtlas() {
    const wd = RPG.worldData;
    if (!wd || !RPG.terrain || !RPG.mapAssets) return null;
    if (!atlasCanvas) {
      atlasCanvas = document.createElement('canvas');
      atlasCanvas.width = ATLAS_W;
      atlasCanvas.height = ATLAS_H;
    }
    const c = atlasCanvas.getContext('2d');
    c.clearRect(0, 0, ATLAS_W, ATLAS_H);

    drawOceanAndCoast(c, wd);
    drawBiomes(c, wd);
    drawTrailsAndPlazas(c, wd);
    drawMicroFlora(c, wd);
    drawWatersMountainsBridges(c, wd);
    c.save();
    for (const p of wd.GROUND_PATCHES) {
      c.fillStyle = RPG.terrain.surfaces[p.style].color;
      c.strokeStyle = '#392c23'; c.lineWidth = 1.2;
      c.beginPath(); c.ellipse(toAx(p.x), toAy(p.y), p.rx * SCALE, p.ry * SCALE, 0, 0, Math.PI * 2);
      c.fill(); c.stroke();
    }
    c.lineCap = 'round';
    for (const w of wd.WALLS) {
      c.beginPath(); c.moveTo(toAx(w.x1), toAy(w.y1)); c.lineTo(toAx(w.x2), toAy(w.y2));
      c.strokeStyle = '#232535'; c.lineWidth = w.halfW * 2 * SCALE + 2; c.stroke();
      c.strokeStyle = RPG.terrain.walls[w.style].color; c.lineWidth = w.halfW * 2 * SCALE; c.stroke();
    }
    c.restore();

    bakedVersion = RPG.mapAssets.getAssetVersion ? RPG.mapAssets.getAssetVersion() : 0;
    lastBakeTime = performance.now ? performance.now() : Date.now();
    return atlasCanvas;
  }

  // 取得最新真實世界彩繪地圖（地磚圖片全部載入後自動重烘一次；平時 0ms 直接返還快取）
  function getAtlas(forceNow) {
    const curVer = (RPG.mapAssets && RPG.mapAssets.getAssetVersion) ? RPG.mapAssets.getAssetVersion() : 0;
    const stats = (RPG.mapAssets && RPG.mapAssets.getStats) ? RPG.mapAssets.getStats() : null;
    if (!atlasCanvas) {
      return bakeAtlas();
    }
    if (curVer !== bakedVersion) {
      const now = performance.now ? performance.now() : Date.now();
      const allLoaded = stats && stats.terrainLoaded >= stats.terrainTotal;
      // 全部地磚載完立刻重烘；載入中途最多每 450ms 更新一次，完全不卡幀
      if (forceNow || allLoaded || (now - lastBakeTime) > 450) {
        return bakeAtlas();
      }
    }
    return atlasCanvas;
  }

  RPG.worldMapAtlas = {
    BOUNDS,
    WORLD_W,
    WORLD_H,
    SCALE,
    ATLAS_W,
    ATLAS_H,
    getAtlas,
    bakeAtlas
  };
})(window.RPG = window.RPG || {});
