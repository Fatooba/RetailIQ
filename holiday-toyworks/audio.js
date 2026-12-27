/* Procedural retro Web Audio synthesizer for TinselWorks. Zero external assets. */
(function (global) {
  let ctx = null;
  let muted = false;

  function ensureCtx() {
    if (muted) return null;
    if (!ctx) {
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function playTone(freq, endFreq, duration, type, volume, delay) {
    const ac = ensureCtx();
    if (!ac) return;
    const now = ac.currentTime + (delay || 0);
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type || 'square';
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq && endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(volume || 0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  const SFX = {
    isMuted() {
      return muted;
    },
    setMuted(val) {
      muted = !!val;
    },
    toggleMute() {
      muted = !muted;
      if (!muted) this.click();
      return muted;
    },
    click() {
      playTone(440, 260, 0.05, 'triangle', 0.05);
    },
    crank() {
      playTone(260, 420, 0.06, 'square', 0.035);
    },
    coin() {
      playTone(987.77, 987.77, 0.06, 'square', 0.045, 0);
      playTone(1318.51, 1318.51, 0.12, 'square', 0.045, 0.055);
    },
    stamp() {
      playTone(180, 90, 0.07, 'sawtooth', 0.04);
    },
    wrap() {
      playTone(587.33, 880, 0.08, 'triangle', 0.045);
    },
    buy() {
      playTone(330, 440, 0.06, 'square', 0.05, 0);
      playTone(440, 660, 0.09, 'square', 0.05, 0.06);
    },
    quest() {
      playTone(523.25, 523.25, 0.08, 'square', 0.055, 0);
      playTone(659.25, 659.25, 0.08, 'square', 0.055, 0.08);
      playTone(783.99, 783.99, 0.08, 'square', 0.055, 0.16);
      playTone(1046.5, 1046.5, 0.2, 'square', 0.06, 0.24);
    },
    spark() {
      playTone(880, 1760, 0.14, 'triangle', 0.06);
    },
    victory() {
      const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
      const times = [0, 0.11, 0.22, 0.33, 0.48, 0.6];
      notes.forEach((n, idx) => {
        playTone(n, n, idx === notes.length - 1 ? 0.35 : 0.1, 'square', 0.06, times[idx]);
      });
    },
  };

  global.WorkshopAudio = SFX;
})(window);
