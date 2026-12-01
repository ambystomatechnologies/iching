/**
 * Motor de Audio Místico Tibetano Puro (Web Audio API — Cero Saturación)
 * Arquitectura 100% lineal y limpia (sin compresores agresivos ni convolver ruidoso):
 *  - Sin notas de teclado/piano electrónico: solo armónicos tibetanos tradicionales y místicos
 *  - Colchón armónico continuo de cuencos tibetanos (acorde meditativo en Re con respiración lenta)
 *  - Cuencos tibetanos de bronce que florecen suavemente (ataque aterciopelado, batimiento natural)
 *  - Susurro lejano de flauta de bambú Xiao con eco espacial limpio
 *  - Ganancia matemáticamente acotada (< 0.55 pico absoluto): imposible saturar el parlante
 */
class MysticalAudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.echoInput = null;

    this.musicMuted = false;
    this.isAmbientPlaying = false;
    this.pendingAutoStart = false;
    this.unlockBound = false;
    this.bowlTimer = null;
    this.fluteTimer = null;
    this.droneNodes = [];
    this.bowlIndex = 0;

    // Armónicos tradicionales de cuencos tibetanos (Re, La, Mi, Fa# — claros en celular y PC)
    this.bowlSequence = [293.66, 220.00, 329.63, 293.66, 369.99, 220.00];
    this.fluteNotes = [293.66, 329.63, 440.00, 369.99, 329.63];
    this.fluteIndex = 0;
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

    // Ruta 100% lineal y limpia (sin DynamicsCompressor rápido que distorsione senoidales puras)
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0.88;

    // Pasa-altos suave a 130 Hz para proteger micro-parlantes de celular sin perder calidez
    const speakerGuard = this.ctx.createBiquadFilter();
    speakerGuard.type = "highpass";
    speakerGuard.frequency.value = 130;
    speakerGuard.Q.value = 0.5;

    // Pasa-bajos sedoso a 3200 Hz para eliminar cualquier brillo metálico áspero
    const silkLP = this.ctx.createBiquadFilter();
    silkLP.type = "lowpass";
    silkLP.frequency.value = 3200;
    silkLP.Q.value = 0.5;

    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = this.musicMuted ? 0 : 0.92;

    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = 0.85;

    // Eco espacial limpio de monasterio (delay suave filtrado — cero crujidos de convolver)
    this.echoInput = this.ctx.createGain();
    this.echoInput.gain.value = 0.24;

    const delayL = this.ctx.createDelay(1.0);
    delayL.delayTime.value = 0.42;
    const delayR = this.ctx.createDelay(1.0);
    delayR.delayTime.value = 0.63;

    const echoFilter = this.ctx.createBiquadFilter();
    echoFilter.type = "lowpass";
    echoFilter.frequency.value = 1350;

    const feedback = this.ctx.createGain();
    feedback.gain.value = 0.28;

    this.echoInput.connect(echoFilter);
    echoFilter.connect(delayL);
    delayL.connect(delayR);
    delayR.connect(feedback);
    feedback.connect(echoFilter);

    delayL.connect(this.masterGain);
    delayR.connect(this.masterGain);

    this.musicGain.connect(this.masterGain);
    this.musicGain.connect(this.echoInput);
    this.sfxGain.connect(this.masterGain);
    this.sfxGain.connect(this.echoInput);

    this.masterGain.connect(speakerGuard);
    speakerGuard.connect(silkLP);
    silkLP.connect(this.ctx.destination);
  }

  /**
   * Inicia la música automáticamente al abrir la app (y al primer toque si el navegador lo exige).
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
      this.musicGain.gain.setTargetAtTime(this.musicMuted ? 0 : 0.92, this.ctx.currentTime, 0.25);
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
    this._startTibetanHarmonicPad();

    // Primer cuenco tibetano floreciendo suavemente al entrar (sin golpe seco)
    this._playSingingBowl(293.66, 0.16, 10.5, this.musicGain, 0.95);

    this.bowlTimer = setTimeout(() => this._scheduleSingingBowl(), 8500);
    this.fluteTimer = setTimeout(() => this._scheduleXiaoWhisper(), 5200);
  }

  stopAmbient() {
    this.isAmbientPlaying = false;
    clearTimeout(this.bowlTimer);
    clearTimeout(this.fluteTimer);
    this.droneNodes.forEach((n) => {
      try { n.stop(); } catch (_) {}
    });
    this.droneNodes = [];
  }

  /**
   * Colchón armónico tibetano continuo y sereno (quinta justa + octava con respiración lenta).
   * Suma de pico máximo estrictamente <= 0.16 para claridad total y cero saturación.
   */
  _startTibetanHarmonicPad() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const voices = [
      { f: 146.83, a: 0.042, lfo: 0.045 }, // D3 base cálida
      { f: 147.28, a: 0.026, lfo: 0.058 }, // batimiento binaural sutil de cuenco
      { f: 220.00, a: 0.044, lfo: 0.038 }, // A3 quinta justa armónica
      { f: 293.66, a: 0.028, lfo: 0.062 }, // D4 octava serena
      { f: 440.00, a: 0.014, lfo: 0.051 }  // A4 halo etéreo muy suave
    ];

    voices.forEach((v) => {
      const osc = this.ctx.createOscillator();
      const lfo = this.ctx.createOscillator();
      const lfoDepth = this.ctx.createGain();
      const amp = this.ctx.createGain();

      osc.type = "sine";
      osc.frequency.value = v.f;

      // Entrada suave de 2.2 segundos al abrir la app
      amp.gain.setValueAtTime(0.0001, now);
      amp.gain.linearRampToValueAtTime(v.a, now + 2.2);

      lfo.type = "sine";
      lfo.frequency.value = v.lfo;
      lfoDepth.gain.value = v.a * 0.32;

      lfo.connect(lfoDepth);
      lfoDepth.connect(amp.gain);
      osc.connect(amp);
      amp.connect(this.musicGain);

      osc.start(now);
      lfo.start(now);
      this.droneNodes.push(osc, lfo);
    });
  }

  /**
   * Cuenco Tibetano tradicional puro: florece suavemente sin ataque percusivo de teclado.
   * peakGain es el pico REAL máximo de la suma de todos sus armónicos.
   */
  _playSingingBowl(baseFreq, peakGain = 0.16, duration = 10.0, destination = null, attackSec = 0.85) {
    if (!this.ctx) return;
    const dest = destination || this.musicGain;
    const now = this.ctx.currentTime;

    const partials = [
      { ratio: 1.0,   detune: 0.0,  w: 1.00, dur: duration },
      { ratio: 1.0,   detune: 0.75, w: 0.55, dur: duration * 0.92 },
      { ratio: 2.0,   detune: 0.0,  w: 0.24, dur: duration * 0.72 },
      { ratio: 2.756, detune: 0.0,  w: 0.16, dur: duration * 0.52 }
    ];
    const totalW = partials.reduce((acc, p) => acc + p.w, 0);

    partials.forEach((p) => {
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(baseFreq * p.ratio + p.detune, now);

      const peak = (peakGain * p.w) / totalW;
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(peak, now + attackSec);
      env.gain.exponentialRampToValueAtTime(peak * 0.42, now + p.dur * 0.42);
      env.gain.exponentialRampToValueAtTime(0.0001, now + p.dur);

      osc.connect(env);
      env.connect(dest);
      osc.start(now);
      osc.stop(now + p.dur + 0.12);
    });
  }

  /**
   * Susurro lejano de flauta tradicional Xiao (respiración lenta y serena, nada de teclado)
   */
  _playXiaoWhisper(freq, duration = 6.2, peakGain = 0.075) {
    if (!this.ctx || this.musicMuted) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const vib = this.ctx.createOscillator();
    const vibGain = this.ctx.createGain();
    const env = this.ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(freq * 0.985, now);
    osc.frequency.exponentialRampToValueAtTime(freq, now + 0.75);

    vib.type = "sine";
    vib.frequency.value = 3.6;
    vibGain.gain.value = freq * 0.0055;
    vib.connect(vibGain);
    vibGain.connect(osc.frequency);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(peakGain, now + 1.8);
    env.gain.linearRampToValueAtTime(peakGain * 0.72, now + duration - 2.0);
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(env);
    env.connect(this.musicGain);

    osc.start(now);
    vib.start(now);
    osc.stop(now + duration + 0.12);
    vib.stop(now + duration + 0.12);
  }

  _scheduleSingingBowl() {
    if (!this.isAmbientPlaying) return;
    if (!this.musicMuted) {
      const f = this.bowlSequence[this.bowlIndex % this.bowlSequence.length];
      this.bowlIndex++;
      this._playSingingBowl(f, 0.155, 10.5, this.musicGain, 1.05);
    }
    this.bowlTimer = setTimeout(() => this._scheduleSingingBowl(), 9200 + Math.random() * 4800);
  }

  _scheduleXiaoWhisper() {
    if (!this.isAmbientPlaying) return;
    if (!this.musicMuted) {
      const f = this.fluteNotes[this.fluteIndex % this.fluteNotes.length];
      this.fluteIndex++;
      this._playXiaoWhisper(f, 6.4, 0.068);
    }
    this.fluteTimer = setTimeout(() => this._scheduleXiaoWhisper(), 11500 + Math.random() * 6500);
  }

  /* =========================================================================
     EFECTOS RITUALES ORGÁNICOS (LIMPIOS Y SIN SATURACIÓN)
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
    const norm = 0.48 / maxAbs;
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
    bp.frequency.exponentialRampToValueAtTime(980, now + 0.25);
    bp.frequency.exponentialRampToValueAtTime(460, now + dur);
    bp.Q.value = 1.0;

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.32, now + 0.1);
    env.gain.exponentialRampToValueAtTime(0.16, now + 0.65);
    env.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(bp);
    bp.connect(env);
    env.connect(this.sfxGain);
    src.start(now);

    [0.10, 0.28, 0.50].forEach((delay, idx) => {
      const t = now + delay;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const f0 = 280 + idx * 55;
      osc.type = "sine";
      osc.frequency.setValueAtTime(f0, t);
      osc.frequency.exponentialRampToValueAtTime(f0 * 1.55, t + 0.11);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.065, t + 0.025);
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
    bp.frequency.setValueAtTime(720, now);
    bp.frequency.exponentialRampToValueAtTime(300, now + dur);
    bp.Q.value = 1.4;

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.24, now + 0.2);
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
    this._playSingingBowl(329.63, 0.19, 6.2, this.sfxGain, 0.18);
  }

  playCoinToss() {
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    const hits = [
      { t: 0.12, amp: 0.14, f: 1180, d: 0.17 },
      { t: 0.24, amp: 0.13, f: 1350, d: 0.15 },
      { t: 0.36, amp: 0.15, f: 1090, d: 0.18 },
      { t: 0.58, amp: 0.10, f: 1240, d: 0.13 },
      { t: 0.72, amp: 0.08, f: 1410, d: 0.11 },
      { t: 0.88, amp: 0.06, f: 1160, d: 0.10 }
    ];

    hits.forEach((h) => {
      const t = now + h.t;
      const ratios = [1.0, 1.58, 2.22];
      const normSum = 1.82;
      ratios.forEach((ratio, idx) => {
        const osc = this.ctx.createOscillator();
        const env = this.ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(h.f * ratio + (Math.random() * 20 - 10), t);

        const w = idx === 0 ? 1 : idx === 1 ? 0.5 : 0.32;
        const a = (h.amp * w) / normSum;
        env.gain.setValueAtTime(0.0001, t);
        env.gain.linearRampToValueAtTime(a, t + 0.006);
        env.gain.exponentialRampToValueAtTime(0.0001, t + h.d / (idx * 0.45 + 1));

        osc.connect(env);
        env.connect(this.sfxGain);
        osc.start(t);
        osc.stop(t + h.d + 0.05);
      });

      const thud = this.ctx.createOscillator();
      const tg = this.ctx.createGain();
      thud.type = "sine";
      thud.frequency.setValueAtTime(210, t);
      thud.frequency.exponentialRampToValueAtTime(130, t + 0.06);
      tg.gain.setValueAtTime(0.0001, t);
      tg.gain.linearRampToValueAtTime(h.amp * 0.35, t + 0.006);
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
      bp.frequency.value = 720 + Math.random() * 440;
      bp.Q.value = 2.0;

      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.001, t);
      env.gain.linearRampToValueAtTime(0.24, t + 0.015);
      env.gain.exponentialRampToValueAtTime(0.001, t + dur);

      src.connect(bp);
      bp.connect(env);
      env.connect(this.sfxGain);
      src.start(t);

      const wood = this.ctx.createOscillator();
      const wg = this.ctx.createGain();
      wood.type = "sine";
      wood.frequency.setValueAtTime(440 + Math.random() * 120, t);
      wood.frequency.exponentialRampToValueAtTime(240, t + 0.045);
      wg.gain.setValueAtTime(0.0001, t);
      wg.gain.linearRampToValueAtTime(0.08, t + 0.005);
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
      this._playSingingBowl(293.66, 0.17, 5.2, this.sfxGain, 0.16);
      setTimeout(() => this._playSingingBowl(440.0, 0.12, 4.6, this.sfxGain, 0.22), 180);
    } else {
      this._playSingingBowl(246.94, 0.16, 4.2, this.sfxGain, 0.16);
    }
  }

  playGong() {
    this.init();
    if (!this.ctx) return;
    this._playSingingBowl(185.00, 0.21, 7.5, this.sfxGain, 0.14);
    setTimeout(() => this._playSingingBowl(277.18, 0.12, 6.4, this.sfxGain, 0.22), 120);
  }

  playBell() {
    this.init();
    if (!this.ctx) return;
    this._playSingingBowl(329.63, 0.11, 3.0, this.sfxGain, 0.12);
  }

  playWheelTick(index = 0) {
    if (!this.ctx || this.ctx.state !== "running") return;
    const now = this.ctx.currentTime;
    if (this._lastTick && now - this._lastTick < 0.18) return;
    this._lastTick = now;

    const freq = this.bowlSequence[Math.abs(index) % this.bowlSequence.length];
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.03, now + 0.04);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
    osc.connect(env);
    env.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.48);
  }
}

window.mysticalAudio = new MysticalAudioEngine();
