(function (RPG) {
  'use strict';

  RPG.ui = RPG.ui || {};

  RPG.ui.updateHUD = function () {
    const $ = RPG.$;
    const player = RPG.state.player;
    const POTIONS = RPG.data.POTIONS;

    $('hud-lv').textContent = 'Lv.' + player.level;
    const safe = RPG.world.getSafeSettlementAt(player.x, player.y);
    if (safe) {
      $('hud-zone').textContent = safe.ico + ' ' + safe.name;
    } else if (RPG.terrain && RPG.terrain.getRegionAt) {
      const rg = RPG.terrain.getRegionAt(player.x, player.y);
      $('hud-zone').textContent = rg.name + ' Lv.' + rg.minLv + '-' + rg.maxLv;
    } else {
      $('hud-zone').textContent = RPG.config.BIOMES[RPG.noise.getBiomeAt(player.x, player.y)].name;
    }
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
