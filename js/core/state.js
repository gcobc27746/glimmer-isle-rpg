(function (RPG) {
  'use strict';

  const $ = (id) => document.getElementById(id);
  RPG.$ = $;

  const canvas = $('gameCanvas');
  const miniCanvas = $('minimapCanvas');
  const worldCanvas = $('worldMapCanvas');

  RPG.dom = {
    canvas,
    ctx: canvas.getContext('2d'),
    miniCanvas,
    miniCtx: miniCanvas.getContext('2d'),
    worldCanvas,
    worldCtx: worldCanvas.getContext('2d')
  };

  RPG.createDefaultPlayer = function () {
    return {
      x: 0, y: RPG.config.CAMP_SPAWN_Y, r: 17, speed: 230, baseSpeed: 230, dirX: 1, dirY: 0, isMoving: false, castAnimTimer: 0,
      respawnX: 0, respawnY: RPG.config.CAMP_SPAWN_Y, respawnName: '微光村',
      level: 1, exp: 0, maxExp: 55,
      hp: 100, maxHp: 100, baseMaxHp: 100, shield: 0, shieldTimer: 0,
      atk: 18, baseAtk: 18, def: 2, baseDef: 2, gold: 40, sp: 2, critChance: 0.18, baseCrit: 0.18,
      weaponLv: 1, armorLv: 1,
      equipment: { weapon: null, armor: null, accessory: null },
      inventory: [],
      defeatedBosses: [],
      initiated: false,
      totalKills: 0,
      affixCds: { ember_burst: 0, shatter_cd: 0, cryo_aegis: 0, storm_caller: 0, breaker_surge: 0 },
      openedChests: [],
      nodes: {
        f_core:0,f_syn_core:0,f_a2:0,f_syn_a:0,f_b2:0,f_syn_b:0,f_a3:0,f_b3:0,
        i_core:0,i_syn_core:0,i_a2:0,i_syn_a:0,i_b2:0,i_syn_b:0,i_a3:0,i_b3:0,
        l_core:0,l_syn_core:0,l_a2:0,l_syn_a:0,l_b2:0,l_syn_b:0,l_a3:0,l_b3:0,
        w_core:0,w_syn_core:0,w_a2:0,w_syn_a:0,w_b2:0,w_syn_b:0,w_a3:0,w_b3:0,
        p_core:0,p_syn_core:0,p_a2:0,p_syn_a:0,p_b2:0,p_syn_b:0,p_a3:0,p_b3:0,
        e_core:0,e_syn_core:0,e_a2:0,e_syn_a:0,e_b2:0,e_syn_b:0,e_a3:0,e_b3:0
      },
      equippedSkills: ['whirlwind', null, null],
      cds: { whirlwind: 0, flame: 0, frost: 0, lightning: 0, wind: 0, poison: 0, earth: 0, dodge: 0 },
      potions: { hp: 3, haste: 2, fury: 1, iron: 0, elixir: 0 },
      equippedPotions: ['hp', 'haste'],
      buffs: { haste: 0, fury: 0, iceBlades: 0, voltOverdrive: 0 },
      // 連擊與動作狀態
      comboStep: 0, comboResetTimer: 0,
      atkTimer: 0, atkCd: 0, spinTimer: 0, dodgeTimer: 0, dodgeVx: 0, dodgeVy: 0,
      invulnTimer: 0, hitstunTimer: 0, slashAngle: 0, bufferRingTimer: 0,
      scaleX: 1, scaleY: 1, hitFlashFrames: 0, hitShakeTimer: 0, stepTimer: 0
    };
  };

  const prefersReduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  RPG.state = {
    viewW: 360,
    viewH: 640,
    dpr: 1,
    worldSeed: RPG.config.DEFAULT_WORLD_SEED,
    gameTime: 0,
    isModalOpen: false,
    currentSkillTab: 'flame',
    pinnedSkillTooltipId: null,
    worldMapZoom: 1.4,
    worldMapPanX: 0,
    worldMapPanY: 0,
    mapSelection: null,
    lastObstacle: null,
    obstacleUntil: 0,
    unseenGearCount: 0,
    gearFilter: 'all',
    selectedGearRef: null, // { source: 'equipped'|'inventory', slot?: string, id?: string }
    selectedShopGearId: null,
    shopGearStock: [],
    hitStopTimer: 0,
    frameFloatCount: 0,
    drawCount: 0,
    miniDrawCount: 0,
    selfTestDone: false,
    renderErrorCount: 0,

    a11y: { screenShake: true, reducedMotion: prefersReduced },
    player: RPG.createDefaultPlayer(),
    camera: { x: -180, y: -320, trauma: 0 },
    keys: {},
    attackHeld: false,
    joy: { active: false, id: null, dx: 0, dy: 0 },

    chunks: new Map(),
    exploredChunks: new Set(),
    discoveredSettlements: new Map(),
    settlementCache: new Map(),

    particles: [],
    pixelBursts: [],
    floatingTexts: [],
    projectiles: [],
    shockwaves: [],
    hazards: [],
    pillars: [],
    bolts: [],
    afterimages: []
  };
})(window.RPG = window.RPG || {});
