(function (RPG) {
  'use strict';

  // 每章開放的地區與通往下一章的目標。支線島可自由回訪，首領不列入主線條件。
  const chapters = [
    { title: '微光村的試煉', regions: ['meadow'], goal: '擊敗 1 名野外敵人',
      hint: '村外的霧封住了山路。先在原野上擊敗一名敵人，就能打開前往晨露丘陵的路。' },
    { title: '流派啟蒙', regions: ['hills'], goal: '學會元素技能或穿上詞條裝備',
      hint: '通往丘陵的道路已開。學會任一元素核心，或穿上帶詞條的裝備，就能驅散東林的霧。' },
    { title: '盤根迷霧', regions: ['forest'], boss: 'boss_forest',
      hint: '古樹的根鬚堵住河道。沿村東小徑過湖畔南橋，再往東北過東林木橋，古樹王就在銀葉林村東北方。' },
    { title: '河口潮聲', regions: ['delta'], boss: 'boss_delta',
      hint: '河水又流向大海了。返回東林木橋南岸，沿東南岔路到藍汐漁港，巨鱷王潛伏在港口東北方。' },
    { title: '沙海餘燼', regions: ['desert', 'deep_desert', 'pirate_isle'], boss: 'boss_desert',
      hint: '商船帶回了神殿的方位。從微光村往東南過赤砂渡橋，沿綠洲城南邊的小路深入流沙。海盜灣也已通航。' },
    { title: '沼地的解藥', regions: ['swamp', 'wasteland'], boss: 'boss_swamp',
      hint: '巨蠍的毒囊能抵禦西方的瘴氣。從村西的岔路往南，再沿腐沼小徑向西找大巫醫。' },
    { title: '長冬盡頭', regions: ['tundra'], boss: 'boss_tundra',
      hint: '巫醫的護符能抵禦風雪。從灰岩要塞北上，過霜原石橋，巨像守在冰封湖西岸。' },
    { title: '黑曜之火', regions: ['volcano'], boss: 'boss_volcano',
      hint: '霜核能平息火山的熱浪。沿雪松哨站東邊的路進入熔岩神殿，再向東繞過熔岩池。' },
    { title: '沉沒王庭', regions: ['ruins', 'ghost_reef'], boss: 'boss_ruins',
      hint: '炎魔的火焰照出了古代符文。沿腐沼南路到青石要塞，往西南找符文領主。霧礁的棧橋也已浮出水面。' },
    { title: '星墜之門', regions: ['island_star'], boss: 'boss_star',
      hint: '古代符文喚醒長虹橋。回到銀葉林村，往東北穿越星墜長虹橋。' },
    { title: '龍脊破曉', regions: ['island_abyss', 'island_void'], boss: 'boss_dragon',
      hint: '星光解開了北方的封印。從熔岩神殿沿東北小徑登上龍脊古石橋。雪松哨站西北方另有一條通往裂隙的懸索橋。' },
    { title: '群島重現微光', regions: [], hint: '古龍消逝，群島的道路全都開放了。海盜灣、沉船霧礁和裂隙深谷還藏著三位秘境首領。' }
  ];
  const regions = Object.fromEntries([...RPG.worldData.REGIONS, ...RPG.worldData.ISLANDS].map(r => [r.id, r]));
  const bosses = Object.fromEntries(RPG.data.BOSS_DEFINITIONS.map(b => [b.id, b]));
  const required = {};
  chapters.forEach((ch, index) => {
    ch.regions.forEach(id => { required[id] = index; });
    if (ch.boss) ch.goal = '擊敗' + bosses[ch.boss].name;
  });

  function hasDiscipline(p) {
    return ['f', 'i', 'l', 'w', 'p', 'e'].some(k => p.nodes[k + '_core'] > 0) ||
      RPG.equipment.getActiveAffixes(p).size > 0;
  }

  // 只承認連續主線首領紀錄，避免舊檔的越級討伐或支線擊殺跳過章節。
  function chapter(p = RPG.state.player) {
    if (!p.totalKills && !p.defeatedBosses.length) return 0;
    if (!p.initiated && !p.defeatedBosses.length && !hasDiscipline(p)) return 1;
    let i = 2;
    while (chapters[i].boss && p.defeatedBosses.includes(chapters[i].boss)) i++;
    return i;
  }

  // 啟蒙只需達成一次，換裝與洗點不會把玩家關在已進入的區域。
  function recordProgress(p, before) {
    if (!p.initiated && (p.defeatedBosses.length || hasDiscipline(p))) p.initiated = true;
    const now = chapter(p);
    if (before === undefined || now <= before) return;
    const names = chapters.slice(before + 1, now + 1).flatMap(ch => ch.regions.map(id => regions[id].name));
    RPG.vfx.showToast(names.length ? '🔓 開放 ' + names.join('、') : '✦ ' + chapters[now].title, '#99f6e4');
  }

  // 跨海橋的分界在橋中央，兩側沿用各自陸地的限制。海岸線外沒有繞道。
  function travelRegion(x, y) {
    const region = RPG.terrain.getRegionAt(x, y);
    if (region.id !== 'ocean') return region;
    const b = RPG.terrain.getBridgeAt(x, y);
    if (!b || !b.to) return region;
    const along = (2 * x - b.x1 - b.x2) * (b.x2 - b.x1) + (2 * y - b.y1 - b.y2) * (b.y2 - b.y1);
    return along >= 0 ? regions[b.to] : RPG.terrain.getRegionAt(b.x1, b.y1);
  }

  function lockAt(x, y, progress = chapter()) {
    const region = travelRegion(x, y);
    return required[region.id] > progress ? region : null;
  }

  function requirement(region) {
    return chapters[required[region.id] - 1].goal;
  }

  RPG.story = { chapters, regions, required, chapter, recordProgress, travelRegion, lockAt, requirement };
})(window.RPG = window.RPG || {});
