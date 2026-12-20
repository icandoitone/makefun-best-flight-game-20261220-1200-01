'use strict';
/* Aurora Rescue sound: every noise is synthesised with WebAudio —
   rotor chop and turbine whine that follow the collective, a winch
   whir, pickup chimes, warning beeps and a small success fanfare. */
window.AR = window.AR || {};

AR.audio = (() => {
  let ctx = null, master = null, rotorOsc = null, rotorGain = null;
  let noiseGain = null, winchOsc = null, winchGain = null, muted = false;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);

    // Rotor: a low sawtooth chopped by an LFO, plus filtered noise wash.
    rotorOsc = ctx.createOscillator();
    rotorOsc.type = 'sawtooth';
    rotorOsc.frequency.value = 24;
    const chop = ctx.createGain(); chop.gain.value = 0.55;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 13;
    const lfoGain = ctx.createGain(); lfoGain.gain.value = 0.45;
    lfo.connect(lfoGain); lfoGain.connect(chop.gain);
    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass'; lowpass.frequency.value = 420;
    rotorGain = ctx.createGain(); rotorGain.gain.value = 0;
    rotorOsc.connect(chop); chop.connect(lowpass);
    lowpass.connect(rotorGain); rotorGain.connect(master);
    rotorOsc.start(); lfo.start();

    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buf; noise.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass'; band.frequency.value = 900; band.Q.value = 0.6;
    noiseGain = ctx.createGain(); noiseGain.gain.value = 0;
    noise.connect(band); band.connect(noiseGain); noiseGain.connect(master);
    noise.start();

    // Winch: a thin motor whine, silent until the cable runs.
    winchOsc = ctx.createOscillator();
    winchOsc.type = 'triangle'; winchOsc.frequency.value = 620;
    winchGain = ctx.createGain(); winchGain.gain.value = 0;
    winchOsc.connect(winchGain); winchGain.connect(master);
    winchOsc.start();
  }

  function tone(freq, at, dur, type, vol) {
    if (!ctx) return;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    const t = ctx.currentTime + at;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol || 0.18, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.05);
  }

  return {
    unlock: ensure,
    setMuted(m) { muted = m; if (master) master.gain.value = m ? 0 : 0.5; },
    isMuted: () => muted,
    // collective 0..1, speed m/s, winching bool — called every frame.
    update(collective, speed, winching, running) {
      if (!ctx) return;
      const t = ctx.currentTime;
      const lift = running ? 0.25 + collective * 0.75 : 0;
      rotorGain.gain.setTargetAtTime(0.16 * lift, t, 0.1);
      rotorOsc.frequency.setTargetAtTime(17 + collective * 13, t, 0.1);
      noiseGain.gain.setTargetAtTime(0.02 + Math.min(0.09, speed * 0.0016) * lift, t, 0.15);
      winchGain.gain.setTargetAtTime(winching ? 0.05 : 0, t, 0.08);
      if (winching) winchOsc.frequency.setTargetAtTime(560 + Math.sin(t * 7) * 60, t, 0.05);
    },
    chime() { tone(880, 0, 0.35); tone(1318, 0.12, 0.5); },
    delivered() { tone(659, 0, 0.3); tone(880, 0.14, 0.3); tone(1175, 0.28, 0.55); },
    beep() { tone(1560, 0, 0.12, 'square', 0.07); },
    thud() { tone(58, 0, 0.4, 'sine', 0.4); tone(41, 0.03, 0.55, 'sine', 0.35); },
    fanfare() {
      [523, 659, 784, 1047, 784, 1047].forEach((f, i) =>
        tone(f, i * 0.16, i === 5 ? 0.9 : 0.34, 'triangle', 0.22));
    },
    sadTrombone() { [392, 370, 349, 311].forEach((f, i) => tone(f, i * 0.34, 0.4, 'sawtooth', 0.08)); },
  };
})();
