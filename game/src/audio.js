// Synthesised sound: every effect is an oscillator (or a short noise burst)
// shaped by an envelope, so the game ships no audio files and plays with no
// network request. The context is created on the first user gesture; until
// then every call is a no-op.
const NOTE = { C4: 261.63, D4: 293.66, E4: 329.63, G4: 392.0, A4: 440.0, C5: 523.25, E5: 659.25, G5: 783.99 };

export function makeAudio() {
  let ctx = null;
  let master = null;
  let muted = false;

  function ensure() {
    if (ctx) return ctx;
    const AC = window.AudioContext ?? window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.35;
    master.connect(ctx.destination);
    return ctx;
  }

  /** Call from any user gesture (key, click) so the browser lets sound start. */
  function unlock() {
    const c = ensure();
    if (c && c.state === 'suspended') void c.resume();
  }

  function tone(freq, seconds, type, volume, slideTo) {
    if (muted) return;
    const c = ensure();
    if (!c || !master) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + seconds);
    }
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
    osc.connect(gain);
    gain.connect(master);
    osc.start(now);
    osc.stop(now + seconds + 0.02);
  }

  function noise(seconds, volume, cutoff) {
    if (muted) return;
    const c = ensure();
    if (!c || !master) return;
    const now = c.currentTime;
    const length = Math.max(1, Math.floor(c.sampleRate * seconds));
    const buffer = c.createBuffer(1, length, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    }
    const source = c.createBufferSource();
    source.buffer = buffer;
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    const gain = c.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(now);
  }

  function arpeggio(notes, stepSeconds, type, volume) {
    notes.forEach((freq, i) => {
      setTimeout(() => tone(freq, 0.16, type, volume), i * stepSeconds * 1000);
    });
  }

  return {
    unlock,
    get muted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    shoot() {
      tone(880, 0.09, 'square', 0.12, 220);
    },
    crack() {
      noise(0.12, 0.25, 2400);
      tone(180, 0.1, 'triangle', 0.18, 70);
    },
    catchCore(danger) {
      if (danger) arpeggio([NOTE.C5, NOTE.E5, NOTE.G5, NOTE.C5 * 2], 0.05, 'sine', 0.22);
      else tone(660, 0.12, 'sine', 0.2, 990);
    },
    lostCore() {
      tone(220, 0.18, 'sawtooth', 0.1, 110);
    },
    hit() {
      noise(0.35, 0.4, 900);
      tone(140, 0.35, 'sawtooth', 0.25, 40);
    },
    blast() {
      noise(0.5, 0.45, 1400);
      tone(90, 0.4, 'sine', 0.3, 30);
    },
    powerup() {
      arpeggio([NOTE.C4, NOTE.E4, NOTE.G4, NOTE.C5], 0.06, 'triangle', 0.2);
    },
    waveStart() {
      arpeggio([NOTE.G4, NOTE.C5, NOTE.E5], 0.09, 'square', 0.12);
    },
    gameOver() {
      arpeggio([NOTE.E5, NOTE.D4, NOTE.C4, NOTE.C4 / 2], 0.22, 'triangle', 0.22);
    },
  };
}
