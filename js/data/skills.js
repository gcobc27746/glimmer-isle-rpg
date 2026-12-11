(function (RPG) {
  'use strict';

  RPG.data = RPG.data || {};
  RPG.skills = RPG.skills || {};

  // 7 系專屬 18px 線條 SVG 圖示（100% 離線內嵌，統一 1.5px 筆劃）
  const SKILL_SVGS = {
    whirlwind: '<svg class="ui-ico ui-ico-lg" viewBox="0 0 24 24"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/></svg>',
    flame:     '<svg class="ui-ico ui-ico-lg" viewBox="0 0 24 24"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></svg>',
    frost:     '<svg class="ui-ico ui-ico-lg" viewBox="0 0 24 24"><path d="M12 2v20"/><path d="M2 12h20"/><path d="m4.93 4.93 14.14 14.14"/><path d="m19.07 4.93-14.14 14.14"/></svg>',
    lightning: '<svg class="ui-ico ui-ico-lg" viewBox="0 0 24 24"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',
    wind:      '<svg class="ui-ico ui-ico-lg" viewBox="0 0 24 24"><path d="M17.7 7.7a2.5 2.5 0 1 1 1.8 4.3H2"/><path d="M9.6 4.6A2 2 0 1 1 11 8H2"/><path d="M12.6 19.4A2 2 0 1 0 14 16H2"/></svg>',
    poison:    '<svg class="ui-ico ui-ico-lg" viewBox="0 0 24 24"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/><circle cx="10" cy="14" r="1"/><circle cx="14" cy="15" r="1.2"/></svg>',
    earth:     '<svg class="ui-ico ui-ico-lg" viewBox="0 0 24 24"><polygon points="12 2 20 7 20 17 12 22 4 17 4 7 12 2"/><polyline points="4 7 12 12 20 7"/><line x1="12" y1="22" x2="12" y2="12"/></svg>'
  };

  const SKILL_COLORS = {
    whirlwind: '#38bdf8',
    flame:     '#f97316',
    frost:     '#7dd3fc',
    lightning: '#eab308',
    wind:      '#2dd4bf',
    poison:    '#4ade80',
    earth:     '#a8a29e'
  };

  // 各元素動態「本系連攜」膠囊資料
  const ELEMENT_COMBOS = {
    flame: [
      { text: '＋寒冰＝融化 +45%', color: '#fdba74', bg: 'rgba(249,115,22,0.14)' },
      { text: '＋毒池＝毒氣爆燃（近距自傷）', color: '#86efac', bg: 'rgba(74,222,128,0.14)' },
      { text: '＋石柱＝熔岩噴柱', color: '#fb923c', bg: 'rgba(251,146,60,0.14)' },
      { text: '＋龍捲＝烈焰龍捲', color: '#5eead4', bg: 'rgba(45,212,191,0.14)' }
    ],
    frost: [
      { text: '凍結＋劈砍＝碎冰斬', color: '#bae6fd', bg: 'rgba(56,189,248,0.15)' },
      { text: '＋雷霆＝超導破甲 +22%', color: '#c4b5fd', bg: 'rgba(139,92,246,0.14)' },
      { text: '＋燃燒＝蒸氣迷霧（減慢前搖）', color: '#cbd5e1', bg: 'rgba(148,163,184,0.14)' },
      { text: '＋中毒＝凝毒冰晶', color: '#86efac', bg: 'rgba(74,222,128,0.14)' }
    ],
    lightning: [
      { text: '＋燃燒＝超載爆破', color: '#fda4af', bg: 'rgba(244,63,94,0.14)' },
      { text: '＋凍結＝超導破甲 +22%', color: '#bae6fd', bg: 'rgba(56,189,248,0.14)' },
      { text: '＋石柱＝避雷晶柱', color: '#fde047', bg: 'rgba(234,179,8,0.14)' },
      { text: '＋中毒＝神經癱瘓', color: '#d8b4fe', bg: 'rgba(168,85,247,0.14)' }
    ],
    wind: [
      { text: '龍捲＋火/冰/雷/毒＝染色擴散', color: '#5eead4', bg: 'rgba(45,212,191,0.15)' },
      { text: '＋任意異常＝元素範圍擴散', color: '#99f6e4', bg: 'rgba(20,184,166,0.14)' },
      { text: '毒龍捲＋火＝爆燃清場', color: '#86efac', bg: 'rgba(74,222,128,0.14)' }
    ],
    poison: [
      { text: '毒池＋烈焰＝毒氣爆燃（近距自傷）', color: '#86efac', bg: 'rgba(74,222,128,0.15)' },
      { text: '＋寒冰＝凝毒冰晶（碎冰擴毒）', color: '#7dd3fc', bg: 'rgba(56,189,248,0.14)' },
      { text: '＋雷霆＝神經癱瘓', color: '#d8b4fe', bg: 'rgba(168,85,247,0.14)' },
      { text: '＋龍捲＝毒霧氣旋', color: '#5eead4', bg: 'rgba(45,212,191,0.14)' }
    ],
    earth: [
      { text: '石柱＋劈砍/重擊＝碎柱濺射＋緩速', color: '#e7e5e4', bg: 'rgba(168,162,158,0.16)' },
      { text: '石柱＋烈焰＝熔岩噴柱', color: '#fdba74', bg: 'rgba(249,115,22,0.14)' },
      { text: '石柱＋雷霆＝避雷晶柱', color: '#fde047', bg: 'rgba(234,179,8,0.14)' },
      { text: '實體地形＝阻隔怪物與敵方彈道', color: '#a8a29e', bg: 'rgba(120,113,108,0.14)' }
    ]
  };

  // 6 大元素技能樹（火／冰／雷／風／毒／地）
  RPG.data.SKILL_TREES = {
    flame: {
      name: '烈焰', ico: '🔥', baseCd: 3.5,
      nodes: {
        f_core: { tier: 1, name: '烈焰火球', max: 1, req: null, desc: '遠程火球（可遠距安全引爆毒池、觸發融化與熔岩噴柱）' },
        f_a2:   { tier: 2, name: '熾熱焦土', max: 2, req: 'f_core', desc: '火球範圍與燃燒傷害提升' },
        f_b2:   { tier: 2, name: '爆裂火環', max: 2, req: 'f_core', desc: '附加擊退與額外削韌' },
        f_a3:   { tier: 3, name: '隕石天降', max: 1, req: 'f_a2', mutex: 'f_b3', desc: '質變：召喚巨型重擊隕石砸落目標區並留焦土' },
        f_b3:   { tier: 3, name: '熔岩炎環', max: 1, req: 'f_b2', mutex: 'f_a3', desc: '質變：近距離爆發火環（引爆近處毒池需留意自傷）' }
      }
    },
    frost: {
      name: '寒冰', ico: '❄️', baseCd: 4.0,
      nodes: {
        i_core: { tier: 1, name: '冰霜新星', max: 1, req: null, desc: '周身寒冰減速與凍結，可接劈砍觸發碎冰斬' },
        i_a2:   { tier: 2, name: '冰晶尖刺', max: 2, req: 'i_core', desc: '傷害與削韌威力提升，並延長凍結時間' },
        i_b2:   { tier: 2, name: '霜凍領域', max: 2, req: 'i_core', desc: '範圍擴大並附加冰晶護盾' },
        i_a3:   { tier: 3, name: '環身冰刃', max: 1, req: 'i_a2', mutex: 'i_b3', desc: '質變：召喚 5 把旋轉冰刃自動切割與施加寒意' },
        i_b3:   { tier: 3, name: '絕對零度', max: 1, req: 'i_b2', mutex: 'i_a3', desc: '質變：大範圍深層凍結後觸發碎冰巨爆' }
      }
    },
    lightning: {
      name: '雷霆', ico: '⚡', baseCd: 3.8,
      nodes: {
        l_core: { tier: 1, name: '連鎖閃電', max: 1, req: null, desc: '電弧跳躍，可觸發超載、超導與避雷晶柱' },
        l_a2:   { tier: 2, name: '高壓電弧', max: 2, req: 'l_core', desc: '跳躍次數增加並附加短暫麻痺' },
        l_b2:   { tier: 2, name: '磁暴加速', max: 2, req: 'l_core', desc: '施放後短暫提升移速' },
        l_a3:   { tier: 3, name: '雷雲風暴', max: 1, req: 'l_a2', mutex: 'l_b3', desc: '質變：召喚移動雷雲（遇火轉化為電漿風暴）' },
        l_b3:   { tier: 3, name: '雷光閃擊', max: 1, req: 'l_b2', mutex: 'l_a3', desc: '質變：瞬間雷電突進斬穿路徑敵人' }
      }
    },
    wind: {
      name: '疾風', ico: '🌪️', baseCd: 4.5,
      nodes: {
        w_core: { tier: 1, name: '疾風龍捲', max: 1, req: null, desc: '牽引聚怪並擴散元素，觸碰火／冰／雷／毒即染色轉化' },
        w_a2:   { tier: 2, name: '強風牽引', max: 2, req: 'w_core', desc: '龍捲牽引範圍擴大、持續時間延長' },
        w_b2:   { tier: 2, name: '擴散增幅', max: 2, req: 'w_core', desc: '沾染元素擴散傷害與擴散半徑大幅提升' },
        w_a3:   { tier: 3, name: '真空風暴', max: 1, req: 'w_a2', mutex: 'w_b3', desc: '質變：巨型聚怪龍捲，結束時觸發高削韌真空爆壓' },
        w_b3:   { tier: 3, name: '蒼穹風刃', max: 1, req: 'w_b2', mutex: 'w_a3', desc: '質變：斬出三道貫穿劈砍風刃，強制範圍擴散元素' }
      }
    },
    poison: {
      name: '劇毒', ico: '☠️', baseCd: 4.2,
      nodes: {
        p_core: { tier: 1, name: '劇毒沼池', max: 1, req: null, desc: '投擲毒瓶形成 6 秒毒池（可被火點燃爆燃，近距有自傷）' },
        p_a2:   { tier: 2, name: '濃烈酸液', max: 2, req: 'p_core', desc: '中毒腐蝕傷害提升並降低敵方移速' },
        p_b2:   { tier: 2, name: '廣域毒霧', max: 2, req: 'p_core', desc: '毒池與毒氣爆燃範圍擴大' },
        p_a3:   { tier: 3, name: '瘟疫散播', max: 1, req: 'p_a2', mutex: 'p_b3', desc: '質變：中毒敵人倒下時自動炸開新毒霧傳染周圍' },
        p_b3:   { tier: 3, name: '猛毒連彈', max: 1, req: 'p_b2', mutex: 'p_a3', desc: '質變：扇形連發 3 顆劇毒彈並於落點生成毒池' }
      }
    },
    earth: {
      name: '大地', ico: '🪨', baseCd: 4.8,
      nodes: {
        e_core: { tier: 1, name: '大地石柱', max: 1, req: null, desc: '召喚 8 秒阻隔石柱擋怪擋箭，劈砍或重擊可震碎濺射緩速' },
        e_a2:   { tier: 2, name: '厚重岩壁', max: 2, req: 'e_core', desc: '碎柱飛石濺射傷害與緩速效果強化' },
        e_b2:   { tier: 2, name: '震地衝擊', max: 2, req: 'e_core', desc: '召喚瞬間引發周圍震地重擊與削韌' },
        e_a3:   { tier: 3, name: '巨岩崩裂', max: 1, req: 'e_a2', mutex: 'e_b3', desc: '質變：重砸大地引發大範圍震地並升起巨型石柱' },
        e_b3:   { tier: 3, name: '雙生晶柱', max: 1, req: 'e_b2', mutex: 'e_a3', desc: '質變：左右對稱召喚 2 根石柱封鎖路線，利於雷／火雙柱' }
      }
    }
  };

  RPG.skills.getSkillSvg = function (sk) {
    return SKILL_SVGS[sk] || '<svg class="ui-ico ui-ico-lg" viewBox="0 0 24 24"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>';
  };

  RPG.skills.getSkillColor = function (sk) {
    return SKILL_COLORS[sk] || '#827b70';
  };

  RPG.skills.getElementCombos = function (elem) {
    return ELEMENT_COMBOS[elem] || [];
  };

  RPG.skills.getTreePoints = function (elem, player) {
    const tree = RPG.data.SKILL_TREES[elem];
    if (!tree) return { spent: 0, max: 6 };
    let spent = 0;
    Object.keys(tree.nodes).forEach(k => { spent += (player.nodes[k] || 0); });
    return { spent, max: 6 }; // 1 + 2 + 2 + 1 (mutex) = 6 max investable points
  };

  RPG.skills.getSkillMeta = function (sk) {
    const svg = RPG.skills.getSkillSvg(sk);
    const color = RPG.skills.getSkillColor(sk);
    if (sk === 'whirlwind') return { ico: '🌀', svg, color, name: '旋風斬', cd: 3.0 };
    const n = RPG.state.player.nodes;
    if (sk === 'flame') {
      if (n.f_a3 > 0) return { ico: '☄️', svg, color, name: '隕石天降', cd: 4.5 };
      if (n.f_b3 > 0) return { ico: '🌋', svg, color, name: '熔岩炎環', cd: 4.2 };
      return { ico: '🔥', svg, color, name: '烈焰火球', cd: 3.5 };
    }
    if (sk === 'frost') {
      if (n.i_a3 > 0) return { ico: '💠', svg, color, name: '環身冰刃', cd: 6.0 };
      if (n.i_b3 > 0) return { ico: '🧊', svg, color, name: '絕對零度', cd: 5.5 };
      return { ico: '❄️', svg, color, name: '冰霜新星', cd: 4.0 };
    }
    if (sk === 'lightning') {
      if (n.l_a3 > 0) return { ico: '🌩️', svg, color, name: '雷雲風暴', cd: 5.5 };
      if (n.l_b3 > 0) return { ico: '⚡', svg, color, name: '雷光閃擊', cd: 3.8 };
      return { ico: '⚡', svg, color, name: '連鎖閃電', cd: 3.8 };
    }
    if (sk === 'wind') {
      if (n.w_a3 > 0) return { ico: '🌀', svg, color, name: '真空風暴', cd: 5.5 };
      if (n.w_b3 > 0) return { ico: '🌬️', svg, color, name: '蒼穹風刃', cd: 3.8 };
      return { ico: '🌪️', svg, color, name: '疾風龍捲', cd: 4.5 };
    }
    if (sk === 'poison') {
      if (n.p_a3 > 0) return { ico: '☠️', svg, color, name: '瘟疫散播', cd: 4.8 };
      if (n.p_b3 > 0) return { ico: '🧪', svg, color, name: '猛毒連彈', cd: 4.2 };
      return { ico: '☠️', svg, color, name: '劇毒沼池', cd: 4.2 };
    }
    if (sk === 'earth') {
      if (n.e_a3 > 0) return { ico: '⛰️', svg, color, name: '巨岩崩裂', cd: 5.4 };
      if (n.e_b3 > 0) return { ico: '🪨', svg, color, name: '雙生晶柱', cd: 5.2 };
      return { ico: '🪨', svg, color, name: '大地石柱', cd: 4.8 };
    }
    return null;
  };
})(window.RPG = window.RPG || {});
