'use strict';

// Run with node --test tools/test-world.cjs. Exercise the same scripts as offline index.html.
const assert = require('node:assert/strict');
const { test, beforeEach } = require('node:test');
global.window = global;
global.document = { getElementById: () => ({ getContext() {}, classList: { remove() {} } }) };
const storage = new Map();
global.localStorage = { getItem: k => storage.get(k), setItem: (k, v) => storage.set(k, v) };
for (const file of [
  'config', 'data/bosses', 'data/enemies', 'data/equipment', 'data/skills',
  'core/state', 'core/noise', 'core/input', 'core/save',
  'world/worldMapData', 'world/terrain', 'world/story', 'world/world',
  'systems/equipment', 'systems/vfx', 'systems/reactions', 'systems/combat', 'ui/modals'
]) require('../js/' + file);

const { worldData: map, terrain, world, state, story, combat } = RPG;
const bosses = RPG.data.BOSS_DEFINITIONS;
RPG.ui.updateHUD = RPG.vfx.showToast = RPG.input.resetControls = () => {};
RPG.SoundFX = { play() {} };
let p;
beforeEach(() => {
  p = state.player = RPG.createDefaultPlayer();
  state.chunks.clear();
  state.pillars.length = state.hazards.length = 0;
  state.discoveredSettlements.clear();
  state.keys = {};
  state.joy = { active: false };
  storage.clear();
});

function loadWorld() {
  for (let x = -9; x <= 11; x++) for (let y = -11; y <= 5; y++) world.getChunk(x, y);
}

function walk(points) {
  [p.x, p.y] = points[0];
  assert(!world.isBlocked(p.x, p.y, p.r), 'blocked start ' + points[0]);
  for (const [x, y] of points.slice(1)) {
    world.movePlayer(x - p.x, y - p.y, false);
    assert(Math.hypot(p.x - x, p.y - y) < 0.01, 'stuck at ' + [p.x, p.y] + ' going to ' + [x, y]);
  }
}

test('permanent terrain, every wall, water crossings, safe points and generated props', () => {
  p.defeatedBosses = bosses.map(b => b.id);
  loadWorld();
  for (const w of [...map.WALLS, ...map.MOUNTAIN_BARRIERS, ...map.BUILDINGS]) {
    const x = (w.x1 + w.x2) / 2, y = (w.y1 + w.y2) / 2;
    assert(world.isBlocked(x, y, p.r), w.style);
    assert(world.crossesBarrier(x - 40, y, x + 40, y));
  }
  for (const g of map.GROUND_PATCHES) {
    const speed = { mud: 0.72, sand: 0.65, rift: 0, lava: 0 }[g.style];
    assert.equal(terrain.getSurface(g.x, g.y).speed, speed);
    assert.equal(world.isBlocked(g.x, g.y, p.r), !speed);
  }
  assert(terrain.isTerrainBlocked(1580, 420, 17));
  assert(terrain.isTerrainBlocked(8000, 8000, 17));
  for (const lake of map.LAKES) assert.equal(terrain.isTerrainBlocked(lake.x, lake.y, 17), !lake.frozen);
  for (const b of map.BRIDGES) walk([[b.x1, b.y1], [b.x2, b.y2]]);
  for (const route of [...map.MAIN_TRAILS, ...map.SIDE_TRAILS, ...map.FOOTPATHS]) walk(route);
  for (const ch of state.chunks.values()) {
    if (ch.settlement) {
      const s = ch.settlement;
      p.x = s.x; p.y = s.y + RPG.config.CAMP_SPAWN_Y;
      assert(!world.isBlocked(p.x, p.y, p.r));
      assert.equal(combat.getNearbyInteractable(), null);
    }
    for (const o of [...ch.enemies, ...ch.npcs, ...ch.chests]) assert(!world.isBlocked(o.x, o.y, o.r));
  }
});

test('slide along walls, stop rapid movement, and use the full skill range with a light stick tilt', () => {
  Object.assign(p, { x: 196, y: 60 });
  world.movePlayer(130, 54);
  assert(p.x <= 201 && p.y > 110);
  p.y = 60;
  world.movePlayer(160, 0, false);
  assert(p.x <= 201);
  combat.executeSkillSlot(0);
  assert(p.x <= 201);
  p.nodes.l_b3 = 1;
  p.equippedSkills[1] = 'lightning';
  combat.executeSkillSlot(1);
  assert(p.x <= 201);
  state.joy = { active: true, dx: 0, dy: 0.3 };
  assert(RPG.input.readMovement() < 0.5);
  assert.equal(p.dirY, 1);
  combat.executeDodge();
  assert.equal(p.dodgeVy, 520);
  const mob = RPG.enemies.createEnemyByRole(310, 64, 'grunt', 'test', false, false);
  world.moveEnemySafe(mob, -600, 0);
  assert(mob.x >= 226 + 8 + mob.r);
  assert(!world.getSafeSettlementAt(mob.x, mob.y, mob.r + 14));
  Object.assign(p, { x: 600, y: -180 });
  world.movePlayer(480, 0);
  assert.equal(story.travelRegion(p.x, p.y).id, 'meadow');
  assert(p.x < 700);
  p.totalKills++;
  world.movePlayer(160, 0);
  assert.equal(story.travelRegion(p.x, p.y).id, 'hills');
});

test('ground spells stop at walls and story seals, failed pillar casts keep their cooldown ready', () => {
  Object.assign(p, { x: 188, y: 100, dirX: 1, dirY: 0, equippedSkills: ['earth', 'wind', 'flame'] });
  p.nodes.f_a3 = 1;
  combat.executeSkillSlot(0);
  assert.equal(p.cds.earth, 0);
  assert.equal(state.pillars.length, 0);
  combat.executeSkillSlot(1);
  combat.executeSkillSlot(2);
  assert.deepEqual(state.hazards.map(h => h.type), ['tornado', 'meteor']);
  for (const h of state.hazards) assert(h.x >= p.x && h.x < 218);
  p.x = 0;
  p.nodes.e_b3 = 1;
  combat.executeSkillSlot(0);
  assert(p.cds.earth > 0);
  assert.deepEqual(state.pillars.map(pl => [pl.x, pl.y]), [[92, 54], [92, 146]]);
  Object.assign(p, { x: 616, y: -176 });
  const target = world.aimPoint(130);
  assert(target.x < p.x + 130 && !story.lockAt(target.x, target.y));
  p.totalKills++;
  assert.equal(world.aimPoint(130).x, p.x + 130);
});

test('full campaign is walkable in order, secrets optional, cached entities follow progress', () => {
  const [east, port, south, west, swamp] = map.MAIN_TRAILS;
  const [, star, pirate, scorpion, witch, voidTrail, dragon, ghost] = map.SIDE_TRAILS;
  const across = i => [map.BRIDGES[i].x2, map.BRIDGES[i].y2];
  const untilJunction = (route, branch) => {
    const i = route.findIndex(([x, y]) => x === branch[0][0] && y === branch[0][1]);
    assert(i >= 0, 'missing junction ' + branch[0]);
    return route.slice(0, i);
  };
  const toPort = [...untilJunction(east, port), ...untilJunction(port, pirate), pirate[0]];
  const toSwamp = untilJunction(west, swamp);
  // Routes from the village via trails and the final off-road approaches to each arena.
  const routes = {
    boss_forest: [...east, [3850, -2950], [4150, -3020]],
    boss_delta: [...toPort, [4350, -150]],
    boss_desert: [...south, ...scorpion],
    boss_swamp: [...toSwamp, ...untilJunction(swamp, witch), ...witch],
    boss_tundra: [...west.slice(0, -2), [-2080, -3520], [-2750, -3440]],
    boss_volcano: [...west, [580, -3950], [660, -4070], [1240, -4030]],
    boss_ruins: [...toSwamp, ...swamp, [-1180, 2200], [-1460, 2500]],
    boss_star: [...east, ...star, across(6), [5110, -4780], [5390, -4830]],
    boss_dragon: [...west, ...dragon, across(8)],
    boss_pirate: [...toPort, ...pirate.slice(1), across(4), [6190, 960], [6440, 975]],
    boss_ghost: [...toSwamp, ...swamp, ...ghost, across(5)],
    boss_void: [...west.slice(0, -2), ...voidTrail, across(7)]
  };
  loadWorld();
  assert.equal(story.chapter(), 0);
  assert.equal(RPG.bosses.getNearestUndefeatedBoss(p), null);
  const strike = mob => combat.damageEnemy(mob, 1e6, '#fff', { canCrit: false });
  strike(world.getActiveChunks(1).flatMap(ch => ch.enemies).find(e => !e.isDummy));
  assert.equal(story.chapter(), 1);
  p.nodes.w_core = 1;
  story.recordProgress(p);
  p.nodes.w_core = 0;
  assert.equal(story.chapter(), 2);
  for (const id of Object.keys(routes)) {
    const b = bosses.find(b => b.id === id);
    const chapter = story.chapter();
    assert.equal(RPG.bosses.getNearestUndefeatedBoss(p).def.id, id);
    for (const region of [...map.REGIONS, ...map.ISLANDS]) {
      assert.equal(!!story.lockAt(region.x, region.y), story.required[region.id] > chapter, region.id);
    }
    for (const def of bosses) {
      const ch = world.getChunk(Math.floor(def.x / 640), Math.floor(def.y / 640));
      assert.equal(ch.enemies.some(e => e.bossId === def.id), story.required[def.biome] <= chapter);
    }
    walk([...routes[id], [b.x, b.y]]);
    const mob = world.getActiveChunks(1).flatMap(c => c.enemies).find(e => e.bossId === id);
    strike(mob);
    assert.equal(story.chapter(), b.isSecret ? chapter : chapter + 1);
  }
  assert.equal(RPG.bosses.getQuestStatus(p).stage, 4);
  RPG.save.loadGame();
  assert.equal(p.defeatedBosses.length, 12);
  assert.equal(story.chapter(), 11);
});

test('island seals cover the whole crossing and disappear on unlocking', () => {
  for (const b of map.BRIDGES.filter(b => b.to)) {
    const n = story.required[b.to];
    const dx = b.x2 - b.x1, dy = b.y2 - b.y1;
    for (const side of [-0.7, 0, 0.7]) {
      const k = side * b.halfW / Math.hypot(dx, dy);
      const x = b.x1 + 0.54 * dx - dy * k, y = b.y1 + 0.54 * dy + dx * k;
      assert.equal(story.lockAt(x, y, n - 1)?.id, b.to);
      assert.equal(story.lockAt(x, y, n), null);
    }
  }
});

test('a single direction follows each bridge both ways and stops at closed island seals', () => {
  loadWorld();
  for (const b of map.BRIDGES) {
    const dx = b.x2 - b.x1, dy = b.y2 - b.y1, len = Math.hypot(dx, dy);
    const ax = Math.abs(dx) >= Math.abs(dy) ? Math.sign(dx) : 0, ay = ax ? 0 : Math.sign(dy);
    const cross = sign => {
      p.x = sign > 0 ? b.x1 : b.x2; p.y = sign > 0 ? b.y1 : b.y2;
      for (let i = 0; i < len + 50; i += 4) world.movePlayer(sign * ax * 4, sign * ay * 4);
    };
    if (b.to) {
      p.defeatedBosses = bosses.slice(0, story.required[b.to] - 3).map(def => def.id);
      cross(1);
      const fraction = ((p.x - b.x1) * dx + (p.y - b.y1) * dy) / (len * len);
      // Ghost Reef and its mainland approach (the ruins) unlock together.
      if (b.to === 'ghost_reef') {
        assert.equal(story.lockAt(b.x1, b.y1).id, 'ruins');
        assert.equal(fraction, 0);
      } else {
        assert(fraction < 0.5 && fraction > 0.48, b.id + ' seal');
      }
    }
    p.defeatedBosses = bosses.map(def => def.id);
    for (const sign of [1, -1]) {
      cross(sign);
      assert(!terrain.isWaterRaw(p.x, p.y), b.id);
      assert(Math.hypot(p.x - (sign > 0 ? b.x2 : b.x1), p.y - (sign > 0 ? b.y2 : b.y1)) < 80, b.id);
    }
  }
});

test('old saves, fast travel, affix initiation and nonsequential clears cannot bypass locks', () => {
  const port = map.SETTLEMENTS.find(s => s.key === 's_port');
  storage.set(RPG.config.SAVE_KEY, JSON.stringify({
    discoveredSettlements: [port.key],
    player: { x: port.x, y: port.y, respawnX: port.x, respawnY: port.y, gold: 999,
      defeatedBosses: ['boss_void', 'boss_star', 'boss_void', 'unknown'] }
  }));
  RPG.save.loadGame();
  assert.equal(story.chapter(), 2);
  assert.equal(p.defeatedBosses.length, 2);
  assert.equal(p.gold, 999);
  assert.equal(p.respawnName, '微光村');
  assert.equal(p.respawnX, 0);
  p.respawnX = port.x; p.respawnY = port.y; p.respawnName = port.name;
  combat.damagePlayer(500);
  assert.equal(p.respawnName, '微光村');
  assert.equal(p.x, 0);
  assert.equal(p.y, RPG.config.CAMP_SPAWN_Y);
  global.fastTravelTo(port.key);
  assert.equal(p.x, 0);
  p.defeatedBosses.push('boss_forest');
  global.fastTravelTo(port.key);
  assert.equal(p.x, port.x);
  assert.equal(p.respawnName, port.name);
  p.x = 226; p.y = 50;
  RPG.save.saveGame();
  RPG.save.loadGame();
  assert.equal(p.x, port.x);
  p = state.player = RPG.createDefaultPlayer();
  p.totalKills = 1;
  p.inventory.push({ id: 'test', slot: 'weapon', affixes: ['ember_burst'] });
  RPG.equipment.equipItem('test');
  RPG.equipment.unequipSlot('weapon');
  state.player = RPG.createDefaultPlayer();
  RPG.save.loadGame();
  assert.equal(story.chapter(), 2);
});
