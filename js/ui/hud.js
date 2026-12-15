(function (RPG) {
  'use strict';

  RPG.ui = RPG.ui || {};

  RPG.ui.updateLocation = function () {
    const st = RPG.state, player = st.player;
    const safe = RPG.world.getSafeSettlementAt(player.x, player.y);
    const bridge = RPG.terrain.getBridgeAt(player.x, player.y);
    const rg = RPG.story.travelRegion(player.x, player.y);
    const zone = safe ? safe.ico + ' ' + safe.name : bridge ? bridge.name : rg.name + ' Lv.' + rg.minLv + '–' + rg.maxLv;
    const badge = RPG.$('hud-zone');
    if (badge.textContent !== zone) badge.textContent = zone;

    const hint = RPG.$('travel-hint');
    const contact = st.gameTime < st.obstacleUntil ? st.lastObstacle : null;
    const surface = RPG.terrain.getSurface(player.x, player.y);
    const lock = contact?.id && RPG.story.required[contact.id] > RPG.story.chapter() ?
      contact : RPG.frontier.nearest(player.x, player.y, 118);
    let message = '';
    if (lock) message = '🔒 ' + lock.name + ' · ' + RPG.story.requirement(lock);
    else if (!bridge && contact?.id === 'ocean') message = '水域無法通行，請找橋梁';
    else if (contact?.style) {
      const obstacle = RPG.terrain.walls[contact.style] || RPG.terrain.surfaces[contact.style];
      message = (obstacle ? obstacle.name : '岩壁') + ' · 請繞行';
    } else if (!safe && surface.name) {
      const delta = Math.round((surface.speed - 1) * 100);
      message = surface.name + ' · 移速 ' + (delta > 0 ? '+' : '') + delta + '%';
    }
    if (hint.textContent !== message) {
      hint.textContent = message;
      hint.classList.toggle('locked', !!lock);
    }
  };

  RPG.ui.updateHUD = function () {
    const $ = RPG.$;
    const player = RPG.state.player;
    const POTIONS = RPG.data.POTIONS;

    $('hud-lv').textContent = 'Lv.' + player.level;
    RPG.ui.updateLocation();
    $('hud-hp-bar').style.width = Math.max(0, Math.min(100, (player.hp / player.maxHp) * 100)) + '%';
    $('hud-hp-txt').textContent = Math.ceil(player.hp) + ' / ' + player.maxHp + (player.shield > 0 ? ' (+' + Math.ceil(player.shield) + ')' : '');
    $('hud-exp-bar').style.width = Math.min(100, (player.exp / player.maxExp) * 100) + '%';
    $('hud-atk').textContent = player.atk;
    $('hud-gold').textContent = player.gold;
    const potSum = Object.values(player.potions).reduce((a, b) => a + b, 0);
    $('hud-pot-sum').textContent = potSum;
    $('hud-chest-cnt').textContent = player.openedChests.length;

    const dot = $('sp-dot');
    dot.textContent = player.sp;
    dot.classList.toggle('show', player.sp > 0);

    const gDot = $('gear-dot');
    if (gDot) {
      const unseen = RPG.state.unseenGearCount || 0;
      gDot.textContent = unseen;
      gDot.classList.toggle('show', unseen > 0);
    }

    if (RPG.bosses) {
      const q = RPG.bosses.getQuestStatus(player);
      const qp = $('quest-pill');
      if (qp) qp.textContent = q.text;
    }

    for (let i = 0; i < 2; i++) {
      const pk = player.equippedPotions[i];
      $('pot-ico-' + i).textContent = POTIONS[pk] ? POTIONS[pk].ico : '🧪';
      $('pot-cnt-' + i).textContent = player.potions[pk] || 0;
    }
    for (let i = 0; i < 3; i++) {
      const sk = player.equippedSkills[i], btn = $('skill-btn-' + i);
      const m = sk ? RPG.skills.getSkillMeta(sk) : null;
      btn.classList.toggle('empty', !m);
      const icoEl = $('skill-ico-' + i);
      if (m) {
        btn.style.setProperty('--elem-col', m.color);
        icoEl.style.color = m.color;
        icoEl.innerHTML = m.svg;
      } else {
        btn.style.removeProperty('--elem-col');
        icoEl.style.color = '';
        icoEl.textContent = '＋';
      }
      $('skill-lbl-' + i).textContent = m ? m.name : '技能' + (i + 1);
    }
  };
})(window.RPG = window.RPG || {});
