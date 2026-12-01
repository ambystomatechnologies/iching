/**
 * Motor de Audio Místico Tibetano y Chino Tradicional (Web Audio API)
 * Cadena de masterización limpia anti-saturación (cero distorsión en parlantes de celular y PC):
 *  - Filtro pasa-altos protector (125 Hz) para evitar vibración/saturación en parlantes pequeños
 *  - Normalización real por voz (suma de parciales controlada + ruido rosa normalizado)
 *  - Reverberación cálida filtrada sin acumulación de graves
 *  - Compresor musical + limitador brickwall con techo seguro (-2.5 dB)
 */
class MysticalAudioEngine {
  constructor() {
    this.ctx = null;
    this.masterBus = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.reverbSend = null;

    this.musicMuted = false;
    this.isAmbientPlaying = false;
    this.pendingAutoStart = false;
    this.unlockBound = false;
    this.musicTimer = null;
    this.bowlTimer = null;
    this.droneNodes = [];
    this.stepIndex = 0;

    // Escala pentatónica tradicional china (Re / D Gong) clara y equilibrada en móvil y PC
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

    // Cuencos tibetanos en registro cálido y cristalino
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

    // === CADENA DE MASTERIZACIÓN ANTI-SATURACIÓN ===
    this.masterBus = this.ctx.createGain();
    this.masterBus.gain.value = 1.0;

    // 1. Filtro pasa-altos suave (125 Hz) para proteger micro-parlantes de celular
    const subProtector = this.ctx.createBiquadFilter();
    subProtector.type = "highpass";
    subProtector.frequency.value = 125;
    subProtector.Q.value = 0.7;

    // 2. Presencia musical cálida (+2.5 dB en 1.2 kHz para claridad sin subir picos de graves)
    const presenceEq = this.ctx.createBiquadFilter();
    presenceEq.type = "peaking";
    presenceEq.frequency.value = 1200;
    presenceEq.Q.value = 0.9;
    presenceEq.gain.value = 2.5;

    // 3. Compresor musical para nivel parejo y audible (ni muy bajo ni saturado)
    const glueComp = this.ctx.createDynamicsCompressor();
    glueComp.threshold.value = -16;
    glueComp.knee.value = 14;
    glueComp.ratio.value = 4.5;
    glueComp.attack.value = 0.005;
    glueComp.release.value = 0.22;

    // 4. Limitador brickwall de seguridad absoluta (evita cualquier clip digital > 0 dBFS)
    const brickwall = this.ctx.createDynamicsCompressor();
    brickwall.threshold.value = -3.0;
    brickwall.knee.value = 2;
    brickwall.ratio.value = 20;
    brickwall.attack.value = 0.001;
    brickwall.release.value = 0.09;

    // 5. Techo final limpio (0.76 ≈ -2.4 dB de margen físico para parlantes móviles)
    const outputCeiling = this.ctx.createGain();
    outputCeiling.gain.value = 0.76;

    // Buses de Música y Efectos
    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = this.musicMuted ? 0 : 0.85;

    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = 0.88;

    // Envío de reverberación limpio (pasa-altos 240 Hz antes del convolver para evitar lodo/saturación)
    const reverbHP = this.ctx.createBiquadFilter();
    reverbHP.type = "highpass";
    reverbHP.frequency.value = 240;

    const reverbLP = this.ctx.createBiquadFilter();
    reverbLP.type = "lowpass";
    reverbLP.frequency.value = 2200;

    const reverbNode = this._createTempleReverb(2.5, 2.7);
    const wetGain = this.ctx.createGain();
    wetGain.gain.value = 0.26;

    this.musicGain.connect(this.masterBus);
    this.sfxGain.connect(this.masterBus);

    this.musicGain.connect(reverbHP);
    this.sfxGain.connect(reverbHP);
    reverbHP.connect(reverbNode);
    reverbNode.connect(reverbLP);
    reverbLP.connect(wetGain);
    wetGain.connect(this.masterBus);

    this.masterBus.connect(subProtector);
    subProtector.connect(presenceEq);
    presenceEq.connect(glueComp);
    glueComp.connect(brickwall);
    brickwall.connect(outputCeiling);
    outputCeiling.connect(this.ctx.destination);
  }

  _createTempleReverb(duration, decay) {
    const rate = this.ctx.sampleRate;
    const len = Math.floor(rate * duration);
    const buf = this.ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      let last = 0;
      let maxAbs = 0.0001;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.1 * white) / 1.1;
        const env = Math.pow(1 - i / len, decay);
        const val = last * env;
        data[i] = val;
        if (Math.abs(val) > maxAbs) maxAbs = Math.abs(val);
      }
      // Normalizar impulso limpio a 0.55 para evitar sobrecarga del convolver
      const norm = 0.55 / maxAbs;
      for (let i = 0; i < len; i++) data[i] *= norm;
    }
    const conv = this.ctx.createConvolver();
    conv.normalize = true;
    conv.buffer = buf;
    return conv;
  }

  /**
   * Inicia la música automáticamente al abrir la app (y al primer toque en navegadores que exigen gesto).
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

  toggleMusic() {
    this.init();
    this.musicMuted = !this.musicMuted;
    if (this.musicMuted) {
      this.pendingAutoStart = false;
      this._removeUnlockListeners();
    }
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(this.musicMuted ? 0 : 0.85, this.ctx.currentTime, 0.2);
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

    // Bienvenida nítida y serena (amplitudes normalizadas para cero saturación)
    this._playTibetanBowl(293.66, 0.24, 7.5, this.musicGain, 0.22);
    setTimeout(() => {
      if (this.isAmbientPlaying && !this.musicMuted) {
        this._playGuqinSilkPluck(440.0, 0.22, 4.6, true);
      }
    }, 520);
    setTimeout(() => {
      if (this.isAmbientPlaying && !this.musicMuted) {
        this._playGuqinSilkPluck(587.33, 0.19, 4.4, false);
      }
    }, 1250);

    this.bowlTimer = setTimeout(() => this._scheduleTibetanBowl(), 7200);
    this.musicTimer = setTimeout(() => this._scheduleGuqinPhrase(), 2600);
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

  _startOmDrone() {
    if (!this.ctx) return;
    // Suma total máx ≈ 0.13: colchón tibetano cálido que jamás recorta ni vibra el parlante
    const layers = [
      { f: 146.83, a: 0.042, lfo: 0.05 },
      { f: 147.35, a: 0.028, lfo: 0.062 },
      { f: 220.00, a: 0.036, lfo: 0.044 },
      { f: 293.66, a: 0.022, lfo: 0.07 }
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
      lp.frequency.value = 650;

      g.gain.value = ly.a;
      lfo.type = "sine";
      lfo.frequency.value = ly.lfo;
      lfoGain.gain.value = ly.a * 0.35;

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
   * Cuenco Tibetano normalizado: peakGain es el pico REAL máximo de la suma de todos los parciales.
   */
  _playTibetanBowl(baseFreq, peakGain = 0.22, duration = 7.6, destination = null, softAttack = 0.25) {
    if (!this.ctx) return;
    const dest = destination || this.musicGain;
    const now = this.ctx.currentTime;

    const partials = [
      { ratio: 1.0,   detuneHz: 0.0,  w: 1.00, dur: duration },
      { ratio: 1.0,   detuneHz: 0.90, w: 0.52, dur: duration * 0.9 },
      { ratio: 2.756, detuneHz: 0.0,  w: 0.32, dur: duration * 0.62 },
      { ratio: 2.756, detuneHz: 1.4,  w: 0.16, dur: duration * 0.54 },
      { ratio: 5.404, detuneHz: 0.0,  w: 0.06, dur: duration * 0.28 }
    ];
    const totalWeight = partials.reduce((s, p) => s + p.w, 0); // 2.06

    const lp = this.ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(Math.min(2600, baseFreq * 6.8), now);
    lp.frequency.exponentialRampToValueAtTime(Math.max(460, baseFreq * 2.3), now + duration * 0.7);
    lp.connect(dest);

    partials.forEach((p) => {
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(baseFreq * p.ratio + p.detuneHz, now);

      const peak = (peakGain * p.w) / totalWeight;
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(peak, now + softAttack);
      env.gain.exponentialRampToValueAtTime(peak * 0.40, now + p.dur * 0.35);
      env.gain.exponentialRampToValueAtTime(0.0001, now + p.dur);

      osc.connect(env);
      env.connect(lp);
      osc.start(now);
      osc.stop(now + p.dur + 0.1);
    });
  }

  /**
   * Cuerda de seda Guqin / Guzheng normalizada por peso total de armónicos.
   */
  _playGuqinSilkPluck(freq, peakGain = 0.21, duration = 4.6, slide = false) {
    if (!this.ctx || this.musicMuted) return;
    const now = this.ctx.currentTime;

    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(Math.min(2300, freq * 4.4), now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(380, freq * 1.4), now + duration * 0.72);
    filter.connect(this.musicGain);

    const harmonics = [
      { mult: 1, w: 1.00 },
      { mult: 2, w: 0.34 },
      { mult: 3, w: 0.13 },
      { mult: 4, w: 0.04 }
    ];
    const totalWeight = harmonics.reduce((s, h) => s + h.w, 0); // 1.51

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

      const peak = (peakGain * h.w) / totalWeight;
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(peak, now + 0.026);
      env.gain.exponentialRampToValueAtTime(peak * 0.34, now + 0.75);
      env.gain.exponentialRampToValueAtTime(0.0001, now + duration / Math.sqrt(h.mult));

      osc.connect(env);
      env.connect(filter);
      osc.start(now);
      osc.stop(now + duration + 0.1);
    });
  }

  /**
   * Flauta Xiao china de bambú suave y limpia.
   */
  _playXiaoFlute(freq, duration = 4.6, peakGain = 0.095) {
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
    osc.frequency.exponentialRampToValueAtTime(freq, now + 0.42);

    osc2.type = "sine";
    osc2.frequency.setValueAtTime(freq * 2, now);
    const g2 = this.ctx.createGain();
    g2.gain.value = 0.14;

    vib.type = "sine";
    vib.frequency.value = 4.0;
    vibGain.gain.value = freq * 0.0065;
    vib.connect(vibGain);
    vibGain.connect(osc.frequency);

    lp.type = "lowpass";
    lp.frequency.value = 1400;

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(peakGain, now + 1.05);
    env.gain.linearRampToValueAtTime(peakGain * 0.76, now + duration - 1.1);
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
      this._playTibetanBowl(f, 0.21, 7.8, this.musicGain, 0.42);
    }
    this.bowlTimer = setTimeout(() => this._scheduleTibetanBowl(), 8200 + Math.random() * 4800);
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
      this._playGuqinSilkPluck(note, 0.20, 4.6, Math.random() < 0.42);

      if (this.stepIndex % 3 === 0) {
        const bass = this.guqinScale[phrase[this.stepIndex % 6] % 4];
        setTimeout(() => {
          if (this.isAmbientPlaying && !this.musicMuted) {
            this._playGuqinSilkPluck(bass, 0.14, 4.8, false);
          }
        }, 420);
      }

      if (this.stepIndex % 5 === 2) {
        setTimeout(() => {
          if (this.isAmbientPlaying && !this.musicMuted) {
            this._playXiaoFlute(note, 4.4, 0.09);
          }
        }, 720);
      }
    }

    this.stepIndex++;
    this.musicTimer = setTimeout(() => this._scheduleGuqinPhrase(), 2200 + Math.random() * 1400);
  }

  /* =========================================================================
     EFECTOS RITUALES NORMALIZADOS (CERO CLIPPING)
     ========================================================================= */

  _createSmoothNoiseBuffer(duration) {
    const len = Math.floor(this.ctx.sampleRate * duration);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    let maxAbs = 0.0001;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + w * 0.029;
      b1 = 0.985 * b1 + w * 0.032;
      b2 = 0.950 * b2 + w * 0.048;
      const v = b0 + b1 + b2 + w * 0.015;
      data[i] = v;
      if (Math.abs(v) > maxAbs) maxAbs = Math.abs(v);
    }
    // Normalizar pico exacto a 0.65 para que nunca recorte dentro del buffer
    const norm = 0.65 / maxAbs;
    for (let i = 0; i < len; i++) data[i] *= norm;
    return buf;
  }

  playWaterPlunge() {
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    const dur = 1.6;
    const src = this.ctx.createBufferSource();
    src.buffer = this._createSmoothNoiseBuffer(dur);

    const bp = this.ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(420, now);
    bp.frequency.exponentialRampToValueAtTime(1020, now + 0.25);
    bp.frequency.exponentialRampToValueAtTime(460, now + dur);
    bp.Q.value = 1.1;

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.45, now + 0.09);
    env.gain.exponentialRampToValueAtTime(0.22, now + 0.65);
    env.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(bp);
    bp.connect(env);
    env.connect(this.sfxGain);
    src.start(now);

    [0.08, 0.24, 0.45, 0.72].forEach((delay, idx) => {
      const t = now + delay;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const f0 = 290 + idx * 55 + Math.random() * 50;
      osc.type = "sine";
      osc.frequency.setValueAtTime(f0, t);
      osc.frequency.exponentialRampToValueAtTime(f0 * 1.65, t + 0.11);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.11, t + 0.02);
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
    bp.frequency.exponentialRampToValueAtTime(300, now + dur);
    bp.Q.value = 1.5;

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.32, now + 0.2);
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
    this._playTibetanBowl(329.63, 0.28, 5.6, this.sfxGain, 0.04);
  }

  playCoinToss() {
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    const hits = [
      { t: 0.12, amp: 0.18, f: 1180, d: 0.18 },
      { t: 0.24, amp: 0.16, f: 1360, d: 0.16 },
      { t: 0.36, amp: 0.19, f: 1090, d: 0.19 },
      { t: 0.58, amp: 0.13, f: 1240, d: 0.13 },
      { t: 0.72, amp: 0.11, f: 1410, d: 0.12 },
      { t: 0.88, amp: 0.08, f: 1150, d: 0.11 },
      { t: 1.02, amp: 0.06, f: 1290, d: 0.09 }
    ];

    hits.forEach((h) => {
      const t = now + h.t;
      const ratios = [1.0, 1.58, 2.24];
      const normSum = 1 + 0.5 + 0.32;
      ratios.forEach((ratio, idx) => {
        const osc = this.ctx.createOscillator();
        const env = this.ctx.createGain();
        const lp = this.ctx.createBiquadFilter();

        osc.type = "sine";
        osc.frequency.setValueAtTime(h.f * ratio + (Math.random() * 24 - 12), t);

        lp.type = "lowpass";
        lp.frequency.value = 2500;

        const w = idx === 0 ? 1 : idx === 1 ? 0.5 : 0.32;
        const a = (h.amp * w) / normSum;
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
      thud.frequency.setValueAtTime(210, t);
      thud.frequency.exponentialRampToValueAtTime(115, t + 0.06);
      tg.gain.setValueAtTime(0.0001, t);
      tg.gain.linearRampToValueAtTime(h.amp * 0.42, t + 0.005);
      tg.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
      thud.connect(tg);
      tg.connect(this.sfxGain);
      thud.start(t);
      thud.stop(t + 0.08);
    });
  }

  playStalkShuffle() {
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    for (let i = 0; i < 5; i++) {
      const t = now + i * 0.11 + Math.random() * 0.03;
      const dur = 0.09;
      const src = this.ctx.createBufferSource();
      src.buffer = this._createSmoothNoiseBuffer(dur);

      const bp = this.ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = 720 + Math.random() * 480;
      bp.Q.value = 2.2;

      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.001, t);
      env.gain.linearRampToValueAtTime(0.32, t + 0.015);
      env.gain.exponentialRampToValueAtTime(0.001, t + dur);

      src.connect(bp);
      bp.connect(env);
      env.connect(this.sfxGain);
      src.start(t);

      const wood = this.ctx.createOscillator();
      const wg = this.ctx.createGain();
      wood.type = "sine";
      wood.frequency.setValueAtTime(460 + Math.random() * 140, t);
      wood.frequency.exponentialRampToValueAtTime(230, t + 0.045);
      wg.gain.setValueAtTime(0.0001, t);
      wg.gain.linearRampToValueAtTime(0.11, t + 0.005);
      wg.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);
      wood.connect(wg);
      wg.connect(this.sfxGain);
      wood.start(t);
      wood.stop(t + 0.07);
    }
  }

  playLineReveal(isChanging = false) {
    this.init();
    if (!this.ctx) return;
    if (isChanging) {
      this._playTibetanBowl(293.66, 0.26, 4.8, this.sfxGain, 0.03);
      setTimeout(() => this._playTibetanBowl(440.0, 0.20, 4.2, this.sfxGain, 0.05), 140);
    } else {
      this._playTibetanBowl(246.94, 0.24, 3.8, this.sfxGain, 0.03);
    }
  }

  playGong() {
    this.init();
    if (!this.ctx) return;
    this._playTibetanBowl(185.00, 0.30, 6.8, this.sfxGain, 0.04);
    setTimeout(() => this._playTibetanBowl(277.18, 0.19, 5.8, this.sfxGain, 0.09), 90);
  }

  playBell() {
    this.init();
    if (!this.ctx) return;
    this._playTibetanBowl(329.63, 0.17, 2.6, this.sfxGain, 0.02);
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
    env.gain.linearRampToValueAtTime(0.045, now + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);
    osc.connect(env);
    env.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.42);
  }
}

window.mysticalAudio = new MysticalAudioEngine();
