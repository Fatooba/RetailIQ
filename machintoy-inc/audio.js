// Retro 8-bit Chiptune Sound Effects via Web Audio API (no external audio files)

(function () {
  let ctx = null;
  let muted = false;

  function ensureCtx() {
    if (!ctx && (window.AudioContext || window.webkitAudioContext)) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      ctx = new AudioCtx();
    }
    if (ctx && ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function tone(freq, duration = 0.08, type = "square", volume = 0.08, slideTo = null) {
    if (muted) return;
    const ac = ensureCtx();
    if (!ac) return;
    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), now + duration);
    }
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  window.RetroAudio = {
    setMuted(val) {
      muted = !!val;
    },
    isMuted() {
      return muted;
    },
    playCoin() {
      tone(987.77, 0.06, "square", 0.06);
      setTimeout(() => tone(1318.51, 0.11, "square", 0.06), 55);
    },
    playUpgrade() {
      tone(523.25, 0.06, "square", 0.06);
      setTimeout(() => tone(659.25, 0.06, "square", 0.06), 55);
      setTimeout(() => tone(783.99, 0.1, "square", 0.07), 110);
    },
    playClick() {
      tone(420, 0.04, "triangle", 0.07, 680);
    },
    playCrate() {
      tone(440, 0.07, "square", 0.07);
      setTimeout(() => tone(554, 0.07, "square", 0.07), 60);
      setTimeout(() => tone(659, 0.07, "square", 0.07), 120);
      setTimeout(() => tone(880, 0.14, "square", 0.08), 180);
    },
    playSell() {
      tone(740, 0.04, "triangle", 0.04, 980);
    },
    playPrestige() {
      const notes = [523, 659, 784, 1046, 1318];
      notes.forEach((n, i) => {
        setTimeout(() => tone(n, 0.12, "square", 0.08), i * 80);
      });
    },
  };
})();
