(function (RPG) {
  'use strict';

  // PixelFX 風格程序化像素特效引擎（離屏低解析像素網格＋雙緩衝加色輝光＋即時調色盤染色）
  // 100% 純 JS 離線生成，零外部貼圖，實戰以 imageSmoothingEnabled = false 貼圖維持 60fps

  const PALETTES = {
    flame:     ['#2a0a0a', '#7f1d1d', '#dc2626', '#f97316', '#facc15', '#fffbeb'],
    frost:     ['#082f49', '#0369a1', '#0ea5e9', '#38bdf8', '#bae6fd', '#ffffff'],
    lightning: ['#2e1065', '#6b21a8', '#ca8a04', '#eab308', '#fde047', '#ffffff'],
    plasma:    ['#3b0764', '#86198f', '#c026d3', '#e879f9', '#f5d0fe', '#ffffff'],
    wind:      ['#042f2e', '#115e59', '#0d9488', '#2dd4bf', '#99f6e4', '#f0fdfa'],
    poison:    ['#052e16', '#14532d', '#16a34a', '#22c55e', '#86efac', '#ecfccb'],
    earth:     ['#1c1917', '#44403c', '#57534e', '#78716c', '#a8a29e', '#e7e5e4'],
    magma:     ['#290f07', '#571d0c', '#9a3412', '#ea580c', '#f97316', '#fde047'],
    tesla:     ['#0f172a', '#1e3a8a', '#0284c7', '#38bdf8', '#fde047', '#ffffff'],
    physical:  ['#451a03', '#b45309', '#f59e0b', '#fde047', '#fef9c3', '#ffffff'],
    whirlwind: ['#0c4a6e', '#0284c7', '#38bdf8', '#7dd3fc', '#e0f2fe', '#ffffff'],
    steam:     ['#334155', '#475569', '#64748b', '#94a3b8', '#cbd5e1', '#f1f5f9'],
    enemy:     ['#3b0764', '#881337', '#e11d48', '#fb7185', '#fecdd3', '#ffffff']
  };

  function hash(n) {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }

  function makeBuffer(w, h, drawFn) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    drawFn(g, w, h);
    return c;
  }

  const cache = {};

  function getFrames(key, count, w, h, frameBuilder) {
    if (cache[key]) return cache[key];
    const arr = [];
    for (let f = 0; f < count; f++) {
      arr.push(makeBuffer(w, h, (g) => frameBuilder(g, w, h, f, count)));
    }
    cache[key] = arr;
    return arr;
  }

  // 1. 像素彈體（火球／冰矛／風刃／毒彈／敵方彈體）
  function getProjectileFrames(kind) {
    if (kind === 'fireball') {
      const pal = PALETTES.flame;
      return getFrames('proj_fire', 4, 34, 18, (g, w, h, f) => {
        const cx = 23, cy = 9;
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const dx = x - cx, dy = y - cy;
            let d;
            if (dx >= 0) {
              d = Math.hypot(dx / 6.5, dy / 5.8);
            } else {
              const taper = 1 + dx / 22;
              if (taper <= 0) continue;
              const wave = Math.sin(dx * 0.6 + f * 1.6) * 1.3;
              d = Math.abs(dy - wave) / (5.8 * taper) + (-dx / 25) * 0.62;
            }
            const n = (hash(x * 13 + y * 29 + f * 53) - 0.5) * 0.26;
            const v = 1 - (d + n);
            if (v > 0.06) {
              const idx = Math.min(5, Math.max(0, Math.floor(v * 6.2)));
              if (idx === 0 && (x + y) % 2 !== 0) continue;
              g.fillStyle = pal[idx];
              g.fillRect(x, y, 1, 1);
            }
          }
        }
      });
    }
    if (kind === 'ice') {
      const pal = PALETTES.frost;
      return getFrames('proj_ice', 2, 30, 14, (g, w, h, f) => {
        const cx = 19, cy = 7;
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const dx = x - cx, dy = y - cy;
            const halfW = dx >= 0 ? (9 - dx) * 0.55 : Math.max(0, 5 + dx * 0.3);
            if (Math.abs(dy) <= halfW) {
              const v = 1 - Math.abs(dy) / (halfW + 0.5) - (dx < -3 ? (-dx - 3) / 16 : 0);
              const idx = Math.min(5, Math.max(0, Math.floor(v * 5.8)));
              if (dx < -9 && (x + y + f) % 2 !== 0) continue;
              g.fillStyle = pal[idx];
              g.fillRect(x, y, 1, 1);
            }
          }
        }
      });
    }
    if (kind === 'wind') {
      const pal = PALETTES.wind;
      return getFrames('proj_wind', 3, 24, 24, (g, w, h, f) => {
        const cx = 12, cy = 12;
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const dx = x - cx, dy = y - cy;
            const r = Math.hypot(dx, dy);
            const rIn = Math.hypot(dx + 4, dy);
            if (dx > -4 && r <= 10.5 && rIn >= 7.2) {
              const v = (r - 7.0) / 3.6;
              const idx = Math.min(5, Math.max(1, Math.floor(v * 5.4)));
              if (dx < 0 && (x + y + f) % 2 !== 0) continue;
              g.fillStyle = pal[idx];
              g.fillRect(x, y, 1, 1);
            }
          }
        }
      });
    }
    if (kind === 'poison') {
      const pal = PALETTES.poison;
      return getFrames('proj_poison', 4, 24, 16, (g, w, h, f) => {
        const cx = 15, cy = 8;
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const dx = x - cx, dy = y - cy;
            const d = dx >= 0 ? Math.hypot(dx / 5.5, dy / 5.0) : Math.hypot(dx / 12, dy / (4.8 * Math.max(0.15, 1 + dx / 14)));
            const wobble = Math.sin(dx * 0.7 + f * 1.5) * 0.14;
            const v = 1 - (d + wobble);
            if (v > 0.08) {
              const idx = Math.min(5, Math.max(0, Math.floor(v * 5.8)));
              if (idx <= 1 && (x + y) % 2 !== 0) continue;
              g.fillStyle = pal[idx];
              g.fillRect(x, y, 1, 1);
            }
          }
        }
      });
    }
    // 敵方／一般像素彈體
    const pal = kind === 'enemy' ? PALETTES.enemy : PALETTES.physical;
    return getFrames('proj_' + kind, 2, 16, 16, (g, w, h, f) => {
      const cx = 8, cy = 8;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const d = Math.hypot(x - cx, y - cy) / 6.2;
          if (d < 1.0) {
            const idx = Math.min(5, Math.max(0, Math.floor((1 - d) * 6.0) + (f % 2 === 0 ? 0 : 0)));
            g.fillStyle = pal[idx];
            g.fillRect(x, y, 1, 1);
          }
        }
      }
    });
  }

  // 2. 厚重像素月牙斬擊（帶尾部棋盤格像素漸隱）
  function getSlashFrames(isHeavy) {
    const key = isHeavy ? 'slash_heavy' : 'slash_norm';
    const pal = isHeavy ? PALETTES.flame : PALETTES.physical;
    const sz = isHeavy ? 34 : 28;
    return getFrames(key, 3, sz, sz, (g, w, h, f) => {
      const half = sz / 2;
      const maxR = half - 1.5;
      const inR = maxR - (isHeavy ? 5.2 : 4.0);
      const shift = isHeavy ? 4.2 : 3.4;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const dx = x - half, dy = y - half;
          const r = Math.hypot(dx, dy);
          const a = Math.atan2(dy, dx);
          if (a < -1.25 || a > 1.25) continue;
          const rIn = Math.hypot(dx + shift, dy);
          if (r <= maxR && rIn >= inR) {
            const edge = (r - inR) / (maxR - inR + 0.5);
            const trail = (a + 1.25) / 2.5;
            const fade = 1 - f * 0.25;
            if ((trail < 0.24 + f * 0.14) && (x + y) % 2 !== 0) continue;
            const bright = (edge * 0.65 + (1 - Math.abs(trail - 0.55) * 1.2) * 0.55) * fade;
            const idx = Math.min(5, Math.max(1, Math.floor(bright * 5.8)));
            g.fillStyle = pal[idx];
            g.fillRect(x, y, 1, 1);
          }
        }
      }
    });
  }

  // 3. 像素旋風斬（雙層旋轉厚刃）
  function getWhirlwindFrames() {
    const pal = PALETTES.whirlwind;
    return getFrames('whirlwind', 4, 42, 42, (g, w, h, f) => {
      const half = 21;
      const rotOff = (f / 4) * Math.PI * 2;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const dx = x - half, dy = y - half;
          const r = Math.hypot(dx, dy);
          if (r < 12 || r > 20) continue;
          const a = Math.atan2(dy, dx) + rotOff;
          const band = Math.sin(a * 2 + r * 0.22);
          if (band > 0.18) {
            if (band < 0.42 && (x + y) % 2 !== 0) continue;
            const idx = Math.min(5, Math.max(1, Math.floor(((r - 12) / 8 * 0.5 + band * 0.65) * 5.2)));
            g.fillStyle = pal[idx];
            g.fillRect(x, y, 1, 1);
          }
        }
      }
    });
  }

  // 4. 像素石柱（大地／熔岩／避雷，完全取代 Emoji）
  function getPillarFrames(mode) {
    const pal = mode === 'magma' ? PALETTES.magma : (mode === 'tesla' ? PALETTES.tesla : PALETTES.earth);
    return getFrames('pillar_' + mode, 3, 20, 22, (g, w, h, f) => {
      const cx = 10, cy = 11;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const dx = x - cx, dy = y - cy;
          const oct = Math.abs(dx) + Math.abs(dy) <= 12 && Math.abs(dx) <= 7 && Math.abs(dy) <= 8;
          if (!oct) continue;
          let idx = dy < -2 ? 4 : (dy < 3 ? 2 : 1);
          if (Math.abs(dx) === 7 || Math.abs(dy) === 8 || Math.abs(dx) + Math.abs(dy) === 12) idx = 0;
          // 岩縫與核心
          const onCrack = (dx === 0 && dy > -5 && dy < 5) || (dy === -1 && dx > -4 && dx < 4);
          if (onCrack) idx = mode === 'rock' ? 0 : (f === 1 ? 5 : 4);
          const cr = Math.hypot(dx, dy);
          if (mode === 'magma' && cr < 2.6 + (f === 1 ? 0.5 : 0)) idx = 5;
          else if (mode === 'magma' && cr < 4.2) idx = 4;
          else if (mode === 'tesla' && cr < 2.5) idx = 5;
          else if (mode === 'tesla' && cr < 4.5 && (Math.abs(dx) === 3 || Math.abs(dy) === 3)) idx = f % 2 === 0 ? 4 : 3;
          g.fillStyle = pal[idx];
          g.fillRect(x, y, 1, 1);
        }
      }
    });
  }

  // 5. 調色盤即時染色像素龍捲（Palette Swap）
  function getTornadoFrames(elem) {
    const pal = PALETTES[elem] || PALETTES.wind;
    return getFrames('tor_' + (elem || 'wind'), 4, 36, 36, (g, w, h, f) => {
      const half = 18;
      const rot = (f / 4) * Math.PI * 2;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const dx = x - half, dy = y - half;
          const r = Math.hypot(dx, dy);
          if (r > 17 || r < 2.5) continue;
          const a = Math.atan2(dy, dx) + rot;
          const spiral = Math.sin(a * 2 + r * 0.55);
          if (spiral > 0.08) {
            if (r > 14 && (x + y) % 2 !== 0) continue;
            const v = (1 - r / 17) * 0.55 + spiral * 0.55;
            const idx = Math.min(5, Math.max(1, Math.floor(v * 5.6)));
            g.fillStyle = pal[idx];
            g.fillRect(x, y, 1, 1);
          }
        }
      }
    });
  }

  // 6. 像素場地（毒池／焦土／蒸氣霧／雷雲／電漿）
  function getHazardFrames(type) {
    if (type === 'poison_pool') {
      const pal = PALETTES.poison;
      return getFrames('haz_poison', 4, 38, 38, (g, w, h, f) => {
        const half = 19;
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const dx = x - half, dy = y - half;
            const r = Math.hypot(dx, dy);
            const a = Math.atan2(dy, dx);
            const edge = 15.5 + Math.sin(a * 4 + f * 0.8) * 1.4 + Math.cos(a * 3) * 1.0;
            if (r > edge) continue;
            if (r > edge - 1.3) { g.fillStyle = pal[3]; g.fillRect(x, y, 1, 1); continue; }
            if ((x + y) % 2 === 0 || r < edge - 3) {
              g.fillStyle = r < 9 ? pal[2] : pal[1];
              g.fillRect(x, y, 1, 1);
            }
          }
        }
        // 冒泡毒氣環
        [[12, 14, 0], [24, 22, 2], [22, 11, 1], [14, 25, 3]].forEach(([bx, by, off]) => {
          const ph = (f + off) % 4;
          g.fillStyle = ph >= 2 ? pal[5] : pal[4];
          if (ph === 0) g.fillRect(bx, by, 2, 2);
          else if (ph === 1) { g.fillRect(bx - 1, by - 1, 3, 1); g.fillRect(bx - 1, by + 1, 3, 1); g.fillRect(bx - 1, by, 1, 1); g.fillRect(bx + 1, by, 1, 1); }
          else if (ph === 2) { g.fillRect(bx - 2, by, 1, 1); g.fillRect(bx + 2, by, 1, 1); g.fillRect(bx, by - 2, 1, 1); g.fillRect(bx, by + 2, 1, 1); }
        });
      });
    }
    if (type === 'fire_zone') {
      const pal = PALETTES.flame;
      return getFrames('haz_fire', 4, 36, 36, (g, w, h, f) => {
        const half = 18;
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const dx = x - half, dy = y - half;
            const r = Math.hypot(dx, dy);
            if (r > 16) continue;
            if (r > 14.5 && (x + y) % 2 === 0) { g.fillStyle = pal[2]; g.fillRect(x, y, 1, 1); continue; }
            const crack = Math.abs(Math.sin((dx + dy) * 0.45) * Math.cos((dx - dy) * 0.38));
            if (crack < 0.14 && r < 14) {
              g.fillStyle = (hash(x * 7 + y * 13 + f) > 0.45) ? pal[4] : pal[3];
              g.fillRect(x, y, 1, 1);
            } else if ((x + y) % 2 === 0) {
              g.fillStyle = pal[1];
              g.fillRect(x, y, 1, 1);
            }
          }
        }
      });
    }
    if (type === 'steam_fog') {
      const pal = PALETTES.steam;
      return getFrames('haz_steam', 4, 36, 36, (g, w, h, f) => {
        const puffs = [[13 + (f % 2), 15, 9], [23 - (f % 2), 16, 8], [18, 22 - (f === 2 ? 1 : 0), 9], [18, 12, 8]];
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            let best = 0;
            for (let i = 0; i < puffs.length; i++) {
              const v = 1 - Math.hypot(x - puffs[i][0], y - puffs[i][1]) / puffs[i][2];
              if (v > best) best = v;
            }
            if (best > 0.1 && (x + y + f) % 2 === 0) {
              g.fillStyle = best > 0.55 ? pal[5] : pal[4];
              g.fillRect(x, y, 1, 1);
            }
          }
        }
      });
    }
    // storm / plasma
    const isPlasma = type === 'plasma';
    const pal = isPlasma ? PALETTES.plasma : PALETTES.lightning;
    return getFrames('haz_' + type, 4, 36, 36, (g, w, h, f) => {
      const half = 18;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const r = Math.hypot(x - half, y - half);
          if (r > 16.5) continue;
          if (r > 15 && (x + y + f) % 2 === 0) { g.fillStyle = pal[4]; g.fillRect(x, y, 1, 1); continue; }
          if ((x + y) % 2 === 0 && r < 14.5) { g.fillStyle = pal[1]; g.fillRect(x, y, 1, 1); }
        }
      }
      // 隨機微閃電火花
      const sx = 10 + ((f * 7) % 16), sy = 10 + ((f * 11) % 16);
      g.fillStyle = pal[5];
      g.fillRect(sx, sy, 2, 1); g.fillRect(sx + 1, sy + 1, 2, 1);
    });
  }

  // 7. 多影格像素爆發（毒氣爆燃／碎冰／超載／超導／火爆／碎柱／擴散）
  function getBurstFrames(kind) {
    const palMap = {
      poison_blast: PALETTES.poison,
      shatter:      PALETTES.frost,
      overload:     PALETTES.flame,
      superconduct: PALETTES.frost,
      fire_burst:   PALETTES.flame,
      rock_shatter: PALETTES.earth,
      swirl:        PALETTES.wind
    };
    const pal = palMap[kind] || PALETTES.flame;
    return getFrames('burst_' + kind, 6, 36, 36, (g, w, h, f, total) => {
      const half = 18;
      const t = f / (total - 1); // 0..1
      const outerR = 5 + t * 12.5;
      const innerR = t < 0.35 ? 0 : (t - 0.35) * 16;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const dx = x - half, dy = y - half;
          const r = Math.hypot(dx, dy);
          const a = Math.atan2(dy, dx);
          let mod = 0;
          if (kind === 'shatter') {
            mod = Math.pow(Math.abs(Math.cos(a * 3)), 2) * 4.5;
          } else if (kind === 'overload') {
            mod = Math.pow(Math.abs(Math.cos(a * 4)), 2) * 4.0;
          } else if (kind === 'poison_blast' || kind === 'fire_burst') {
            mod = Math.sin(a * 5 + f) * 1.8 + Math.cos(a * 3) * 1.2;
          }
          const maxHere = outerR + mod;
          if (r <= maxHere && r >= innerR) {
            if (t > 0.65 && (x + y + f) % 2 !== 0) continue;
            const norm = 1 - (r - innerR) / Math.max(1, maxHere - innerR);
            let idx = Math.min(5, Math.max(1, Math.floor((norm * 0.75 + (1 - t) * 0.45) * 5.8)));
            if (kind === 'poison_blast' && t < 0.4 && r < 6) {
              g.fillStyle = r < 3 ? '#ffffff' : '#fde047';
              g.fillRect(x, y, 1, 1);
              continue;
            }
            if (kind === 'superconduct' && (x + y) % 2 === 0 && r > outerR - 3) {
              g.fillStyle = '#c084fc';
              g.fillRect(x, y, 1, 1);
              continue;
            }
            g.fillStyle = pal[idx];
            g.fillRect(x, y, 1, 1);
          }
        }
      }
    });
  }

  // 輔助：在主畫布上貼出像素精靈＋可選加色發光層（Dual Buffer）
  function drawPixelSprite(ctx, buf, x, y, scale, angle, alpha, glowColor, glowRadius) {
    ctx.save();
    ctx.translate(x, y);
    if (glowColor && !RPG.state.a11y.reducedMotion) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = (alpha !== undefined ? alpha : 1) * 0.28;
      const gr = glowRadius || (buf.width * scale * 0.55);
      const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, gr);
      grad.addColorStop(0, glowColor);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(0, 0, gr, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    if (angle) ctx.rotate(angle);
    if (alpha !== undefined && alpha < 1) ctx.globalAlpha = alpha;
    ctx.imageSmoothingEnabled = false;
    const dw = buf.width * scale;
    const dh = buf.height * scale;
    ctx.drawImage(buf, -dw / 2, -dh / 2, dw, dh);
    ctx.restore();
  }

  // 8. 像素階梯落雷（Bresenham 塊狀折線＋分支＋落點十字星爆）
  function drawPixelBolt(ctx, b) {
    const px = 4;
    const isPlasma = b.color === '#e879f9';
    const coreCol = '#ffffff';
    const midCol = isPlasma ? '#f0abfc' : '#fde047';
    const outerCol = isPlasma ? 'rgba(192,38,211,0.45)' : 'rgba(234,179,8,0.42)';

    const dx = b.x2 - b.x1, dy = b.y2 - b.y1;
    const dist = Math.hypot(dx, dy) || 1;
    const nx = -dy / dist, ny = dx / dist;
    const segs = Math.max(4, Math.min(8, Math.floor(dist / 36)));
    const seed = Math.round(b.x1 * 3 + b.y2 * 7);

    const pts = [[b.x1, b.y1]];
    for (let i = 1; i < segs; i++) {
      const t = i / segs;
      const jitter = (hash(seed + i * 19) - 0.5) * 28;
      pts.push([b.x1 + dx * t + nx * jitter, b.y1 + dy * t + ny * jitter]);
    }
    pts.push([b.x2, b.y2]);

    const drawGridSeg = (ax, ay, bx, by, thick, col) => {
      const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / px));
      ctx.fillStyle = col;
      for (let i = 0; i <= steps; i++) {
        const sx = Math.round((ax + (bx - ax) * i / steps) / px) * px;
        const sy = Math.round((ay + (by - ay) * i / steps) / px) * px;
        const off = Math.floor(thick / 2) * px;
        ctx.fillRect(sx - off, sy - off, thick * px, thick * px);
      }
    };

    ctx.save();
    ctx.globalAlpha = Math.max(0.2, Math.min(1, b.life / 0.16));
    for (let i = 0; i < pts.length - 1; i++) {
      drawGridSeg(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], 3, outerCol);
    }
    for (let i = 0; i < pts.length - 1; i++) {
      drawGridSeg(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], 2, midCol);
      drawGridSeg(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], 1, coreCol);
    }
    // 短分支電弧
    if (pts.length > 3) {
      const mp = pts[Math.floor(pts.length / 2)];
      const bx = mp[0] + nx * 24 + dx * 0.12;
      const by = mp[1] + ny * 24 + dy * 0.12;
      drawGridSeg(mp[0], mp[1], bx, by, 1, midCol);
    }
    // 落點像素十字星爆
    const ex = Math.round(b.x2 / px) * px, ey = Math.round(b.y2 / px) * px;
    ctx.fillStyle = midCol;
    ctx.fillRect(ex - px * 3, ey, px * 7, px);
    ctx.fillRect(ex, ey - px * 3, px, px * 7);
    ctx.fillStyle = coreCol;
    ctx.fillRect(ex - px, ey - px, px * 3, px * 3);
    ctx.restore();
  }

  function spawnBurst(x, y, kind, scale, glowColor) {
    const st = RPG.state;
    if (!st.pixelBursts) st.pixelBursts = [];
    if (st.pixelBursts.length >= 24) st.pixelBursts.shift();
    st.pixelBursts.push({
      x, y, kind: kind || 'fire_burst',
      scale: scale || 3.2,
      glowColor: glowColor || null,
      life: 0.34, maxLife: 0.34
    });
  }

  RPG.pixelfx = {
    PALETTES,
    getProjectileFrames,
    getSlashFrames,
    getWhirlwindFrames,
    getPillarFrames,
    getTornadoFrames,
    getHazardFrames,
    getBurstFrames,
    drawPixelSprite,
    drawPixelBolt,
    spawnBurst
  };
})(window.RPG = window.RPG || {});
