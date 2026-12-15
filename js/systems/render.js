(function (RPG) {
  'use strict';

  // 渲染管線（前搖預警、五職能幾何剪影、隊長光環、雙層血條+架勢條、小地圖與世界全圖）
  function syncCanvas() {
    const st = RPG.state;
    const canvas = RPG.dom.canvas;
    st.dpr = Math.min(2, window.devicePixelRatio || 1);
    st.viewW = Math.max(300, window.innerWidth);
    st.viewH = Math.max(300, window.innerHeight);
    if (canvas.width !== Math.floor(st.viewW * st.dpr) || canvas.height !== Math.floor(st.viewH * st.dpr)) {
      canvas.width = Math.floor(st.viewW * st.dpr);
      canvas.height = Math.floor(st.viewH * st.dpr);
    }
  }

  function drawEnemySilhouette(e, flash) {
    const ctx = RPG.dom.ctx;
    const isBoss = e.role === 'boss';
    const isDummy = e.role === 'dummy';

    // 1. 腳底接觸陰影與職能／精英／首領低調底盤環（取代粗糙多邊形＋Emoji）
    const shRx = isBoss ? e.r * 1.15 : (e.r * 0.96);
    const shRy = shRx * 0.42;
    ctx.fillStyle = 'rgba(8, 16, 12, 0.36)';
    ctx.beginPath();
    ctx.ellipse(0, e.r * 0.72, shRx, shRy, 0, 0, Math.PI * 2);
    ctx.fill();

    if (isBoss) {
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.72)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(0, e.r * 0.72, shRx * 1.18, shRy * 1.18, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (e.isElite) {
      ctx.strokeStyle = 'rgba(216, 180, 254, 0.85)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(0, e.r * 0.72, shRx * 1.14, shRy * 1.14, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (e.role === 'tank') {
      ctx.strokeStyle = 'rgba(147, 197, 253, 0.62)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(0, e.r * 0.72, shRx * 1.08, shRy * 1.08, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (e.role === 'leader') {
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.72)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, e.r * 0.72, shRx * 1.12, shRy * 1.12, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (e.role === 'sniper') {
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = 'rgba(240, 171, 252, 0.58)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(0, e.r * 0.72, shRx * 1.10, shRy * 1.10, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 2. 繪製去背手繪奇幻角色小圖（自動偵測單張／5 格小怪動作條／6 格 Boss 動作條）
    if (RPG.sprites) {
      let drawSize = 52;
      if (isBoss) drawSize = Math.round(e.r * 2.95);
      else if (isDummy) drawSize = 58;
      else if (e.role === 'swarm') drawSize = 44;
      else if (e.role === 'tank') drawSize = 66;
      else if (e.role === 'leader') drawSize = 58;
      else drawSize = 52;
      if (e.isElite && !isBoss) drawSize = Math.round(drawSize * 1.18);

      ctx.save();
      ctx.translate(0, e.r * 0.76);
      const ok = RPG.sprites.drawSprite(ctx, RPG.sprites.getEnemyKey(e), drawSize, {
        dx: isDummy ? 1 : (e.facingX !== undefined ? e.facingX : 1),
        dy: isDummy ? 0 : (e.facingY || 0),
        isMoving: !isDummy && !!e.isMoving,
        isAttacking: !isDummy && (e.attackAnimTimer || 0) > 0,
        isWindup: !isDummy && !!e.telegraph,
        flash,
        phase: e.animPhase || 0,
        footOffset: 6
      });
      ctx.restore();

      if (ok) {
        // 精英怪保留原造型＋頭頂精緻小金冠，不再用 👹 蓋住本體
        if (e.isElite && !isBoss) {
          const cy = -drawSize * 0.56;
          ctx.fillStyle = '#fde047';
          ctx.strokeStyle = '#78350f';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(-7, cy + 4); ctx.lineTo(-8, cy - 3); ctx.lineTo(-3, cy + 1);
          ctx.lineTo(0, cy - 5); ctx.lineTo(3, cy + 1); ctx.lineTo(8, cy - 3);
          ctx.lineTo(7, cy + 4); ctx.closePath();
          ctx.fill(); ctx.stroke();
        }
        return;
      }
    }

    // 載入完成前的極簡幾何佔位（無 Emoji）
    ctx.fillStyle = (flash && !RPG.state.a11y.reducedMotion) ? '#ffffff' : e.color;
    ctx.strokeStyle = e.stroke;
    ctx.lineWidth = e.isElite ? 3 : 2;
    ctx.beginPath();
    ctx.arc(0, 0, e.r, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }

  // 依怪物與玩家等級差決定顏色（紅：極危險 / 橘：具挑戰 / 綠：匹配 / 灰黑：碾壓）
  function getLevelColor(enemyLv, playerLv) {
    const diff = (enemyLv || 1) - (playerLv || 1);
    if (diff >= 6) return '#f87171';  // 紅：差距太大
    if (diff >= 2) return '#fb923c';  // 橘：差距還可以
    if (diff >= -3) return '#4ade80'; // 綠：等級匹配
    return '#64748b';                 // 黑灰：等級碾壓
  }

  function render() {
    const st = RPG.state;
    const player = st.player;
    const camera = st.camera;
    const ctx = RPG.dom.ctx;
    const miniCanvas = RPG.dom.miniCanvas;
    const miniCtx = RPG.dom.miniCtx;
    const BIOMES = RPG.config.BIOMES;
    const CHUNK_SIZE = RPG.config.CHUNK_SIZE;

    syncCanvas();
    ctx.setTransform(st.dpr, 0, 0, st.dpr, 0, 0);

    const amp = st.a11y.screenShake ? (camera.trauma * camera.trauma * 18) : 0;
    const sx = amp > 0.05 ? amp * RPG.noise.smoothNoise1D(st.gameTime * 28, 17) : 0;
    const sy = amp > 0.05 ? amp * RPG.noise.smoothNoise1D(st.gameTime * 28, 53) : 0;

    ctx.save();
    ctx.translate(-camera.x + sx, -camera.y + sy);

    const active = RPG.world.getActiveChunks(2);

    // 1. 外海基底、主大陸與 5 座外島有機海岸線、生態系分區與確定性地表紋理
    const hash2D = RPG.noise.hash2D;
    const wd = RPG.worldData;
    const minX = camera.x - 160, maxX = camera.x + st.viewW + 160;
    const minY = camera.y - 160, maxY = camera.y + st.viewH + 160;

    // 外海基底與微光海浪
    ctx.fillStyle = '#092e46';
    ctx.fillRect(minX, minY, maxX - minX, maxY - minY);
    const waveOff = (st.a11y.reducedMotion ? 0 : st.gameTime * 22) % 36;

    if (wd) {
      // 淺海礁帶與淺灘沙岸外框
      ctx.fillStyle = 'rgba(14, 116, 144, 0.36)';
      wd.MAINLAND_SHAPES.forEach(s => {
        ctx.beginPath(); ctx.ellipse(s.x, s.y, s.rx + 74, s.ry + 74, 0, 0, Math.PI * 2); ctx.fill();
      });
      wd.ISLANDS.forEach(isl => {
        ctx.beginPath(); ctx.ellipse(isl.x, isl.y, isl.rx + 60, isl.ry + 60, 0, 0, Math.PI * 2); ctx.fill();
      });

      ctx.fillStyle = '#c8b28a';
      wd.MAINLAND_SHAPES.forEach(s => {
        ctx.beginPath(); ctx.ellipse(s.x, s.y, s.rx + 42, s.ry + 42, 0, 0, Math.PI * 2); ctx.fill();
      });
      wd.ISLANDS.forEach(isl => {
        ctx.beginPath(); ctx.ellipse(isl.x, isl.y, isl.rx + 32, isl.ry + 32, 0, 0, Math.PI * 2); ctx.fill();
      });

      // 主大陸與外島陸地基底（使用 clip 讓離屏快取之無縫手繪地表自然貼合海岸線）
      ctx.save();
      ctx.beginPath();
      wd.MAINLAND_SHAPES.forEach(s => {
        ctx.moveTo(s.x + s.rx, s.y);
        ctx.ellipse(s.x, s.y, s.rx, s.ry, 0, 0, Math.PI * 2);
      });
      wd.ISLANDS.forEach(isl => {
        ctx.moveTo(isl.x + isl.rx, isl.y);
        ctx.ellipse(isl.x, isl.y, isl.rx, isl.ry, 0, 0, Math.PI * 2);
      });
      ctx.clip();

      // 1.1 離屏快取 Chunk 地表渲染（僅繪製視野內 Chunk + 每幀最多烘培 1 塊 + 閒置幀預先烘培相鄰區塊，徹底消滅移動卡頓！）
      if (RPG.mapAssets && RPG.mapAssets.beginFrame) RPG.mapAssets.beginFrame();
      active.forEach(ch => {
        if (ch.ox + CHUNK_SIZE < minX || ch.ox > maxX || ch.oy + CHUNK_SIZE < minY || ch.oy > maxY) return;
        if (RPG.mapAssets && RPG.mapAssets.getChunkTerrainCanvas) {
          const tc = RPG.mapAssets.getChunkTerrainCanvas(ch, true);
          if (tc) {
            ctx.drawImage(tc, ch.ox, ch.oy, CHUNK_SIZE + 1, CHUNK_SIZE + 1);
            return;
          }
          const pat = RPG.mapAssets.getMainPattern(ctx, ch.biome === 'ocean' ? 'meadow' : ch.biome);
          if (pat) {
            ctx.fillStyle = pat;
            ctx.fillRect(ch.ox, ch.oy, CHUNK_SIZE + 1, CHUNK_SIZE + 1);
            return;
          }
        }
        const bCfg = BIOMES[ch.biome] || BIOMES.meadow;
        ctx.fillStyle = bCfg.bg;
        ctx.fillRect(ch.ox, ch.oy, CHUNK_SIZE + 1, CHUNK_SIZE + 1);
      });
      if (RPG.mapAssets && RPG.mapAssets.prebakeOneAhead) {
        RPG.mapAssets.prebakeOneAhead(active, player.x, player.y);
      }

      // 1.6 內陸湖泊（三層漸變岸緣＋波光）
      wd.LAKES.forEach(lk => {
        if (lk.x + lk.rx < minX || lk.x - lk.rx > maxX || lk.y + lk.ry < minY || lk.y - lk.ry > maxY) return;
        ctx.fillStyle = lk.frozen ? 'rgba(203, 213, 225, 0.85)' : 'rgba(182, 158, 114, 0.85)';
        ctx.beginPath(); ctx.ellipse(lk.x, lk.y, lk.rx + 24, lk.ry + 24, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = lk.frozen ? '#dbeafe' : '#22a4c7';
        ctx.beginPath(); ctx.ellipse(lk.x, lk.y, lk.rx + 6, lk.ry + 6, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = lk.frozen ? '#bae6fd' : '#0b6d9e';
        ctx.beginPath(); ctx.ellipse(lk.x, lk.y, lk.rx * 0.88, lk.ry * 0.88, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = lk.frozen ? 'rgba(255,255,255,0.45)' : 'rgba(125,211,252,0.28)';
        ctx.beginPath(); ctx.ellipse(lk.x - lk.rx * 0.12, lk.y - lk.ry * 0.12, lk.rx * 0.56, lk.ry * 0.44, 0, 0, Math.PI * 2); ctx.fill();
      });

      // 1.7 三條蜿蜒河流（沙岸 -> 透亮淺水 -> 深水河心 -> 流動水波紋）
      wd.RIVERS.forEach(rv => {
        const pts = rv.pts;
        const traceRiver = () => {
          ctx.beginPath();
          ctx.moveTo(pts[0][0], pts[0][1]);
          for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
        };
        ctx.lineJoin = 'round'; ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(186, 162, 118, 0.82)'; ctx.lineWidth = rv.halfW * 2 + 28; traceRiver(); ctx.stroke();
        ctx.strokeStyle = '#2596b8'; ctx.lineWidth = rv.halfW * 2 + 4; traceRiver(); ctx.stroke();
        ctx.strokeStyle = '#0c6896'; ctx.lineWidth = rv.halfW * 1.48; traceRiver(); ctx.stroke();
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.48)'; ctx.lineWidth = 3.5;
        ctx.setLineDash([14, 22]); ctx.lineDashOffset = -waveOff; traceRiver(); ctx.stroke();
        ctx.setLineDash([]); ctx.lineDashOffset = 0;
      });

      ctx.restore(); // 結束陸地 clip，以下橋樑與山脈可跨越海面

      // 1.8 全部 9 座精準橋樑（立體木板／石橋、橋下水影、欄杆與端柱，與 isOnBridge 1:1 對齊）
      wd.BRIDGES.forEach(b => {
        const bMinX = Math.min(b.x1, b.x2) - b.halfW - 20;
        const bMaxX = Math.max(b.x1, b.x2) + b.halfW + 20;
        const bMinY = Math.min(b.y1, b.y2) - b.halfW - 20;
        const bMaxY = Math.max(b.y1, b.y2) + b.halfW + 20;
        if (bMaxX < minX || bMinX > maxX || bMaxY < minY || bMinY > maxY) return;

        const len = Math.hypot(b.x2 - b.x1, b.y2 - b.y1);
        const ang = Math.atan2(b.y2 - b.y1, b.x2 - b.x1);
        const w = b.halfW * 2;
        const isStone = b.style === 'stone';

        ctx.save();
        ctx.translate(b.x1, b.y1);
        ctx.rotate(ang);
        // 橋下水面陰影
        ctx.fillStyle = 'rgba(6, 20, 32, 0.36)';
        ctx.fillRect(-10, -w / 2 + 6, len + 20, w + 4);
        // 橋面主體
        ctx.fillStyle = isStone ? '#788290' : '#8c5830';
        ctx.fillRect(-10, -w / 2, len + 20, w);
        ctx.strokeStyle = isStone ? '#3c4552' : '#3e2310';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(-10, -w / 2, len + 20, w);
        // 木板縫／石板紋
        ctx.strokeStyle = isStone ? 'rgba(226,232,240,0.34)' : 'rgba(54,30,14,0.45)';
        ctx.lineWidth = 1.6;
        for (let px = 10; px < len; px += 18) {
          ctx.beginPath(); ctx.moveTo(px, -w / 2 + 4); ctx.lineTo(px, w / 2 - 4); ctx.stroke();
        }
        // 雙側欄杆
        ctx.fillStyle = isStone ? '#9ca7b5' : '#b27540';
        ctx.fillRect(-10, -w / 2 - 4, len + 20, 7);
        ctx.fillRect(-10, w / 2 - 3, len + 20, 7);
        ctx.strokeStyle = isStone ? '#3c4552' : '#3e2310';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(-10, -w / 2 - 4, len + 20, 7);
        ctx.strokeRect(-10, w / 2 - 3, len + 20, 7);
        // 橋頭端柱
        for (let px = -6; px <= len + 8; px += Math.max(44, Math.floor(len / 3))) {
          ctx.fillStyle = isStone ? '#cbd5e1' : '#d29456';
          ctx.beginPath(); ctx.arc(px, -w / 2 - 1, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.beginPath(); ctx.arc(px, w / 2 + 1, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        }
        ctx.restore();
      });

      // 1.9 天然山脈／峽谷／遺跡斷垣壁壘（與 isInMountain 1:1 對齊）
      wd.MOUNTAIN_BARRIERS.forEach(mb => {
        const mMinX = Math.min(mb.x1, mb.x2) - mb.halfW - 20;
        const mMaxX = Math.max(mb.x1, mb.x2) + mb.halfW + 20;
        const mMinY = Math.min(mb.y1, mb.y2) - mb.halfW - 20;
        const mMaxY = Math.max(mb.y1, mb.y2) + mb.halfW + 20;
        if (mMaxX < minX || mMinX > maxX || mMaxY < minY || mMinY > maxY) return;

        ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(10, 14, 18, 0.32)';
        ctx.lineWidth = mb.halfW * 2 + 10;
        ctx.beginPath(); ctx.moveTo(mb.x1, mb.y1 + 6); ctx.lineTo(mb.x2, mb.y2 + 6); ctx.stroke();

        ctx.strokeStyle = mb.style === 'canyon' ? '#7c3f16' : (mb.style === 'ruin_wall' ? '#475569' : '#3a4654');
        ctx.lineWidth = mb.halfW * 2;
        ctx.beginPath(); ctx.moveTo(mb.x1, mb.y1); ctx.lineTo(mb.x2, mb.y2); ctx.stroke();

        ctx.strokeStyle = mb.style === 'canyon' ? '#a65c26' : (mb.style === 'ruin_wall' ? '#8b99ab' : '#657587');
        ctx.lineWidth = mb.halfW * 1.28;
        ctx.beginPath(); ctx.moveTo(mb.x1, mb.y1 - 3); ctx.lineTo(mb.x2, mb.y2 - 3); ctx.stroke();

        ctx.strokeStyle = 'rgba(255,250,235,0.22)';
        ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(mb.x1, mb.y1 - 9); ctx.lineTo(mb.x2, mb.y2 - 9); ctx.stroke();
      });
    }

    // 2. 地面非阻擋草叢／野花與聚落營火暖光（永遠位於角色腳下）
    const chestPulse = st.a11y.reducedMotion ? 0.5 : (0.5 + 0.5 * Math.sin(st.gameTime * 3.8));
    active.forEach(ch => {
      if (ch.settlement) {
        const s = ch.settlement;
        const glowR = 115 + chestPulse * 14;
        const g = ctx.createRadialGradient(s.x, s.y, 12, s.x, s.y, glowR);
        g.addColorStop(0, 'rgba(251, 191, 36, 0.24)');
        g.addColorStop(0.55, 'rgba(249, 115, 22, 0.08)');
        g.addColorStop(1, 'rgba(249, 115, 22, 0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(s.x, s.y, glowR, 0, Math.PI * 2); ctx.fill();
      }
      if (ch.decor && RPG.mapAssets) {
        ch.decor.forEach(d => {
          if (d.x < minX || d.x > maxX || d.y < minY || d.y > maxY) return;
          const img = RPG.mapAssets.getPropImg(RPG.mapAssets.resolvePropAssetKey(d));
          if (img) {
            const sz = Math.round(d.r * 2.4);
            ctx.drawImage(img, d.x - sz / 2, d.y - sz * 0.72, sz, sz);
          }
        });
      }
    });

    // 3. 增益隊長金色光環與敵人攻擊前搖預警（Pre-Attack Telegraph）
    active.forEach(ch => ch.enemies.forEach(e => {
      if (!e.alive) return;
      if (e.role === 'leader' && e.staggerTimer <= 0) {
        ctx.fillStyle = 'rgba(250, 204, 21, 0.09)';
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.42)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(e.x, e.y, e.auraR, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      if (e.telegraph) {
        const tg = e.telegraph;
        const prog = Math.min(1, tg.timer / tg.maxTimer);
        if (tg.type === 'circle') {
          ctx.fillStyle = 'rgba(239, 68, 68, 0.16)';
          ctx.strokeStyle = 'rgba(248, 113, 113, 0.85)';
          ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(tg.x, tg.y, tg.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = 'rgba(239, 68, 68, 0.34)';
          ctx.beginPath(); ctx.arc(tg.x, tg.y, tg.r * prog, 0, Math.PI * 2); ctx.fill();
        } else if (tg.type === 'arc') {
          const sp = tg.spread || 0.85;
          ctx.fillStyle = 'rgba(239, 68, 68, 0.18)';
          ctx.strokeStyle = 'rgba(248, 113, 113, 0.85)';
          ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.arc(e.x, e.y, tg.r, tg.ang - sp, tg.ang + sp); ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.fillStyle = 'rgba(239, 68, 68, 0.36)';
          ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.arc(e.x, e.y, tg.r * prog, tg.ang - sp, tg.ang + sp); ctx.closePath(); ctx.fill();
        } else if (tg.type === 'line' || tg.type === 'multi_line') {
          const locked = tg.maxTimer - tg.timer <= 0.15;
          const offsets = tg.type === 'multi_line' ? [-0.28, 0, 0.28] : [0];
          ctx.strokeStyle = locked ? '#fde047' : 'rgba(244, 63, 94, 0.8)';
          ctx.lineWidth = locked ? 3.5 : 2;
          ctx.setLineDash(locked ? [] : [6, 5]);
          offsets.forEach(off => {
            const a = tg.ang + off;
            ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(e.x + Math.cos(a) * tg.r, e.y + Math.sin(a) * tg.r); ctx.stroke();
          });
          ctx.setLineDash([]);
          // 聚能光球
          ctx.fillStyle = locked ? '#fde047' : '#f0abfc';
          ctx.beginPath(); ctx.arc(e.x + Math.cos(tg.ang) * 16, e.y + Math.sin(tg.ang) * 16, 3 + prog * 6, 0, Math.PI * 2); ctx.fill();
        }
      }
    }));

    // 4. PixelFX 背景層（毒池、龍捲後層、焦土、火環/冰霜新星地紋、石柱底環）
    const pfx = RPG.pixelfx;
    if (pfx && pfx.renderBack) {
      pfx.renderBack(ctx);
    }

    // 石柱剩餘時效細環（低調 UI 提示，實際像素岩柱與火盆/線圈由 PixelFX 前景層雙緩衝繪製）
    st.pillars.forEach(pl => {
      ctx.save();
      ctx.translate(pl.x, pl.y);
      ctx.strokeStyle = pl.mode === 'magma' ? 'rgba(249,115,22,0.6)' : (pl.mode === 'tesla' ? 'rgba(253,224,71,0.65)' : 'rgba(239,233,222,0.45)');
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, pl.r + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, pl.life / pl.maxLife)); ctx.stroke();
      ctx.restore();
    });

    st.shockwaves.forEach(s => {
      ctx.globalAlpha = Math.max(0, s.life / s.maxLife) * 0.55;
      ctx.strokeStyle = s.color; ctx.lineWidth = Math.max(2, s.lw * 0.65);
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.stroke();
    });
    ctx.globalAlpha = 1;

    // 5. 殘影與緩衝圈
    st.afterimages.forEach(a => {
      ctx.globalAlpha = (a.life / a.maxLife) * 0.45;
      ctx.fillStyle = '#34d399'; ctx.beginPath(); ctx.arc(a.x, a.y, a.r, 0, Math.PI * 2); ctx.fill();
    });
    ctx.globalAlpha = 1;

    if (player.bufferRingTimer > 0) {
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.8)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(player.x, player.y, player.r + 7, 0, Math.PI * 2); ctx.stroke();
    }

    // 6. Y-Sorting 2.5D 深度遮擋佇列：統一依腳底 Y 座標排序繪製房屋、箭塔、營火、傳送碑、樹木、巨岩、寶箱、NPC、怪物、木樁與主角！
    const yDrawables = [];
    const mapA = RPG.mapAssets;

    active.forEach(ch => {
      // 6a. 聚落手繪建築（微光村溫馨木屋 / 城鎮石造箭塔 / 營火石壇 / 傳送碑）
      if (ch.settlement) {
        const s = ch.settlement;
        if (s.type === 'open_village') {
          const huts = [[-138, -96], [128, -106], [-146, 106]];
          huts.forEach(([hx, hy]) => {
            const bx = s.x + hx, by = s.y + hy;
            yDrawables.push({
              y: by + 26,
              draw: () => {
                const img = mapA && mapA.getPropImg('cottage');
                ctx.fillStyle = 'rgba(8, 18, 12, 0.34)';
                ctx.beginPath(); ctx.ellipse(bx, by + 24, 48, 18, 0, 0, Math.PI * 2); ctx.fill();
                if (img) {
                  ctx.drawImage(img, bx - 56, by - 78, 112, 112);
                } else {
                  ctx.fillStyle = '#92400e'; ctx.fillRect(bx - 24, by - 18, 48, 34);
                }
              }
            });
          });
        } else if (s.type === 'town') {
          [Math.PI / 4, 3 * Math.PI / 4, -3 * Math.PI / 4, -Math.PI / 4].forEach(ta => {
            const tx = s.x + Math.cos(ta) * (s.radius * 0.82), ty = s.y + Math.sin(ta) * (s.radius * 0.82);
            yDrawables.push({
              y: ty + 20,
              draw: () => {
                const img = mapA && mapA.getPropImg('tower');
                ctx.fillStyle = 'rgba(8, 18, 12, 0.34)';
                ctx.beginPath(); ctx.ellipse(tx, ty + 18, 32, 13, 0, 0, Math.PI * 2); ctx.fill();
                if (img) {
                  ctx.drawImage(img, tx - 44, ty - 70, 88, 88);
                } else {
                  ctx.fillStyle = '#64748b'; ctx.beginPath(); ctx.arc(tx, ty, 16, 0, Math.PI * 2); ctx.fill();
                }
              }
            });
          });
        }
        // 營火石壇
        yDrawables.push({
          y: s.y + 12,
          draw: () => {
            const img = mapA && mapA.getPropImg('campfire');
            ctx.fillStyle = 'rgba(10, 16, 12, 0.36)';
            ctx.beginPath(); ctx.ellipse(s.x, s.y + 10, 24, 10, 0, 0, Math.PI * 2); ctx.fill();
            if (img) {
              ctx.drawImage(img, s.x - 30, s.y - 42, 60, 60);
            } else {
              ctx.fillStyle = '#f97316'; ctx.beginPath(); ctx.arc(s.x, s.y, 13, 0, Math.PI * 2); ctx.fill();
              ctx.fillStyle = '#fde047'; ctx.beginPath(); ctx.arc(s.x, s.y, 7, 0, Math.PI * 2); ctx.fill();
            }
          }
        });
        // 藍光傳送法陣石碑（置於營火正北微偏）
        const wpx = s.x, wpy = s.y - 78;
        yDrawables.push({
          y: wpy + 16,
          draw: () => {
            const img = mapA && mapA.getPropImg('waypoint');
            ctx.fillStyle = 'rgba(8, 22, 34, 0.32)';
            ctx.beginPath(); ctx.ellipse(wpx, wpy + 14, 26, 10, 0, 0, Math.PI * 2); ctx.fill();
            if (img) {
              ctx.drawImage(img, wpx - 32, wpy - 46, 64, 64);
            }
          }
        });
      }

      // 6b. 生態系手繪樹木、巨岩與遺跡斷垣（過渡帶自動混搭半覆雪松樹）
      ch.props.forEach(p => {
        if (p.x < minX - 60 || p.x > maxX + 60 || p.y < minY - 60 || p.y > maxY + 80) return;
        yDrawables.push({
          y: p.y + p.r * 0.52,
          draw: () => {
            const pKey = mapA ? mapA.resolvePropAssetKey(p) : null;
            const img = pKey ? mapA.getPropImg(pKey) : null;
            ctx.fillStyle = 'rgba(8, 18, 12, 0.32)';
            ctx.beginPath(); ctx.ellipse(p.x, p.y + p.r * 0.48, p.r * 1.1, p.r * 0.46, 0, 0, Math.PI * 2); ctx.fill();
            if (img) {
              const isTree = p.kind === 'tree';
              const sz = Math.round(p.r * (isTree ? 3.55 : 2.65));
              ctx.drawImage(img, p.x - sz / 2, p.y + p.r * 0.68 - sz, sz, sz);
            } else {
              ctx.fillStyle = p.kind === 'rock' ? '#64748b' : (BIOMES[p.biome || ch.biome] || BIOMES.meadow).tree;
              ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
            }
          }
        });
      });

      // 6c. 精緻手繪開合寶箱
      ch.chests.forEach(c => {
        if (c.x < minX || c.x > maxX || c.y < minY || c.y > maxY) return;
        yDrawables.push({
          y: c.y + 12,
          draw: () => {
            if (!c.opened) {
              ctx.fillStyle = 'rgba(251, 191, 36, ' + (0.12 + chestPulse * 0.16).toFixed(2) + ')';
              ctx.beginPath(); ctx.arc(c.x, c.y, 22 + chestPulse * 6, 0, Math.PI * 2); ctx.fill();
              ctx.strokeStyle = 'rgba(253, 224, 71, ' + (0.35 + chestPulse * 0.45).toFixed(2) + ')';
              ctx.lineWidth = 1.5;
              ctx.beginPath(); ctx.arc(c.x, c.y, 19 + chestPulse * 4, 0, Math.PI * 2); ctx.stroke();
            }
            ctx.fillStyle = 'rgba(8, 16, 12, 0.34)';
            ctx.beginPath(); ctx.ellipse(c.x, c.y + 11, 18, 7, 0, 0, Math.PI * 2); ctx.fill();
            const img = mapA && mapA.getPropImg(c.opened ? 'chest_open' : 'chest_closed');
            if (img) {
              ctx.drawImage(img, c.x - 22, c.y - 28, 44, 44);
            } else {
              ctx.fillStyle = c.opened ? '#475569' : '#d97706';
              ctx.fillRect(c.x - 13, c.y - 10, 26, 20);
            }
            if (!c.opened) {
              ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
              ctx.fillStyle = '#fef08a';
              ctx.fillText('✦', c.x, c.y - 22 - chestPulse * 3);
            }
          }
        });
      });

      // 6d. 聚落手繪 NPC
      ch.npcs.forEach(n => {
        yDrawables.push({
          y: n.y + n.r * 0.75,
          draw: () => {
            const nearNpc = Math.hypot(player.x - n.x, player.y - n.y) <= 85;
            ctx.fillStyle = 'rgba(8, 16, 12, 0.36)';
            ctx.beginPath(); ctx.ellipse(n.x, n.y + n.r * 0.74, 17, 7, 0, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = nearNpc ? '#fde047' : 'rgba(56, 189, 248, 0.55)';
            ctx.lineWidth = nearNpc ? 2.2 : 1.5;
            ctx.beginPath(); ctx.ellipse(n.x, n.y + n.r * 0.74, 19, 8.5, 0, 0, Math.PI * 2); ctx.stroke();
            let drawn = false;
            if (RPG.sprites) {
              ctx.save();
              ctx.translate(n.x, n.y + n.r * 0.78);
              drawn = RPG.sprites.drawSprite(ctx, RPG.sprites.getNpcKey(n), 56, {
                dx: player.x - n.x, dy: 0, isMoving: false, footOffset: 6
              });
              ctx.restore();
            }
            if (!drawn) {
              ctx.fillStyle = '#1e293b'; ctx.beginPath(); ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2); ctx.fill();
            }
          }
        });
      });

      // 6e. 敵人、精英、木樁與首領本體
      ch.enemies.forEach(e => {
        if (!e.alive) return;
        yDrawables.push({
          y: e.y + e.r * 0.76,
          draw: () => {
            const mShake = (!st.a11y.reducedMotion && e.hitShakeTimer > 0) ? ((Math.floor(st.gameTime * 60) % 2 ? 1 : -1) * 3) : 0;
            const flash = e.hitFlashFrames > 0;
            if (e.hitFlashFrames > 0) e.hitFlashFrames--;
            ctx.save();
            ctx.translate(e.x + mShake, e.y + e.r);
            ctx.scale(e.scaleX, e.scaleY);
            ctx.translate(0, -e.r);
            drawEnemySilhouette(e, flash);
            if (e.superArmorTimer > 0) {
              ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 3;
              ctx.beginPath(); ctx.arc(0, 0, e.r + 5, 0, Math.PI * 2); ctx.stroke();
            } else if (e.buffedByLeader) {
              ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)'; ctx.lineWidth = 2;
              ctx.beginPath(); ctx.arc(0, 0, e.r + 4, 0, Math.PI * 2); ctx.stroke();
            }
            if (e.freezeTimer > 0) {
              ctx.fillStyle = e.toxicIce ? 'rgba(74, 222, 128, 0.35)' : 'rgba(186, 230, 253, 0.38)';
              ctx.strokeStyle = e.toxicIce ? '#4ade80' : '#bae6fd';
              ctx.lineWidth = 2.5;
              ctx.beginPath(); ctx.arc(0, 0, e.r + 3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            }
            ctx.restore();
          }
        });
      });
    });

    // 6f. 主角加入同一 Y-Sorting 佇列
    const pShake = (!st.a11y.reducedMotion && player.hitShakeTimer > 0) ? ((Math.floor(st.gameTime * 60) % 2 ? 1 : -1) * 3) : 0;
    const pFlash = player.hitFlashFrames > 0;
    if (player.hitFlashFrames > 0) player.hitFlashFrames--;
    yDrawables.push({
      y: player.y + player.r * 0.78,
      draw: () => {
        ctx.save();
        ctx.translate(player.x + pShake, player.y + player.r);
        ctx.scale(player.scaleX, player.scaleY);
        ctx.fillStyle = 'rgba(8, 16, 12, 0.38)';
        ctx.beginPath(); ctx.ellipse(0, -2, 16, 6.5, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = player.invulnTimer > 0 ? '#6ee7b7' : 'rgba(224, 164, 75, 0.72)';
        ctx.lineWidth = player.invulnTimer > 0 ? 2.4 : 1.6;
        ctx.beginPath(); ctx.ellipse(0, -2, 18.5, 8, 0, 0, Math.PI * 2); ctx.stroke();
        let heroDrawn = false;
        if (RPG.sprites) {
          heroDrawn = RPG.sprites.drawSprite(ctx, 'player', 56, {
            dx: player.dirX,
            dy: player.dirY,
            isMoving: !!player.isMoving || player.dodgeTimer > 0,
            isAttacking: player.atkTimer > 0 || player.spinTimer > 0 || (player.castAnimTimer || 0) > 0,
            flash: pFlash,
            footOffset: 5
          });
        }
        if (!heroDrawn) {
          ctx.translate(0, -player.r);
          ctx.fillStyle = (pFlash && !st.a11y.reducedMotion) ? '#ffffff' : '#0284c7';
          ctx.beginPath(); ctx.arc(0, 0, player.r, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
      }
    });

    yDrawables.sort((a, b) => a.y - b.y);
    for (let yi = 0; yi < yDrawables.length; yi++) yDrawables[yi].draw();

    // 6.5 懸浮標籤層（血條／等級／木樁 DPS／NPC 名字／寶箱提示／聚落名，永遠不被樹冠遮住）
    active.forEach(ch => {
      if (ch.settlement) {
        const s = ch.settlement;
        ctx.font = 'bold 11.5px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.lineWidth = 3.2; ctx.strokeStyle = 'rgba(9, 13, 22, 0.88)';
        ctx.strokeText(s.name, s.x, s.y + 26);
        ctx.fillStyle = '#fef3c7';
        ctx.fillText(s.name, s.x, s.y + 26);
      }
      ch.chests.forEach(c => {
        if (!c.opened && Math.hypot(player.x - c.x, player.y - c.y) <= 95) {
          ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
          ctx.fillRect(c.x - 26, c.y - 42, 52, 16);
          ctx.strokeStyle = '#fde047'; ctx.lineWidth = 1;
          ctx.strokeRect(c.x - 26, c.y - 42, 52, 16);
          ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillStyle = '#fde047';
          ctx.fillText('開啟寶箱', c.x, c.y - 34);
        }
      });
      ch.npcs.forEach(n => {
        const nearNpc = Math.hypot(player.x - n.x, player.y - n.y) <= 85;
        ctx.font = 'bold 10.5px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(9, 13, 22, 0.85)';
        ctx.strokeText(n.name, n.x, n.y - n.r - 20);
        ctx.fillStyle = nearNpc ? '#fde047' : '#f8fafc';
        ctx.fillText(n.name, n.x, n.y - n.r - 20);
      });
      ch.enemies.forEach(e => {
        if (!e.alive) return;
        let statusIcons = '';
        if (e.burnTimer > 0) statusIcons += '🔥';
        if ((e.poisonTimer || 0) > 0) statusIcons += '☠️';
        if ((e.superconductTimer || 0) > 0) statusIcons += '🛡️↓';
        if (statusIcons) {
          ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#fef08a';
          ctx.fillText(statusIcons, e.x, e.y - e.r - (e.staggerTimer > 0 ? 35 : 25));
        }
        if (e.staggerTimer > 0) {
          ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#fde047';
          ctx.fillText('💫破防 ' + e.staggerTimer.toFixed(1) + 's', e.x, e.y - e.r - 22);
        }
        if (e.isDummy) {
          const recent = (st.gameTime - e.lastHitTime) <= 5.5 && (e.lastHit > 0 || e.dps5s > 0);
          const txt = recent
            ? ('單擊 ' + e.lastHit + ' ｜ 5s DPS ' + e.dps5s.toFixed(1))
            : '傷害測試木樁';
          ctx.font = 'bold 10.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
          const tw = ctx.measureText(txt).width + 14;
          const px = e.x - tw / 2, py = e.y - e.r - 38;
          ctx.fillStyle = 'rgba(15, 23, 42, 0.88)'; ctx.fillRect(px, py, tw, 17);
          ctx.strokeStyle = recent ? '#fbbf24' : 'rgba(255,255,255,0.22)'; ctx.lineWidth = 1; ctx.strokeRect(px, py, tw, 17);
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillStyle = recent ? '#fde047' : '#e2e8f0';
          ctx.fillText(txt, e.x, py + 8.5);
          if (e.maxPoise > 0) {
            const bw = 44, bx = e.x - bw / 2, by = e.y - e.r - 14;
            ctx.fillStyle = 'rgba(15,23,42,0.88)'; ctx.fillRect(bx, by, bw, 4);
            ctx.fillStyle = e.superArmorTimer > 0 ? '#e2e8f0' : '#f59e0b';
            ctx.fillRect(bx + 1, by + 1, (bw - 2) * Math.max(0, e.poise / e.maxPoise), 2);
          }
          return;
        }
        const bw = (e.isBoss || e.isElite || e.role === 'tank') ? 48 : 34;
        const barLift = e.isBoss ? (e.r * 1.45 + 16) : (e.r + (e.role === 'tank' ? 24 : 18));
        const bx = e.x - bw / 2, by = e.y - barLift;
        ctx.fillStyle = 'rgba(15,23,42,0.88)'; ctx.fillRect(bx, by, bw, 5);
        ctx.fillStyle = '#fef08a'; ctx.fillRect(bx + 1, by + 1, (bw - 2) * Math.max(0, e.displayHp / e.maxHp), 3);
        ctx.fillStyle = (e.behavior === 'neutral' && !e.provoked) ? '#38bdf8' : '#ef4444';
        ctx.fillRect(bx + 1, by + 1, (bw - 2) * Math.max(0, e.hp / e.maxHp), 3);

        const lvColor = getLevelColor(e.dangerLv, player.level);
        ctx.font = '900 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
        ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
        ctx.lineWidth = 3; ctx.strokeStyle = '#090d16';
        ctx.strokeText('Lv.' + e.dangerLv, bx - 4, by + 3);
        ctx.fillStyle = lvColor;
        ctx.fillText('Lv.' + e.dangerLv, bx - 4, by + 3);
        ctx.textAlign = 'center';

        if (e.maxPoise > 0) {
          const py = by + 6;
          ctx.fillStyle = 'rgba(15,23,42,0.88)'; ctx.fillRect(bx, py, bw, 4);
          ctx.fillStyle = e.superArmorTimer > 0 ? '#e2e8f0' : '#f59e0b';
          ctx.fillRect(bx + 1, py + 1, (bw - 2) * Math.max(0, e.poise / e.maxPoise), 2);
        }
      });
    });

    // 7. PixelFX 前景層（斬擊、旋風前層、火球/風刃/毒彈、石柱與熔岩火盆/特拉斯線圈、雷雲、全元素交互爆發、動態像素電弧與異常狀態）
    if (pfx && pfx.renderFront) {
      pfx.renderFront(ctx);
    } else {
      st.projectiles.forEach(p => {
        ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
      });
      st.bolts.forEach(b => {
        ctx.strokeStyle = b.color; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(b.x1, b.y1); ctx.lineTo(b.x2, b.y2); ctx.stroke();
      });
    }
    st.particles.forEach(p => {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      const sz = Math.max(3, Math.round(p.r * 1.45));
      if (p.star) {
        ctx.fillRect(Math.round(p.x - sz * 1.1), Math.round(p.y - 1.5), Math.round(sz * 2.2), 3);
        ctx.fillRect(Math.round(p.x - 1.5), Math.round(p.y - sz * 1.1), 3, Math.round(sz * 2.2));
      } else {
        ctx.fillRect(Math.round(p.x - sz / 2), Math.round(p.y - sz / 2), sz, sz);
      }
    });
    ctx.globalAlpha = 1;

    ctx.textAlign = 'center'; ctx.lineJoin = 'round';
    st.floatingTexts.forEach(f => {
      ctx.globalAlpha = Math.max(0, f.life / f.maxLife);
      ctx.font = '900 ' + Math.round(14 * f.scale) + 'px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      ctx.lineWidth = 3.5; ctx.strokeStyle = '#090d16'; ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y);
    });
    ctx.globalAlpha = 1;
    ctx.restore();
    st.drawCount++;

    // 小地圖渲染
    const mw = miniCanvas.width, mh = miniCanvas.height, ms = 0.055;
    miniCtx.fillStyle = '#0f172a'; miniCtx.fillRect(0, 0, mw, mh);
    active.forEach(ch => {
      miniCtx.fillStyle = BIOMES[ch.biome].bg;
      miniCtx.fillRect(mw / 2 + (ch.ox - player.x) * ms, mh / 2 + (ch.oy - player.y) * ms, CHUNK_SIZE * ms + 1, CHUNK_SIZE * ms + 1);
      if (ch.settlement) {
        miniCtx.fillStyle = '#34d399';
        miniCtx.beginPath(); miniCtx.arc(mw / 2 + (ch.settlement.x - player.x) * ms, mh / 2 + (ch.settlement.y - player.y) * ms, 4, 0, Math.PI * 2); miniCtx.fill();
      }
      ch.chests.forEach(c => {
        if (c.opened) return;
        miniCtx.fillStyle = '#c084fc';
        miniCtx.fillRect(mw / 2 + (c.x - player.x) * ms - 2, mh / 2 + (c.y - player.y) * ms - 2, 4, 4);
      });
    });
    // 小地圖疊加微光湖、三條河流、橋樑與主徑
    if (RPG.worldData) {
      const mwd = RPG.worldData;
      const toMx = (wx) => mw / 2 + (wx - player.x) * ms;
      const toMy = (wy) => mh / 2 + (wy - player.y) * ms;

      miniCtx.strokeStyle = 'rgba(214, 184, 138, 0.55)';
      miniCtx.lineWidth = 2;
      mwd.MAIN_TRAILS.forEach(pts => {
        miniCtx.beginPath();
        pts.forEach((p, idx) => idx === 0 ? miniCtx.moveTo(toMx(p[0]), toMy(p[1])) : miniCtx.lineTo(toMx(p[0]), toMy(p[1])));
        miniCtx.stroke();
      });
      mwd.LAKES.forEach(lk => {
        miniCtx.fillStyle = lk.frozen ? '#bae6fd' : '#0284c7';
        miniCtx.beginPath(); miniCtx.ellipse(toMx(lk.x), toMy(lk.y), lk.rx * ms, lk.ry * ms, 0, 0, Math.PI * 2); miniCtx.fill();
      });
      miniCtx.strokeStyle = 'rgba(56, 189, 248, 0.9)';
      miniCtx.lineWidth = 3;
      mwd.RIVERS.forEach(rv => {
        miniCtx.beginPath();
        rv.pts.forEach((p, idx) => idx === 0 ? miniCtx.moveTo(toMx(p[0]), toMy(p[1])) : miniCtx.lineTo(toMx(p[0]), toMy(p[1])));
        miniCtx.stroke();
      });
      miniCtx.strokeStyle = '#fde68a';
      miniCtx.lineWidth = 3;
      mwd.BRIDGES.forEach(b => {
        miniCtx.beginPath(); miniCtx.moveTo(toMx(b.x1), toMy(b.y1)); miniCtx.lineTo(toMx(b.x2), toMy(b.y2)); miniCtx.stroke();
      });
    }

    // 小地圖邊緣顯示最近未擊敗區域 Boss 的方向指標（紅色光點）
    if (RPG.bosses) {
      const nearest = RPG.bosses.getNearestUndefeatedBoss(player);
      if (nearest) {
        const bx = mw / 2 + (nearest.def.x - player.x) * ms;
        const by = mh / 2 + (nearest.def.y - player.y) * ms;
        const inBounds = bx >= 8 && bx <= mw - 8 && by >= 8 && by <= mh - 8;
        const ang = Math.atan2(nearest.def.y - player.y, nearest.def.x - player.x);
        const ix = inBounds ? bx : (mw / 2 + Math.cos(ang) * (mw / 2 - 8));
        const iy = inBounds ? by : (mh / 2 + Math.sin(ang) * (mh / 2 - 8));
        miniCtx.fillStyle = '#ef4444';
        miniCtx.beginPath(); miniCtx.arc(ix, iy, 4.5, 0, Math.PI * 2); miniCtx.fill();
        miniCtx.strokeStyle = '#fde047'; miniCtx.lineWidth = 1.5; miniCtx.stroke();
      }
    }
    miniCtx.fillStyle = '#fde047'; miniCtx.beginPath(); miniCtx.arc(mw / 2, mh / 2, 3.5, 0, Math.PI * 2); miniCtx.fill();
    st.miniDrawCount++;
  }

  function renderWorldMap() {
    const st = RPG.state;
    const player = st.player;
    const worldCanvas = RPG.dom.worldCanvas;
    const worldCtx = RPG.dom.worldCtx;
    const BIOMES = RPG.config.BIOMES;
    const CHUNK_SIZE = RPG.config.CHUNK_SIZE;

    // 依實際 CSS 顯示尺寸與裝置 DPR 動態對齊解析度，徹底消除橫式壓縮變形與模糊
    const rect = worldCanvas.getBoundingClientRect();
    const cssW = Math.max(240, Math.round(rect.width || 400));
    const cssH = Math.max(160, Math.round(rect.height || 240));
    const mapDpr = Math.min(2, window.devicePixelRatio || 1);
    if (worldCanvas.width !== Math.round(cssW * mapDpr) || worldCanvas.height !== Math.round(cssH * mapDpr)) {
      worldCanvas.width = Math.round(cssW * mapDpr);
      worldCanvas.height = Math.round(cssH * mapDpr);
    }
    worldCtx.setTransform(mapDpr, 0, 0, mapDpr, 0, 0);

    const w = cssW, h = cssH;
    worldCtx.fillStyle = '#062033'; worldCtx.fillRect(0, 0, w, h);
    const scale = 0.024 * st.worldMapZoom;
    const centerWorldX = player.x + (st.worldMapPanX || 0);
    const centerWorldY = player.y + (st.worldMapPanY || 0);
    const cx = w / 2 - centerWorldX * scale, cy = h / 2 - centerWorldY * scale;
    const wd = RPG.worldData;

    if (wd) {
      // 主大陸與 5 座外島沙岸與陸地輪廓
      worldCtx.fillStyle = 'rgba(203, 182, 146, 0.25)';
      wd.MAINLAND_SHAPES.forEach(s => {
        worldCtx.beginPath(); worldCtx.ellipse(cx + s.x * scale, cy + s.y * scale, (s.rx + 46) * scale, (s.ry + 46) * scale, 0, 0, Math.PI * 2); worldCtx.fill();
      });
      worldCtx.fillStyle = 'rgba(47, 111, 68, 0.42)';
      wd.MAINLAND_SHAPES.forEach(s => {
        worldCtx.beginPath(); worldCtx.ellipse(cx + s.x * scale, cy + s.y * scale, s.rx * scale, s.ry * scale, 0, 0, Math.PI * 2); worldCtx.fill();
      });
      wd.ISLANDS.forEach(isl => {
        worldCtx.fillStyle = (BIOMES[isl.biome] || BIOMES.meadow).bg;
        worldCtx.beginPath(); worldCtx.ellipse(cx + isl.x * scale, cy + isl.y * scale, isl.rx * scale, isl.ry * scale, 0, 0, Math.PI * 2); worldCtx.fill();
      });
    }

    st.exploredChunks.forEach(key => {
      const [gx, gy] = key.split(',').map(Number);
      const ch = RPG.world.getChunk(gx, gy);
      if (ch.biome === 'ocean') return;
      worldCtx.fillStyle = (BIOMES[ch.biome] || BIOMES.meadow).bg;
      worldCtx.fillRect(cx + ch.ox * scale, cy + ch.oy * scale, CHUNK_SIZE * scale + 1, CHUNK_SIZE * scale + 1);
      ch.chests.forEach(c => {
        if (c.opened) return;
        worldCtx.fillStyle = '#c084fc';
        worldCtx.fillRect(cx + c.x * scale - 2, cy + c.y * scale - 2, 4, 4);
      });
    });

    if (wd) {
      // 踩踏主徑與支線
      worldCtx.strokeStyle = 'rgba(214, 184, 138, 0.62)';
      worldCtx.lineWidth = Math.max(1.5, 2.2 * st.worldMapZoom * 0.6);
      wd.MAIN_TRAILS.forEach(pts => {
        worldCtx.beginPath();
        pts.forEach((p, idx) => idx === 0 ? worldCtx.moveTo(cx + p[0] * scale, cy + p[1] * scale) : worldCtx.lineTo(cx + p[0] * scale, cy + p[1] * scale));
        worldCtx.stroke();
      });
      if (st.worldMapZoom >= 1.1) {
        worldCtx.strokeStyle = 'rgba(214, 184, 138, 0.35)';
        worldCtx.lineWidth = 1.2;
        worldCtx.setLineDash([4, 5]);
        wd.SIDE_TRAILS.forEach(pts => {
          worldCtx.beginPath();
          pts.forEach((p, idx) => idx === 0 ? worldCtx.moveTo(cx + p[0] * scale, cy + p[1] * scale) : worldCtx.lineTo(cx + p[0] * scale, cy + p[1] * scale));
          worldCtx.stroke();
        });
        worldCtx.setLineDash([]);
      }
      // 湖泊、河流、橋樑與山脈
      wd.LAKES.forEach(lk => {
        worldCtx.fillStyle = lk.frozen ? '#bae6fd' : '#0284c7';
        worldCtx.beginPath(); worldCtx.ellipse(cx + lk.x * scale, cy + lk.y * scale, lk.rx * scale, lk.ry * scale, 0, 0, Math.PI * 2); worldCtx.fill();
      });
      worldCtx.strokeStyle = 'rgba(56, 189, 248, 0.88)';
      worldCtx.lineWidth = Math.max(2, 3.2 * st.worldMapZoom * 0.55);
      wd.RIVERS.forEach(rv => {
        worldCtx.beginPath();
        rv.pts.forEach((p, idx) => idx === 0 ? worldCtx.moveTo(cx + p[0] * scale, cy + p[1] * scale) : worldCtx.lineTo(cx + p[0] * scale, cy + p[1] * scale));
        worldCtx.stroke();
      });
      worldCtx.strokeStyle = '#fde68a';
      worldCtx.lineWidth = Math.max(2.6, 4 * st.worldMapZoom * 0.55);
      wd.BRIDGES.forEach(b => {
        worldCtx.beginPath(); worldCtx.moveTo(cx + b.x1 * scale, cy + b.y1 * scale); worldCtx.lineTo(cx + b.x2 * scale, cy + b.y2 * scale); worldCtx.stroke();
      });
      worldCtx.strokeStyle = 'rgba(100, 116, 139, 0.88)';
      worldCtx.lineWidth = Math.max(2.8, 4.2 * st.worldMapZoom * 0.55);
      wd.MOUNTAIN_BARRIERS.forEach(m => {
        worldCtx.beginPath(); worldCtx.moveTo(cx + m.x1 * scale, cy + m.y1 * scale); worldCtx.lineTo(cx + m.x2 * scale, cy + m.y2 * scale); worldCtx.stroke();
      });

      // 放大時顯示區域名稱與建議等級
      if (st.worldMapZoom >= 1.25) {
        worldCtx.font = 'bold 9.5px sans-serif';
        worldCtx.textAlign = 'center';
        worldCtx.textBaseline = 'middle';
        wd.REGIONS.concat(wd.ISLANDS).forEach(rg => {
          const rx = cx + rg.x * scale, ry = cy + rg.y * scale;
          worldCtx.fillStyle = 'rgba(255,255,255,0.52)';
          worldCtx.fillText(rg.name + ' Lv.' + rg.minLv + '-' + rg.maxLv, rx, ry);
        });
      }
    }

    // 據點與名稱（已探索為亮綠，未探索放大可見淡灰）
    st.discoveredSettlements.forEach(s => {
      const sx = cx + s.x * scale, sy = cy + s.y * scale;
      worldCtx.fillStyle = '#34d399';
      worldCtx.beginPath(); worldCtx.arc(sx, sy, 5, 0, Math.PI * 2); worldCtx.fill();
      worldCtx.strokeStyle = '#fff'; worldCtx.lineWidth = 1.2; worldCtx.stroke();
      if (st.worldMapZoom >= 1.0) {
        worldCtx.font = 'bold 9.5px sans-serif'; worldCtx.textAlign = 'center'; worldCtx.fillStyle = '#a7f3d0';
        worldCtx.fillText(s.name, sx, sy - 10);
      }
    });

    // 12 位區域 Boss 位置（依與玩家等級差上色）
    if (RPG.data.BOSS_DEFINITIONS) {
      const defeated = new Set(player.defeatedBosses || []);
      RPG.data.BOSS_DEFINITIONS.forEach(b => {
        const bx = cx + b.x * scale, by = cy + b.y * scale;
        const isDone = defeated.has(b.id);
        worldCtx.fillStyle = isDone ? 'rgba(16, 185, 129, 0.85)' : 'rgba(220, 38, 38, 0.9)';
        worldCtx.beginPath(); worldCtx.arc(bx, by, 7.5, 0, Math.PI * 2); worldCtx.fill();
        worldCtx.strokeStyle = '#fde047'; worldCtx.lineWidth = 1.5; worldCtx.stroke();
        worldCtx.font = 'bold 9.5px sans-serif'; worldCtx.textAlign = 'center'; worldCtx.textBaseline = 'middle';
        worldCtx.fillStyle = '#fff';
        worldCtx.fillText(isDone ? '✓' : '💀', bx, by + 0.5);
        worldCtx.font = 'bold 9px sans-serif';
        worldCtx.fillStyle = isDone ? '#6ee7b7' : getLevelColor(b.dangerLv, player.level);
        worldCtx.fillText(b.name + ' Lv.' + b.dangerLv, bx, by + 13);
      });
    }

    // 超清晰「你在這裡」玩家定位標記（發光外環 + 朝向指標 + 醒目標籤）
    const px = cx + player.x * scale, py = cy + player.y * scale;
    worldCtx.fillStyle = 'rgba(250, 204, 21, 0.28)';
    worldCtx.beginPath(); worldCtx.arc(px, py, 14, 0, Math.PI * 2); worldCtx.fill();
    worldCtx.strokeStyle = '#fde047'; worldCtx.lineWidth = 2;
    worldCtx.beginPath(); worldCtx.arc(px, py, 10, 0, Math.PI * 2); worldCtx.stroke();
    // 朝向小箭頭
    const dirAng = Math.atan2(player.dirY || 1, player.dirX || 0);
    worldCtx.save();
    worldCtx.translate(px, py);
    worldCtx.rotate(dirAng);
    worldCtx.fillStyle = '#ffffff';
    worldCtx.beginPath(); worldCtx.moveTo(13, 0); worldCtx.lineTo(6, -4.5); worldCtx.lineTo(6, 4.5); worldCtx.closePath(); worldCtx.fill();
    worldCtx.restore();
    // 核心金點
    worldCtx.fillStyle = '#fde047';
    worldCtx.beginPath(); worldCtx.arc(px, py, 5.5, 0, Math.PI * 2); worldCtx.fill();
    worldCtx.strokeStyle = '#090d16'; worldCtx.lineWidth = 1.8; worldCtx.stroke();
    // 醒目「📍 你」膠囊標籤
    worldCtx.font = '900 10px sans-serif'; worldCtx.textAlign = 'center'; worldCtx.textBaseline = 'middle';
    worldCtx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    worldCtx.fillRect(px - 22, py - 28, 44, 15);
    worldCtx.strokeStyle = '#fde047'; worldCtx.lineWidth = 1.2;
    worldCtx.strokeRect(px - 22, py - 28, 44, 15);
    worldCtx.fillStyle = '#fde047';
    worldCtx.fillText('📍 你', px, py - 20.5);
  }

  RPG.render = {
    syncCanvas,
    drawEnemySilhouette,
    getLevelColor,
    render,
    renderWorldMap
  };
})(window.RPG = window.RPG || {});
