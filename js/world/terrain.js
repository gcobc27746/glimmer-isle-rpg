(function (RPG) {
  'use strict';

  const surfaces = {
    mud:  { name: '泥沼', speed: 0.72, color: '#665132' },
    sand: { name: '流沙', speed: 0.65, color: '#ad6024' },
    lava: { name: '熔岩池', speed: 0, color: '#fd6626' },
    rift: { name: '深淵裂隙', speed: 0, color: '#291643' },
    road: { name: '小徑', speed: 1.12 },
    land: { name: '', speed: 1 }
  };
  const walls = {
    mountain: { name: '山脊', color: '#657587' },
    ruin_wall: { name: '遺跡斷垣', color: '#8b99ab' },
    canyon: { name: '峽谷岩壁', color: '#a65c26' },
    fence: { name: '木柵欄', color: '#c89254' },
    cottage: { name: '村屋', color: '#9f5236' },
    stone: { name: '石砌城牆', color: '#a9b5c2' },
    hedge: { name: '荊棘樹籬', color: '#395226' },
    ice: { name: '冰晶牆', color: '#8be5ff' }
  };
  const ocean = { id: 'ocean', name: '無盡海域', biome: 'ocean', minLv: 1, maxLv: 100 };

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

  function isOnMainland(wx, wy, pad = 0) {
    const shapes = RPG.worldData.MAINLAND_SHAPES;
    for (let i = 0; i < shapes.length; i++) {
      const s = shapes[i];
      if (inEllipse(wx, wy, s.x, s.y, s.rx - pad, s.ry - pad)) return true;
    }
    return false;
  }

  function getIslandAt(wx, wy, pad = 0) {
    const islands = RPG.worldData.ISLANDS;
    for (let i = 0; i < islands.length; i++) {
      const isl = islands[i];
      if (inEllipse(wx, wy, isl.x, isl.y, isl.rx - pad, isl.ry - pad)) return isl;
    }
    return null;
  }

  function isOnLand(wx, wy) {
    return isOnMainland(wx, wy) || !!getIslandAt(wx, wy);
  }

  function isInLake(wx, wy, pad = 0) {
    const lakes = RPG.worldData.LAKES;
    for (let i = 0; i < lakes.length; i++) {
      const lk = lakes[i];
      if (lk.frozen) continue; // 冰封湖可於冰面行走
      if (inEllipse(wx, wy, lk.x, lk.y, lk.rx + pad, lk.ry + pad)) return true;
    }
    return false;
  }

  function isInRiver(wx, wy, pad = 0) {
    const rivers = RPG.worldData.RIVERS;
    for (let i = 0; i < rivers.length; i++) {
      const rv = rivers[i];
      const pts = rv.pts;
      for (let j = 0; j < pts.length - 1; j++) {
        if (distToSegment(wx, wy, pts[j][0], pts[j][1], pts[j + 1][0], pts[j + 1][1]) <= rv.halfW + pad) {
          return true;
        }
      }
    }
    return false;
  }

  function segmentAt(list, wx, wy, pad) {
    for (let i = 0; i < list.length; i++) {
      const b = list[i], width = b.halfW + pad;
      if (wx < Math.min(b.x1, b.x2) - width || wx > Math.max(b.x1, b.x2) + width ||
          wy < Math.min(b.y1, b.y2) - width || wy > Math.max(b.y1, b.y2) + width) continue;
      if (distToSegment(wx, wy, b.x1, b.y1, b.x2, b.y2) <= width) return b;
    }
    return null;
  }

  function getBridgeAt(wx, wy, pad = 0) {
    return segmentAt(RPG.worldData.BRIDGES, wx, wy, -pad);
  }

  function isOnBridge(wx, wy) {
    return !!getBridgeAt(wx, wy);
  }

  // 原始水域判定（不含橋樑豁免，用於自檢橋樑中點是否真的跨在水面上）
  function isWaterRaw(wx, wy, pad = 0) {
    return (!isOnMainland(wx, wy, pad) && !getIslandAt(wx, wy, pad)) ||
      isInLake(wx, wy, pad) || isInRiver(wx, wy, pad);
  }

  // 實際不可涉水判定（橋樑上永遠可通行）
  function isInWater(wx, wy, pad = 0) {
    return isWaterRaw(wx, wy, pad) && !getBridgeAt(wx, wy, pad);
  }

  function isInMountain(wx, wy, r = 0) {
    return !!segmentAt(RPG.worldData.MOUNTAIN_BARRIERS, wx, wy, r);
  }

  function getWallAt(wx, wy, r = 0) {
    return segmentAt(RPG.worldData.WALLS, wx, wy, r) ||
      segmentAt(RPG.worldData.BUILDINGS, wx, wy, r) ||
      segmentAt(RPG.worldData.MOUNTAIN_BARRIERS, wx, wy, r);
  }

  function getPatchAt(wx, wy, r = 0) {
    const patches = RPG.worldData.GROUND_PATCHES;
    for (let i = 0; i < patches.length; i++) {
      const p = patches[i];
      if (inEllipse(wx, wy, p.x, p.y, p.rx + r, p.ry + r)) return p;
    }
    return null;
  }

  function getSurface(wx, wy) {
    const patch = getPatchAt(wx, wy);
    if (patch) return surfaces[patch.style];
    return isOnRoad(wx, wy) || isOnBridge(wx, wy) ? surfaces.road : surfaces.land;
  }

  // 靜態地形不依賴玩家進度，供物件生成與地圖快取共用。
  function obstacleAt(wx, wy, r = 0) {
    const wall = getWallAt(wx, wy, r);
    if (wall) return wall;
    if (isInWater(wx, wy, r * 0.65)) return ocean;
    const patch = getPatchAt(wx, wy, r);
    return patch && !surfaces[patch.style].speed ? patch : null;
  }

  function isTerrainBlocked(wx, wy, r) {
    return !!obstacleAt(wx, wy, r);
  }

  // 檢查是否走在踩踏小徑上（提供 +12% 行軍移速）
  function isOnRoad(wx, wy, pad = 0) {
    const checkList = (trails, halfW) => {
      for (let i = 0; i < trails.length; i++) {
        const pts = trails[i];
        for (let j = 0; j < pts.length - 1; j++) {
          if (distToSegment(wx, wy, pts[j][0], pts[j][1], pts[j + 1][0], pts[j + 1][1]) <= halfW) return true;
        }
      }
      return false;
    };
    return checkList(RPG.worldData.MAIN_TRAILS, 36 + pad) || checkList(RPG.worldData.SIDE_TRAILS, 28 + pad) ||
      checkList(RPG.worldData.FOOTPATHS, 21 + pad);
  }

  // 取得座標對應的 16 大階梯區域與建議等級
  function getRegionAt(wx, wy) {
    const isl = getIslandAt(wx, wy);
    if (isl) return isl;
    if (!isOnMainland(wx, wy)) return ocean;
    // 優先取落在半徑內且歸一化距離最近的區域
    const regions = RPG.worldData.REGIONS;
    let best = regions[0], bestScore = Infinity;
    for (let i = 0; i < regions.length; i++) {
      const rg = regions[i];
      const dx = wx - rg.x, dy = wy - rg.y;
      const normD = (dx * dx + dy * dy) / (rg.r * rg.r);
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
    surfaces,
    walls,
    getWallAt,
    obstacleAt,
    getPatchAt,
    getSurface,
    getBridgeAt,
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
