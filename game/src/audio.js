// WORDGRAFT — sound: tiny Web Audio synth, no audio files.
// Pitch rises with the chain step; shatter plays a bright chord.

export function createAudio() {
  let ac = null;
  let muted = false;
  let master = null;

  function ensure() {
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ac = new AC();
      master = ac.createGain();
      master.gain.value = 0.16;
      master.connect(ac.destination);
    }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  }

  function tone(freq, dur, type, vol, when = 0) {
    if (muted) return;
    const c = ensure();
    if (!c) return;
    const t0 = c.currentTime + when;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    g.connect(master);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  }

  return {
    /** Rising blip for a morph; `step` is the 1-based chain step. */
    morph(step) {
      const base = 440 * Math.pow(1.122, Math.min(step - 1, 6));
      tone(base, 0.12, 'triangle', 0.9);
      tone(base * 1.5, 0.10, 'sine', 0.5, 0.03);
    },
    shatter() {
      [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.5, 'triangle', 0.8, i * 0.05));
      tone(1568, 0.4, 'sine', 0.4, 0.2);
    },
    error() {
      tone(140, 0.16, 'sawtooth', 0.5);
      tone(110, 0.18, 'sawtooth', 0.5, 0.08);
    },
    click() {
      tone(660, 0.05, 'square', 0.35);
    },
    turn() {
      tone(330, 0.10, 'sine', 0.5);
      tone(495, 0.12, 'sine', 0.5, 0.07);
    },
    victory() {
      [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.35, 'triangle', 0.7, i * 0.09));
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() {
      return muted;
    },
  };
}
