(function (RPG) {
  'use strict';

  // patch-gg/pixelfx 驅動雙緩衝程序化像素特效引擎
  // 共享低解析 color + light 雙緩衝（Back / Front 雙層）+ 4x4 Bayer 抖動 + 120Hz 粒子模擬
  // 支援離線經典 script 執行，零外部貼圖，60fps 穩定合成

  const PIXEL_SCALE = 2; // 1 pixelfx 像素 = 2x2 CSS px（與本專案 68~165px 技能判定半徑幾乎 1:1 對齊）
  const MAX_ONESHOTS = 42;
  const MAX_ENEMY_STATUS_FX = 10;
  const CULL_MARGIN = 260;

  const PALETTES = {
    flame:        ['#280908', '#6b140e', '#c92a14', '#f97316', '#facc15', '#fef08a', '#ffffff'],
    frost:        ['#0a1936', '#113a73', '#0284c7', '#38bdf8', '#7dd3fc', '#dcfbff', '#ffffff'],
    lightning:    ['#1c1138', '#4c1d95', '#a16207', '#eab308', '#fde047', '#fef9c3', '#ffffff'],
    plasma:       ['#1e0638', '#581c87', '#a21caf', '#e879f9', '#f5d0fe', '#ffffff'],
    wind:         ['#042628', '#0d4f4f', '#0d9488', '#2dd4bf', '#99f6e4', '#f0fdfa', '#ffffff'],
    poison:       ['#051f10', '#0f4c24', '#16a34a', '#4ade80', '#bbf7d0', '#ecfccb', '#ffffff'],
    toxicFlame:   ['#0c2210', '#166534', '#4ade80', '#a3e635', '#facc15', '#fef08a', '#ffffff'],
    toxicIce:     ['#062624', '#0f5c4e', '#10b981', '#6ee7b7', '#a7f3d0', '#ecfdf5', '#ffffff'],
    overload:     ['#2c0713', '#881337', '#e11d48', '#f97316', '#fde047', '#ffffff'],
    superconduct: ['#121238', '#312e81', '#0284c7', '#38bdf8', '#c084fc', '#e0f2fe', '#ffffff'],
    melt:         ['#3b1509', '#c2410c', '#fb923c', '#bae6fd', '#fef3c7', '#ffffff'],
    neuro:        ['#140a2b', '#4c1d95', '#7e22ce', '#22c55e', '#c084fc', '#f5d0fe', '#ffffff'],
    earth:        ['#1c1917', '#44403c', '#78716c', '#a8a29e', '#d6d3d1', '#f5f5f4'],
    magma:        ['#1f0c07', '#631d0c', '#c2410c', '#f97316', '#fde047', '#ffffff'],
    tesla:        ['#0f172a', '#1e3a8a', '#0284c7', '#38bdf8', '#fde047', '#ffffff'],
    physical:     ['#3b1c06', '#92400e', '#f59e0b', '#fde047', '#fef9c3', '#ffffff'],
    whirlwind:    ['#0c2d48', '#0369a1', '#38bdf8', '#7dd3fc', '#e0f2fe', '#ffffff'],
    steam:        ['#475569', '#64748b', '#94a3b8', '#cbd5e1', '#e2e8f0', '#f8fafc'],
    holy:         ['#362807', '#854d0e', '#eab308', '#fde047', '#fef9c3', '#ffffff'],
    enemy:        ['#290822', '#701a4a', '#be123c', '#fb7185', '#fecdd3', '#ffffff']
  };

  function getLib() {
    return (typeof window !== 'undefined' && window.PixelFXLib) ? window.PixelFXLib : null;
  }

  // 共享雙緩衝圖層物件（Back：角色/敵人下方，Front：角色/敵人上方）
  function createLayerState() {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    return { w: 0, h: 0, ox: 0, oy: 0, frame: null, canvas, ctx, img: null, hasContent: false, lastRenderTime: -1 };
  }

  const VFX_REDRAW_INTERVAL = 1 / 32; // 貼合 patch-gg/pixelfx 原生 30fps 像素動畫節奏，偶數幀重繪＋奇數幀隨攝影機 60fps 滑動貼圖，省 50% CPU
  let forceRedraw = true;

  const backLayer = createLayerState();
  const frontLayer = createLayerState();

  function ensureLayerSize(layer, pw, ph) {
    const lib = getLib();
    if (!lib) return false;
    if (layer.w === pw && layer.h === ph && layer.frame) return true;
    layer.w = pw;
    layer.h = ph;
    layer.canvas.width = pw;
    layer.canvas.height = ph;
    layer.ctx.imageSmoothingEnabled = false;
    layer.frame = lib.core.createFrame(pw, ph, 0, 0);
    layer.img = layer.ctx.createImageData(pw, ph);
    return true;
  }

  // 為俯視圓形角色／敵人建立相容 patch-gg/pixelfx 的圓形剪影 Actor Mask（完全取代灰人偶）
  const actorCache = new Map();
  function makeRoundActor(worldRadius, fillHex) {
    const lib = getLib();
    if (!lib) return null;
    const rp = Math.max(5, Math.min(24, Math.round((worldRadius || 16) / PIXEL_SCALE)));
    const colKey = fillHex || '#475569';
    const key = rp + '|' + colKey;
    if (actorCache.has(key)) return actorCache.get(key);

    const w = rp * 2;
    const h = rp * 2;
    const data = new Uint8Array(w * h);
    const pixels = new Uint32Array(w * h);
    const baseC = lib.core.hex(colKey);
    const cx = rp - 0.5, cy = rp - 0.5;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const d = Math.hypot(x - cx, y - cy);
        if (d <= rp - 0.25) {
          const i = y * w + x;
          data[i] = 1;
          pixels[i] = baseC;
        }
      }
    }
    const actor = {
      mask: { w, h, data },
      pixels,
      x: -rp,
      y: -h,
      w,
      h,
      k: 2,
      head: [0, -h],
      chest: [0, -rp],
      eyes: [[Math.max(1, Math.round(rp * 0.7)), Math.max(1, Math.round(rp * 0.65))], [Math.min(w - 2, Math.round(rp * 1.3)), Math.max(1, Math.round(rp * 0.65))]]
    };
    actorCache.set(key, actor);
    return actor;
  }

  // 狀態容器
  const oneShots = [];
  const loopMap = new Map();
  let seedSeq = 1;

  function nextSeed() {
    seedSeq = (seedSeq * 1664525 + 1013904223) >>> 0;
    return (seedSeq % 997) + 1;
  }

  // 產生一個一次性 PixelFX 實例
  function spawnFx(id, wx, wy, opts) {
    const lib = getLib();
    if (!lib || !lib.fx[id]) return null;
    const o = opts || {};
    const mod = lib.fx[id];

    const fxOpts = Object.assign({}, o.extra || {});
    const ang = o.angle || 0;
    const lcy = o.localCenterY || 0; // 補償 2.5D 角色腰部偏移（如 sword-slash/heavy-cleave 的 cy=-22），讓 360° 旋轉中心鎖定於目標座標
    const compX = lcy ? (-lcy * Math.sin(ang) * PIXEL_SCALE) : 0;
    const compY = lcy ? (lcy * Math.cos(ang) * PIXEL_SCALE) : 0;
    fxOpts.x = Math.round((wx + compX) / PIXEL_SCALE);
    fxOpts.y = Math.round((wy + (o.offsetY || 0) + compY) / PIXEL_SCALE);
    if (o.palette) fxOpts.palette = o.palette;
    if (o.angle !== undefined) fxOpts.angle = o.angle;
    if (o.flip !== undefined) fxOpts.flip = !!o.flip;
    if (o.light !== undefined) fxOpts.light = o.light;
    fxOpts.seed = o.seed !== undefined ? o.seed : nextSeed();
    if (o.actor) fxOpts.actor = o.actor;
    else if (mod.meta && mod.meta.actor) fxOpts.actor = makeRoundActor(o.entityR || 16, o.entityColor || '#475569');

    const inst = lib.core.createFx(mod, fxOpts);
    if (o.prewarm && o.prewarm > 0) {
      let rem = o.prewarm;
      while (rem > 0) {
        const step = Math.min(0.033, rem);
        inst.update(step);
        rem -= step;
      }
    }

    if (oneShots.length >= MAX_ONESHOTS) {
      oneShots.shift();
    }

    const entry = {
      id,
      fx: inst,
      wx,
      wy,
      offsetY: o.offsetY || 0,
      compX,
      compY,
      follow: o.follow || null,
      speed: o.speed || 1.0,
      age: 0,
      maxAge: o.maxAge || 0,
      stopping: false,
      layer: o.layer || 'both', // 'both' | 'back' | 'front'
      boundR: o.boundR || 200
    };
    oneShots.push(entry);
    forceRedraw = true;
    return entry;
  }

  // 同步持續型循環特效（未於本幀 touch 的 key 會自動 stop 並平滑淡出）
  function touchLoop(key, id, wx, wy, opts) {
    const lib = getLib();
    if (!lib || !lib.fx[id]) return null;
    const o = opts || {};
    const variant = o.variant || id;
    let entry = loopMap.get(key);

    if (entry && (entry.id !== id || entry.variant !== variant)) {
      // 形態切換（例如龍捲染色、石柱灌注、雷雲升格電漿）→ 舊特效立即淡出並改用新特效
      entry.fx.stop();
      oneShots.push({
        id: entry.id,
        fx: entry.fx,
        wx: entry.wx,
        wy: entry.wy,
        offsetY: entry.offsetY,
        follow: null,
        speed: 1.4,
        age: 0,
        maxAge: 0.35,
        stopping: true,
        layer: entry.layer,
        boundR: entry.boundR
      });
      loopMap.delete(key);
      entry = null;
    }

    if (!entry) {
      const mod = lib.fx[id];
      const fxOpts = Object.assign({}, o.extra || {});
      fxOpts.x = Math.round(wx / PIXEL_SCALE);
      fxOpts.y = Math.round((wy + (o.offsetY || 0)) / PIXEL_SCALE);
      if (o.palette) fxOpts.palette = o.palette;
      if (o.angle !== undefined) fxOpts.angle = o.angle;
      if (o.flip !== undefined) fxOpts.flip = !!o.flip;
      if (o.light !== undefined) fxOpts.light = o.light;
      fxOpts.seed = o.seed !== undefined ? o.seed : nextSeed();
      if (o.actor) fxOpts.actor = o.actor;
      else if (mod.meta && mod.meta.actor) fxOpts.actor = makeRoundActor(o.entityR || 16, o.entityColor || '#475569');

      const inst = lib.core.createFx(mod, fxOpts);
      if (o.phase && o.phase > 0) {
        let rem = o.phase;
        while (rem > 0) {
          const step = Math.min(0.04, rem);
          inst.update(step);
          rem -= step;
        }
      }
      entry = {
        key,
        id,
        variant,
        fx: inst,
        wx,
        wy,
        offsetY: o.offsetY || 0,
        speed: o.speed || 1.0,
        layer: o.layer || 'both',
        boundR: o.boundR || 180,
        touched: true,
        stopping: false
      };
      loopMap.set(key, entry);
    } else {
      entry.wx = wx;
      entry.wy = wy;
      entry.offsetY = o.offsetY || 0;
      entry.fx.options.x = Math.round(wx / PIXEL_SCALE);
      entry.fx.options.y = Math.round((wy + entry.offsetY) / PIXEL_SCALE);
      if (o.angle !== undefined) entry.fx.options.angle = o.angle;
      if (o.flip !== undefined) entry.fx.options.flip = !!o.flip;
      if (o.light !== undefined) entry.fx.options.light = o.light;
      entry.touched = true;
    }
    return entry;
  }

  // 在雙緩衝 Painter 上繪製動態點對點像素電弧／大地地脈能量束（沿用 patch-gg/pixelfx lightning/_lib）
  function drawDynamicBolt(frame, b, gameTime) {
    const lib = getLib();
    if (!lib || !lib.lightningLib) return;
    const L = lib.lightningLib;
    const C = lib.core;
    const p = C.painterFor(frame);

    const x1 = b.x1 / PIXEL_SCALE, y1 = b.y1 / PIXEL_SCALE;
    const x2 = b.x2 / PIXEL_SCALE, y2 = b.y2 / PIXEL_SCALE;
    const midX = (x1 + x2) * 0.5, midY = (y1 + y2) * 0.5;
    const dx = x2 - x1, dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 2 || len > 920) return;

    const maxL = b.maxLife || 0.26;
    const k = C.clamp((b.life || 0) / maxL, 0.05, 1);
    const kind = b.kind || (b.color === '#e879f9' ? 'plasma' : (b.color === '#7dd3fc' ? 'conduct' : 'lightning'));

    let palHex = PALETTES.lightning;
    if (kind === 'plasma') palHex = PALETTES.plasma;
    else if (kind === 'leyline_poison') palHex = PALETTES.poison;
    else if (kind === 'leyline_wind') palHex = PALETTES.wind;
    else if (kind === 'conduct') palHex = PALETTES.tesla;
    else if (kind === 'neuro') palHex = PALETTES.neuro;
    const ramp = C.fit(palHex, 8);

    const stepFrame = Math.floor(gameTime * (kind.startsWith('leyline') ? 16 : 24));
    const seed = ((Math.round(b.x1) * 31 + Math.round(b.y2) * 17) & 0xffff) || 7;
    const R = L.frameRng(seed, stepFrame, 11);

    p.place(midX, midY, false, 0);
    p.fade = 1;
    p.lightK = RPG.state.a11y.reducedMotion ? 0.45 : 1.0;

    const lx0 = x1 - midX, ly0 = y1 - midY;
    const lx1 = x2 - midX, ly1 = y2 - midY;

    if (kind.startsWith('leyline')) {
      // 大地聚能地脈：雙股彎曲能量流＋向中心奔湧的亮點
      const bow = Math.sin(gameTime * 12) * Math.min(18, len * 0.14);
      const b1 = L.bowed(R, lx0, ly0, lx1, ly1, bow, 0.14, 0.22);
      const b2 = L.bowed(R, lx0, ly0, lx1, ly1, -bow * 0.85, 0.12, 0.12);
      L.stroke(p, b1, k, ramp, 1.05, { light: 0.55 });
      L.crackle(p, b2, k * 0.85, ramp, 0.4);
      // 奔流向中心的光彈
      for (let i = 0; i < 3; i++) {
        const u = ((gameTime * 2.8 + i / 3) % 1);
        const px = lx0 + dx * u, py = ly0 + dy * u;
        p.circle(px, py, 2.2, ramp[7]);
        p.glow(px, py, 10, ramp[4], 0.55 * k);
      }
    } else if (kind === 'dash') {
      // 雷光閃擊：高壓粗主幹＋外圈躍動電弧
      const mainBolt = L.zigzag(R, lx0, ly0, lx1, ly1, 0.18, 0.55);
      const subBolt = L.bowed(R, lx0, ly0, lx1, ly1, R.range(-10, 10), 0.22, 0.35);
      L.stroke(p, mainBolt, k, ramp, 1.35, { hero: k > 0.72, light: 0.75, core: 1.2 });
      L.crackle(p, subBolt, k * 0.9, ramp, 0.45);
    } else {
      // 連鎖閃電／落雷／避雷晶柱／導雷斬
      const jag = kind === 'conduct' ? 0.22 : 0.28;
      const forks = kind === 'conduct' ? 0.25 : 0.45;
      const bolt = L.zigzag(R, lx0, ly0, lx1, ly1, jag, forks);
      const scaleW = kind === 'conduct' ? 0.85 : (kind === 'plasma' ? 1.15 : 1.0);
      L.stroke(p, bolt, k, ramp, scaleW, { hero: k > 0.78, light: 0.6 });
    }

    // 終點電漿閃星
    p.glow(lx1, ly1, 14, ramp[5], 0.6 * k);
    p.glow(lx0, ly0, 8, ramp[4], 0.35 * k);
    if (k > 0.35) {
      C.sparkle(p, lx1, ly1, Math.round(5 * k) + 2, ramp[7], ramp[4]);
    }
  }

  // 在 pixelfx 雙緩衝上繪製立體像素大地石柱（與 patch-gg/pixelfx 完美同密度＋加色核心發光）
  function drawPillarToFrame(frame, pl, gameTime) {
    const lib = getLib();
    if (!lib) return;
    const C = lib.core;
    const p = C.painterFor(frame);
    const mode = pl.mode || 'rock';
    const palHex = mode === 'magma' ? PALETTES.magma : (mode === 'tesla' ? PALETTES.tesla : PALETTES.earth);
    const R = C.fit(palHex, 6);
    const px = Math.round(pl.x / PIXEL_SCALE);
    const py = Math.round(pl.y / PIXEL_SCALE);
    const rad = Math.max(8, Math.round(pl.r / PIXEL_SCALE));
    const hTop = Math.round(rad * 1.45);
    const pulse = 0.65 + 0.35 * Math.sin(gameTime * (mode === 'rock' ? 4 : 9));
    const blinking = pl.life < 1.5 && Math.floor(gameTime * 10) % 2 === 0;

    p.place(px, py, false, 0);
    p.fade = blinking ? 0.6 : 1;
    p.lightK = RPG.state.a11y.reducedMotion ? 0.45 : 1.0;

    // 地面陰影橢圓
    p.disc(1, Math.round(rad * 0.45), rad * 1.05, C.hex('#090d16'), 0.42);

    // 削角八邊立體岩柱（上亮、中灰、下暗、外黑框）
    for (let y = -hTop; y <= Math.round(rad * 0.55); y++) {
      const topTaper = y < -hTop + 4 ? (4 - (y + hTop)) : 0;
      const hw = Math.max(2, rad - 1 - topTaper);
      for (let x = -hw; x <= hw; x++) {
        const edge = (Math.abs(x) === hw || y === -hTop || y === Math.round(rad * 0.55));
        let col = R[2];
        if (edge) col = R[0];
        else if (y < -hTop + 5) col = R[4];
        else if (x < -hw * 0.35) col = R[3];
        else if (x > hw * 0.35) col = R[1];
        // 岩縫符紋
        const crack = (Math.abs(x) <= 1 && y > -hTop + 4 && y < 2) || (y === -Math.round(hTop * 0.42) && Math.abs(x) < hw - 2);
        if (crack && !edge) {
          col = mode === 'rock' ? R[0] : (pulse > 0.78 ? R[5] : R[4]);
        }
        p.px(x, y, col);
      }
    }

    // 轉化態核心發光
    if (mode !== 'rock') {
      const cy = -Math.round(hTop * 0.42);
      p.circle(0, cy, 3.2, R[5]);
      p.glow(0, cy, rad * 2.2, R[3], 0.55 * pulse);
      p.glow(0, cy, rad * 0.9, R[5], 0.45 * pulse);
    }
  }

  // 在地面層繪製柔和像素範圍提示圈（確保場地判定邊界清楚且不刺眼）
  function drawGroundRing(frame, wx, wy, worldR, colorHex, alpha) {
    const lib = getLib();
    if (!lib) return;
    const C = lib.core;
    const p = C.painterFor(frame);
    const pr = Math.max(8, Math.round(worldR / PIXEL_SCALE));
    const col = C.hex(colorHex);
    p.place(Math.round(wx / PIXEL_SCALE), Math.round(wy / PIXEL_SCALE), false, 0);
    p.fade = 1;
    p.lightK = RPG.state.a11y.reducedMotion ? 0.35 : 0.7;
    // 1px 像素點虛線外圈 + 淡淡中心地面暈光
    p.ring(0, 0, pr, 1.2, col, (v, ang) => (Math.sin(ang * 16) > -0.15 ? alpha : 0));
    p.glow(0, 0, pr * 0.7, col, alpha * 0.22);
  }

  // 高階語意技能與元素交互特效觸發中樞（全部採用 patch-gg/pixelfx 真實特效模組）
  function playSkillFx(name, o) {
    const p = o || {};
    const x = p.x || 0, y = p.y || 0;
    const rad = p.r || 100;

    switch (name) {
      // === 一、基礎動作與物理技（俯視 360° 無倒置版本）===
      case 'sword_slash':
        return spawnFx('td/sword-slash', x, y, {
          angle: p.angle || 0,
          flip: !!p.flip,
          palette: PALETTES.physical,
          follow: p.follow || null,
          extra: { radius: 34 },
          layer: 'front'
        });

      case 'heavy_cleave':
        return spawnFx('td/heavy-cleave', x, y, {
          angle: p.angle || 0,
          palette: PALETTES.flame,
          follow: p.follow || null,
          extra: { reach: 42 },
          layer: 'front'
        });

      case 'whirlwind':
        return spawnFx('td/spin-slash', x, y, {
          palette: PALETTES.whirlwind,
          follow: p.follow || null,
          extra: { radius: Math.round((p.r || 100) / PIXEL_SCALE) },
          layer: 'front'
        });

      // === 二、六大元素主動技與 12 終極質變 ===
      case 'fireball_hit':
        spawnFx('td/fire-ring', x, y, {
          palette: PALETTES.flame,
          speed: 1.55,
          maxAge: 0.95,
          extra: { reach: 28 },
          layer: 'both'
        });
        return;

      case 'meteor_cast':
        // 0.55s 落點與 fire/meteor HIT=0.62 精準同步！
        spawnFx('fire/meteor', x, y, {
          palette: PALETTES.flame,
          offsetY: 10,
          speed: 0.62 / 0.55,
          maxAge: 2.3,
          layer: 'front'
        });
        return;

      case 'meteor_impact':
        spawnFx('td/ground-slam', x, y, {
          palette: PALETTES.flame,
          extra: { radius: Math.round((p.r || 108) / PIXEL_SCALE), hotColor: '#facc15' },
          layer: 'both'
        });
        spawnFx('td/fire-ring', x, y, {
          palette: PALETTES.magma,
          speed: 1.25,
          extra: { reach: Math.round((p.r || 108) / PIXEL_SCALE) },
          layer: 'both'
        });
        return;

      case 'fire_ring':
        return spawnFx('td/fire-ring', x, y, {
          palette: PALETTES.magma,
          speed: 1.15,
          extra: { reach: Math.round(rad / PIXEL_SCALE) },
          layer: 'both'
        });

      case 'frost_nova':
        return spawnFx('td/frost-nova', x, y, {
          palette: PALETTES.frost,
          speed: 1.15,
          extra: { reach: Math.round(rad / PIXEL_SCALE), charge: 0.04 },
          layer: 'both'
        });

      case 'ice_blades_cast':
        return spawnFx('ice/snowflake-burst', x, y, {
          palette: PALETTES.frost,
          offsetY: 14,
          speed: 1.35,
          maxAge: 1.4,
          layer: 'front'
        });

      case 'abs_zero_cast':
        return spawnFx('td/frost-nova', x, y, {
          palette: PALETTES.frost,
          speed: 1.0,
          extra: { reach: Math.round(rad / PIXEL_SCALE), charge: 0.72 },
          layer: 'both'
        });

      case 'abs_zero_detonate':
        spawnFx('td/ice-shatter', x, y, {
          palette: PALETTES.frost,
          extra: { radius: Math.round(rad / PIXEL_SCALE) },
          layer: 'front'
        });
        spawnFx('td/ground-slam', x, y, {
          palette: PALETTES.frost,
          extra: { radius: Math.round(rad / PIXEL_SCALE), hotColor: '#bae6fd' },
          layer: 'back'
        });
        return;

      case 'zap_hit':
        return spawnFx('lightning/zap-hit', x, y, {
          palette: p.palette || PALETTES.lightning,
          speed: 1.3,
          maxAge: 0.65,
          layer: 'front'
        });

      case 'lightning_strike':
        return spawnFx('lightning/lightning-strike', x, y, {
          palette: p.palette || PALETTES.lightning,
          offsetY: 14,
          prewarm: 0.72,
          speed: 1.5,
          maxAge: 1.25,
          layer: 'front'
        });

      case 'thunder_dash':
        spawnFx('arcane/blink-out', p.x1 || x, p.y1 || y, {
          palette: PALETTES.lightning,
          offsetY: 17,
          prewarm: 0.25,
          speed: 1.8,
          maxAge: 0.8,
          entityR: 17,
          layer: 'front'
        });
        spawnFx('lightning/thunderclap', x, y, {
          palette: PALETTES.lightning,
          offsetY: 17,
          prewarm: 0.15,
          speed: 1.5,
          maxAge: 1.1,
          entityR: 17,
          layer: 'both'
        });
        return;

      case 'vacuum_implode':
        return spawnFx('explosions/implosion', x, y, {
          palette: PALETTES.wind,
          speed: 1.45,
          maxAge: 1.15,
          layer: 'front'
        });

      case 'poison_splash':
        return spawnFx('nature/acid-splash', x, y, {
          palette: PALETTES.poison,
          offsetY: 12,
          speed: 1.45,
          maxAge: 1.4,
          layer: 'front'
        });

      case 'plague_burst':
        return spawnFx('nature/spore-burst', x, y, {
          palette: PALETTES.poison,
          offsetY: 14,
          prewarm: 0.35,
          speed: 1.45,
          maxAge: 1.6,
          layer: 'front'
        });

      case 'earth_pillar_rise':
        // 保留原本銳利尖石破土衝出的張力，同時疊加俯視 360° 裂地震波
        spawnFx('nature/earth-spike', x, y, {
          palette: PALETTES.earth,
          offsetY: 16,
          prewarm: 0.24,
          speed: 1.55,
          maxAge: 0.95,
          layer: 'front'
        });
        spawnFx('td/ground-slam', x, y, {
          palette: PALETTES.earth,
          extra: { radius: 36, hotColor: '#d6d3d1' },
          speed: 1.35,
          layer: 'back'
        });
        return;

      case 'earth_quake':
        spawnFx('td/ground-slam', x, y, {
          palette: PALETTES.earth,
          extra: { radius: 74, hotColor: '#fde047' },
          layer: 'both'
        });
        return;

      // === 三、18 種技能交互與造物連攜特效（俯視 360° 適配）===
      case 'pillar_shatter':
        spawnFx('td/ground-slam', x, y, {
          palette: PALETTES.earth,
          extra: { radius: 66, hotColor: '#fde047' },
          layer: 'both'
        });
        return;

      case 'magma_infuse':
        return spawnFx('fire/flame-pillar', x, y, {
          palette: PALETTES.magma,
          offsetY: 16,
          prewarm: 0.25,
          speed: 1.85,
          maxAge: 1.45,
          layer: 'front'
        });

      case 'tesla_infuse':
        return spawnFx('lightning/charge-up', x, y, {
          palette: PALETTES.tesla,
          offsetY: 16,
          prewarm: 0.9,
          speed: 1.65,
          maxAge: 1.1,
          entityR: 20,
          layer: 'front'
        });

      case 'poison_detonate':
        spawnFx('explosions/plasma-explosion', x, y, {
          palette: PALETTES.toxicFlame,
          extra: { accent: ['#052e16', '#166534', '#4ade80', '#a3e635', '#fef08a'] },
          speed: p.big ? 1.25 : 1.45,
          maxAge: 1.45,
          layer: 'front'
        });
        spawnFx('nature/acid-splash', x, y, {
          palette: PALETTES.toxicFlame,
          offsetY: 14,
          speed: 1.45,
          maxAge: 1.35,
          layer: 'back'
        });
        if (p.big) {
          spawnFx('nature/spore-burst', x, y, {
            palette: PALETTES.poison,
            offsetY: 16,
            prewarm: 0.3,
            speed: 1.45,
            maxAge: 1.4,
            layer: 'front'
          });
        }
        return;

      case 'dodge_catalyze':
        return spawnFx('arcane/blink-in', x, y, {
          palette: PALETTES.poison,
          follow: p.follow || null,
          offsetY: 17,
          prewarm: 0.25,
          speed: 1.6,
          maxAge: 0.85,
          entityR: 17,
          layer: 'front'
        });

      case 'tornado_dye': {
        const pal = PALETTES[p.element] || PALETTES.wind;
        return spawnFx('arcane/mana-burst', x, y, {
          palette: pal,
          offsetY: 14,
          prewarm: 0.22,
          speed: 1.45,
          maxAge: 1.1,
          layer: 'front'
        });
      }

      case 'plasma_upgrade':
        return spawnFx('explosions/plasma-explosion', x, y, {
          palette: PALETTES.plasma,
          speed: 1.35,
          maxAge: 1.3,
          layer: 'front'
        });

      case 'earth_pull_synergy': {
        const isPoison = !!p.isPoison;
        const pal = isPoison ? PALETTES.poison : PALETTES.wind;
        spawnFx('explosions/implosion', x, y, {
          palette: pal,
          speed: 1.65,
          maxAge: 1.0,
          layer: 'front'
        });
        if (isPoison) {
          spawnFx('water/geyser', x, y, {
            palette: PALETTES.poison,
            offsetY: 14,
            prewarm: 0.7,
            speed: 1.8,
            maxAge: 1.4,
            layer: 'front'
          });
        }
        return;
      }

      case 'shatter_slash':
        return spawnFx('td/ice-shatter', x, y, {
          palette: PALETTES.frost,
          extra: { radius: 46 },
          layer: 'front'
        });

      case 'toxic_ice_freeze':
        return spawnFx('ice/freeze', x, y, {
          palette: PALETTES.toxicIce,
          follow: p.follow || null,
          offsetY: p.entityR || 16,
          prewarm: 0.2,
          speed: 1.5,
          maxAge: 1.3,
          entityR: p.entityR || 16,
          layer: 'front'
        });

      case 'toxic_ice_spread':
        return spawnFx('nature/spore-burst', x, y, {
          palette: PALETTES.toxicIce,
          offsetY: 14,
          prewarm: 0.35,
          speed: 1.5,
          maxAge: 1.4,
          layer: 'front'
        });

      case 'overload_blast':
        spawnFx('explosions/plasma-explosion', x, y, {
          palette: PALETTES.overload,
          extra: { accent: ['#450a0a', '#b91c1c', '#f97316', '#fde047', '#ffffff'] },
          speed: 1.45,
          maxAge: 1.15,
          layer: 'front'
        });
        spawnFx('lightning/thunderclap', x, y, {
          palette: PALETTES.overload,
          offsetY: 14,
          prewarm: 0.12,
          speed: 1.55,
          maxAge: 1.05,
          layer: 'back'
        });
        return;

      case 'melt_flash':
        return spawnFx('td/melt-burst', x, y, {
          palette: PALETTES.melt,
          extra: { radius: 42 },
          layer: 'front'
        });

      case 'superconduct_emp':
        return spawnFx('td/emp-ring', x, y, {
          palette: PALETTES.superconduct,
          extra: { radius: 48 },
          layer: 'front'
        });

      case 'steam_spawn':
        return spawnFx('td/melt-burst', x, y, {
          palette: PALETTES.steam,
          extra: { radius: 52 },
          layer: 'front'
        });

      case 'neuro_paralyze':
        return spawnFx('lightning/zap-hit', x, y, {
          palette: PALETTES.neuro,
          speed: 1.35,
          maxAge: 0.75,
          layer: 'front'
        });

      case 'swirl_burst': {
        const pal = PALETTES[p.element] || PALETTES.wind;
        return spawnFx('arcane/mana-burst', x, y, {
          palette: pal,
          offsetY: 12,
          prewarm: 0.2,
          speed: 1.45,
          maxAge: 1.1,
          layer: 'front'
        });
      }

      case 'cinder_slam':
        return spawnFx('td/fire-ring', x, y, {
          palette: PALETTES.flame,
          speed: 1.35,
          extra: { reach: 46 },
          layer: 'both'
        });

      // === 四、裝備詞條、狀態與通用戰鬥回饋 ===
      case 'cryo_aegis':
        return spawnFx('td/frost-nova', x, y, {
          palette: PALETTES.frost,
          speed: 1.3,
          extra: { reach: 64, charge: 0.03 },
          layer: 'both'
        });

      case 'ember_burst':
        return spawnFx('td/fire-ring', x, y, {
          palette: PALETTES.flame,
          speed: 1.5,
          maxAge: 1.0,
          extra: { reach: 42 },
          layer: 'both'
        });

      case 'wildfire_spread':
        return spawnFx('td/fire-ring', x, y, {
          palette: PALETTES.flame,
          speed: 1.35,
          maxAge: 1.15,
          extra: { reach: 70 },
          layer: 'both'
        });

      case 'hit_spark':
        return spawnFx('impacts/hit-spark', x, y, {
          palette: p.palette || PALETTES.physical,
          angle: p.angle || 0,
          speed: 1.35,
          maxAge: 0.4,
          layer: 'front'
        });

      case 'crit_hit':
        return spawnFx('impacts/crit-hit', x, y, {
          palette: PALETTES.physical,
          offsetY: 8,
          speed: 1.35,
          maxAge: 0.65,
          layer: 'front'
        });

      case 'stagger_break':
        return spawnFx('impacts/crit-hit', x, y, {
          palette: PALETTES.holy,
          offsetY: 10,
          speed: 1.25,
          maxAge: 0.85,
          layer: 'front'
        });

      case 'super_armor':
        return spawnFx('impacts/shield-block', x, y, {
          palette: PALETTES.steam,
          offsetY: 16,
          speed: 1.35,
          maxAge: 0.85,
          entityR: p.entityR || 18,
          layer: 'front'
        });

      case 'boss_slam':
        return spawnFx('td/ground-slam', x, y, {
          palette: PALETTES.enemy,
          extra: { radius: Math.round((p.r || 120) / PIXEL_SCALE), hotColor: '#f43f5e' },
          layer: 'both'
        });

      case 'heal':
        return spawnFx('holy/heal', x, y, {
          palette: PALETTES.poison,
          follow: p.follow || null,
          offsetY: 17,
          speed: 1.3,
          maxAge: 1.45,
          entityR: 17,
          layer: 'both'
        });

      case 'level_up':
        return spawnFx('ui/level-up', x, y, {
          palette: PALETTES.holy,
          follow: p.follow || null,
          offsetY: 17,
          speed: 1.15,
          maxAge: 2.5,
          entityR: 17,
          layer: 'both'
        });

      case 'chest_open':
        return spawnFx('pickups/collect-burst', x, y, {
          palette: PALETTES.holy,
          offsetY: 12,
          speed: 1.2,
          maxAge: 1.2,
          layer: 'front'
        });

      default:
        return null;
    }
  }

  // 向下相容舊版 spawnBurst 呼叫介面
  function spawnBurst(x, y, kind) {
    const map = {
      poison_blast: 'poison_detonate',
      shatter:      'shatter_slash',
      overload:     'overload_blast',
      superconduct: 'superconduct_emp',
      fire_burst:   'fireball_hit',
      rock_shatter: 'pillar_shatter',
      swirl:        'swirl_burst'
    };
    return playSkillFx(map[kind] || 'fireball_hit', { x, y });
  }

  // 每幀更新所有活躍特效並同步世界內的持續場地／投射物／石柱／狀態循環特效
  function update(dt) {
    const lib = getLib();
    if (!lib) return;
    const st = RPG.state;
    const player = st.player;

    // 1. 推進所有 One-Shot 特效
    for (let i = oneShots.length - 1; i >= 0; i--) {
      const e = oneShots[i];
      if (e.follow) {
        e.wx = e.follow.x;
        e.wy = e.follow.y;
        e.fx.options.x = Math.round((e.wx + (e.compX || 0)) / PIXEL_SCALE);
        e.fx.options.y = Math.round((e.wy + e.offsetY + (e.compY || 0)) / PIXEL_SCALE);
      }
      e.age += dt;
      e.fx.update(dt * e.speed);
      if (e.maxAge > 0 && !e.stopping && e.age >= e.maxAge) {
        e.stopping = true;
        e.fx.stop();
      }
      if (e.fx.done()) {
        oneShots.splice(i, 1);
      }
    }

    // 2. 標記所有循環特效為未觸碰，再依目前世界狀態同步
    loopMap.forEach(entry => { entry.touched = false; });

    // 2a. 持續場地（俯視正圓毒池、3/4 立體漏斗＋俯視旋渦底環 4 色龍捲、俯視焦土、雷雲/電漿、隕石法陣、俯視蒸氣霧）
    for (let i = 0; i < st.hazards.length; i++) {
      const h = st.hazards[i];
      if (!h._fxId) h._fxId = 'hz_' + nextSeed();
      if (h.type === 'poison_pool') {
        const rPx = Math.max(24, Math.round(h.r / PIXEL_SCALE));
        touchLoop(h._fxId + '_pud', 'td/toxic-puddle', h.x, h.y, {
          variant: 'td_puddle_' + rPx,
          palette: PALETTES.poison,
          extra: { radius: rPx },
          layer: 'both',
          boundR: h.r + 60
        });
      } else if (h.type === 'tornado') {
        const dye = h.dyedElement || 'wind';
        const rPx = Math.max(36, Math.round(h.r / PIXEL_SCALE));
        // 俯視角 360° 地面渦流底環（緊貼實際聚怪半徑 h.r）
        touchLoop(h._fxId + '_base', 'td/vortex-base', h.x, h.y, {
          variant: 'base_' + dye + '_' + rPx,
          palette: PALETTES[dye] || PALETTES.wind,
          extra: { radius: rPx },
          speed: h.isVacuum ? 1.45 : 1.15,
          layer: 'back',
          boundR: h.r + 60
        });
        // 搭配 3/4 立體龍捲漏斗
        if (dye === 'flame') {
          touchLoop(h._fxId, 'fire/fire-tornado', h.x, h.y, {
            variant: 'flame',
            palette: PALETTES.flame,
            offsetY: 22,
            speed: 1.25,
            layer: 'front',
            boundR: h.r + 80
          });
        } else if (dye === 'frost') {
          touchLoop(h._fxId, 'ice/blizzard-vortex', h.x, h.y, {
            variant: 'frost',
            palette: PALETTES.frost,
            offsetY: 22,
            speed: 1.2,
            layer: 'front',
            boundR: h.r + 80
          });
        } else if (dye === 'lightning') {
          touchLoop(h._fxId, 'nature/tornado', h.x, h.y, {
            variant: 'lightning',
            palette: PALETTES.lightning,
            offsetY: 22,
            speed: 1.35,
            layer: 'front',
            boundR: h.r + 80
          });
        } else if (dye === 'poison') {
          touchLoop(h._fxId, 'nature/tornado', h.x, h.y, {
            variant: 'poison',
            palette: PALETTES.poison,
            offsetY: 22,
            speed: 1.2,
            layer: 'front',
            boundR: h.r + 80
          });
        } else {
          touchLoop(h._fxId, 'nature/tornado', h.x, h.y, {
            variant: h.isVacuum ? 'vacuum' : 'wind',
            palette: PALETTES.wind,
            offsetY: 22,
            speed: h.isVacuum ? 1.45 : 1.15,
            layer: 'front',
            boundR: h.r + 80
          });
        }
      } else if (h.type === 'fire_zone') {
        const rPx = Math.max(24, Math.round(h.r / PIXEL_SCALE));
        touchLoop(h._fxId, 'td/fire-zone', h.x, h.y, {
          variant: 'td_fire_zone_' + rPx,
          palette: PALETTES.flame,
          extra: { radius: rPx },
          layer: 'both',
          boundR: h.r + 60
        });
      } else if (h.type === 'storm') {
        touchLoop(h._fxId, 'lightning/storm-cloud', h.x, h.y, {
          variant: h.plasma ? 'plasma' : 'storm',
          palette: h.plasma ? PALETTES.plasma : PALETTES.lightning,
          offsetY: 18,
          speed: h.plasma ? 1.45 : 1.15,
          layer: 'front',
          boundR: h.r + 80
        });
      } else if (h.type === 'meteor') {
        touchLoop(h._fxId + '_rune', 'arcane/rune-circle', h.x, h.y, {
          variant: 'meteor_rune',
          palette: PALETTES.flame,
          offsetY: 8,
          speed: 2.2,
          layer: 'back',
          boundR: h.r + 60
        });
      } else if (h.type === 'steam_fog') {
        const rPx = Math.max(28, Math.round(h.r / PIXEL_SCALE));
        touchLoop(h._fxId, 'td/steam-fog', h.x, h.y, {
          variant: 'td_steam_' + rPx,
          palette: PALETTES.steam,
          extra: { radius: rPx },
          layer: 'both',
          boundR: h.r + 80
        });
      }
    }

    // 2b. 大地石柱三態常駐立體模型（銳利尖刺岩柱／噴發火山錐／符文雷晶塔，徹底取代方塊與鍋子／線圈）
    for (let i = 0; i < st.pillars.length; i++) {
      const pl = st.pillars[i];
      const rPx = Math.max(10, Math.round((pl.r || 24) / PIXEL_SCALE));
      const mode = pl.mode || 'rock';
      const blinking = pl.life < 1.5 && Math.floor(st.gameTime * 10) % 2 === 0;
      if (mode === 'magma') {
        touchLoop('pil_fx_' + pl.id, 'td/pillar-volcano', pl.x, pl.y, {
          variant: 'volcano_' + rPx,
          extra: { radius: rPx },
          light: blinking ? 0.55 : 1.0,
          layer: 'both',
          boundR: 130
        });
      } else if (mode === 'tesla') {
        touchLoop('pil_fx_' + pl.id, 'td/pillar-storm', pl.x, pl.y, {
          variant: 'storm_' + rPx,
          extra: { radius: rPx },
          light: blinking ? 0.55 : 1.0,
          layer: 'both',
          boundR: 140
        });
      } else {
        touchLoop('pil_fx_' + pl.id, 'td/pillar-rock', pl.x, pl.y, {
          variant: 'rock_' + rPx,
          extra: { radius: rPx },
          light: blinking ? 0.55 : 1.0,
          layer: 'both',
          boundR: 110
        });
      }
    }

    // 2c. 飛行投射物（火球、冰矛、風刃、毒彈、敵方彈體）
    for (let i = 0; i < st.projectiles.length; i++) {
      const pr = st.projectiles[i];
      if (!pr._fxId) pr._fxId = 'pr_' + nextSeed();
      const ang = Math.atan2(pr.vy || 0, pr.vx || 1);
      if (pr.fromPlayer) {
        if (pr.element === 'flame') {
          touchLoop(pr._fxId, 'fire/fireball', pr.x, pr.y, {
            variant: 'flame',
            palette: PALETTES.flame,
            angle: ang,
            speed: 1.4,
            extra: { radius: Math.max(4, Math.round((pr.r || 11) / 2.2)) },
            layer: 'front',
            boundR: 140
          });
        } else if (pr.element === 'frost') {
          touchLoop(pr._fxId, 'ice/ice-lance', pr.x, pr.y, {
            variant: 'frost',
            palette: PALETTES.frost,
            angle: ang,
            speed: 1.35,
            layer: 'front',
            boundR: 140
          });
        } else if (pr.element === 'wind') {
          touchLoop(pr._fxId, 'projectiles/energy-disc', pr.x, pr.y, {
            variant: 'wind',
            palette: PALETTES.wind,
            angle: ang,
            speed: 1.6,
            layer: 'front',
            boundR: 120
          });
        } else if (pr.element === 'poison') {
          touchLoop(pr._fxId, 'projectiles/plasma-shot', pr.x, pr.y, {
            variant: 'poison',
            palette: PALETTES.poison,
            angle: ang,
            speed: 1.35,
            layer: 'front',
            boundR: 120
          });
        } else {
          touchLoop(pr._fxId, 'projectiles/plasma-shot', pr.x, pr.y, {
            variant: 'physical',
            palette: PALETTES.physical,
            angle: ang,
            speed: 1.3,
            layer: 'front',
            boundR: 100
          });
        }
      } else {
        touchLoop(pr._fxId, 'projectiles/plasma-shot', pr.x, pr.y, {
          variant: 'enemy',
          palette: PALETTES.enemy,
          angle: ang,
          speed: 1.3,
          light: 0.75,
          layer: 'front',
          boundR: 100
        });
      }
    }

    // 2d. 玩家增益（環身冰刃 5 枚旋轉冰晶、冰晶/鐵壁護盾、閃避疾風線）
    if (player.buffs.iceBlades > 0) {
      for (let i = 0; i < 5; i++) {
        const a = st.gameTime * 4.8 + i * (Math.PI * 2 / 5);
        const bx = player.x + Math.cos(a) * 68;
        const by = player.y + Math.sin(a) * 68;
        touchLoop('player_iceblade_' + i, 'ice/ice-crystal', bx, by, {
          variant: 'iceblade',
          palette: PALETTES.frost,
          offsetY: 16,
          speed: 1.6,
          phase: i * 0.4,
          light: 0.8,
          layer: 'front',
          boundR: 80
        });
      }
    }
    if (player.shield > 0 && player.shieldTimer > 0) {
      touchLoop('player_shield', 'holy/divine-shield', player.x, player.y, {
        variant: 'shield',
        palette: PALETTES.frost,
        offsetY: player.r,
        entityR: player.r,
        extra: { radius: Math.round((player.r + 12) / PIXEL_SCALE) },
        light: 0.75,
        layer: 'both',
        boundR: 90
      });
    }
    if (player.dodgeTimer > 0) {
      const ang = Math.atan2(player.dodgeVy || player.dirY, player.dodgeVx || player.dirX);
      touchLoop('player_dodge', 'status/haste', player.x, player.y, {
        variant: 'dodge',
        palette: PALETTES.wind,
        offsetY: player.r,
        angle: ang,
        entityR: player.r,
        speed: 1.5,
        layer: 'back',
        boundR: 110
      });
    }

    // 2e. 可見敵人的元素異常狀態（燃燒／中毒／凍結／暈眩／超導，上限 10 隻最近敵人維持 60fps）
    const activeChunks = RPG.world ? RPG.world.getActiveChunks(2) : [];
    const statusCandidates = [];
    const camCx = st.camera.x + st.viewW * 0.5;
    const camCy = st.camera.y + st.viewH * 0.5;
    for (let c = 0; c < activeChunks.length; c++) {
      const ch = activeChunks[c];
      for (let j = 0; j < ch.enemies.length; j++) {
        const e = ch.enemies[j];
        if (!e.alive) continue;
        const hasStatus = e.burnTimer > 0 || (e.poisonTimer || 0) > 0 || e.freezeTimer > 0 || e.stunTimer > 0 || (e.superconductTimer || 0) > 0;
        if (!hasStatus) continue;
        const distCam = Math.hypot(e.x - camCx, e.y - camCy);
        if (distCam > Math.max(st.viewW, st.viewH) * 0.75 + 140) continue;
        statusCandidates.push({ e, distCam });
      }
    }
    statusCandidates.sort((a, b) => a.distCam - b.distCam);
    const maxS = Math.min(MAX_ENEMY_STATUS_FX, statusCandidates.length);
    for (let i = 0; i < maxS; i++) {
      const e = statusCandidates[i].e;
      if (!e._fxId) e._fxId = 'en_' + nextSeed();
      if (e.burnTimer > 0) {
        touchLoop(e._fxId + '_burn', 'status/burning', e.x, e.y, {
          variant: 'burn',
          palette: PALETTES.flame,
          offsetY: e.r,
          entityR: e.r,
          entityColor: e.color,
          light: 0.7,
          layer: 'front',
          boundR: 80
        });
      }
      if ((e.poisonTimer || 0) > 0) {
        touchLoop(e._fxId + '_psn', 'status/poisoned', e.x, e.y, {
          variant: 'poison',
          palette: PALETTES.poison,
          offsetY: e.r,
          entityR: e.r,
          entityColor: e.color,
          light: 0.6,
          layer: 'front',
          boundR: 80
        });
      }
      if (e.stunTimer > 0) {
        touchLoop(e._fxId + '_stun', 'status/stunned', e.x, e.y, {
          variant: 'stun',
          palette: PALETTES.lightning,
          offsetY: e.r,
          entityR: e.r,
          light: 0.7,
          layer: 'front',
          boundR: 80
        });
      }
      if ((e.superconductTimer || 0) > 0) {
        touchLoop(e._fxId + '_sc', 'lightning/electrified', e.x, e.y, {
          variant: 'sc',
          palette: PALETTES.superconduct,
          offsetY: e.r,
          entityR: e.r,
          entityColor: e.color,
          light: 0.65,
          layer: 'front',
          boundR: 80
        });
      }
      if (e.freezeTimer > 0) {
        touchLoop(e._fxId + '_frz', 'ice/ice-crystal', e.x, e.y, {
          variant: e.toxicIce ? 'toxic_ice' : 'ice',
          palette: e.toxicIce ? PALETTES.toxicIce : PALETTES.frost,
          offsetY: e.r + 4,
          light: 0.7,
          layer: 'front',
          boundR: 80
        });
      }
    }

    // 3. 推進所有循環特效；未被 touch 的呼叫 stop() 平滑退場
    loopMap.forEach((entry, key) => {
      if (!entry.touched && !entry.stopping) {
        entry.stopping = true;
        entry.fx.stop();
      }
      entry.fx.update(dt * entry.speed);
      if (entry.fx.done()) {
        loopMap.delete(key);
      }
    });
  }

  function isVisible(wx, wy, boundR, camera, viewW, viewH) {
    return (
      wx + boundR >= camera.x - CULL_MARGIN &&
      wx - boundR <= camera.x + viewW + CULL_MARGIN &&
      wy + boundR >= camera.y - CULL_MARGIN &&
      wy - boundR <= camera.y + viewH + CULL_MARGIN
    );
  }

  function renderLayerPass(ctx, layer, passName) {
    const lib = getLib();
    if (!lib) return;
    const st = RPG.state;
    const camera = st.camera;
    const pw = Math.ceil(st.viewW / PIXEL_SCALE) + 2;
    const ph = Math.ceil(st.viewH / PIXEL_SCALE) + 2;
    if (!ensureLayerSize(layer, pw, ph)) return;

    const ox = Math.floor(camera.x / PIXEL_SCALE);
    const oy = Math.floor(camera.y / PIXEL_SCALE);
    const needRedraw = forceRedraw ||
      layer.lastRenderTime < 0 ||
      (st.gameTime - layer.lastRenderTime) >= VFX_REDRAW_INTERVAL ||
      Math.abs(ox - layer.ox) > 12 ||
      Math.abs(oy - layer.oy) > 12;

    if (!needRedraw) {
      if (layer.hasContent) {
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(layer.canvas, layer.ox * PIXEL_SCALE, layer.oy * PIXEL_SCALE, layer.w * PIXEL_SCALE, layer.h * PIXEL_SCALE);
        ctx.restore();
      }
      return;
    }

    layer.ox = ox;
    layer.oy = oy;
    layer.lastRenderTime = st.gameTime;
    layer.frame.ox = ox;
    layer.frame.oy = oy;
    lib.core.clearFrame(layer.frame);

    let drawn = 0;

    // 地面判定範圍低調像素輔助圈（僅針對落點預警／雷雲繪製；毒池、焦土、龍捲與蒸氣霧已自帶俯視 360° 邊界）
    if (passName === 'back') {
      for (let i = 0; i < st.hazards.length; i++) {
        const h = st.hazards[i];
        if (h.type !== 'meteor' && h.type !== 'abs_zero' && h.type !== 'storm') continue;
        if (!isVisible(h.x, h.y, (h.r || 100) + 40, camera, st.viewW, st.viewH)) continue;
        const ringCol = h.type === 'meteor' ? '#f97316'
          : (h.type === 'abs_zero') ? '#7dd3fc'
          : (h.plasma ? '#e879f9' : '#fde047');
        drawGroundRing(layer.frame, h.x, h.y, h.r || 90, ringCol, h.type === 'storm' ? 0.5 : 0.85);
        drawn++;
      }
    }

    // 繪製所有活躍的循環特效（含大地石柱三態：尖刺岩柱／火山熔岩柱／符文雷晶柱）
    loopMap.forEach(entry => {
      if (entry.layer !== 'both' && entry.layer !== passName) return;
      if (!isVisible(entry.wx, entry.wy, entry.boundR, camera, st.viewW, st.viewH)) return;
      entry.fx.draw(layer.frame, entry.layer === 'both' ? passName : undefined);
      drawn++;
    });

    // 繪製所有活躍的 One-Shot 特效
    for (let i = 0; i < oneShots.length; i++) {
      const e = oneShots[i];
      if (e.layer !== 'both' && e.layer !== passName) continue;
      if (!isVisible(e.wx, e.wy, e.boundR, camera, st.viewW, st.viewH)) continue;
      e.fx.draw(layer.frame, e.layer === 'both' ? passName : undefined);
      drawn++;
    }

    // 前景層最後繪製動態點對點電弧／地脈束（保證高亮度閃電在最上層）
    if (passName === 'front') {
      for (let i = 0; i < st.bolts.length; i++) {
        const b = st.bolts[i];
        const mx = (b.x1 + b.x2) * 0.5, my = (b.y1 + b.y2) * 0.5;
        const br = Math.hypot(b.x2 - b.x1, b.y2 - b.y1) * 0.5 + 80;
        if (!isVisible(mx, my, br, camera, st.viewW, st.viewH)) continue;
        drawDynamicBolt(layer.frame, b, st.gameTime);
        drawn++;
      }
    }

    if (drawn === 0) {
      layer.hasContent = false;
      return;
    }

    const lightK = st.a11y.reducedMotion ? 0.45 : 1.0;
    lib.core.composite(layer.frame, layer.img.data, null, lightK);
    layer.ctx.putImageData(layer.img, 0, 0);
    layer.hasContent = true;

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(layer.canvas, ox * PIXEL_SCALE, oy * PIXEL_SCALE, pw * PIXEL_SCALE, ph * PIXEL_SCALE);
    ctx.restore();
  }

  function renderBack(ctx) {
    renderLayerPass(ctx, backLayer, 'back');
  }

  function renderFront(ctx) {
    renderLayerPass(ctx, frontLayer, 'front');
    forceRedraw = false;
  }

  // 清空／快照工具（供 main.js 自檢避免殘留測試視覺）
  function snapshot() {
    return { oneShotLen: oneShots.length };
  }

  function restore(snap) {
    if (snap && typeof snap.oneShotLen === 'number') {
      oneShots.length = Math.min(oneShots.length, snap.oneShotLen);
    }
  }

  function clearAll() {
    oneShots.length = 0;
    loopMap.clear();
    backLayer.hasContent = false;
    backLayer.lastRenderTime = -1;
    frontLayer.hasContent = false;
    frontLayer.lastRenderTime = -1;
    forceRedraw = true;
  }

  function getStats() {
    const lib = getLib();
    return {
      ready: !!lib,
      effectCount: lib ? lib.effectIds.length : 0,
      activeOneShots: oneShots.length,
      activeLoops: loopMap.size,
      pixelScale: PIXEL_SCALE
    };
  }

  RPG.pixelfx = {
    PIXEL_SCALE,
    PALETTES,
    makeRoundActor,
    spawnFx,
    touchLoop,
    playSkillFx,
    spawnBurst,
    update,
    renderBack,
    renderFront,
    snapshot,
    restore,
    clearAll,
    getStats
  };
})(window.RPG = window.RPG || {});
