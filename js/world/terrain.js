(function (RPG) {
  'use strict';

  // 世界地形地標系統：主幹道、蜿蜒河流、木橋、村莊木柵／城鎮石牆壁壘
  const RIVER_HALF_W = 34;
  const ROAD_HALF_W = 30;

  // 4 條從微光村 (0,0) 通往 4 大區域首領的主幹道路段
  function getMainRoadSegments() {
    const defs = RPG.data.BOSS_DEFINITIONS || [];
    return defs.map(b => ({ x1: 0, y1: 0, x2: b.x, y2: b.y, name: b.name, ico: b.ico }));
  }

  function distToSegment(px, py, x1, y1, x2, y2) {
    const vx = x2 - x1, vy = y2 - y1;
    const len2 = vx * vx + vy * vy;
    if (len2 <= 0.001) return Math.hypot(px - x1, py - y1);
    const t = Math.max(0, Math.min(1, ((px - x1) * vx + (py - y1) * vy) / len2));
    return Math.hypot(px - (x1 + t * vx), py - (y1 + t * vy));
  }

  // 檢查座標是否位於道路上（含微光村外十字延伸路與 4 條主幹道）
  function isOnRoad(wx, wy) {
    const segs = getMainRoadSegments();
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      if (distToSegment(wx, wy, s.x1, s.y1, s.x2, s.y2) <= ROAD_HALF_W) return true;
    }
    // 微光村四向城門十字短道
    if (Math.abs(wx) <= ROAD_HALF_W && Math.abs(wy) <= 340) return true;
    if (Math.abs(wy) <= ROAD_HALF_W && Math.abs(wx) <= 340) return true;
    return false;
  }

  // 兩條貫穿微光島的蜿蜒河流中心線公式
  function getRiver1X(y) { return 660 + Math.sin(y / 340) * 110; }
  function getRiver2Y(x) { return -580 + Math.sin(x / 320) * 110; }

  function getRiverInfo(wx, wy) {
    // 避開微光村與 Boss 競技場
    if (Math.hypot(wx, wy) < 320) return null;
    const defs = RPG.data.BOSS_DEFINITIONS || [];
    for (let i = 0; i < defs.length; i++) {
      if (Math.hypot(wx - defs[i].x, wy - defs[i].y) < 190) return null;
    }

    const d1 = Math.abs(wx - getRiver1X(wy));
    if (d1 <= RIVER_HALF_W) return { river: 1, dist: d1 };

    const d2 = Math.abs(wy - getRiver2Y(wx));
    if (d2 <= RIVER_HALF_W) return { river: 2, dist: d2 };

    return null;
  }

  // 計算所有木橋中心點（主幹道與河流交叉處 + 固定間距渡橋，確保玩家絕不會被困住）
  let cachedBridges = null;
  function getBridges() {
    if (cachedBridges) return cachedBridges;
    const list = [];

    // River 1 (垂直流向，x ≈ 660) 上的木橋（含東北／東南主幹道交點與定期渡橋）
    const r1Ys = [-1900, -1200, -640, 0, 640, 1280, 1950];
    r1Ys.forEach(y => {
      list.push({ x: Math.round(getRiver1X(y)), y, horizontal: true, w: 92, h: 66 });
    });

    // River 2 (水平流向，y ≈ -580) 上的木橋（含東北／西北主幹道交點與定期渡橋）
    const r2Xs = [-1900, -1250, -590, 0, 590, 1250, 1900];
    r2Xs.forEach(x => {
      list.push({ x, y: Math.round(getRiver2Y(x)), horizontal: false, w: 66, h: 92 });
    });

    cachedBridges = list;
    return list;
  }

  function isOnBridge(wx, wy) {
    const bridges = getBridges();
    for (let i = 0; i < bridges.length; i++) {
      const b = bridges[i];
      if (Math.abs(wx - b.x) <= b.w / 2 && Math.abs(wy - b.y) <= b.h / 2) return true;
    }
    return false;
  }

  function isInWater(wx, wy) {
    return !!getRiverInfo(wx, wy) && !isOnBridge(wx, wy);
  }

  // 村莊木柵與大型城鎮石牆壁壘（留出東西南北 4 個寬敞城門通道）
  function isBlockedBySettlementWall(wx, wy, r) {
    const s = RPG.world.getSafeSettlementAt(wx, wy, 30);
    if (!s || (s.key !== '0,0' && s.type !== 'town')) return false;
    const d = Math.hypot(wx - s.x, wy - s.y);
    const wallR = s.radius;
    const wallThick = 11;
    if (Math.abs(d - wallR) > wallThick + (r || 0) * 0.65) return false;

    // 4 個寬敞城門（正東/正南/正西/正北，各開 ±0.30 rad ≈ 130px 寬）
    const ang = Math.atan2(wy - s.y, wx - s.x);
    const gates = [0, Math.PI / 2, Math.PI, -Math.PI, -Math.PI / 2];
    for (let i = 0; i < gates.length; i++) {
      if (Math.abs(ang - gates[i]) < 0.30) return false;
    }
    return true;
  }

  // 綜合不可通行地形判定（河流非橋段 + 村莊／城堡壁壘）
  function isTerrainBlocked(wx, wy, r) {
    if (isInWater(wx, wy)) return true;
    if (isBlockedBySettlementWall(wx, wy, r)) return true;
    return false;
  }

  RPG.terrain = {
    RIVER_HALF_W,
    ROAD_HALF_W,
    getMainRoadSegments,
    isOnRoad,
    getRiver1X,
    getRiver2Y,
    getRiverInfo,
    getBridges,
    isOnBridge,
    isInWater,
    isBlockedBySettlementWall,
    isTerrainBlocked
  };
})(window.RPG = window.RPG || {});
