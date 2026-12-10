(function (RPG) {
  'use strict';

  RPG.data = RPG.data || {};
  RPG.skills = RPG.skills || {};

  RPG.data.SKILL_TREES = {
    flame: {
      name: '烈焰主軸', ico: '🔥', baseCd: 3.5,
      nodes: {
        f_core: { tier: 1, name: '烈焰火球', max: 1, req: null, desc: '解鎖主動技：發射爆炸火球（高削韌）' },
        f_a2:   { tier: 2, name: '熾熱焦土', max: 2, req: 'f_core', desc: '火球範圍與燃燒傷害提升' },
        f_b2:   { tier: 2, name: '爆裂火環', max: 2, req: 'f_core', desc: '附加擊退與額外削韌' },
        f_a3:   { tier: 3, name: '☄️隕石天降', max: 1, req: 'f_a2', mutex: 'f_b3', desc: '質變：召喚巨型隕石重砸目標區' },
        f_b3:   { tier: 3, name: '🌋熔岩炎環', max: 1, req: 'f_b2', mutex: 'f_a3', desc: '質變：以自身為中心爆發熔岩火環' }
      }
    },
    frost: {
      name: '寒冰主軸', ico: '❄️', baseCd: 4.0,
      nodes: {
        i_core: { tier: 1, name: '冰霜新星', max: 1, req: null, desc: '解鎖主動技：周身寒冰減速敵人' },
        i_a2:   { tier: 2, name: '冰晶尖刺', max: 2, req: 'i_core', desc: '傷害與削韌威力大幅提升' },
        i_b2:   { tier: 2, name: '霜凍領域', max: 2, req: 'i_core', desc: '範圍擴大並附加冰晶護盾' },
        i_a3:   { tier: 3, name: '💠環身冰刃', max: 1, req: 'i_a2', mutex: 'i_b3', desc: '質變：召喚 5 把旋轉冰刃自動切割' },
        i_b3:   { tier: 3, name: '🧊絕對零度', max: 1, req: 'i_b2', mutex: 'i_a3', desc: '質變：大範圍凍結後觸發碎冰巨爆' }
      }
    },
    lightning: {
      name: '雷霆主軸', ico: '⚡', baseCd: 3.8,
      nodes: {
        l_core: { tier: 1, name: '連鎖閃電', max: 1, req: null, desc: '解鎖主動技：電弧於敵人間跳躍' },
        l_a2:   { tier: 2, name: '高壓電弧', max: 2, req: 'l_core', desc: '跳躍次數增加並附加短暫麻痺' },
        l_b2:   { tier: 2, name: '磁暴加速', max: 2, req: 'l_core', desc: '施放後短暫提升移速' },
        l_a3:   { tier: 3, name: '🌩️雷雲風暴', max: 1, req: 'l_a2', mutex: 'l_b3', desc: '質變：召喚持續落雷的移動雷雲' },
        l_b3:   { tier: 3, name: '⚡雷光閃擊', max: 1, req: 'l_b2', mutex: 'l_a3', desc: '質變：瞬間雷電突進斬穿路徑敵人' }
      }
    }
  };

  RPG.skills.getSkillMeta = function (sk) {
    if (sk === 'whirlwind') return { ico: '🌀', name: '旋風斬', cd: 3.0 };
    const n = RPG.state.player.nodes;
    if (sk === 'flame') {
      if (n.f_a3 > 0) return { ico: '☄️', name: '隕石天降', cd: 4.5 };
      if (n.f_b3 > 0) return { ico: '🌋', name: '熔岩炎環', cd: 4.2 };
      return { ico: '🔥', name: '烈焰火球', cd: 3.5 };
    }
    if (sk === 'frost') {
      if (n.i_a3 > 0) return { ico: '💠', name: '環身冰刃', cd: 6.0 };
      if (n.i_b3 > 0) return { ico: '🧊', name: '絕對零度', cd: 5.5 };
      return { ico: '❄️', name: '冰霜新星', cd: 4.0 };
    }
    if (sk === 'lightning') {
      if (n.l_a3 > 0) return { ico: '🌩️', name: '雷雲風暴', cd: 5.5 };
      if (n.l_b3 > 0) return { ico: '⚡', name: '雷光閃擊', cd: 3.8 };
      return { ico: '⚡', name: '連鎖閃電', cd: 3.8 };
    }
    return null;
  };
})(window.RPG = window.RPG || {});
