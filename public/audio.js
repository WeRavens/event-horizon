// ============================================================================
// EVENT HORIZON — PROCEDURAL COSMIC AUDIO SYNTHESIZER (WEB AUDIO API)
// Zero external MP3s — crisp sci-fi UI clicks, Warp Boosts, Heartbeat Ticks,
// Plasma Supernova Explosion, and subtle optional deep-space ambient pad.
// ============================================================================
(function () {
  let ctx = null;
  let muted = localStorage.getItem("eh_audio_muted") === "1";

  function ensureCtx() {
    if (muted) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    return ctx;
  }

  function playTone(freq, duration, type = "sine", gainVal = 0.08, endFreq = null) {
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainVal, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  window.CosmicAudio = {
    isMuted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      localStorage.setItem("eh_audio_muted", muted ? "1" : "0");
      if (!muted) this.click();
      return muted;
    },
    click() {
      playTone(620, 0.07, "triangle", 0.05, 880);
    },
    lock() {
      playTone(440, 0.12, "sine", 0.07, 660);
      setTimeout(() => playTone(880, 0.14, "triangle", 0.05), 55);
    },
    warp(rarityScore = 50) {
      const base = 260 + Math.min(100, rarityScore) * 3.4;
      playTone(base * 0.6, 0.28, "sawtooth", 0.045, base * 1.6);
      playTone(base, 0.32, "sine", 0.07, base * 1.5);
      if (rarityScore >= 65) {
        setTimeout(() => playTone(base * 1.5, 0.35, "triangle", 0.065, base * 2), 90);
      }
    },
    tick(urgent = false) {
      playTone(urgent ? 940 : 520, 0.055, urgent ? "square" : "sine", urgent ? 0.045 : 0.025);
    },
    error() {
      playTone(210, 0.18, "sawtooth", 0.06, 130);
    },
    explode() {
      const c = ensureCtx();
      if (!c) return;
      // Sub-bass boom
      playTone(135, 0.55, "sawtooth", 0.14, 34);
      playTone(80, 0.65, "sine", 0.16, 24);
      // Short filtered noise burst
      const bufSize = c.sampleRate * 0.32;
      const buf = c.createBuffer(1, bufSize, c.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / bufSize);
      const src = c.createBufferSource();
      src.buffer = buf;
      const filter = c.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(900, c.currentTime);
      filter.frequency.exponentialRampToValueAtTime(120, c.currentTime + 0.32);
      const gain = c.createGain();
      gain.gain.setValueAtTime(0.14, c.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.32);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(c.destination);
      src.start();
    },
    victory() {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        setTimeout(() => playTone(f, 0.32, "triangle", 0.075), i * 110);
      });
    }
  };
})();
