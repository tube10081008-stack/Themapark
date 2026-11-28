// Lightweight Web Audio API Sound Effects for BongPlay 3D Metaverse
(function () {
  class MetaverseSound {
    constructor() {
      this.ctx = null;
      this.muted = false;
    }

    ensure() {
      if (this.muted) return null;
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        this.ctx = new AC();
      }
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return this.ctx;
    }

    toggleMute() {
      this.muted = !this.muted;
      if (!this.muted) this.ensure();
      return this.muted;
    }

    tone(freq, dur = 0.16, type = 'sine', vol = 0.12, delay = 0, endFreq = null) {
      const ctx = this.ensure();
      if (!ctx) return;
      const t = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.03);
    }

    click() {
      this.tone(540, 0.08, 'triangle', 0.1, 0, 720);
    }

    fly() {
      this.tone(392, 0.18, 'sine', 0.09, 0, 659.25);
      this.tone(587.33, 0.2, 'triangle', 0.06, 0.06, 783.99);
    }

    jump(superBounce = false) {
      if (superBounce) {
        this.tone(260, 0.28, 'sine', 0.14, 0, 780);
        this.tone(523.25, 0.22, 'triangle', 0.1, 0.05, 1046.5);
      } else {
        this.tone(260, 0.15, 'sine', 0.11, 0, 520);
      }
    }

    star(idx = 0) {
      const notes = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.5];
      const f = notes[idx % notes.length];
      this.tone(f, 0.18, 'sine', 0.13, 0);
      this.tone(f * 1.5, 0.24, 'triangle', 0.09, 0.05);
    }

    door() {
      this.tone(440, 0.14, 'triangle', 0.1, 0, 587.33);
      this.tone(659.25, 0.22, 'sine', 0.1, 0.08, 880);
    }

    fanfare() {
      const seq = [
        [523.25, 0],
        [659.25, 0.1],
        [783.99, 0.2],
        [1046.5, 0.32],
        [1318.5, 0.44]
      ];
      seq.forEach(([f, d]) => {
        this.tone(f, 0.34, 'triangle', 0.12, d);
        this.tone(f * 0.5, 0.36, 'sine', 0.06, d);
      });
    }
  }

  window.MV_SFX = new MetaverseSound();
})();
