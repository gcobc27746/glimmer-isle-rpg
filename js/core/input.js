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
        const tag = e.target && e.target.tagName;
        if (tag === 'TEXTAREA' || tag === 'INPUT') {
          if (e.code === 'Escape') window.closeAllModals();
          return;
        }
        if (e.code === 'ArrowUp' || e.code === 'ArrowDown' || e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
          e.preventDefault();
        }
        st.keys[e.code] = true;
        if (e.code === 'Space') { e.preventDefault(); window.bufferOrMainAction(); }
        else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') { e.preventDefault(); window.bufferOrDodge(); }
        else if (e.code === 'KeyA' || e.code === 'Digit1') { e.preventDefault(); window.bufferOrCastSkill(0); }
        else if (e.code === 'KeyS' || e.code === 'Digit2') { e.preventDefault(); window.bufferOrCastSkill(1); }
        else if (e.code === 'KeyD' || e.code === 'Digit3') { e.preventDefault(); window.bufferOrCastSkill(2); }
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
      window.addEventListener('blur', () => { st.keys = {}; });

      const joyArea = $('joy-area');
      const joyZone = $('joy-zone');
      const joyKnob = $('joy-knob');
      let joyOriginX = 0, joyOriginY = 0, mouseJoyActive = false;

      function startJoy(cx, cy) {
        if (st.isModalOpen) return;
        joyOriginX = cx;
        joyOriginY = cy;
        joyZone.style.left = cx + 'px';
        joyZone.style.top = cy + 'px';
        joyZone.classList.add('active');
        joyKnob.style.transform = 'translate(-50%, -50%)';
        st.joy.active = true;
        st.joy.dx = 0;
        st.joy.dy = 0;
      }

      function moveJoy(cx, cy) {
        const ox = cx - joyOriginX, oy = cy - joyOriginY;
        const maxR = (joyZone.offsetWidth || 100) * 0.42;
        const d = Math.hypot(ox, oy);
        const clamped = Math.min(maxR, d), ang = Math.atan2(oy, ox);
        const kx = Math.cos(ang) * clamped, ky = Math.sin(ang) * clamped;
        joyKnob.style.transform = 'translate(calc(-50% + ' + kx + 'px), calc(-50% + ' + ky + 'px))';
        st.joy.dx = maxR > 0 ? kx / maxR : 0;
        st.joy.dy = maxR > 0 ? ky / maxR : 0;
      }

      function resetJoy() {
        st.joy.active = false;
        st.joy.id = null;
        st.joy.dx = 0;
        st.joy.dy = 0;
        mouseJoyActive = false;
        joyZone.classList.remove('active');
        joyKnob.style.transform = 'translate(-50%, -50%)';
      }

      // 觸控（支援多點觸控：左手任意處拖曳移動，右手同時攻擊／閃避／放技能）
      joyArea.addEventListener('touchstart', (e) => {
        if (st.isModalOpen) return;
        e.preventDefault();
        RPG.SoundFX.init();
        if (st.joy.id !== null) return;
        const t = e.changedTouches[0];
        st.joy.id = t.identifier;
        startJoy(t.clientX, t.clientY);
      }, { passive: false });

      joyArea.addEventListener('touchmove', (e) => {
        if (st.joy.id === null) return;
        e.preventDefault();
        for (let i = 0; i < e.changedTouches.length; i++) {
          if (e.changedTouches[i].identifier === st.joy.id) {
            moveJoy(e.changedTouches[i].clientX, e.changedTouches[i].clientY);
          }
        }
      }, { passive: false });

      const endTouchJoy = (e) => {
        for (let i = 0; i < e.changedTouches.length; i++) {
          if (e.changedTouches[i].identifier === st.joy.id) {
            resetJoy();
          }
        }
      };
      joyArea.addEventListener('touchend', endTouchJoy);
      joyArea.addEventListener('touchcancel', endTouchJoy);

      // 滑鼠支援（電腦端在左半畫面按住拖曳也能測試動態搖桿）
      joyArea.addEventListener('mousedown', (e) => {
        if (e.button !== 0 || st.isModalOpen) return;
        RPG.SoundFX.init();
        mouseJoyActive = true;
        startJoy(e.clientX, e.clientY);
      });
      window.addEventListener('mousemove', (e) => {
        if (!mouseJoyActive) return;
        moveJoy(e.clientX, e.clientY);
      });
      window.addEventListener('mouseup', () => {
        if (mouseJoyActive) resetJoy();
      });

      RPG.input.resetJoy = resetJoy;
    }
  };
})(window.RPG = window.RPG || {});
