(function (RPG) {
  'use strict';

  const colors = {
    mud:  ['#43392a', '#897642', '#766037', '#4b4630', '#b2a266'],
    sand: ['#b37338', '#efbc66', '#d59147', '#874623', '#ffd78c'],
    lava: ['#312536', '#7c3626', '#ea3c13', '#ffb52c', '#ffea81'],
    rift: ['#40345e', '#8562af', '#312153', '#0b0a1b', '#dda6ff']
  };

  function drawPool(ctx, p, time) {
    const [rim, edge, shallow, deep, shine] = colors[p.style];
    const hash = i => RPG.noise.hash2D(p.x, p.y, 147 + i);
    ctx.save();
    ctx.translate(p.x, p.y);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, deep); g.addColorStop(0.84, shallow); g.addColorStop(1, edge);
    ctx.scale(p.rx, p.ry);
    for (let layer = 0; layer < 3; layer++) {
      ctx.fillStyle = [rim, edge, g][layer];
      ctx.beginPath();
      for (let i = 0; i < 72; i++) {
        const a = i * Math.PI / 36, r = 1.06 - layer * 0.055 + (hash(i) - 0.5) * 0.066;
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath(); ctx.fill();
    }
    const texture = RPG.mapAssets.getMainPattern(ctx, {
      mud: 'swamp', sand: 'deep_desert', lava: 'volcano', rift: 'island_void'
    }[p.style]);
    if (texture) {
      ctx.clip();
      ctx.scale(1 / p.rx, 1 / p.ry);
      ctx.globalAlpha = 0.22; ctx.fillStyle = texture;
      ctx.fillRect(-p.rx, -p.ry, p.rx * 2, p.ry * 2);
    }
    ctx.restore();

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.lineCap = 'round';
    for (let i = 0; i < 26; i++) {
      const a = hash(100 + i) * Math.PI * 2, d = Math.sqrt(hash(i)) * 0.82;
      const x = Math.cos(a) * p.rx * d, y = Math.sin(a) * p.ry * d;
      ctx.globalAlpha = 0.46 + 0.2 * Math.sin(time * 2 + i);
      ctx.strokeStyle = i % 3 ? shine : rim;
      ctx.lineWidth = i % 3 + 1;
      ctx.beginPath();
      if (p.style === 'sand') {
        ctx.ellipse(0, 0, p.rx * d, p.ry * d, 0, a, a + 0.7);
      } else if (p.style === 'rift') {
        ctx.moveTo(x, y); ctx.lineTo(x + 2, y - 5 - i % 8);
      } else {
        ctx.ellipse(x, y, 4 + i % 10, 2 + i % 3, 0, 0.3, 2.9);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    for (let i = 0; i < 17; i++) {
      const a = i * 2.4, x = Math.cos(a) * p.rx, y = Math.sin(a) * p.ry;
      const w = 4 + hash(i) * 10;
      if (p.style === 'lava' && i % 3 === 1) {
        const rock = RPG.mapAssets.getPropImg('rock_volcano');
        if (rock) ctx.drawImage(rock, x - 22, y - 33, 44, 44);
        continue;
      }
      ctx.fillStyle = rim;
      ctx.beginPath(); ctx.ellipse(x, y, w, w * 0.48, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = edge;
      ctx.beginPath(); ctx.ellipse(x - 1, y - 2, w * 0.79, w * 0.32, 0, 0, Math.PI * 2); ctx.fill();
      if (p.style === 'mud') {
        ctx.strokeStyle = '#869343'; ctx.lineWidth = 2.5;
        for (let j = -1; j <= 1; j++) {
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + j * 6, y - 9 - hash(i + j) * 13); ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  function drawWall(ctx, w) {
    const dx = w.x2 - w.x1, dy = w.y2 - w.y1, length = Math.hypot(dx, dy);
    const fence = w.style === 'fence', stone = w.style === 'stone';
    const count = Math.ceil(length / (fence ? 41 : 23));
    const line = (height, width, color) => {
      ctx.strokeStyle = color; ctx.lineWidth = width;
      ctx.beginPath(); ctx.moveTo(w.x1, w.y1 - height); ctx.lineTo(w.x2, w.y2 - height); ctx.stroke();
    };
    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    line(-5, w.halfW * 2 + 5, 'rgba(15,18,26,0.34)');
    if (fence) {
      for (const h of [5, 17]) {
        ctx.save();
        ctx.translate(dy / length * (h - 11) * 0.6, 0);
        line(h, 9, '#4a2c1d'); line(h + 1, 6, '#aa6732'); line(h + 3, 1.5, '#edba70');
        ctx.restore();
      }
    } else if (stone) {
      line(0, w.halfW * 2 + 2, '#333642'); line(5, w.halfW * 2, '#585762');
      line(13, w.halfW * 2, '#777782'); line(20, w.halfW * 1.62, '#b4ac9d');
      line(26, 2, '#ded5bb');
    } else {
      line(0, w.halfW * 2, w.style === 'ice' ? '#2d7595' : '#25422b');
    }

    for (let i = 0; i <= count; i++) {
      const t = dy >= 0 ? i / count : 1 - i / count;
      const x = w.x1 + dx * t, y = w.y1 + dy * t;
      if (fence) {
        ctx.fillStyle = '#47291b'; ctx.fillRect(x - 6, y - 25, 12, 32);
        ctx.fillStyle = '#9e592b'; ctx.fillRect(x - 4, y - 23, 8, 28);
        ctx.fillStyle = '#d89048'; ctx.fillRect(x - 4, y - 23, 3, 27);
        ctx.fillStyle = '#f4c585'; ctx.fillRect(x - 5, y - 25, 10, 4);
        ctx.fillStyle = '#573927'; ctx.fillRect(x - 1, y - 17, 3, 3); ctx.fillRect(x - 1, y - 6, 3, 3);
      } else if (stone) {
        ctx.strokeStyle = '#494854'; ctx.lineWidth = 1.5;
        const nx = -dy / length * 10, ny = dx / length * 10;
        ctx.beginPath(); ctx.moveTo(x - nx, y - 20 - ny); ctx.lineTo(x + nx, y - 20 + ny);
        if (Math.abs(dx) > Math.abs(dy)) ctx.lineTo(x + nx, y + 5);
        ctx.stroke();
        if (i % 2 === 0) {
          ctx.fillStyle = '#41404a'; ctx.fillRect(x - 10, y - 34, 20, 21);
          ctx.fillStyle = '#8e8b8a'; ctx.fillRect(x - 9, y - 29, 18, 14);
          ctx.fillStyle = '#d1c8b5'; ctx.fillRect(x - 9, y - 33, 18, 7);
          ctx.fillStyle = '#636570'; ctx.fillRect(x + 5, y - 26, 4, 11);
        }
      } else {
        const ice = w.style === 'ice';
        const size = w.halfW * (2.65 + RPG.noise.hash2D(i, w.x1, 18) * 0.78);
        const img = RPG.mapAssets.getPropImg(ice ? 'rock_ice' : 'bush_flower');
        if (img) ctx.drawImage(img, x - size / 2, y - size * 0.74, size, size);
        if (ice) {
          const tip = y - size * 0.76;
          ctx.fillStyle = '#c4f7ff'; ctx.strokeStyle = '#36778e'; ctx.lineWidth = 1.3;
          ctx.beginPath(); ctx.moveTo(x + 5, tip); ctx.lineTo(x + 11, y - 10);
          ctx.lineTo(x - 5, y - 5); ctx.lineTo(x - 10, y - 25); ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#52b1d7';
          ctx.beginPath(); ctx.moveTo(x + 5, tip + 4); ctx.lineTo(x + 9, y - 11); ctx.lineTo(x - 4, y - 7); ctx.fill();
        }
      }
    }
    ctx.restore();
  }

  function drawRidge(ctx, w) {
    const key = { mountain: 'rock_volcano', canyon: 'rock_desert', ruin_wall: 'ruin_wall' }[w.style];
    const img = RPG.mapAssets.getPropImg(key);
    if (!img) return;
    const dx = w.x2 - w.x1, dy = w.y2 - w.y1;
    const count = Math.ceil(Math.hypot(dx, dy) / w.halfW);
    for (let i = 0; i <= count; i++) {
      const t = dy >= 0 ? i / count : 1 - i / count;
      const size = w.halfW * (1.7 + RPG.noise.hash2D(i, w.x1, 215) * 0.66);
      const x = w.x1 + dx * t, y = w.y1 + dy * t;
      ctx.drawImage(img, x - size / 2, y + w.halfW * 0.86 - size, size, size);
    }
  }

  function draw(ctx, minX, minY, maxX, maxY) {
    const time = RPG.state.a11y.reducedMotion ? 0 : RPG.state.gameTime;
    for (const p of RPG.worldData.GROUND_PATCHES) {
      if (p.x + p.rx < minX || p.x - p.rx > maxX || p.y + p.ry < minY || p.y - p.ry > maxY) continue;
      drawPool(ctx, p, time);
    }
    for (const w of RPG.worldData.WALLS) {
      if (Math.max(w.x1, w.x2) < minX || Math.min(w.x1, w.x2) > maxX ||
          Math.max(w.y1, w.y2) < minY || Math.min(w.y1, w.y2) > maxY) continue;
      drawWall(ctx, w);
    }
  }

  RPG.landmarks = { draw, drawRidge };
})(window.RPG = window.RPG || {});
