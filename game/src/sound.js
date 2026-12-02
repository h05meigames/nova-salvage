// NOVA SALVAGE — synthesised sound effects.
//
// No audio files: every effect is a short WebAudio oscillator or noise
// burst built on the fly. The context is created lazily on the first
// sound (browsers require a user gesture), and every call is guarded so
// a missing or blocked AudioContext can never break the game.

export class Sfx {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
  }

  // Create the context on demand; safe to call before any gesture.
  ensure() {
    if (this.ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.22;
      this.master.connect(this.ctx.destination);
      return true;
    } catch (_err) {
      this.ctx = null;
      return false;
    }
  }

  unlock() {
    if (this.ensure() && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.22;
    return this.muted;
  }

  // A pitched blip that slides from `from` Hz to `to` Hz.
  tone(from, to, seconds, kind, loudness) {
    if (this.muted || !this.ensure()) return;
    try {
      const t0 = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = kind || 'square';
      osc.frequency.setValueAtTime(Math.max(20, from), t0);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + seconds);
      gain.gain.setValueAtTime(loudness || 0.5, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(t0);
      osc.stop(t0 + seconds + 0.02);
    } catch (_err) {
      /* sound is cosmetic; never let it throw */
    }
  }

  // A burst of filtered noise, for cracks, blasts and hits.
  noise(seconds, cutoff, loudness) {
    if (this.muted || !this.ensure()) return;
    try {
      const t0 = this.ctx.currentTime;
      const len = Math.max(1, Math.floor(this.ctx.sampleRate * seconds));
      const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = cutoff || 1200;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(loudness || 0.5, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
      src.start(t0);
    } catch (_err) {
      /* sound is cosmetic; never let it throw */
    }
  }

  shoot() {
    this.tone(920, 340, 0.09, 'square', 0.28);
  }

  crack() {
    this.noise(0.14, 2600, 0.5);
    this.tone(420, 140, 0.12, 'triangle', 0.35);
  }

  catchCore(danger) {
    // A rising two-note chime; the danger catch rings a third higher.
    this.tone(danger ? 990 : 660, danger ? 990 : 660, 0.07, 'sine', 0.5);
    setTimeout(() => this.tone(danger ? 1480 : 990, danger ? 1480 : 990, 0.1, 'sine', 0.5), 60);
  }

  loseCore() {
    this.tone(300, 130, 0.22, 'sawtooth', 0.3);
  }

  blast() {
    this.noise(0.5, 700, 0.8);
    this.tone(160, 38, 0.45, 'sawtooth', 0.55);
  }

  powerUp() {
    this.tone(520, 520, 0.08, 'sine', 0.5);
    setTimeout(() => this.tone(780, 780, 0.08, 'sine', 0.5), 70);
    setTimeout(() => this.tone(1040, 1040, 0.14, 'sine', 0.5), 140);
  }

  hit() {
    this.noise(0.3, 900, 0.7);
    this.tone(220, 55, 0.3, 'sawtooth', 0.6);
  }

  shieldBlock() {
    this.tone(1180, 880, 0.16, 'triangle', 0.5);
  }

  waveHorn() {
    this.tone(392, 392, 0.12, 'triangle', 0.4);
    setTimeout(() => this.tone(523, 523, 0.18, 'triangle', 0.4), 110);
  }

  gameOver() {
    const notes = [392, 330, 262, 196];
    notes.forEach((n, i) => setTimeout(() => this.tone(n, n, 0.24, 'triangle', 0.45), i * 170));
  }
}
