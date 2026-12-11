(function (RPG) {
  'use strict';

  RPG.data = RPG.data || {};
  RPG.skills = RPG.skills || {};

  // 6 大元素技能樹（火／冰／雷／風／毒／地）
  RPG.data.SKILL_TREES = {
    flame: {
      name: '烈焰主軸', ico: '🔥', baseCd: 3.5,
      nodes: {
        f_core: { tier: 1, name: '烈焰火球', max: 1, req: null, desc: '遠程火球（可遠距安全引爆毒池、觸發融化與熔岩噴柱）' },
        f_a2:   { tier: 2, name: '熾熱焦土', max: 2, req: 'f_core', desc: '火球範圍與燃燒傷害提升' },
        f_b2:   { tier: 2, name: '爆裂火環', max: 2, req: 'f_core', desc: '附加擊退與額外削韌' },
        f_a3:   { tier: 3, name: '☄️隕石天降', max: 1, req: 'f_a2', mutex: 'f_b3', desc: '質變：召喚巨型重擊隕石砸落目標區' },
        f_b3:   { tier: 3, name: '🌋熔岩炎環', max: 1, req: 'f_b2', mutex: 'f_a3', desc: '質變：近距離爆發火環（引爆近處毒池需留意自傷）' }
      }
    },
    frost: {
      name: '寒冰主軸', ico: '❄️', baseCd: 4.0,
      nodes: {
        i_core: { tier: 1, name: '冰霜新星', max: 1, req: null, desc: '周身寒冰減速／凍結，可接劈砍觸發💎碎冰斬' },
        i_a2:   { tier: 2, name: '冰晶尖刺', max: 2, req: 'i_core', desc: '傷害與削韌威力提升，並延長凍結時間' },
        i_b2:   { tier: 2, name: '霜凍領域', max: 2, req: 'i_core', desc: '範圍擴大並附加冰晶護盾' },
        i_a3:   { tier: 3, name: '💠環身冰刃', max: 1, req: 'i_a2', mutex: 'i_b3', desc: '質變：召喚 5 把旋轉冰刃自動切割與施加寒意' },
        i_b3:   { tier: 3, name: '🧊絕對零度', max: 1, req: 'i_b2', mutex: 'i_a3', desc: '質變：大範圍深層凍結後觸發碎冰巨爆' }
      }
    },
    lightning: {
      name: '雷霆主軸', ico: '⚡', baseCd: 3.8,
      nodes: {
        l_core: { tier: 1, name: '連鎖閃電', max: 1, req: null, desc: '電弧跳躍（可觸發💣超載、🧲超導、🪨⚡避雷晶柱）' },
        l_a2:   { tier: 2, name: '高壓電弧', max: 2, req: 'l_core', desc: '跳躍次數增加並附加短暫麻痺' },
        l_b2:   { tier: 2, name: '磁暴加速', max: 2, req: 'l_core', desc: '施放後短暫提升移速' },
        l_a3:   { tier: 3, name: '🌩️雷雲風暴', max: 1, req: 'l_a2', mutex: 'l_b3', desc: '質變：召喚移動雷雲（遇火轉化為電漿風暴）' },
        l_b3:   { tier: 3, name: '⚡雷光閃擊', max: 1, req: 'l_b2', mutex: 'l_a3', desc: '質變：瞬間雷電突進斬穿路徑敵人' }
      }
    },
    wind: {
      name: '疾風主軸', ico: '🌪️', baseCd: 4.5,
      nodes: {
        w_core: { tier: 1, name: '疾風龍捲', max: 1, req: null, desc: '牽引聚怪並擴散元素，觸碰火/冰/雷/毒即染色轉化' },
        w_a2:   { tier: 2, name: '強風牽引', max: 2, req: 'w_core', desc: '龍捲牽引範圍擴大、持續時間延長' },
        w_b2:   { tier: 2, name: '擴散增幅', max: 2, req: 'w_core', desc: '沾染元素擴散傷害與擴散半徑大幅提升' },
        w_a3:   { tier: 3, name: '🌀真空風暴', max: 1, req: 'w_a2', mutex: 'w_b3', desc: '質變：巨型聚怪龍捲，結束時觸發高削韌真空爆壓' },
        w_b3:   { tier: 3, name: '🌬️蒼穹風刃', max: 1, req: 'w_b2', mutex: 'w_a3', desc: '質變：斬出三道貫穿劈砍風刃，強制範圍擴散元素' }
      }
    },
    poison: {
      name: '劇毒主軸', ico: '☠️', baseCd: 4.2,
      nodes: {
        p_core: { tier: 1, name: '劇毒沼池', max: 1, req: null, desc: '投擲毒瓶形成 6s 毒池（可被火點燃爆燃，近距有自傷）' },
        p_a2:   { tier: 2, name: '濃烈酸液', max: 2, req: 'p_core', desc: '中毒腐蝕傷害提升並降低敵方移速' },
        p_b2:   { tier: 2, name: '廣域毒霧', max: 2, req: 'p_core', desc: '毒池與毒氣爆燃範圍擴大' },
        p_a3:   { tier: 3, name: '☠️瘟疫散播', max: 1, req: 'p_a2', mutex: 'p_b3', desc: '質變：中毒敵人倒下時自動炸開新毒霧傳染周圍' },
        p_b3:   { tier: 3, name: '🧪猛毒連彈', max: 1, req: 'p_b2', mutex: 'p_a3', desc: '質變：扇形連發 3 顆劇毒彈並於落點生成毒池' }
      }
    },
    earth: {
      name: '大地主軸', ico: '🪨', baseCd: 4.8,
      nodes: {
        e_core: { tier: 1, name: '大地石柱', max: 1, req: null, desc: '召喚 8s 阻隔石柱擋怪擋箭；劈砍/重擊可震碎濺射緩速' },
        e_a2:   { tier: 2, name: '厚重岩壁', max: 2, req: 'e_core', desc: '碎柱飛石濺射傷害與緩速效果強化' },
        e_b2:   { tier: 2, name: '震地衝擊', max: 2, req: 'e_core', desc: '召喚瞬間引發周圍震地重擊與削韌' },
        e_a3:   { tier: 3, name: '⛰️巨岩崩裂', max: 1, req: 'e_a2', mutex: 'e_b3', desc: '質變：重砸大地引發大範圍震地並升起巨型石柱' },
        e_b3:   { tier: 3, name: '🪨雙生晶柱', max: 1, req: 'e_b2', mutex: 'e_a3', desc: '質變：左右對稱召喚 2 根石柱封鎖路線，利於雷/火雙柱' }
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
    if (sk === 'wind') {
      if (n.w_a3 > 0) return { ico: '🌀', name: '真空風暴', cd: 5.5 };
      if (n.w_b3 > 0) return { ico: '🌬️', name: '蒼穹風刃', cd: 3.8 };
      return { ico: '🌪️', name: '疾風龍捲', cd: 4.5 };
    }
    if (sk === 'poison') {
      if (n.p_a3 > 0) return { ico: '☠️', name: '瘟疫散播', cd: 4.8 };
      if (n.p_b3 > 0) return { ico: '🧪', name: '猛毒連彈', cd: 4.2 };
      return { ico: '☠️', name: '劇毒沼池', cd: 4.2 };
    }
    if (sk === 'earth') {
      if (n.e_a3 > 0) return { ico: '⛰️', name: '巨岩崩裂', cd: 5.4 };
      if (n.e_b3 > 0) return { ico: '🪨', name: '雙生晶柱', cd: 5.2 };
      return { ico: '🪨', name: '大地石柱', cd: 4.8 };
    }
    return null;
  };
})(window.RPG = window.RPG || {});
