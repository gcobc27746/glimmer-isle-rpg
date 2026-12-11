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
    ctx.fillStyle = (flash && !RPG.state.a11y.reducedMotion) ? '#ffffff' : e.color;
    ctx.strokeStyle = e.stroke;
    ctx.lineWidth = e.isElite ? 3 : 2;
    if (e.role === 'dummy') {
      // 木樁十字支架與標靶剪影
      ctx.fillStyle = (flash && !RPG.state.a11y.reducedMotion) ? '#ffffff' : '#78350f';
      ctx.fillRect(-e.r * 1.1, -6, e.r * 2.2, 8);
      ctx.fillRect(-4, -e.r * 1.05, 8, e.r * 2.1);
      ctx.fillStyle = (flash && !RPG.state.a11y.reducedMotion) ? '#ffffff' : '#b45309';
      ctx.beginPath(); ctx.arc(0, 0, e.r * 0.88, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.font = '16px sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('🎯', 0, 1);
      return;
    }
    if (e.role === 'boss') {
      // 區域首領十芒星冠剪影與外圍威壓光環
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const rad = i % 2 === 0 ? e.r * 1.12 : e.r * 0.82;
        const a = (Math.PI / 5) * i - Math.PI / 2;
        const px = Math.cos(a) * rad, py = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.font = '24px sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(e.badge, 0, 1);
      return;
    }
    ctx.beginPath();
    if (e.role === 'swarm') {
      // 銳利菱形三角剪影
      ctx.moveTo(0, -e.r * 1.15); ctx.lineTo(e.r * 1.05, 0); ctx.lineTo(0, e.r * 1.15); ctx.lineTo(-e.r * 1.05, 0); ctx.closePath();
    } else if (e.role === 'tank') {
      // 厚重八角重甲剪影
      for (let i = 0; i < 8; i++) {
        const a = (Math.PI / 4) * i + Math.PI / 8;
        const px = Math.cos(a) * e.r, py = Math.sin(a) * e.r;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
    } else if (e.role === 'sniper') {
      // 修長菱鏡剪影
      ctx.moveTo(0, -e.r * 1.3); ctx.lineTo(e.r * 0.85, 0); ctx.lineTo(0, e.r * 1.3); ctx.lineTo(-e.r * 0.85, 0); ctx.closePath();
    } else if (e.role === 'leader') {
      // 六角王冠剪影
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i - Math.PI / 6;
        const px = Math.cos(a) * e.r, py = Math.sin(a) * e.r;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
    } else {
      // 近戰雜兵圓盾戰士剪影
      ctx.arc(0, 0, e.r, 0, Math.PI * 2);
    }
    ctx.fill(); ctx.stroke();

    ctx.font = (e.role === 'tank' ? '18px' : '14px') + ' sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(e.badge, 0, 1);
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

    // 外海基底
    ctx.fillStyle = '#082f49';
    ctx.fillRect(minX, minY, maxX - minX, maxY - minY);

    if (wd) {
      // 淺灘沙岸外框
      ctx.fillStyle = '#cbb692';
      wd.MAINLAND_SHAPES.forEach(s => {
        ctx.beginPath(); ctx.ellipse(s.x, s.y, s.rx + 46, s.ry + 46, 0, 0, Math.PI * 2); ctx.fill();
      });
      wd.ISLANDS.forEach(isl => {
        ctx.beginPath(); ctx.ellipse(isl.x, isl.y, isl.rx + 36, isl.ry + 36, 0, 0, Math.PI * 2); ctx.fill();
      });

      // 主大陸與外島陸地基底（使用 clip 讓生態系方塊自然貼合有機海岸線）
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

      const blendW = 92;
      active.forEach(ch => {
        const bCfg = BIOMES[ch.biome] || BIOMES.meadow;
        ctx.fillStyle = bCfg.bg;
        ctx.fillRect(ch.ox, ch.oy, CHUNK_SIZE + 1, CHUNK_SIZE + 1);

        // 確定性地表微紋理
        ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
        for (let i = 0; i < 6; i++) {
          const gx = ch.ox + 40 + hash2D(ch.cx * 17 + i, ch.cy, st.worldSeed + 401) * (CHUNK_SIZE - 80);
          const gy = ch.oy + 40 + hash2D(ch.cx, ch.cy * 17 + i, st.worldSeed + 402) * (CHUNK_SIZE - 80);
          const gr = 14 + hash2D(i, ch.cx * 7 + ch.cy, st.worldSeed + 403) * 26;
          ctx.beginPath(); ctx.arc(gx, gy, gr, 0, Math.PI * 2); ctx.fill();
        }
      });

      // 相鄰生態系交界羽化漸層
      active.forEach(ch => {
        const rightCh = st.chunks.get((ch.cx + 1) + ',' + ch.cy);
        if (rightCh && rightCh.biome !== ch.biome && ch.biome !== 'ocean' && rightCh.biome !== 'ocean') {
          const bx = ch.ox + CHUNK_SIZE;
          const grad = ctx.createLinearGradient(bx - blendW / 2, 0, bx + blendW / 2, 0);
          grad.addColorStop(0, (BIOMES[ch.biome] || BIOMES.meadow).bg);
          grad.addColorStop(1, (BIOMES[rightCh.biome] || BIOMES.meadow).bg);
          ctx.fillStyle = grad;
          ctx.fillRect(bx - blendW / 2, ch.oy, blendW, CHUNK_SIZE + 1);
        }
        const downCh = st.chunks.get(ch.cx + ',' + (ch.cy + 1));
        if (downCh && downCh.biome !== ch.biome && ch.biome !== 'ocean' && downCh.biome !== 'ocean') {
          const by = ch.oy + CHUNK_SIZE;
          const grad = ctx.createLinearGradient(0, by - blendW / 2, 0, by + blendW / 2);
          grad.addColorStop(0, (BIOMES[ch.biome] || BIOMES.meadow).bg);
          grad.addColorStop(1, (BIOMES[downCh.biome] || BIOMES.meadow).bg);
          ctx.fillStyle = grad;
          ctx.fillRect(ch.ox, by - blendW / 2, CHUNK_SIZE + 1, blendW);
        }
      });

      // 1.5 自然踩出的彎曲主徑與模糊支線野徑（低對比柔和踩踏感，非筆直高速公路）
      const drawWornTrail = (pts, baseW, alpha, dashed) => {
        if (!pts || pts.length < 2) return;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) {
          const prev = pts[i - 1], cur = pts[i];
          const midX = (prev[0] + cur[0]) / 2, midY = (prev[1] + cur[1]) / 2;
          ctx.quadraticCurveTo(prev[0], prev[1], midX, midY);
        }
        const last = pts[pts.length - 1];
        ctx.lineTo(last[0], last[1]);

        ctx.strokeStyle = 'rgba(205, 182, 144, ' + alpha + ')';
        ctx.lineWidth = baseW;
        if (dashed) ctx.setLineDash([28, 22]);
        ctx.stroke();
        ctx.setLineDash([]);

        // 細微踩踏石礫點綴
        ctx.strokeStyle = 'rgba(235, 220, 190, ' + (alpha * 0.55).toFixed(2) + ')';
        ctx.lineWidth = baseW * 0.42;
        ctx.setLineDash(dashed ? [10, 32] : [14, 24]);
        ctx.stroke();
        ctx.setLineDash([]);
      };
      wd.MAIN_TRAILS.forEach(t => drawWornTrail(t, 44, 0.42, false));
      wd.SIDE_TRAILS.forEach(t => drawWornTrail(t, 32, 0.28, true));

      // 1.6 內陸湖泊（中央微光湖與西北冰封湖）
      wd.LAKES.forEach(lk => {
        if (lk.x + lk.rx < minX || lk.x - lk.rx > maxX || lk.y + lk.ry < minY || lk.y - lk.ry > maxY) return;
        ctx.fillStyle = lk.frozen ? '#cbd5e1' : '#9c8663';
        ctx.beginPath(); ctx.ellipse(lk.x, lk.y, lk.rx + 18, lk.ry + 18, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = lk.frozen ? '#bae6fd' : '#0284c7';
        ctx.beginPath(); ctx.ellipse(lk.x, lk.y, lk.rx, lk.ry, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = lk.frozen ? 'rgba(255,255,255,0.45)' : 'rgba(56,189,248,0.42)';
        ctx.beginPath(); ctx.ellipse(lk.x - lk.rx * 0.12, lk.y - lk.ry * 0.12, lk.rx * 0.58, lk.ry * 0.48, 0, 0, Math.PI * 2); ctx.fill();
      });

      // 1.7 三條蜿蜒河流與流動波紋
      const waveOff = (st.a11y.reducedMotion ? 0 : st.gameTime * 22) % 36;
      wd.RIVERS.forEach(rv => {
        const pts = rv.pts;
        const traceRiver = () => {
          ctx.beginPath();
          ctx.moveTo(pts[0][0], pts[0][1]);
          for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
        };
        ctx.lineJoin = 'round'; ctx.lineCap = 'round';
        ctx.strokeStyle = '#9c8663'; ctx.lineWidth = rv.halfW * 2 + 20; traceRiver(); ctx.stroke();
        ctx.strokeStyle = '#0369a1'; ctx.lineWidth = rv.halfW * 2; traceRiver(); ctx.stroke();
        ctx.strokeStyle = '#0ea5e9'; ctx.lineWidth = rv.halfW * 1.25; traceRiver(); ctx.stroke();
        ctx.strokeStyle = 'rgba(224, 242, 254, 0.45)'; ctx.lineWidth = 3;
        ctx.setLineDash([12, 24]); ctx.lineDashOffset = -waveOff; traceRiver(); ctx.stroke();
        ctx.setLineDash([]); ctx.lineDashOffset = 0;
      });

      ctx.restore(); // 結束陸地 clip，以下橋樑與山脈可跨越海面

      // 1.8 全部 9 座精準橋樑（4 座跨河橋 + 5 座跨海外島長橋，與 isOnBridge 1:1 對齊）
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
        ctx.fillStyle = isStone ? '#64748b' : '#78350f';
        ctx.fillRect(-10, -w / 2, len + 20, w);
        ctx.strokeStyle = isStone ? '#cbd5e1' : '#451a03';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(-10, -w / 2, len + 20, w);
        ctx.strokeStyle = isStone ? 'rgba(226,232,240,0.35)' : 'rgba(254,215,170,0.32)';
        ctx.lineWidth = 1.5;
        for (let px = 12; px < len; px += 20) {
          ctx.beginPath(); ctx.moveTo(px, -w / 2 + 4); ctx.lineTo(px, w / 2 - 4); ctx.stroke();
        }
        ctx.fillStyle = isStone ? '#94a3b8' : '#b45309';
        ctx.fillRect(-10, -w / 2 - 4, len + 20, 7);
        ctx.fillRect(-10, w / 2 - 3, len + 20, 7);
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
        ctx.strokeStyle = mb.style === 'canyon' ? '#78350f' : (mb.style === 'ruin_wall' ? '#475569' : '#334155');
        ctx.lineWidth = mb.halfW * 2;
        ctx.beginPath(); ctx.moveTo(mb.x1, mb.y1); ctx.lineTo(mb.x2, mb.y2); ctx.stroke();

        ctx.strokeStyle = mb.style === 'canyon' ? '#92400e' : (mb.style === 'ruin_wall' ? '#94a3b8' : '#64748b');
        ctx.lineWidth = mb.halfW * 1.25;
        ctx.beginPath(); ctx.moveTo(mb.x1, mb.y1); ctx.lineTo(mb.x2, mb.y2); ctx.stroke();

        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(mb.x1, mb.y1 - 8); ctx.lineTo(mb.x2, mb.y2 - 8); ctx.stroke();
      });
    }

    // 聚落安全區、開放式微光村舍與營火（微光村無擋路圓牆！）
    active.forEach(ch => {
      if (ch.settlement) {
        const s = ch.settlement;
        ctx.fillStyle = s.type === 'town' ? 'rgba(148, 163, 184, 0.42)' : 'rgba(214, 194, 159, 0.36)';
        ctx.beginPath(); ctx.arc(s.x, s.y, s.radius * 0.85, 0, Math.PI * 2); ctx.fill();

        if (s.type === 'open_village') {
          const huts = [[-135, -95], [125, -105], [-145, 105]];
          huts.forEach(([hx, hy]) => {
            ctx.fillStyle = '#92400e';
            ctx.fillRect(s.x + hx - 22, s.y + hy - 16, 44, 32);
            ctx.strokeStyle = '#fde68a'; ctx.lineWidth = 2;
            ctx.strokeRect(s.x + hx - 22, s.y + hy - 16, 44, 32);
            ctx.font = '18px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillText('🏠', s.x + hx, s.y + hy);
          });
        } else if (s.type === 'town') {
          [Math.PI / 4, 3 * Math.PI / 4, -3 * Math.PI / 4, -Math.PI / 4].forEach(ta => {
            const tx = s.x + Math.cos(ta) * (s.radius * 0.82), ty = s.y + Math.sin(ta) * (s.radius * 0.82);
            ctx.fillStyle = '#64748b'; ctx.beginPath(); ctx.arc(tx, ty, 15, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 2.5; ctx.stroke();
          });
        }

        ctx.fillStyle = '#f97316'; ctx.beginPath(); ctx.arc(s.x, s.y, 13, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fde047'; ctx.beginPath(); ctx.arc(s.x, s.y, 7, 0, Math.PI * 2); ctx.fill();
        ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#fef3c7';
        ctx.fillText('🔥 ' + s.name + ' 🔮', s.x, s.y + 28);
      }
    });

    // 2. 生態系主題障礙物（樹木／岩石／遺跡石牆壁壘）、微光脈動寶箱、NPC
    const chestPulse = st.a11y.reducedMotion ? 0.5 : (0.5 + 0.5 * Math.sin(st.gameTime * 3.8));
    active.forEach(ch => {
      ch.props.forEach(p => {
        // 陰影
        ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
        ctx.beginPath(); ctx.ellipse(p.x + 3, p.y + p.r * 0.55, p.r * 0.9, p.r * 0.5, 0, 0, Math.PI * 2); ctx.fill();

        if (p.kind === 'ruin_wall') {
          // 遺跡斷垣石壁
          ctx.fillStyle = '#64748b';
          ctx.fillRect(p.x - p.r, p.y - p.r * 0.65, p.r * 2, p.r * 1.3);
          ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 2;
          ctx.strokeRect(p.x - p.r, p.y - p.r * 0.65, p.r * 2, p.r * 1.3);
          ctx.strokeStyle = '#334155'; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.moveTo(p.x - p.r * 0.3, p.y - p.r * 0.65); ctx.lineTo(p.x + p.r * 0.1, p.y + p.r * 0.65); ctx.stroke();
        } else if (p.kind === 'rock') {
          // 生態系巨石／冰晶／砂岩
          ctx.fillStyle = ch.biome === 'tundra' ? '#7dd3fc' : (ch.biome === 'desert' ? '#92400e' : '#64748b');
          ctx.beginPath();
          for (let k = 0; k < 6; k++) {
            const a = (Math.PI / 3) * k + 0.3;
            const rr = p.r * (k % 2 ? 0.95 : 0.78);
            if (k === 0) ctx.moveTo(p.x + Math.cos(a) * rr, p.y + Math.sin(a) * rr);
            else ctx.lineTo(p.x + Math.cos(a) * rr, p.y + Math.sin(a) * rr);
          }
          ctx.closePath(); ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = 1.5; ctx.stroke();
        } else if (ch.biome === 'desert') {
          // 荒漠仙人掌
          ctx.fillStyle = '#15803d';
          ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 0.62, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(p.x - p.r * 0.55, p.y - 3, p.r * 0.34, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(p.x + p.r * 0.55, p.y + 2, p.r * 0.34, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#4ade80'; ctx.lineWidth = 1.2; ctx.stroke();
        } else {
          // 多層次樹冠（橡樹／冷杉／沼澤樹）
          ctx.fillStyle = BIOMES[ch.biome].tree;
          ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = ch.biome === 'tundra' ? 'rgba(224, 242, 254, 0.55)' : 'rgba(255, 255, 255, 0.12)';
          ctx.beginPath(); ctx.arc(p.x - p.r * 0.22, p.y - p.r * 0.25, p.r * 0.58, 0, Math.PI * 2); ctx.fill();
        }
      });
      ch.chests.forEach(c => {
        if (!c.opened) {
          // 未開啟寶箱呼吸柔光外環與浮動星芒
          ctx.fillStyle = 'rgba(251, 191, 36, ' + (0.12 + chestPulse * 0.16).toFixed(2) + ')';
          ctx.beginPath(); ctx.arc(c.x, c.y, 20 + chestPulse * 6, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = 'rgba(253, 224, 71, ' + (0.35 + chestPulse * 0.45).toFixed(2) + ')';
          ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.arc(c.x, c.y, 18 + chestPulse * 4, 0, Math.PI * 2); ctx.stroke();
        }
        ctx.fillStyle = c.opened ? '#475569' : '#d97706';
        ctx.fillRect(c.x - 13, c.y - 10, 26, 20);
        ctx.strokeStyle = c.opened ? '#94a3b8' : '#fde047'; ctx.lineWidth = 2; ctx.strokeRect(c.x - 13, c.y - 10, 26, 20);
        if (!c.opened) {
          ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillStyle = '#fef08a';
          ctx.fillText('✦', c.x, c.y - 17 - chestPulse * 3);
          if (Math.hypot(player.x - c.x, player.y - c.y) <= 95) {
            ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
            ctx.fillRect(c.x - 28, c.y - 38, 56, 16);
            ctx.strokeStyle = '#fde047'; ctx.lineWidth = 1;
            ctx.strokeRect(c.x - 28, c.y - 38, 56, 16);
            ctx.font = 'bold 10px sans-serif'; ctx.fillStyle = '#fde047';
            ctx.fillText('📦 開啟', c.x, c.y - 30);
          }
        }
      });
      ch.npcs.forEach(n => {
        ctx.fillStyle = '#1e293b'; ctx.beginPath(); ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2; ctx.stroke();
        ctx.font = '18px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(n.emoji, n.x, n.y + 1);
        ctx.font = 'bold 10px sans-serif'; ctx.fillStyle = '#f8fafc';
        ctx.fillText(n.name, n.x, n.y - n.r - 8);
      });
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

    // 4. 場地特效（毒池、龍捲風、雷雲/電漿、焦土、蒸氣霧）、大地石柱與震波
    st.hazards.forEach(h => {
      if (h.type === 'poison_pool') {
        ctx.fillStyle = 'rgba(22, 163, 74, 0.34)';
        ctx.strokeStyle = 'rgba(74, 222, 128, 0.72)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(h.x, h.y, h.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        // 冒泡毒氣視覺
        ctx.fillStyle = 'rgba(134, 239, 172, 0.55)';
        for (let b = 0; b < 4; b++) {
          const ba = b * 1.6 + st.gameTime * 1.4;
          const br = h.r * (0.25 + (b % 3) * 0.22);
          ctx.beginPath(); ctx.arc(h.x + Math.cos(ba) * br, h.y + Math.sin(ba) * br, 3 + Math.sin(st.gameTime * 5 + b) * 2, 0, Math.PI * 2); ctx.fill();
        }
      } else if (h.type === 'tornado') {
        const col = h.color || '#5eead4';
        ctx.fillStyle = col + '22';
        ctx.beginPath(); ctx.arc(h.x, h.y, h.r, 0, Math.PI * 2); ctx.fill();
        // 雙層旋轉氣旋環
        ctx.strokeStyle = col;
        for (let ring = 0; ring < 3; ring++) {
          const rr = h.r * (0.35 + ring * 0.28);
          const sa = st.gameTime * (7 - ring) + ring * 2.1;
          ctx.lineWidth = 4 - ring;
          ctx.beginPath(); ctx.arc(h.x, h.y, rr, sa, sa + Math.PI * 1.35); ctx.stroke();
        }
      } else if (h.type === 'steam_fog') {
        ctx.fillStyle = 'rgba(226, 232, 240, 0.24)';
        ctx.strokeStyle = 'rgba(241, 245, 249, 0.45)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(h.x, h.y, h.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      } else if (h.type === 'fire_zone') {
        ctx.fillStyle = 'rgba(234, 88, 12, 0.30)';
        ctx.strokeStyle = 'rgba(251, 146, 60, 0.72)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(h.x, h.y, h.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      } else if (h.type === 'storm') {
        ctx.fillStyle = h.plasma ? 'rgba(217, 70, 239, 0.28)' : 'rgba(250, 204, 21, 0.22)';
        ctx.strokeStyle = h.plasma ? '#e879f9' : '#fde047';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(h.x, h.y, h.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      } else {
        ctx.fillStyle = h.type === 'meteor' ? 'rgba(249,115,22,0.28)' : 'rgba(56,189,248,0.25)';
        ctx.beginPath(); ctx.arc(h.x, h.y, h.r, 0, Math.PI * 2); ctx.fill();
      }
    });

    // 大地石柱（實體阻隔＋熔岩噴柱／避雷晶柱差異化外觀）
    st.pillars.forEach(pl => {
      const blinking = pl.life < 1.5 && Math.floor(st.gameTime * 10) % 2 === 0;
      ctx.save();
      ctx.translate(pl.x, pl.y);
      ctx.globalAlpha = blinking ? 0.55 : 1;
      // 陰影
      ctx.fillStyle = 'rgba(0,0,0,0.32)';
      ctx.beginPath(); ctx.ellipse(4, pl.r * 0.55, pl.r * 1.05, pl.r * 0.55, 0, 0, Math.PI * 2); ctx.fill();
      // 八角石柱本體
      ctx.fillStyle = pl.mode === 'magma' ? '#7c2d12' : (pl.mode === 'tesla' ? '#1e3a8a' : '#57534e');
      ctx.strokeStyle = pl.mode === 'magma' ? '#fb923c' : (pl.mode === 'tesla' ? '#fde047' : '#d6d3d1');
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let k = 0; k < 8; k++) {
        const a = (Math.PI / 4) * k + Math.PI / 8;
        const px = Math.cos(a) * pl.r, py = Math.sin(a) * pl.r;
        if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.fill(); ctx.stroke();
      // 柱頂狀態核心
      if (pl.mode === 'magma') {
        ctx.fillStyle = '#f97316'; ctx.beginPath(); ctx.arc(0, 0, pl.r * 0.48, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fde047'; ctx.beginPath(); ctx.arc(0, 0, pl.r * 0.24, 0, Math.PI * 2); ctx.fill();
      } else if (pl.mode === 'tesla') {
        ctx.fillStyle = '#38bdf8'; ctx.beginPath(); ctx.arc(0, 0, pl.r * 0.45, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#fde047'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(0, 0, pl.r * 0.72 + Math.sin(st.gameTime * 16) * 2, 0, Math.PI * 2); ctx.stroke();
      } else {
        ctx.font = '15px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('🪨', 0, 1);
      }
      // 剩餘時效細環
      ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, pl.r + 5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, pl.life / pl.maxLife)); ctx.stroke();
      ctx.restore();
    });
    ctx.globalAlpha = 1;

    st.shockwaves.forEach(s => {
      ctx.globalAlpha = Math.max(0, s.life / s.maxLife);
      ctx.strokeStyle = s.color; ctx.lineWidth = s.lw;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.stroke();
    });
    ctx.globalAlpha = 1;

    // 5. 敵人本體 + 光環護盾 + 霸體光環 + 雙層血條 + 金色架勢條
    active.forEach(ch => ch.enemies.forEach(e => {
      if (!e.alive) return;
      const mShake = (!st.a11y.reducedMotion && e.hitShakeTimer > 0) ? ((Math.floor(st.gameTime * 60) % 2 ? 1 : -1) * 3) : 0;
      const flash = e.hitFlashFrames > 0;
      if (e.hitFlashFrames > 0) e.hitFlashFrames--;

      ctx.save();
      ctx.translate(e.x + mShake, e.y + e.r);
      ctx.scale(e.scaleX, e.scaleY);
      ctx.translate(0, -e.r);
      drawEnemySilhouette(e, flash);

      // 隊長光環藍盾或銀白霸體保護圈
      if (e.superArmorTimer > 0) {
        ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(0, 0, e.r + 5, 0, Math.PI * 2); ctx.stroke();
      } else if (e.buffedByLeader) {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(0, 0, e.r + 4, 0, Math.PI * 2); ctx.stroke();
      }
      // 凍結冰殼與異常狀態標示
      if (e.freezeTimer > 0) {
        ctx.fillStyle = e.toxicIce ? 'rgba(74, 222, 128, 0.35)' : 'rgba(186, 230, 253, 0.38)';
        ctx.strokeStyle = e.toxicIce ? '#4ade80' : '#bae6fd';
        ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(0, 0, e.r + 3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      ctx.restore();

      // 異常狀態迷你標記（燃燒／中毒／超導破甲）
      let statusIcons = '';
      if (e.burnTimer > 0) statusIcons += '🔥';
      if ((e.poisonTimer || 0) > 0) statusIcons += '☠️';
      if ((e.superconductTimer || 0) > 0) statusIcons += '🛡️↓';
      if (statusIcons) {
        ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#fef08a';
        ctx.fillText(statusIcons, e.x, e.y - e.r - (e.staggerTimer > 0 ? 31 : 21));
      }

      // 破防硬直倒數提示
      if (e.staggerTimer > 0) {
        ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#fde047';
        ctx.fillText('💫破防 ' + e.staggerTimer.toFixed(1) + 's', e.x, e.y - e.r - 19);
      }

      // 傷害測試木樁專屬即時 DPS 看板
      if (e.isDummy) {
        const recent = (st.gameTime - e.lastHitTime) <= 5.5 && (e.lastHit > 0 || e.dps5s > 0);
        const txt = recent
          ? ('🎯 單擊 ' + e.lastHit + ' ｜ 5s DPS ' + e.dps5s.toFixed(1))
          : '🎯 傷害測試木樁';
        ctx.font = 'bold 10.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
        const tw = ctx.measureText(txt).width + 14;
        const px = e.x - tw / 2, py = e.y - e.r - 32;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
        ctx.fillRect(px, py, tw, 17);
        ctx.strokeStyle = recent ? '#fbbf24' : 'rgba(255,255,255,0.22)';
        ctx.lineWidth = 1;
        ctx.strokeRect(px, py, tw, 17);
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = recent ? '#fde047' : '#e2e8f0';
        ctx.fillText(txt, e.x, py + 8.5);
        // 若木樁處於破防或異常狀態也顯示架勢條
        if (e.maxPoise > 0) {
          const bw = 44, bx = e.x - bw / 2, by = e.y - e.r - 12;
          ctx.fillStyle = 'rgba(15,23,42,0.88)'; ctx.fillRect(bx, by, bw, 4);
          ctx.fillStyle = e.superArmorTimer > 0 ? '#e2e8f0' : '#f59e0b';
          ctx.fillRect(bx + 1, by + 1, (bw - 2) * Math.max(0, e.poise / e.maxPoise), 2);
        }
        return;
      }

      // 雙層延遲扣血條 + 左側等級差色碼標籤（紅／橘／綠／黑灰）
      const bw = (e.isBoss || e.isElite || e.role === 'tank') ? 48 : 34;
      const bx = e.x - bw / 2, by = e.y - e.r - 13;
      ctx.fillStyle = 'rgba(15,23,42,0.88)'; ctx.fillRect(bx, by, bw, 5);
      ctx.fillStyle = '#fef08a'; ctx.fillRect(bx + 1, by + 1, (bw - 2) * Math.max(0, e.displayHp / e.maxHp), 3);
      ctx.fillStyle = (e.behavior === 'neutral' && !e.provoked) ? '#38bdf8' : '#ef4444';
      ctx.fillRect(bx + 1, by + 1, (bw - 2) * Math.max(0, e.hp / e.maxHp), 3);

      // 血條左側顯示怪物等級（依與玩家等級差上色）
      const lvColor = getLevelColor(e.dangerLv, player.level);
      ctx.font = '900 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#090d16';
      ctx.strokeText('Lv.' + e.dangerLv, bx - 4, by + 3);
      ctx.fillStyle = lvColor;
      ctx.fillText('Lv.' + e.dangerLv, bx - 4, by + 3);
      ctx.textAlign = 'center';

      // 坦克/精英/隊長 琥珀金色架勢條（Poise Bar）
      if (e.maxPoise > 0) {
        const py = by + 6;
        ctx.fillStyle = 'rgba(15,23,42,0.88)'; ctx.fillRect(bx, py, bw, 4);
        ctx.fillStyle = e.superArmorTimer > 0 ? '#e2e8f0' : '#f59e0b';
        ctx.fillRect(bx + 1, py + 1, (bw - 2) * Math.max(0, e.poise / e.maxPoise), 2);
      }
    }));

    // 6. 玩家角色與殘影
    st.afterimages.forEach(a => {
      ctx.globalAlpha = (a.life / a.maxLife) * 0.45;
      ctx.fillStyle = '#34d399'; ctx.beginPath(); ctx.arc(a.x, a.y, a.r, 0, Math.PI * 2); ctx.fill();
    });
    ctx.globalAlpha = 1;

    const pShake = (!st.a11y.reducedMotion && player.hitShakeTimer > 0) ? ((Math.floor(st.gameTime * 60) % 2 ? 1 : -1) * 3) : 0;
    const pFlash = player.hitFlashFrames > 0;
    if (player.hitFlashFrames > 0) player.hitFlashFrames--;

    if (player.bufferRingTimer > 0) {
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.8)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(player.x, player.y, player.r + 7, 0, Math.PI * 2); ctx.stroke();
    }
    if (player.buffs.iceBlades > 0) {
      for (let i = 0; i < 5; i++) {
        const a = st.gameTime * 4.8 + i * (Math.PI * 2 / 5);
        ctx.fillStyle = '#7dd3fc'; ctx.beginPath(); ctx.arc(player.x + Math.cos(a) * 68, player.y + Math.sin(a) * 68, 7, 0, Math.PI * 2); ctx.fill();
      }
    }
    if (player.spinTimer > 0) { ctx.strokeStyle = 'rgba(56,189,248,0.85)'; ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(player.x, player.y, 72, st.gameTime * 20, st.gameTime * 20 + Math.PI * 1.4); ctx.stroke(); }
    if (player.atkTimer > 0) {
      ctx.strokeStyle = player.comboStep === 3 ? 'rgba(251,146,60,0.95)' : 'rgba(254,240,138,0.9)';
      ctx.lineWidth = player.comboStep === 3 ? 8 : 6;
      ctx.beginPath(); ctx.arc(player.x, player.y, player.comboStep === 3 ? 56 : 46, player.slashAngle - 0.95, player.slashAngle + 0.95); ctx.stroke();
    }

    ctx.save();
    ctx.translate(player.x + pShake, player.y + player.r);
    ctx.scale(player.scaleX, player.scaleY);
    ctx.translate(0, -player.r);
    ctx.fillStyle = (pFlash && !st.a11y.reducedMotion) ? '#ffffff' : '#0284c7';
    ctx.beginPath(); ctx.arc(0, 0, player.r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = player.invulnTimer > 0 ? '#6ee7b7' : '#ffffff'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = '#fde68a'; ctx.beginPath(); ctx.arc(player.dirX * 4, player.dirY * 4, 9, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // 7. 投射物、閃電、粒子與等寬描邊跳字
    st.projectiles.forEach(p => { ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill(); });
    st.bolts.forEach(b => { ctx.strokeStyle = b.color; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(b.x1, b.y1); ctx.lineTo(b.x2, b.y2); ctx.stroke(); });
    st.particles.forEach(p => {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      if (p.shape === 'ice' || p.shape === 'rock' || p.shape === 'shard') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate((p.rot || 0) + (1 - p.life / p.maxLife) * 4);
        ctx.beginPath();
        ctx.moveTo(0, -p.r * 1.3); ctx.lineTo(p.r * 0.85, 0); ctx.lineTo(0, p.r * 1.1); ctx.lineTo(-p.r * 0.85, 0);
        ctx.closePath(); ctx.fill();
        ctx.restore();
      } else if (p.star) {
        ctx.beginPath();
        for (let k = 0; k < 8; k++) {
          const r = k % 2 === 0 ? p.r * 1.4 : p.r * 0.45, a = (Math.PI / 4) * k;
          if (k === 0) ctx.moveTo(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r);
          else ctx.lineTo(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r);
        }
        ctx.closePath(); ctx.fill();
      } else { ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill(); }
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
