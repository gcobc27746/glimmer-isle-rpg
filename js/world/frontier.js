(function (RPG) {
  'use strict';

  // 地圖、場景與接近提示共用章節邊界。格網只用來找出邊界，實際移動逐點查詢 story。
  const step = 24;
  let grid, cached;

  function build(progress) {
    const { minX, minY } = RPG.worldMapAtlas.BOUNDS;
    const cols = RPG.worldMapAtlas.WORLD_W / step, rows = RPG.worldMapAtlas.WORLD_H / step;
    const xAt = i => minX + i * step;
    const yAt = j => minY + j * step;
    if (!grid) {
      // 熱路徑只比較章節編號，避免每次解封都查詢整張地圖的區域名稱。
      grid = [];
      for (let y = 0; y <= rows; y++) {
        const row = new Int8Array(cols + 1);
        for (let x = 0; x <= cols; x++) {
          const region = RPG.terrain.getRegionAt(xAt(x), yAt(y));
          row[x] = RPG.story.required[region.id] ?? -1;
        }
        grid.push(row);
      }
    }

    const path = new Path2D(), points = [];
    const mask = document.createElement('canvas');
    mask.width = cols + 1; mask.height = rows + 1;
    const ctx = mask.getContext('2d');
    ctx.fillStyle = '#21133f';

    // 沿兩個格點之間二分，將光幕定位至距實際分界一個世界單位內。
    function crossing(i, j, dx, dy) {
      const a = grid[j][i], b = grid[j + dy][i + dx];
      if (a < 0 || b < 0 || (a > progress) === (b > progress)) return null;
      const x = xAt(i), y = yAt(j);
      const region = a > progress ? RPG.terrain.getRegionAt(x, y) : RPG.terrain.getRegionAt(xAt(i + dx), yAt(j + dy));
      let lo = 0, hi = step;
      for (let n = 0; n < 5; n++) {
        const m = (lo + hi) / 2;
        if (!!RPG.story.lockAt(x + m * dx, y + m * dy, progress) === (a > progress)) lo = m;
        else hi = m;
      }
      const t = (lo + hi) / 2;
      return { x: x + dx * t, y: y + dy * t, region };
    }

    for (let y = 0; y < rows; y++) {
      const top = grid[y], bottom = grid[y + 1];
      let start = -1;
      for (let x = 0; x <= cols; x++) {
        const on = top[x] > progress;
        if (on && start === -1) start = x;
        if (start !== -1 && !on) {
          ctx.fillRect(start, y, x - start, 1);
          start = -1;
        }
        if (x === cols || (on === (top[x + 1] > progress) && on === (bottom[x] > progress) &&
            on === (bottom[x + 1] > progress))) continue;
        const edges = [crossing(x, y, 1, 0), crossing(x, y, 0, 1),
          crossing(x + 1, y, 0, 1), crossing(x, y + 1, 1, 0)].filter(Boolean);
        if (edges.length < 2) continue;
        const [a, b] = edges;
        path.moveTo(a.x, a.y); path.lineTo(b.x, b.y);
        points.push(a);
      }
    }

    // 在狹窄橋面直接使用橋寬與法線，讓封印精準接到兩側欄杆。
    const glyphs = [];
    for (const p of points) {
      if (!glyphs.slice(-20).some(q => Math.hypot(p.x - q.x, p.y - q.y) < 85)) glyphs.push(p);
    }
    for (const b of RPG.worldData.BRIDGES) {
      if (!b.to || RPG.story.required[b.to] <= progress || RPG.story.lockAt(b.x1, b.y1, progress)) continue;
      const x = (b.x1 + b.x2) / 2, y = (b.y1 + b.y2) / 2;
      const k = b.halfW / Math.hypot(b.x2 - b.x1, b.y2 - b.y1);
      const nx = (b.y1 - b.y2) * k, ny = (b.x2 - b.x1) * k;
      path.moveTo(x - nx, y - ny); path.lineTo(x + nx, y + ny);
      const region = RPG.story.regions[b.to];
      points.push({ x, y, region });
      glyphs.push({ x: x - nx, y: y - ny }, { x: x + nx, y: y + ny });
    }
    return { progress, mask, path, points, glyphs };
  }

  function current() {
    const progress = RPG.story.chapter();
    if (!cached || cached.progress !== progress) cached = build(progress);
    return cached;
  }

  function nearest(x, y, range) {
    let best = null, limit = range * range;
    for (const p of current().points) {
      const d = (x - p.x) ** 2 + (y - p.y) ** 2;
      if (d < limit) { limit = d; best = p.region; }
    }
    return best;
  }

  function draw(ctx, scale = 1, ox = 0, oy = 0) {
    const { mask, path, points, glyphs } = current();
    if (!points.length) return;
    const st = RPG.state;
    const { minX, minY } = RPG.worldMapAtlas.BOUNDS;
    const map = scale !== 1;
    ctx.save();
    ctx.translate(ox, oy); ctx.scale(scale, scale);
    ctx.globalAlpha = map ? 0.66 : 0.38;
    ctx.drawImage(mask, minX - step / 2, minY - step / 2, mask.width * step, mask.height * step);
    ctx.globalAlpha = 1;
    ctx.lineCap = 'round';
    if (!map) {
      ctx.strokeStyle = 'rgba(96,45,169,0.24)'; ctx.lineWidth = 22; ctx.stroke(path);
      ctx.strokeStyle = 'rgba(192,132,252,0.68)'; ctx.lineWidth = 8; ctx.stroke(path);
    }
    ctx.strokeStyle = map ? '#d8b4fe' : '#fff4ff';
    ctx.lineWidth = map ? 1.65 / scale : 2.5;
    ctx.stroke(path);
    if (!map) {
      const time = st.a11y.reducedMotion ? 0 : st.gameTime;
      for (let i = 0; i < glyphs.length; i++) {
        const p = glyphs[i], x = p.x, y = p.y;
        if (x < st.camera.x - 32 || x > st.camera.x + st.viewW + 32 ||
            y < st.camera.y - 32 || y > st.camera.y + st.viewH + 60) continue;
        const lift = 17 + Math.sin(time * 2.6 + i) * 3;
        ctx.fillStyle = '#f5d9ff';
        ctx.fillRect(x - 1, y - lift, 2, lift);
        ctx.beginPath();
        ctx.moveTo(x, y - lift - 9); ctx.lineTo(x + 6, y - lift);
        ctx.lineTo(x, y - lift + 9); ctx.lineTo(x - 6, y - lift); ctx.closePath();
        ctx.fillStyle = '#6936a4'; ctx.fill();
        ctx.lineWidth = 1.5; ctx.stroke();
        ctx.fillStyle = '#ffdf9d'; ctx.fillRect(x - 1.5, y - lift - 2, 3, 4);
      }
    }
    ctx.restore();
  }

  RPG.frontier = { draw, nearest };
})(window.RPG = window.RPG || {});
