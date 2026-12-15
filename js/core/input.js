(function (RPG) {
  'use strict';

  // 受控輸入緩衝器（Input Buffering：單槽覆蓋、嚴格 <= 200ms、受擊清空）
  RPG.InputBuffer = {
    action: null, // { type: 'attack'|'skill'|'dodge', slot?: number, expiresAt: number }

    push(type, slot) {
      const st = RPG.state;
      if (st.isModalOpen || st.player.hitstunTimer > 0) return;
      // 給連段、技能轉好與閃避留出可預輸入的時間。
      const windowSec = type === 'attack' ? 0.15 : 0.12;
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
    // 搖桿推幅只調整步速，角色面向和技能距離始終使用單位向量。
    readMovement() {
      const { keys, joy, player } = RPG.state;
      const x = joy.active ? joy.dx : Number(!!keys.ArrowRight) - Number(!!keys.ArrowLeft);
      const y = joy.active ? joy.dy : Number(!!keys.ArrowDown) - Number(!!keys.ArrowUp);
      const length = Math.hypot(x, y);
      if (length <= 0.1) return 0;
      player.dirX = x / length;
      player.dirY = y / length;
      return Math.min(1, (length - 0.1) / 0.8);
    },

    init() {
      const st = RPG.state;
      const $ = RPG.$;

      function startAttack() {
        st.attackHeld = !RPG.combat.getNearbyInteractable();
        window.bufferOrMainAction();
      }

      // 按下即出招，放開手指停止連擊。保留鍵盤與輔助工具合成的 click。
      const actions = {
        'main-act-btn': startAttack,
        'dodge-btn': window.bufferOrDodge,
        'skill-btn-0': () => window.bufferOrCastSkill(0),
        'skill-btn-1': () => window.bufferOrCastSkill(1),
        'skill-btn-2': () => window.bufferOrCastSkill(2)
      };
      for (const [id, act] of Object.entries(actions)) {
        const button = $(id);
        button.addEventListener('pointerdown', e => {
          if (st.isModalOpen || e.button !== 0) return;
          e.preventDefault();
          button.setPointerCapture(e.pointerId);
          act();
        });
        button.addEventListener('click', e => {
          if (!st.isModalOpen && e.detail === 0) {
            act();
            st.attackHeld = false;
          }
        });
      }
      $('main-act-btn').addEventListener('lostpointercapture', () => { st.attackHeld = false; });

      window.addEventListener('keydown', (e) => {
        const tag = e.target && e.target.tagName;
        if (tag === 'TEXTAREA' || tag === 'INPUT') {
          if (e.code === 'Escape') window.closeAllModals();
          return;
        }
        if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
        if (st.isModalOpen) {
          if (e.code === 'Escape') {
            const dm = $('gear-detail-modal');
            if (dm && dm.classList.contains('open')) window.closeGearDetailModal();
            else window.closeAllModals();
          } else if ((e.code === 'KeyM' && $('map-modal').classList.contains('open')) ||
                     (e.code === 'KeyT' && $('skill-modal').classList.contains('open')) ||
                     ((e.code === 'KeyB' || e.code === 'KeyI') && $('gear-modal').classList.contains('open'))) {
            window.closeAllModals();
          }
          return;
        }
        if (e.code.startsWith('Arrow')) e.preventDefault();
        st.keys[e.code] = true;
        if (e.code === 'Space') { e.preventDefault(); startAttack(); }
        else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') { e.preventDefault(); window.bufferOrDodge(); }
        else if (e.code === 'KeyA' || e.code === 'Digit1') { e.preventDefault(); window.bufferOrCastSkill(0); }
        else if (e.code === 'KeyS' || e.code === 'Digit2') { e.preventDefault(); window.bufferOrCastSkill(1); }
        else if (e.code === 'KeyD' || e.code === 'Digit3') { e.preventDefault(); window.bufferOrCastSkill(2); }
        else if (e.code === 'KeyQ') window.useEquippedPotion(0);
        else if (e.code === 'KeyE') window.useEquippedPotion(1);
        else if (e.code === 'KeyT') window.openSkillModal();
        else if (e.code === 'KeyB' || e.code === 'KeyI') window.openGearModal();
        else if (e.code === 'KeyM') window.openWorldMap();
      });

      window.addEventListener('keyup', (e) => {
        st.keys[e.code] = false;
        if (e.code === 'Space') st.attackHeld = false;
      });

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
      RPG.input.resetControls = () => {
        st.keys = {};
        st.attackHeld = false;
        RPG.InputBuffer.clear();
        resetJoy();
      };
      window.addEventListener('blur', RPG.input.resetControls);
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) RPG.input.resetControls();
      });
    }
  };
})(window.RPG = window.RPG || {});
