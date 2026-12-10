(function (RPG) {
  'use strict';

  function distToSegment(px, py, x1, y1, x2, y2) {
    const vx = x2 - x1, vy = y2 - y1;
    const len2 = vx * vx + vy * vy;
    if (len2 <= 0.001) return Math.hypot(px - x1, py - y1);
    const t = Math.max(0, Math.min(1, ((px - x1) * vx + (py - y1) * vy) / len2));
    return Math.hypot(px - (x1 + t * vx), py - (y1 + t * vy));
  }

  function inEllipse(px, py, ex, ey, rx, ry) {
    const dx = (px - ex) / rx, dy = (py - ey) / ry;
    return (dx * dx + dy * dy) <= 1.0;
  }

  function isOnMainland(wx, wy) {
    const shapes = RPG.worldData.MAINLAND_SHAPES;
    for (let i = 0; i < shapes.length; i++) {
      const s = shapes[i];
      if (inEllipse(wx, wy, s.x, s.y, s.rx, s.ry)) return true;
    }
    return false;
  }

  function getIslandAt(wx, wy) {
    const islands = RPG.worldData.ISLANDS;
    for (let i = 0; i < islands.length; i++) {
      const isl = islands[i];
      if (inEllipse(wx, wy, isl.x, isl.y, isl.rx, isl.ry)) return isl;
    }
    return null;
  }

  function isOnLand(wx, wy) {
    return isOnMainland(wx, wy) || !!getIslandAt(wx, wy);
  }

  function isInLake(wx, wy) {
    const lakes = RPG.worldData.LAKES;
    for (let i = 0; i < lakes.length; i++) {
      const lk = lakes[i];
      if (lk.frozen) continue; // 冰封湖可於冰面行走
      if (inEllipse(wx, wy, lk.x, lk.y, lk.rx, lk.ry)) return true;
    }
    return false;
  }

  function isInRiver(wx, wy) {
    const rivers = RPG.worldData.RIVERS;
    for (let i = 0; i < rivers.length; i++) {
      const rv = rivers[i];
      const pts = rv.pts;
      for (let j = 0; j < pts.length - 1; j++) {
        if (distToSegment(wx, wy, pts[j][0], pts[j][1], pts[j + 1][0], pts[j + 1][1]) <= rv.halfW) {
          return true;
        }
      }
    }
    return false;
  }

  function isOnBridge(wx, wy) {
    const bridges = RPG.worldData.BRIDGES;
    for (let i = 0; i < bridges.length; i++) {
      const b = bridges[i];
      if (distToSegment(wx, wy, b.x1, b.y1, b.x2, b.y2) <= b.halfW) return true;
    }
    return false;
  }

  // 原始水域判定（不含橋樑豁免，用於自檢橋樑中點是否真的跨在水面上）
  function isWaterRaw(wx, wy) {
    if (!isOnLand(wx, wy)) return true;
    if (isInLake(wx, wy)) return true;
    if (isInRiver(wx, wy)) return true;
    return false;
  }

  // 實際不可涉水判定（橋樑上永遠可通行）
  function isInWater(wx, wy) {
    return isWaterRaw(wx, wy) && !isOnBridge(wx, wy);
  }

  function isInMountain(wx, wy, r) {
    const bars = RPG.worldData.MOUNTAIN_BARRIERS;
    const pad = (r || 0) * 0.6;
    for (let i = 0; i < bars.length; i++) {
      const b = bars[i];
      if (distToSegment(wx, wy, b.x1, b.y1, b.x2, b.y2) <= b.halfW + pad) return true;
    }
    return false;
  }

  // 綜合不可通行地形判定（外海／湖泊／河流非橋段 + 山脈峽谷壁壘）
  function isTerrainBlocked(wx, wy, r) {
    if (isInWater(wx, wy)) return true;
    if (isInMountain(wx, wy, r)) return true;
    return false;
  }

  // 檢查是否走在踩踏小徑上（提供 +12% 行軍移速）
  function isOnRoad(wx, wy) {
    const checkList = (trails, halfW) => {
      for (let i = 0; i < trails.length; i++) {
        const pts = trails[i];
        for (let j = 0; j < pts.length - 1; j++) {
          if (distToSegment(wx, wy, pts[j][0], pts[j][1], pts[j + 1][0], pts[j + 1][1]) <= halfW) return true;
        }
      }
      return false;
    };
    return checkList(RPG.worldData.MAIN_TRAILS, 36) || checkList(RPG.worldData.SIDE_TRAILS, 28);
  }

  // 取得座標對應的 16 大階梯區域與建議等級
  function getRegionAt(wx, wy) {
    const isl = getIslandAt(wx, wy);
    if (isl) return isl;
    if (!isOnMainland(wx, wy)) {
      return { id: 'ocean', name: '無盡海域', biome: 'ocean', minLv: 1, maxLv: 100 };
    }
    // 優先取落在半徑內且歸一化距離最近的區域
    const regions = RPG.worldData.REGIONS;
    let best = regions[0], bestScore = Infinity;
    for (let i = 0; i < regions.length; i++) {
      const rg = regions[i];
      const normD = Math.hypot(wx - rg.x, wy - rg.y) / rg.r;
      if (normD < bestScore) { bestScore = normD; best = rg; }
    }
    return best;
  }

  // 依區域回傳該點的精確怪物等級（Lv.1 → Lv.100 平滑過渡）
  function getDangerLevelAt(wx, wy) {
    const rg = getRegionAt(wx, wy);
    if (!rg || rg.id === 'ocean') return 1;
    const t = Math.min(1, Math.hypot(wx - (rg.x || 0), wy - (rg.y || 0)) / (rg.r || rg.rx || 1000));
    return Math.max(1, Math.min(100, Math.round(rg.minLv + (rg.maxLv - rg.minLv) * t)));
  }

  RPG.terrain = {
    distToSegment,
    inEllipse,
    isOnMainland,
    getIslandAt,
    isOnLand,
    isInLake,
    isInRiver,
    isOnBridge,
    isWaterRaw,
    isInWater,
    isInMountain,
    isTerrainBlocked,
    isOnRoad,
    getRegionAt,
    getDangerLevelAt
  };
})(window.RPG = window.RPG || {});
