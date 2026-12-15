'use strict';

// With Playwright and its browsers installed, run node --test tools/test-terrain.cjs.
// The test origin serves local files only. No network requests or real saves are needed.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const root = path.join(__dirname, '..');
const playwright = (() => {
  try { return require('playwright'); }
  catch (error) {
    if (error.code !== 'MODULE_NOT_FOUND') throw error;
    return null;
  }
})();

for (const engine of ['chromium', 'webkit']) {
  test(engine + ' renders continuous, opaque terrain across chunk boundaries', {
    skip: !playwright && 'Requires Playwright'
  }, async () => {
    const browser = await playwright[engine].launch();
    try {
      const page = await browser.newPage({ viewport: { width: 394, height: 674 }, deviceScaleFactor: 2, isMobile: true });
      await page.route('**/*', route => {
        const file = new URL(route.request().url()).pathname;
        if (file === '/') return route.fulfill({ contentType: 'text/html', body: '<meta name="app-version" content="vtest">' });
        if (/^\/assets\/(terrain|props)\/\w+\.(jpg|png)$/.test(file)) return route.fulfill({ path: path.join(root, file) });
        return route.abort();
      });
      await page.goto('https://rpg.test/');
      for (const script of ['config', 'core/noise', 'world/worldMapData', 'world/terrain', 'world/chunkCache']) {
        await page.addScriptTag({ path: path.join(root, 'js', script + '.js') });
      }
      await page.evaluate(() => RPG.mapAssets.preloadAssets());
      await page.waitForFunction(() => {
        const stats = RPG.mapAssets.getStats();
        return stats.terrainLoaded === stats.terrainTotal;
      }, null, { timeout: 10000 });

      const results = await page.evaluate(() => {
        const size = RPG.config.CHUNK_SIZE, half = size / 2;
        const writes = [];
        const put = CanvasRenderingContext2D.prototype.putImageData;
        CanvasRenderingContext2D.prototype.putImageData = function (image, ...args) {
          writes.push(image.width);
          return put.call(this, image, ...args);
        };
        const pixels = (ox, oy, prefix = '') => {
          const ch = { key: prefix + ox + ',' + oy, cx: 0, cy: 0, ox, oy };
          return RPG.mapAssets.getChunkTerrainCanvas(ch).getContext('2d').getImageData(0, 0, size, size).data;
        };
        // Compare the same world-space strips in four separate tiles vs. a single centered tile.
        const locations = [[0, 0], [1, 0], [2, -1], [-2, 2], [-1, -1], [3, 1], [-1, 2],
          [4, 2], [5, -4], [0, -4], [0, -6], [2, -9], [6, 0], [-3, -4]];
        const checks = locations.map(([cx, cy]) => {
          const x = cx * size, y = cy * size;
          const center = pixels(x - half, y - half);
          let error = 0, count = 0, holes = 0;
          for (const dx of [-half, 0]) for (const dy of [-half, 0]) {
            const tile = pixels(x + 2 * dx, y + 2 * dy);
            for (let u = dx; u < dx + half; u++) for (let v = dy; v < dy + half; v++) {
              if (Math.abs(u) > 10 && Math.abs(v) > 10) continue;
              const i = 4 * ((v + half) * size + u + half);
              const j = 4 * ((v - 2 * dy) * size + u - 2 * dx);
              if (tile[j + 3] !== 255) holes++;
              for (let k = 0; k < 3; k++) error += Math.abs(tile[j + k] - center[i + k]);
              count += 3;
            }
          }
          return { cx, cy, holes, mean: error / count };
        });

        // Regression for mobile Safari: the road, biome and plaza grids must never be
        // written into a common scratch canvas. Only complete chunks may be uploaded.
        const corners = [[-size, -size], [-size, 0], [0, -size], [0, 0]];
        function village(order, prefix) {
          const chunks = [];
          for (const i of order) chunks[i] = pixels(...corners[i], prefix);
          function color(x, y) {
            const data = chunks[(x >= 0 ? 2 : 0) + (y >= 0 ? 1 : 0)];
            const rgb = [0, 0, 0];
            for (let j = y - 8; j < y + 8; j++) for (let i = x - 8; i < x + 8; i++) {
              const k = 4 * (((j + size) % size) * size + (i + size) % size);
              for (let channel = 0; channel < 3; channel++) rgb[channel] += data[k + channel];
            }
            return rgb.map(v => Math.round(v / 256));
          }
          return {
            stone: [color(-60, -60), color(-60, 60), color(60, -60), color(60, 60)],
            grass: [color(-20, 270), color(20, 270), color(52, 199)],
            road: [color(154, 199), color(196, -30), color(-197, -21)]
          };
        }
        const first = village([0, 1, 2, 3], 'first');
        const reversed = village([3, 2, 1, 0], 'reversed');
        const shuffled = village([1, 3, 0, 2], 'shuffled');
        CanvasRenderingContext2D.prototype.putImageData = put;
        return { checks, first, reversed, shuffled, sizes: [...new Set(writes)] };
      });
      for (const result of results.checks) {
        assert.equal(result.holes, 0);
        assert(result.mean < 1, JSON.stringify(result));
      }
      assert.deepEqual(results.sizes, [640]);
      assert.deepEqual(results.first, results.reversed);
      assert.deepEqual(results.first, results.shuffled);
      for (const [r, g, b] of results.first.stone) assert(r > 140 && g > 115 && b > 80);
      for (const [r, g, b] of results.first.grass) assert(g > r && g - b > 42);
      for (const [r, g, b] of results.first.road) assert(r - g > 14 && g - b > 24);
    } finally {
      await browser.close();
    }
  });
}
