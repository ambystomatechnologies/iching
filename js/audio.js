/**
 * Motor de Audio Místico Tibetano y Chino Tradicional (Web Audio API)
 * Mezcla masterizada con presencia clara y cálida tanto en celular como en PC:
 *  - Inicio automático al entrar (con desbloqueo instantáneo al primer toque en móviles)
 *  - Cuencos tibetanos de bronce (parciales armónicos reales con batimiento binaural y reverberación de templo)
 *  - Guqin / Guzheng de cuerdas de seda en escala pentatónica tradicional china (Gong en Re)
 *  - Flauta Xiao de bambú y efectos orgánicos de agua, bronce antiguo y varillas
 */
class MysticalAudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.reverbNode = null;

    this.musicMuted = false; // Controlado por el ícono de instrumento chino en el header
    this.isAmbientPlaying = false;
    this.pendingAutoStart = false;
    this.unlockBound = false;
    this.volume = 0.96;
    this.musicTimer = null;
    this.bowlTimer = null;
    this.droneNodes = [];
    this.stepIndex = 0;

    // Registro medio-cálido pentatónico tradicional chino (D Gong) claramente audible en altavoces de celular
    this.guqinScale = [
      220.00, // A3
      246.94, // B3
      293.66, // D4
      329.63, // E4
      369.99, // F#4
      440.00, // A4
      493.88, // B4
      587.33, // D5
      659.25, // E5
      739.99  // F#5
    ];

    // Cuencos tibetanos en registro cálido y presente en cualquier altavoz
    this.tibetanBowls = [220.00, 293.66, 329.63, 392.00, 440.00];
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();

    // Compresor/limitador suave para volumen pleno y limpio sin distorsión
    const limiter = this.ctx.createDynamicsCompressor();
    limiter.threshold.value = -8;
    limiter.knee.value = 12;
    limiter.ratio.value = 3.5;

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.volume;

    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = this.musicMuted ? 0 : 0.94;

    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = 1.0;

    // Reverberación cálida de monasterio tibetano (3.8 segundos)
    this.reverbNode = this._createTempleReverb(3.8, 2.2);
    const wetGain = this.ctx.createGain();
    wetGain.gain.value = 0.56;

    const wetFilter = this.ctx.createBiquadFilter();
    wetFilter.type = "lowpass";
    wetFilter.frequency.value = 2400;

    this.musicGain.connect(this.masterGain);
    this.musicGain.connect(this.reverbNode);
    this.sfxGain.connect(this.masterGain);
    this.sfxGain.connect(this.reverbNode);

    this.reverbNode.connect(wetFilter);
    wetFilter.connect(wetGain);
    wetGain.connect(this.masterGain);

    this.masterGain.connect(limiter);
    limiter.connect(this.ctx.destination);
  }

  _createTempleReverb(duration, decay) {
    const rate = this.ctx.sampleRate;
    const len = Math.floor(rate * duration);
    const buf = this.ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.1 * white) / 1.1;
        const env = Math.pow(1 - i / len, decay);
        data[i] = last * env * 1.65;
      }
    }
    const conv = this.ctx.createConvolver();
    conv.buffer = buf;
    return conv;
  }

  /**
   * Intenta iniciar la música automáticamente al abrir la app.
   * En navegadores que permiten autoplay suena al instante; en móviles con restricción
   * de autoplay (Chrome/Safari) se desbloquea automáticamente al primer toque en cualquier lugar.
   */
  tryAutoStart() {
    if (this.musicMuted) return;
    this.init();
    if (!this.ctx) return;

    const launchNow = () => {
      if (this.musicMuted || this.isAmbientPlaying) return;
      if (this.ctx && this.ctx.state === "running") {
        this.pendingAutoStart = false;
        this._removeUnlockListeners();
        this.startAmbient();
      }
    };

    if (this.ctx.state === "running") {
      launchNow();
      return;
    }

    this.pendingAutoStart = true;
    this._bindUnlockListeners(launchNow);
    this.ctx.resume().then(launchNow).catch(() => {});
  }

  _bindUnlockListeners(onUnlocked) {
    if (this.unlockBound) return;
    this.unlockBound = true;

    this._unlockHandler = (ev) => {
      if (ev && ev.target && ev.target.closest && ev.target.closest("#btn-toggle-music")) {
        return;
      }
      if (this.musicMuted) {
        this._removeUnlockListeners();
        return;
      }
      this.init();
      if (!this.ctx) return;
      if (this.ctx.state === "running") {
        onUnlocked();
      } else {
        this.ctx.resume().then(onUnlocked).catch(() => {});
      }
    };

    ["pointerdown", "touchstart", "click", "keydown"].forEach((evt) => {
      window.addEventListener(evt, this._unlockHandler, { capture: true, passive: true });
    });
  }

  _removeUnlockListeners() {
    if (!this.unlockBound || !this._unlockHandler) return;
    this.unlockBound = false;
    ["pointerdown", "touchstart", "click", "keydown"].forEach((evt) => {
      window.removeEventListener(evt, this._unlockHandler, { capture: true });
    });
    this._unlockHandler = null;
  }

  /**
   * Silencia o reactiva únicamente la música tradicional de fondo (ícono del instrumento chino).
   */
  toggleMusic() {
    this.init();
    this.musicMuted = !this.musicMuted;
    if (this.musicMuted) {
      this.pendingAutoStart = false;
      this._removeUnlockListeners();
    }
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(this.musicMuted ? 0 : 0.94, this.ctx.currentTime, 0.22);
    }
    if (!this.musicMuted && !this.isAmbientPlaying) {
      if (this.ctx && this.ctx.state === "running") {
        this.startAmbient();
      } else if (this.ctx) {
        this.ctx.resume().then(() => {
          if (!this.musicMuted && !this.isAmbientPlaying) this.startAmbient();
        }).catch(() => {});
      }
    }
    return !this.musicMuted;
  }

  isMusicActive() {
    return !this.musicMuted;
  }

  startAmbient() {
    this.init();
    if (!this.ctx || this.isAmbientPlaying || this.musicMuted) return;
    if (this.ctx.state !== "running") {
      this.tryAutoStart();
      return;
    }
    this.isAmbientPlaying = true;
    this._startOmDrone();

    // Bienvenida inmediata y claramente audible: cuenco tibetano + arpegio suave de Guqin
    this._playTibetanBowl(293.66, 0.34, 9.2, this.musicGain, 0.18);
    setTimeout(() => {
      if (this.isAmbientPlaying && !this.musicMuted) {
        this._playGuqinSilkPluck(440.0, 0.28, 5.2, true);
      }
    }, 450);
    setTimeout(() => {
      if (this.isAmbientPlaying && !this.musicMuted) {
        this._playGuqinSilkPluck(587.33, 0.24, 5.0, false);
      }
    }, 1150);

    this.bowlTimer = setTimeout(() => this._scheduleTibetanBowl(), 6800);
    this.musicTimer = setTimeout(() => this._scheduleGuqinPhrase(), 2400);
  }

  stopAmbient() {
    this.isAmbientPlaying = false;
    clearTimeout(this.musicTimer);
    clearTimeout(this.bowlTimer);
    this.droneNodes.forEach((n) => {
      try { n.stop(); } catch (_) {}
    });
    this.droneNodes = [];
  }

  /**
   * Colchón armónico tibetano cálido y presente (con armónicos medios claros en celular)
   */
  _startOmDrone() {
    if (!this.ctx) return;
    const layers = [
      { f: 146.83, a: 0.095, lfo: 0.05 },  // D3
      { f: 147.45, a: 0.065, lfo: 0.062 }, // batimiento binaural tibetano
      { f: 220.00, a: 0.085, lfo: 0.044 }, // A3 (quinta justa muy clara en celular)
      { f: 293.66, a: 0.055, lfo: 0.072 }  // D4 luminoso
    ];
    layers.forEach((ly) => {
      const osc = this.ctx.createOscillator();
      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      const g = this.ctx.createGain();
      const lp = this.ctx.createBiquadFilter();

      osc.type = "sine";
      osc.frequency.value = ly.f;

      lp.type = "lowpass";
      lp.frequency.value = 720;

      g.gain.value = ly.a;
      lfo.type = "sine";
      lfo.frequency.value = ly.lfo;
      lfoGain.gain.value = ly.a * 0.42;

      lfo.connect(lfoGain);
      lfoGain.connect(g.gain);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.musicGain);

      osc.start();
      lfo.start();
      this.droneNodes.push(osc, lfo);
    });
  }

  /**
   * Cuenco Tibetano de bronce auténtico con presencia plena y resonancia cálida.
   */
  _playTibetanBowl(baseFreq, gainScale = 0.28, duration = 9.0, destination = null, softAttack = 0.28) {
    if (!this.ctx) return;
    const dest = destination || this.musicGain;
    const now = this.ctx.currentTime;

    const partials = [
      { ratio: 1.0,   detuneHz: 0.0,  amp: 1.00, dur: duration },
      { ratio: 1.0,   detuneHz: 0.95, amp: 0.60, dur: duration * 0.92 },
      { ratio: 2.756, detuneHz: 0.0,  amp: 0.34, dur: duration * 0.65 },
      { ratio: 2.756, detuneHz: 1.5,  amp: 0.20, dur: duration * 0.56 },
      { ratio: 5.404, detuneHz: 0.0,  amp: 0.08, dur: duration * 0.30 }
    ];

    const lp = this.ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(Math.min(2800, baseFreq * 7.2), now);
    lp.frequency.exponentialRampToValueAtTime(Math.max(480, baseFreq * 2.4), now + duration * 0.72);
    lp.connect(dest);

    partials.forEach((p) => {
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(baseFreq * p.ratio + p.detuneHz, now);

      const peak = gainScale * p.amp;
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(peak, now + softAttack);
      env.gain.exponentialRampToValueAtTime(peak * 0.42, now + p.dur * 0.35);
      env.gain.exponentialRampToValueAtTime(0.0001, now + p.dur);

      osc.connect(env);
      env.connect(lp);
      osc.start(now);
      osc.stop(now + p.dur + 0.12);
    });
  }

  /**
   * Cuerda de seda de Guqin / Guzheng tradicional (cálida, clara y presente).
   */
  _playGuqinSilkPluck(freq, amp = 0.28, duration = 5.2, slide = false) {
    if (!this.ctx || this.musicMuted) return;
    const now = this.ctx.currentTime;

    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(Math.min(2450, freq * 4.6), now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(380, freq * 1.45), now + duration * 0.72);
    filter.connect(this.musicGain);

    const harmonics = [
      { mult: 1, gain: 1.00 },
      { mult: 2, gain: 0.36 },
      { mult: 3, gain: 0.14 },
      { mult: 4, gain: 0.05 }
    ];

    harmonics.forEach((h) => {
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = "sine";

      const targetF = freq * h.mult;
      if (slide) {
        osc.frequency.setValueAtTime(targetF * 0.945, now);
        osc.frequency.exponentialRampToValueAtTime(targetF, now + 0.22);
      } else {
        osc.frequency.setValueAtTime(targetF, now);
      }

      const peak = amp * h.gain;
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(peak, now + 0.025);
      env.gain.exponentialRampToValueAtTime(peak * 0.34, now + 0.78);
      env.gain.exponentialRampToValueAtTime(0.0001, now + duration / Math.sqrt(h.mult));

      osc.connect(env);
      env.connect(filter);
      osc.start(now);
      osc.stop(now + duration + 0.1);
    });
  }

  /**
   * Flauta Xiao china de bambú (cálida, melodiosa y claramente audible)
   */
  _playXiaoFlute(freq, duration = 5.0, amp = 0.13) {
    if (!this.ctx || this.musicMuted) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const vib = this.ctx.createOscillator();
    const vibGain = this.ctx.createGain();
    const env = this.ctx.createGain();
    const lp = this.ctx.createBiquadFilter();

    osc.type = "sine";
    osc.frequency.setValueAtTime(freq * 0.985, now);
    osc.frequency.exponentialRampToValueAtTime(freq, now + 0.45);

    osc2.type = "sine";
    osc2.frequency.setValueAtTime(freq * 2, now);
    const g2 = this.ctx.createGain();
    g2.gain.value = 0.18;

    vib.type = "sine";
    vib.frequency.value = 4.1;
    vibGain.gain.value = freq * 0.007;
    vib.connect(vibGain);
    vibGain.connect(osc.frequency);

    lp.type = "lowpass";
    lp.frequency.value = 1450;

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(amp, now + 1.1);
    env.gain.linearRampToValueAtTime(amp * 0.78, now + duration - 1.2);
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(lp);
    osc2.connect(g2);
    g2.connect(lp);
    lp.connect(env);
    env.connect(this.musicGain);

    osc.start(now);
    osc2.start(now);
    vib.start(now);
    osc.stop(now + duration + 0.1);
    osc2.stop(now + duration + 0.1);
    vib.stop(now + duration + 0.1);
  }

  _scheduleTibetanBowl() {
    if (!this.isAmbientPlaying) return;
    if (!this.musicMuted) {
      const f = this.tibetanBowls[Math.floor(Math.random() * this.tibetanBowls.length)];
      this._playTibetanBowl(f, 0.27, 9.8, this.musicGain, 0.45);
    }
    this.bowlTimer = setTimeout(() => this._scheduleTibetanBowl(), 7200 + Math.random() * 4800);
  }

  _scheduleGuqinPhrase() {
    if (!this.isAmbientPlaying) return;
    const phrases = [
      [2, 5, 7, 6, 4, 2],
      [7, 8, 9, 7, 5, 6],
      [4, 5, 7, 5, 3, 2],
      [0, 2, 4, 5, 7, 5]
    ];
    const phrase = phrases[Math.floor(this.stepIndex / 6) % phrases.length];
    const note = this.guqinScale[phrase[this.stepIndex % 6]];

    if (!this.musicMuted) {
      this._playGuqinSilkPluck(note, 0.26, 5.2, Math.random() < 0.42);

      // Acompañamiento suave en registro grave cada 3 notas
      if (this.stepIndex % 3 === 0) {
        const bass = this.guqinScale[phrase[this.stepIndex % 6] % 4];
        setTimeout(() => {
          if (this.isAmbientPlaying && !this.musicMuted) {
            this._playGuqinSilkPluck(bass, 0.18, 5.6, false);
          }
        }, 360);
      }

      // Flauta Xiao tradicional cada 5 pasos
      if (this.stepIndex % 5 === 2) {
        setTimeout(() => {
          if (this.isAmbientPlaying && !this.musicMuted) {
            this._playXiaoFlute(note, 4.8, 0.125);
          }
        }, 700);
      }
    }

    this.stepIndex++;
    this.musicTimer = setTimeout(() => this._scheduleGuqinPhrase(), 2000 + Math.random() * 1400);
  }

  /* =========================================================================
     EFECTOS RITUALES ORGÁNICOS (AGUA, BRONCE, BAMBÚ, CUENCOS TIBETANOS)
     ========================================================================= */

  _createSmoothNoiseBuffer(duration) {
    const len = Math.floor(this.ctx.sampleRate * duration);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + w * 0.029;
      b1 = 0.985 * b1 + w * 0.032;
      b2 = 0.950 * b2 + w * 0.048;
      data[i] = (b0 + b1 + b2 + w * 0.015) * 1.9;
    }
    return buf;
  }

  playWaterPlunge() {
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    const dur = 1.65;
    const src = this.ctx.createBufferSource();
    src.buffer = this._createSmoothNoiseBuffer(dur);

    const bp = this.ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(380, now);
    bp.frequency.exponentialRampToValueAtTime(1050, now + 0.25);
    bp.frequency.exponentialRampToValueAtTime(460, now + dur);
    bp.Q.value = 1.2;

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.68, now + 0.08);
    env.gain.exponentialRampToValueAtTime(0.32, now + 0.65);
    env.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(bp);
    bp.connect(env);
    env.connect(this.sfxGain);
    src.start(now);

    [0.08, 0.24, 0.45, 0.72].forEach((delay, idx) => {
      const t = now + delay;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const f0 = 280 + idx * 55 + Math.random() * 60;
      osc.type = "sine";
      osc.frequency.setValueAtTime(f0, t);
      osc.frequency.exponentialRampToValueAtTime(f0 * 1.68, t + 0.11);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.15, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.17);
    });
  }

  playWaterDrain() {
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const dur = 1.4;
    const src = this.ctx.createBufferSource();
    src.buffer = this._createSmoothNoiseBuffer(dur);

    const bp = this.ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(760, now);
    bp.frequency.exponentialRampToValueAtTime(280, now + dur);
    bp.Q.value = 1.6;

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.46, now + 0.2);
    env.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(bp);
    bp.connect(env);
    env.connect(this.sfxGain);
    src.start(now);
  }

  playWaterWash() {
    this.playWaterPlunge();
  }

  playPurifiedChime() {
    this.init();
    if (!this.ctx) return;
    this._playTibetanBowl(329.63, 0.36, 6.2, this.sfxGain, 0.04);
  }

  playCoinToss() {
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    const hits = [
      { t: 0.12, amp: 0.24, f: 1180, d: 0.19 },
      { t: 0.24, amp: 0.22, f: 1360, d: 0.17 },
      { t: 0.36, amp: 0.26, f: 1090, d: 0.20 },
      { t: 0.58, amp: 0.17, f: 1240, d: 0.14 },
      { t: 0.72, amp: 0.14, f: 1410, d: 0.13 },
      { t: 0.88, amp: 0.11, f: 1150, d: 0.12 },
      { t: 1.02, amp: 0.08, f: 1290, d: 0.10 }
    ];

    hits.forEach((h) => {
      const t = now + h.t;
      [1.0, 1.58, 2.24].forEach((ratio, idx) => {
        const osc = this.ctx.createOscillator();
        const env = this.ctx.createGain();
        const lp = this.ctx.createBiquadFilter();

        osc.type = "sine";
        osc.frequency.setValueAtTime(h.f * ratio + (Math.random() * 25 - 12), t);

        lp.type = "lowpass";
        lp.frequency.value = 2600;

        const a = h.amp / (idx + 1.15);
        env.gain.setValueAtTime(0.0001, t);
        env.gain.linearRampToValueAtTime(a, t + 0.005);
        env.gain.exponentialRampToValueAtTime(0.0001, t + h.d / (idx * 0.45 + 1));

        osc.connect(lp);
        lp.connect(env);
        env.connect(this.sfxGain);
        osc.start(t);
        osc.stop(t + h.d + 0.05);
      });

      const thud = this.ctx.createOscillator();
      const tg = this.ctx.createGain();
      thud.type = "sine";
      thud.frequency.setValueAtTime(190, t);
      thud.frequency.exponentialRampToValueAtTime(68, t + 0.07);
      tg.gain.setValueAtTime(0.0001, t);
      tg.gain.linearRampToValueAtTime(h.amp * 0.65, t + 0.005);
      tg.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
      thud.connect(tg);
      tg.connect(this.sfxGain);
      thud.start(t);
      thud.stop(t + 0.09);
    });
  }

  playStalkShuffle() {
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    for (let i = 0; i < 5; i++) {
      const t = now + i * 0.11 + Math.random() * 0.03;
      const dur = 0.095;
      const src = this.ctx.createBufferSource();
      src.buffer = this._createSmoothNoiseBuffer(dur);

      const bp = this.ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = 680 + Math.random() * 520;
      bp.Q.value = 2.4;

      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.001, t);
      env.gain.linearRampToValueAtTime(0.46, t + 0.015);
      env.gain.exponentialRampToValueAtTime(0.001, t + dur);

      src.connect(bp);
      bp.connect(env);
      env.connect(this.sfxGain);
      src.start(t);

      const wood = this.ctx.createOscillator();
      const wg = this.ctx.createGain();
      wood.type = "sine";
      wood.frequency.setValueAtTime(460 + Math.random() * 140, t);
      wood.frequency.exponentialRampToValueAtTime(220, t + 0.05);
      wg.gain.setValueAtTime(0.0001, t);
      wg.gain.linearRampToValueAtTime(0.16, t + 0.005);
      wg.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
      wood.connect(wg);
      wg.connect(this.sfxGain);
      wood.start(t);
      wood.stop(t + 0.075);
    }
  }

  playLineReveal(isChanging = false) {
    this.init();
    if (!this.ctx) return;
    if (isChanging) {
      this._playTibetanBowl(293.66, 0.34, 5.4, this.sfxGain, 0.03);
      setTimeout(() => this._playTibetanBowl(440.0, 0.26, 4.8, this.sfxGain, 0.05), 140);
    } else {
      this._playTibetanBowl(246.94, 0.30, 4.0, this.sfxGain, 0.03);
    }
  }

  playGong() {
    this.init();
    if (!this.ctx) return;
    this._playTibetanBowl(146.83, 0.44, 8.2, this.sfxGain, 0.04);
    setTimeout(() => this._playTibetanBowl(220.0, 0.28, 7.0, this.sfxGain, 0.09), 90);
  }

  playBell() {
    this.init();
    if (!this.ctx) return;
    this._playTibetanBowl(329.63, 0.22, 2.9, this.sfxGain, 0.02);
  }

  playWheelTick(index = 0) {
    if (!this.ctx || this.ctx.state !== "running") return;
    const now = this.ctx.currentTime;
    if (this._lastTick && now - this._lastTick < 0.14) return;
    this._lastTick = now;

    const freq = this.guqinScale[Math.abs(index) % 6];
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.06, now + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
    osc.connect(env);
    env.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.46);
  }
}

window.mysticalAudio = new MysticalAudioEngine();
