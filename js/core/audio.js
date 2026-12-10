(function (RPG) {
  'use strict';

  // Web Audio API 抗聽覺疲勞合成音效
  RPG.SoundFX = {
    ctx: null,
    muted: false,
    hitCombo: 0,
    hitTimer: 0,
    coinCombo: 0,
    coinTimer: 0,

    init() {
      try {
        if (!this.ctx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (AC) this.ctx = new AC();
        }
        if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
      } catch (e) {}
    },

    tick(dt) {
      if (this.hitTimer > 0) { this.hitTimer -= dt; if (this.hitTimer <= 0) this.hitCombo = 0; }
      if (this.coinTimer > 0) { this.coinTimer -= dt; if (this.coinTimer <= 0) this.coinCombo = 0; }
    },

    play(type) {
      if (this.muted) return;
      this.init();
      if (!this.ctx) return;
      try {
        const now = this.ctx.currentTime;
        const randPitch = 0.95 + Math.random() * 0.10;
        const randVol = Math.pow(10, (Math.random() * 3.0 - 1.5) / 20);
        let comboPitch = 1.0;
        if (type === 'hit') { comboPitch = Math.pow(1.06, Math.min(10, this.hitCombo++)); this.hitTimer = 1.2; }
        else if (type === 'coin') { comboPitch = Math.pow(1.06, Math.min(10, this.coinCombo++)); this.coinTimer = 1.6; }
        const pm = randPitch * comboPitch;

        const tone = (osc, f1, f2, dur, vol, del) => {
          const o = this.ctx.createOscillator(), g = this.ctx.createGain();
          o.type = osc; o.connect(g); g.connect(this.ctx.destination);
          o.frequency.setValueAtTime(Math.max(25, f1 * pm), now + (del || 0));
          if (f2 !== f1) o.frequency.exponentialRampToValueAtTime(Math.max(25, f2 * pm), now + (del || 0) + dur);
          g.gain.setValueAtTime(Math.max(0.004, vol * randVol), now + (del || 0));
          g.gain.exponentialRampToValueAtTime(0.003, now + (del || 0) + dur);
          o.start(now + (del || 0)); o.stop(now + (del || 0) + dur);
        };

        if (type === 'sword') tone('triangle', 420, 120, 0.09, 0.12, 0);
        else if (type === 'heavy_sword') { tone('sawtooth', 310, 85, 0.14, 0.15, 0); tone('triangle', 520, 140, 0.12, 0.12, 0); }
        else if (type === 'dodge') tone('sine', 280, 560, 0.11, 0.08, 0);
        else if (type === 'telegraph') tone('sine', 520, 780, 0.12, 0.055, 0);
        else if (type === 'stagger') { tone('sawtooth', 220, 55, 0.25, 0.18, 0); tone('square', 440, 110, 0.22, 0.14, 0.03); }
        else if (type === 'step') tone('triangle', 120, 75, 0.04, 0.032, 0);
        else if (type === 'ui') tone('sine', 640, 820, 0.05, 0.05, 0);
        else if (type === 'hit') tone('square', 175, 62, 0.08, 0.11, 0);
        else if (type === 'crit') { tone('square', 260, 95, 0.1, 0.14, 0); tone('triangle', 740, 1180, 0.11, 0.11, 0.02); }
        else if (type === 'hurt') tone('sawtooth', 140, 60, 0.15, 0.14, 0);
        else if (type === 'coin') { tone('sine', 987, 987, 0.06, 0.09, 0); tone('sine', 1318, 1318, 0.12, 0.09, 0.05); }
        else if (type === 'heal') tone('sine', 380, 760, 0.2, 0.1, 0);
        else if (type === 'fire') tone('sawtooth', 260, 70, 0.2, 0.13, 0);
        else if (type === 'ice') tone('sine', 860, 410, 0.17, 0.1, 0);
        else if (type === 'thunder') { tone('square', 660, 110, 0.14, 0.12, 0); tone('sawtooth', 230, 60, 0.16, 0.1, 0.04); }
        else if (type === 'levelup') [440, 554, 659, 880].forEach((f, i) => tone('sine', f, f, 0.2, 0.12, i * 0.06));
      } catch (e) {}
    }
  };
})(window.RPG = window.RPG || {});
