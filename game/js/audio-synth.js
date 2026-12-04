/* Perihelion Drift — all sound is synthesized with WebAudio.
   No audio files: a slow ambient pad, thrust noise, scan pings and
   discovery chords are built from oscillators and filtered noise.
   Starts on the first user gesture; M mutes. */
window.PD = window.PD || {};

PD.Audio = (function () {
  'use strict';
  var ctx = null, master = null, thrustGain = null, muted = false;

  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.55;
    master.connect(ctx.destination);
    startPad();
    startThrustLoop();
  }

  /* Slow two-oscillator pad with a breathing filter — deep-space hum. */
  function startPad() {
    var g = ctx.createGain(); g.gain.value = 0.05;
    var f = ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = 420; f.Q.value = 2;
    [110, 164.8, 220.5].forEach(function (freq, i) {
      var o = ctx.createOscillator();
      o.type = i === 2 ? 'triangle' : 'sine';
      o.frequency.value = freq;
      o.detune.value = (i - 1) * 4;
      o.connect(f); o.start();
    });
    var lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
    var lfoG = ctx.createGain(); lfoG.gain.value = 180;
    lfo.connect(lfoG); lfoG.connect(f.frequency); lfo.start();
    f.connect(g); g.connect(master);
  }

  /* Looping filtered noise whose gain follows the burn. */
  function startThrustLoop() {
    var len = ctx.sampleRate * 2;
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    var src = ctx.createBufferSource();
    src.buffer = buf; src.loop = true;
    var f = ctx.createBiquadFilter();
    f.type = 'bandpass'; f.frequency.value = 640; f.Q.value = 0.7;
    thrustGain = ctx.createGain(); thrustGain.gain.value = 0;
    src.connect(f); f.connect(thrustGain); thrustGain.connect(master);
    src.start();
  }

  function setThrust(on) {
    if (!ctx || !thrustGain) return;
    thrustGain.gain.setTargetAtTime(on ? 0.16 : 0, ctx.currentTime, 0.08);
  }

  function tone(freq, dur, type, vol, delay, glideTo) {
    if (!ctx) return;
    var t0 = ctx.currentTime + (delay || 0);
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t0);
    if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol || 0.18, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(master);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }

  return {
    init: init,
    setThrust: setThrust,
    toggleMute: function () {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.55;
      return muted;
    },
    isMuted: function () { return muted; },
    lock: function () { tone(880, 0.12, 'sine', 0.12); tone(1320, 0.16, 'sine', 0.10, 0.07); },
    scanStart: function () { tone(520, 0.5, 'sine', 0.10, 0, 1040); },
    scanTick: function (p) { tone(700 + p * 700, 0.09, 'sine', 0.07); },
    discovery: function () {
      /* Layered: sub thump, rising arpeggio, high shimmer tail. */
      tone(130.8, 0.8, 'sine', 0.22);
      [523.3, 659.3, 784, 1046.5].forEach(function (f, i) {
        tone(f, 0.9, 'triangle', 0.16, i * 0.11);
      });
      tone(2093, 1.4, 'sine', 0.05, 0.42);
      tone(1568, 1.1, 'sine', 0.06, 0.30);
    },
    anomaly: function () {
      tone(392, 1.2, 'sine', 0.16, 0, 587.3);
      tone(587.3, 1.4, 'sine', 0.13, 0.35, 880);
    },
    mined: function () { tone(340, 0.18, 'square', 0.06); tone(510, 0.28, 'triangle', 0.14, 0.08); },
    alarm: function () { tone(220, 0.35, 'sawtooth', 0.10); tone(220, 0.35, 'sawtooth', 0.10, 0.4); },
    slingshot: function () { tone(300, 0.7, 'sine', 0.12, 0, 900); },
    win: function () {
      [392, 523.3, 659.3, 784, 1046.5, 1318.5].forEach(function (f, i) {
        tone(f, 1.3, 'triangle', 0.17, i * 0.16);
      });
    },
    crash: function () {
      tone(160, 1.1, 'sawtooth', 0.20, 0, 38);
      tone(90, 1.4, 'square', 0.12, 0.05, 30);
    }
  };
})();
