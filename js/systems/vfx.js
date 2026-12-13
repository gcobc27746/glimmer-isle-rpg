(function (RPG) {
  'use strict';

  // 打擊手感（頓幀、Trauma 震動、面積守恆形變、跳字、粒子與 Toast）
  function triggerHitStop(sec) {
    if (sec <= 0) return;
    const c = Math.min(0.12, sec);
    if (c > RPG.state.hitStopTimer) RPG.state.hitStopTimer = c;
  }

  function addTrauma(amount) {
    const st = RPG.state;
    if (!st.a11y.screenShake) return;
    st.camera.trauma = Math.min(1.0, st.camera.trauma + amount * (st.a11y.reducedMotion ? 0.3 : 1.0));
  }

  function applySquashStretch(ent, targetSX) {
    if (!ent) return;
    const sx = RPG.state.a11y.reducedMotion ? (1 + (targetSX - 1) * 0.25) : targetSX;
    ent.scaleX = Math.max(0.55, Math.min(1.65, sx));
    ent.scaleY = 1 / ent.scaleX;
  }

  function releasePendingKnockbacks() {
    RPG.world.getActiveChunks(2).forEach(ch => ch.enemies.forEach(e => {
      if (e.pendingKbX || e.pendingKbY) {
        e.knockX += e.pendingKbX;
        e.knockY += e.pendingKbY;
        e.pendingKbX = 0;
        e.pendingKbY = 0;
      }
    }));
  }

  function spawnParticles(x, y, color, count) {
    const particles = RPG.state.particles;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, spd = 45 + Math.random() * 130;
      particles.push({ x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, r: 2.5 + Math.random() * 2.5, color, life: 0.35, maxLife: 0.35, star: false });
    }
  }

  function spawnStarburst(x, y, count) {
    const particles = RPG.state.particles;
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 / count) * i, spd = 95 + Math.random() * 90;
      particles.push({ x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, r: 5.5, color: i % 2 ? '#fff' : '#fde047', life: 0.38, maxLife: 0.38, star: true });
    }
  }

  function spawnFloat(x, y, text, color, opts) {
    const st = RPG.state;
    const o = opts || {};
    const dir = st.frameFloatCount % 2 === 0 ? 1 : -1;
    const off = st.frameFloatCount > 0 ? dir * Math.min(24, Math.ceil(st.frameFloatCount / 2) * 8) : 0;
    st.frameFloatCount++;
    st.floatingTexts.push({
      x: x + off, y, text,
      color: o.isHeal ? '#4ade80' : (color || '#fff'),
      vy: o.isHeal ? -22 : (o.isCrit ? -44 : -34),
      scale: o.isCrit ? 1.3 : 1.0,
      life: o.isHeal ? 1.0 : 0.85, maxLife: o.isHeal ? 1.0 : 0.85
    });
  }

  function addShockwave(x, y, maxR, color, lw, opts) {
    const o = opts || {};
    const dur = o.duration || 0.3;
    const implode = !!o.implode;
    RPG.state.shockwaves.push({
      x, y,
      r: implode ? maxR : 10,
      maxR, color,
      lw: lw || 5,
      life: dur, maxLife: dur,
      implode
    });
  }

  function showToast(msg, color) {
    const box = RPG.$('toast-box');
    if (!box) return;
    const el = document.createElement('div');
    el.className = 'toast-item';
    if (color) el.style.color = color;
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 2600);
  }

  RPG.vfx = {
    triggerHitStop,
    addTrauma,
    applySquashStretch,
    releasePendingKnockbacks,
    spawnParticles,
    spawnStarburst,
    spawnFloat,
    addShockwave,
    showToast
  };
})(window.RPG = window.RPG || {});
