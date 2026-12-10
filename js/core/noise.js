(function (RPG) {
  'use strict';

  // 確定性雜湊與 2D 平滑雜訊（FBM）
  function hash2D(x, y, seed) {
    const s = seed || RPG.state.worldSeed;
    let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041);
    h = (h ^ (h >>> 13)) * 1274126177;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  function smoothstep(t) {
    return t * t * (3 - 2 * t);
  }

  function smoothNoise1D(t, seed) {
    const i = Math.floor(t), f = smoothstep(t - i);
    const a = hash2D(i, seed, 991) * 2 - 1;
    const b = hash2D(i + 1, seed, 991) * 2 - 1;
    return a + (b - a) * f;
  }

  function valueNoise2D(x, y, seed) {
    const ix = Math.floor(x), iy = Math.floor(y);
    const fx = smoothstep(x - ix), fy = smoothstep(y - iy);
    const a = hash2D(ix, iy, seed), b = hash2D(ix + 1, iy, seed);
    const c = hash2D(ix, iy + 1, seed), d = hash2D(ix + 1, iy + 1, seed);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  }

  function fbm2D(x, y, seed) {
    return valueNoise2D(x, y, seed) * 0.65 + valueNoise2D(x * 2, y * 2, seed + 17) * 0.35;
  }

  function getBiomeAt(wx, wy) {
    if (Math.hypot(wx, wy) < 420) return 'meadow';
    const seed = RPG.state.worldSeed;
    const t = fbm2D(wx / 1700, wy / 1700, seed + 101);
    const m = fbm2D(wx / 1700 + 31, wy / 1700 - 19, seed + 202);
    if (t > 0.67) return m < 0.45 ? 'desert' : 'ruins';
    if (t < 0.34) return m > 0.5 ? 'tundra' : 'swamp';
    return m > 0.52 ? 'forest' : 'meadow';
  }

  RPG.noise = {
    hash2D,
    smoothstep,
    smoothNoise1D,
    valueNoise2D,
    fbm2D,
    getBiomeAt
  };
})(window.RPG = window.RPG || {});
