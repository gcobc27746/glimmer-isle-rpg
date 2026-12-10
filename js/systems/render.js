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

    // 1. 地表生態系、相鄰區塊柔和漸層過渡、確定性地面紋理與聚落安全區
    const hash2D = RPG.noise.hash2D;
    const blendW = 76;
    active.forEach(ch => {
      ctx.fillStyle = BIOMES[ch.biome].bg;
      ctx.fillRect(ch.ox, ch.oy, CHUNK_SIZE + 1, CHUNK_SIZE + 1);

      // 確定性地表微紋理（柔化純色方塊感）
      ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
      for (let i = 0; i < 6; i++) {
        const gx = ch.ox + 40 + hash2D(ch.cx * 17 + i, ch.cy, st.worldSeed + 401) * (CHUNK_SIZE - 80);
        const gy = ch.oy + 40 + hash2D(ch.cx, ch.cy * 17 + i, st.worldSeed + 402) * (CHUNK_SIZE - 80);
        const gr = 14 + hash2D(i, ch.cx * 7 + ch.cy, st.worldSeed + 403) * 26;
        ctx.beginPath(); ctx.arc(gx, gy, gr, 0, Math.PI * 2); ctx.fill();
      }
    });

    // 相鄰生態系交界羽化漸層（消除生硬方塊切線）
    active.forEach(ch => {
      const rightCh = st.chunks.get((ch.cx + 1) + ',' + ch.cy);
      if (rightCh && rightCh.biome !== ch.biome) {
        const bx = ch.ox + CHUNK_SIZE;
        const grad = ctx.createLinearGradient(bx - blendW / 2, 0, bx + blendW / 2, 0);
        grad.addColorStop(0, BIOMES[ch.biome].bg);
        grad.addColorStop(1, BIOMES[rightCh.biome].bg);
        ctx.fillStyle = grad;
        ctx.fillRect(bx - blendW / 2, ch.oy, blendW, CHUNK_SIZE + 1);
      }
      const downCh = st.chunks.get(ch.cx + ',' + (ch.cy + 1));
      if (downCh && downCh.biome !== ch.biome) {
        const by = ch.oy + CHUNK_SIZE;
        const grad = ctx.createLinearGradient(0, by - blendW / 2, 0, by + blendW / 2);
        grad.addColorStop(0, BIOMES[ch.biome].bg);
        grad.addColorStop(1, BIOMES[downCh.biome].bg);
        ctx.fillStyle = grad;
        ctx.fillRect(ch.ox, by - blendW / 2, CHUNK_SIZE + 1, blendW);
      }
    });

    // 1.5 主幹道路網（由微光村通往 4 大區域首領 + 四向城門道）
    if (RPG.terrain) {
      const segs = RPG.terrain.getMainRoadSegments();
      const drawRoadLine = (x1, y1, x2, y2) => {
        ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(120, 96, 66, 0.78)';
        ctx.lineWidth = RPG.terrain.ROAD_HALF_W * 2 + 6;
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();

        ctx.strokeStyle = '#b89a72';
        ctx.lineWidth = RPG.terrain.ROAD_HALF_W * 2 - 4;
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();

        ctx.strokeStyle = 'rgba(235, 217, 185, 0.38)';
        ctx.lineWidth = 4;
        ctx.setLineDash([14, 18]);
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
        ctx.setLineDash([]);
      };
      segs.forEach(s => drawRoadLine(s.x1, s.y1, s.x2, s.y2));
      drawRoadLine(-330, 0, 330, 0);
      drawRoadLine(0, -330, 0, 330);

      // 1.6 蜿蜒河流與水面波紋（僅繪製可視鏡頭範圍內）
      const minX = camera.x - 120, maxX = camera.x + st.viewW + 120;
      const minY = camera.y - 120, maxY = camera.y + st.viewH + 120;
      const waveOff = (st.a11y.reducedMotion ? 0 : st.gameTime * 22) % 36;

      // River 1（縱向蜿蜒河流 x ≈ 660）
      if (maxX >= 480 && minX <= 860) {
        const y0 = Math.floor(minY / 48) * 48, y1 = Math.ceil(maxY / 48) * 48;
        const traceR1 = () => {
          ctx.beginPath();
          for (let y = y0; y <= y1; y += 48) {
            const rx = RPG.terrain.getRiver1X(y);
            if (y === y0) ctx.moveTo(rx, y); else ctx.lineTo(rx, y);
          }
        };
        ctx.lineJoin = 'round'; ctx.lineCap = 'round';
        ctx.strokeStyle = '#9c8663'; ctx.lineWidth = RPG.terrain.RIVER_HALF_W * 2 + 16; traceR1(); ctx.stroke();
        ctx.strokeStyle = '#0369a1'; ctx.lineWidth = RPG.terrain.RIVER_HALF_W * 2; traceR1(); ctx.stroke();
        ctx.strokeStyle = '#0ea5e9'; ctx.lineWidth = RPG.terrain.RIVER_HALF_W * 1.25; traceR1(); ctx.stroke();
        ctx.strokeStyle = 'rgba(224, 242, 254, 0.45)'; ctx.lineWidth = 3;
        ctx.setLineDash([12, 24]); ctx.lineDashOffset = -waveOff; traceR1(); ctx.stroke();
        ctx.setLineDash([]); ctx.lineDashOffset = 0;
      }

      // River 2（橫向蜿蜒河流 y ≈ -580）
      if (maxY >= -760 && minY <= -400) {
        const x0 = Math.floor(minX / 48) * 48, x1 = Math.ceil(maxX / 48) * 48;
        const traceR2 = () => {
          ctx.beginPath();
          for (let x = x0; x <= x1; x += 48) {
            const ry = RPG.terrain.getRiver2Y(x);
            if (x === x0) ctx.moveTo(x, ry); else ctx.lineTo(x, ry);
          }
        };
        ctx.lineJoin = 'round'; ctx.lineCap = 'round';
        ctx.strokeStyle = '#9c8663'; ctx.lineWidth = RPG.terrain.RIVER_HALF_W * 2 + 16; traceR2(); ctx.stroke();
        ctx.strokeStyle = '#0369a1'; ctx.lineWidth = RPG.terrain.RIVER_HALF_W * 2; traceR2(); ctx.stroke();
        ctx.strokeStyle = '#0ea5e9'; ctx.lineWidth = RPG.terrain.RIVER_HALF_W * 1.25; traceR2(); ctx.stroke();
        ctx.strokeStyle = 'rgba(224, 242, 254, 0.45)'; ctx.lineWidth = 3;
        ctx.setLineDash([12, 24]); ctx.lineDashOffset = -waveOff; traceR2(); ctx.stroke();
        ctx.setLineDash([]); ctx.lineDashOffset = 0;
      }

      // 1.7 跨河木橋（鋪設於河面之上）
      RPG.terrain.getBridges().forEach(b => {
        if (b.x + b.w < minX || b.x - b.w > maxX || b.y + b.h < minY || b.y - b.h > maxY) return;
        ctx.fillStyle = '#78350f';
        ctx.fillRect(b.x - b.w / 2, b.y - b.h / 2, b.w, b.h);
        ctx.strokeStyle = '#451a03'; ctx.lineWidth = 2;
        ctx.strokeRect(b.x - b.w / 2, b.y - b.h / 2, b.w, b.h);
        // 木板縫隙與護欄
        ctx.strokeStyle = 'rgba(254, 215, 170, 0.35)'; ctx.lineWidth = 1.5;
        if (b.horizontal) {
          for (let px = b.x - b.w / 2 + 12; px < b.x + b.w / 2; px += 14) {
            ctx.beginPath(); ctx.moveTo(px, b.y - b.h / 2); ctx.lineTo(px, b.y + b.h / 2); ctx.stroke();
          }
          ctx.fillStyle = '#b45309';
          ctx.fillRect(b.x - b.w / 2, b.y - b.h / 2 - 4, b.w, 6);
          ctx.fillRect(b.x - b.w / 2, b.y + b.h / 2 - 2, b.w, 6);
        } else {
          for (let py = b.y - b.h / 2 + 12; py < b.y + b.h / 2; py += 14) {
            ctx.beginPath(); ctx.moveTo(b.x - b.w / 2, py); ctx.lineTo(b.x + b.w / 2, py); ctx.stroke();
          }
          ctx.fillStyle = '#b45309';
          ctx.fillRect(b.x - b.w / 2 - 4, b.y - b.h / 2, 6, b.h);
          ctx.fillRect(b.x + b.w / 2 - 2, b.y - b.h / 2, 6, b.h);
        }
      });
    }

    // 聚落安全區、村莊木柵／城鎮石牆壁壘與營火
    active.forEach(ch => {
      if (ch.settlement) {
        const s = ch.settlement;
        // 廣場石板地
        ctx.fillStyle = s.type === 'town' ? 'rgba(148, 163, 184, 0.45)' : 'rgba(214, 194, 159, 0.46)';
        ctx.beginPath(); ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(s.x, s.y, s.radius * 0.55, 0, Math.PI * 2); ctx.stroke();

        // 微光村（木柵壁壘）與大型城鎮（石造城牆＋四角哨塔），東西南北留出 4 個寬敞城門
        if (s.key === '0,0' || s.type === 'town') {
          const isCastle = s.type === 'town';
          const wallColor = isCastle ? '#64748b' : '#78350f';
          const wallTrim = isCastle ? '#cbd5e1' : '#b45309';
          const gateHalf = 0.30;
          const arcs = [
            [gateHalf, Math.PI / 2 - gateHalf],
            [Math.PI / 2 + gateHalf, Math.PI - gateHalf],
            [-Math.PI + gateHalf, -Math.PI / 2 - gateHalf],
            [-Math.PI / 2 + gateHalf, -gateHalf]
          ];
          ctx.lineCap = 'butt';
          arcs.forEach(([a1, a2]) => {
            ctx.strokeStyle = '#1e293b'; ctx.lineWidth = isCastle ? 18 : 14;
            ctx.beginPath(); ctx.arc(s.x, s.y, s.radius, a1, a2); ctx.stroke();
            ctx.strokeStyle = wallColor; ctx.lineWidth = isCastle ? 14 : 10;
            ctx.beginPath(); ctx.arc(s.x, s.y, s.radius, a1, a2); ctx.stroke();
            ctx.strokeStyle = wallTrim; ctx.lineWidth = 2.5;
            ctx.setLineDash([8, 8]);
            ctx.beginPath(); ctx.arc(s.x, s.y, s.radius, a1, a2); ctx.stroke();
            ctx.setLineDash([]);
          });
          // 四角哨塔
          [Math.PI / 4, 3 * Math.PI / 4, -3 * Math.PI / 4, -Math.PI / 4].forEach(ta => {
            const tx = s.x + Math.cos(ta) * s.radius, ty = s.y + Math.sin(ta) * s.radius;
            ctx.fillStyle = wallColor; ctx.beginPath(); ctx.arc(tx, ty, isCastle ? 14 : 10, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = wallTrim; ctx.lineWidth = 2; ctx.stroke();
          });
          // 微光村城門木路標
          if (s.key === '0,0') {
            ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#fde68a';
            ctx.fillText('🪧 ↗林道 / ↘沙道', s.x + s.radius + 44, s.y - 16);
            ctx.fillText('🪧 ↖霜原 / ↙遺跡', s.x - s.radius - 44, s.y - 16);
          }
        }

        ctx.fillStyle = '#f97316'; ctx.beginPath(); ctx.arc(s.x, s.y, 13, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fde047'; ctx.beginPath(); ctx.arc(s.x, s.y, 7, 0, Math.PI * 2); ctx.fill();
        ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#fef3c7';
        ctx.fillText('🔥 ' + s.name + ' 營火', s.x, s.y + 28);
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

    // 4. 場地特效與震波
    st.hazards.forEach(h => {
      ctx.fillStyle = h.type === 'meteor' ? 'rgba(249,115,22,0.28)' : (h.type === 'storm' ? 'rgba(250,204,21,0.2)' : 'rgba(56,189,248,0.25)');
      ctx.beginPath(); ctx.arc(h.x, h.y, h.r, 0, Math.PI * 2); ctx.fill();
    });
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
      ctx.restore();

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

      // 雙層延遲扣血條
      const bw = (e.isElite || e.role === 'tank') ? 48 : 34;
      const bx = e.x - bw / 2, by = e.y - e.r - 13;
      ctx.fillStyle = 'rgba(15,23,42,0.88)'; ctx.fillRect(bx, by, bw, 5);
      ctx.fillStyle = '#fef08a'; ctx.fillRect(bx + 1, by + 1, (bw - 2) * Math.max(0, e.displayHp / e.maxHp), 3);
      ctx.fillStyle = (e.behavior === 'neutral' && !e.provoked) ? '#38bdf8' : '#ef4444';
      ctx.fillRect(bx + 1, by + 1, (bw - 2) * Math.max(0, e.hp / e.maxHp), 3);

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
      if (p.star) {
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
    // 小地圖疊加道路與河流線條
    if (RPG.terrain) {
      miniCtx.strokeStyle = 'rgba(214, 184, 138, 0.65)';
      miniCtx.lineWidth = 2.5;
      RPG.terrain.getMainRoadSegments().forEach(s => {
        miniCtx.beginPath();
        miniCtx.moveTo(mw / 2 + (s.x1 - player.x) * ms, mh / 2 + (s.y1 - player.y) * ms);
        miniCtx.lineTo(mw / 2 + (s.x2 - player.x) * ms, mh / 2 + (s.y2 - player.y) * ms);
        miniCtx.stroke();
      });
      miniCtx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
      miniCtx.lineWidth = 3;
      miniCtx.beginPath();
      for (let y = player.y - 1600; y <= player.y + 1600; y += 160) {
        const mx = mw / 2 + (RPG.terrain.getRiver1X(y) - player.x) * ms;
        const my = mh / 2 + (y - player.y) * ms;
        if (y === player.y - 1600) miniCtx.moveTo(mx, my); else miniCtx.lineTo(mx, my);
      }
      miniCtx.stroke();
      miniCtx.beginPath();
      for (let x = player.x - 1600; x <= player.x + 1600; x += 160) {
        const mx = mw / 2 + (x - player.x) * ms;
        const my = mh / 2 + (RPG.terrain.getRiver2Y(x) - player.y) * ms;
        if (x === player.x - 1600) miniCtx.moveTo(mx, my); else miniCtx.lineTo(mx, my);
      }
      miniCtx.stroke();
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

    const w = worldCanvas.width, h = worldCanvas.height;
    worldCtx.fillStyle = '#090f1d'; worldCtx.fillRect(0, 0, w, h);
    const scale = 0.032 * st.worldMapZoom;
    const cx = w / 2 - player.x * scale, cy = h / 2 - player.y * scale;
    st.exploredChunks.forEach(key => {
      const [gx, gy] = key.split(',').map(Number);
      const ch = RPG.world.getChunk(gx, gy);
      worldCtx.fillStyle = BIOMES[ch.biome].bg;
      worldCtx.fillRect(cx + ch.ox * scale, cy + ch.oy * scale, CHUNK_SIZE * scale + 1, CHUNK_SIZE * scale + 1);
      ch.chests.forEach(c => {
        if (c.opened) return;
        worldCtx.fillStyle = '#c084fc';
        worldCtx.fillRect(cx + c.x * scale - 2, cy + c.y * scale - 2, 4, 4);
      });
    });
    // 世界全圖疊加 4 條主幹道與 2 條蜿蜒河流
    if (RPG.terrain) {
      worldCtx.strokeStyle = 'rgba(214, 184, 138, 0.65)';
      worldCtx.lineWidth = 2;
      RPG.terrain.getMainRoadSegments().forEach(s => {
        worldCtx.beginPath();
        worldCtx.moveTo(cx + s.x1 * scale, cy + s.y1 * scale);
        worldCtx.lineTo(cx + s.x2 * scale, cy + s.y2 * scale);
        worldCtx.stroke();
      });
      worldCtx.strokeStyle = 'rgba(56, 189, 248, 0.8)';
      worldCtx.lineWidth = 2.5;
      worldCtx.beginPath();
      for (let y = -3200; y <= 3200; y += 160) {
        const rx = cx + RPG.terrain.getRiver1X(y) * scale, ry = cy + y * scale;
        if (y === -3200) worldCtx.moveTo(rx, ry); else worldCtx.lineTo(rx, ry);
      }
      worldCtx.stroke();
      worldCtx.beginPath();
      for (let x = -3200; x <= 3200; x += 160) {
        const rx = cx + x * scale, ry = cy + RPG.terrain.getRiver2Y(x) * scale;
        if (x === -3200) worldCtx.moveTo(rx, ry); else worldCtx.lineTo(rx, ry);
      }
      worldCtx.stroke();
    }

    st.discoveredSettlements.forEach(s => {
      worldCtx.fillStyle = '#34d399';
      worldCtx.beginPath(); worldCtx.arc(cx + s.x * scale, cy + s.y * scale, 5, 0, Math.PI * 2); worldCtx.fill();
    });

    // 標記 4 隻區域 Boss 位置（未擊敗：紅底骷髏💀；已擊敗：綠底✓）
    if (RPG.data.BOSS_DEFINITIONS) {
      const defeated = new Set(player.defeatedBosses || []);
      RPG.data.BOSS_DEFINITIONS.forEach(b => {
        const bx = cx + b.x * scale, by = cy + b.y * scale;
        const isDone = defeated.has(b.id);
        worldCtx.fillStyle = isDone ? 'rgba(16, 185, 129, 0.85)' : 'rgba(220, 38, 38, 0.9)';
        worldCtx.beginPath(); worldCtx.arc(bx, by, 8, 0, Math.PI * 2); worldCtx.fill();
        worldCtx.strokeStyle = '#fde047'; worldCtx.lineWidth = 1.5; worldCtx.stroke();
        worldCtx.font = 'bold 10px sans-serif'; worldCtx.textAlign = 'center'; worldCtx.textBaseline = 'middle';
        worldCtx.fillStyle = '#fff';
        worldCtx.fillText(isDone ? '✓' : '💀', bx, by + 0.5);
        worldCtx.font = 'bold 9px sans-serif'; worldCtx.fillStyle = isDone ? '#6ee7b7' : '#fca5a5';
        worldCtx.fillText(b.name, bx, by + 14);
      });
    }

    worldCtx.fillStyle = '#fde047';
    worldCtx.beginPath(); worldCtx.arc(cx + player.x * scale, cy + player.y * scale, 4.5, 0, Math.PI * 2); worldCtx.fill();
  }

  RPG.render = {
    syncCanvas,
    drawEnemySilhouette,
    render,
    renderWorldMap
  };
})(window.RPG = window.RPG || {});
