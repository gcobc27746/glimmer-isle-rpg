(function (RPG) {
  'use strict';

  // 受控輸入緩衝器（Input Buffering：單槽覆蓋、嚴格 <= 200ms、受擊清空）
  RPG.InputBuffer = {
    action: null, // { type: 'attack'|'skill'|'dodge', slot?: number, expiresAt: number }

    push(type, slot) {
      const st = RPG.state;
      if (st.isModalOpen || st.player.hitstunTimer > 0) return;
      // 普攻約 7 幀 (115ms)，技能與閃避約 3.5 幀 (60ms)，上限絕不超過 200ms
      const windowSec = type === 'attack' ? 0.115 : 0.060;
      this.action = { type, slot: slot || 0, expiresAt: st.gameTime + Math.min(0.200, windowSec) };
    },

    clear() {
      this.action = null;
    },

    peekValid() {
      if (!this.action) return null;
      if (RPG.state.gameTime > this.action.expiresAt) { this.action = null; return null; }
      return this.action;
    },

    consume() {
      const act = this.peekValid();
      this.action = null;
      return act;
    }
  };

  RPG.input = {
    init() {
      const st = RPG.state;
      const $ = RPG.$;

      window.addEventListener('keydown', (e) => {
        st.keys[e.code] = true;
        if (e.code === 'Space' || e.code === 'KeyJ') { e.preventDefault(); window.bufferOrMainAction(); }
        else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') { e.preventDefault(); window.bufferOrDodge(); }
        else if (e.code === 'Digit1' || e.code === 'KeyK') window.bufferOrCastSkill(0);
        else if (e.code === 'Digit2' || e.code === 'KeyL') window.bufferOrCastSkill(1);
        else if (e.code === 'Digit3' || e.code === 'KeyU') window.bufferOrCastSkill(2);
        else if (e.code === 'KeyQ') window.useEquippedPotion(0);
        else if (e.code === 'KeyE') window.useEquippedPotion(1);
        else if (e.code === 'KeyT') window.openSkillModal();
        else if (e.code === 'KeyB' || e.code === 'KeyI') window.openGearModal();
        else if (e.code === 'KeyM') window.openWorldMap();
        else if (e.code === 'Escape') {
          const dm = RPG.$('gear-detail-modal');
          if (dm && dm.classList.contains('open')) window.closeGearDetailModal();
          else window.closeAllModals();
        }
      });

      window.addEventListener('keyup', (e) => { st.keys[e.code] = false; });

      const joyZone = $('joy-zone');
      const joyKnob = $('joy-knob');

      function updateJoy(cx, cy) {
        const rect = joyZone.getBoundingClientRect();
        const ox = cx - (rect.left + rect.width / 2), oy = cy - (rect.top + rect.height / 2);
        const maxR = rect.width * 0.36, d = Math.hypot(ox, oy);
        const clamped = Math.min(maxR, d), ang = Math.atan2(oy, ox);
        const kx = Math.cos(ang) * clamped, ky = Math.sin(ang) * clamped;
        joyKnob.style.transform = 'translate(calc(-50% + ' + kx + 'px), calc(-50% + ' + ky + 'px))';
        st.joy.dx = kx / maxR;
        st.joy.dy = ky / maxR;
      }

      joyZone.addEventListener('touchstart', (e) => {
        e.preventDefault();
        RPG.SoundFX.init();
        const t = e.changedTouches[0];
        st.joy.active = true;
        st.joy.id = t.identifier;
        updateJoy(t.clientX, t.clientY);
      }, { passive: false });

      joyZone.addEventListener('touchmove', (e) => {
        e.preventDefault();
        for (let i = 0; i < e.changedTouches.length; i++) {
          if (e.changedTouches[i].identifier === st.joy.id) {
            updateJoy(e.changedTouches[i].clientX, e.changedTouches[i].clientY);
          }
        }
      }, { passive: false });

      const endJoy = (e) => {
        for (let i = 0; i < e.changedTouches.length; i++) {
          if (e.changedTouches[i].identifier === st.joy.id) {
            st.joy.active = false;
            st.joy.id = null;
            st.joy.dx = 0;
            st.joy.dy = 0;
            joyKnob.style.transform = 'translate(-50%, -50%)';
          }
        }
      };

      joyZone.addEventListener('touchend', endJoy);
      joyZone.addEventListener('touchcancel', endJoy);
    }
  };
})(window.RPG = window.RPG || {});
