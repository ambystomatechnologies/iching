/**
 * Motor de Audio Místico Tibetano y Chino Tradicional (Web Audio API)
 * Diseñado con síntesis aditiva cálida y orgánica (sin ondas cuadradas ni tonos de videojuego):
 *  - Cuencos tibetanos de bronce (parciales reales con batimiento binaural suave y reverberación de templo)
 *  - Guqin / cítara china de seda con filtro aterciopelado en escala pentatónica tradicional (Gong)
 *  - Efectos orgánicos: caída al agua, drenaje suave, bronce antiguo al caer y bambú natural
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
    this.volume = 0.65;
    this.musicTimer = null;
    this.bowlTimer = null;
    this.droneNodes = [];
    this.stepIndex = 0;

    // Frecuencias graves/medias cálidas en escala pentatónica tradicional china (Re / D Gong)
    // Mantenidas por debajo de 660 Hz para sonar serenas, profundas y jamás estridentes
    this.guqinScale = [
      146.83, // D3
      164.81, // E3
      185.00, // F#3
      220.00, // A3
      246.94, // B3
      293.66, // D4
      329.63, // E4
      369.99, // F#4
      440.00, // A4
      493.88  // B4
    ];

    // Cuencos tibetanos (fundamentales profundas y meditativas)
    this.tibetanBowls = [146.83, 185.00, 220.00, 293.66];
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

    // Compresor suave para evitar cualquier pico digital
    const limiter = this.ctx.createDynamicsCompressor();
    limiter.threshold.value = -16;
    limiter.knee.value = 18;
    limiter.ratio.value = 4;

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.volume;

    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = this.musicMuted ? 0 : 0.72;

    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = 0.88;

    // Reverberación cálida de monasterio tibetano (4.6 segundos, filtrada en graves/medios)
    this.reverbNode = this._createTempleReverb(4.6, 2.3);
    const wetGain = this.ctx.createGain();
    wetGain.gain.value = 0.58;

    const wetFilter = this.ctx.createBiquadFilter();
    wetFilter.type = "lowpass";
    wetFilter.frequency.value = 1650;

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
        // Suavizado tipo ruido rosa/marrón para una cola cálida de piedra y madera
        const white = Math.random() * 2 - 1;
        last = (last + 0.08 * white) / 1.08;
        const env = Math.pow(1 - i / len, decay);
        data[i] = last * env * 1.45;
      }
    }
    const conv = this.ctx.createConvolver();
    conv.buffer = buf;
    return conv;
  }

  /**
   * Silencia o reactiva únicamente la música tradicional de fondo (ícono del instrumento).
   */
  toggleMusic() {
    this.init();
    this.musicMuted = !this.musicMuted;
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(this.musicMuted ? 0 : 0.72, this.ctx.currentTime, 0.35);
    }
    if (!this.musicMuted && !this.isAmbientPlaying) {
      this.startAmbient();
    }
    return !this.musicMuted;
  }

  isMusicActive() {
    return !this.musicMuted;
  }

  startAmbient() {
    this.init();
    if (!this.ctx || this.isAmbientPlaying || this.musicMuted) return;
    this.isAmbientPlaying = true;
    this._startOmDrone();
    this._scheduleTibetanBowl();
    this._scheduleGuqinPhrase();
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
   * Colchón armónico tibetano ultra suave (quinta justa D2 + A2 con respiración lenta)
   */
  _startOmDrone() {
    if (!this.ctx) return;
    const layers = [
      { f: 73.42, a: 0.055, lfo: 0.055 }, // D2
      { f: 73.75, a: 0.035, lfo: 0.042 }, // batimiento binaural cálido
      { f: 110.0, a: 0.038, lfo: 0.068 }, // A2
      { f: 146.83, a: 0.022, lfo: 0.05 }  // D3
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
      lp.frequency.value = 260;

      g.gain.value = ly.a;
      lfo.type = "sine";
      lfo.frequency.value = ly.lfo;
      lfoGain.gain.value = ly.a * 0.45;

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
   * Sintetiza un Cuenco Tibetano de bronce auténtico:
   * parciales inarmónicos reales (1.0, 2.756, 5.404) con doble batimiento lento y cola muy larga.
   */
  _playTibetanBowl(baseFreq, gainScale = 0.14, duration = 9.5, destination = null, softAttack = 0.45) {
    if (!this.ctx) return;
    const dest = destination || this.musicGain;
    const now = this.ctx.currentTime;

    const partials = [
      { ratio: 1.0,   detuneHz: 0.0,  amp: 1.00, dur: duration },
      { ratio: 1.0,   detuneHz: 0.85, amp: 0.55, dur: duration * 0.92 },
      { ratio: 2.756, detuneHz: 0.0,  amp: 0.28, dur: duration * 0.62 },
      { ratio: 2.756, detuneHz: 1.4,  amp: 0.16, dur: duration * 0.55 },
      { ratio: 5.404, detuneHz: 0.0,  amp: 0.06, dur: duration * 0.30 }
    ];

    const lp = this.ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(Math.min(1800, baseFreq * 6.5), now);
    lp.frequency.exponentialRampToValueAtTime(Math.max(320, baseFreq * 2.2), now + duration * 0.7);
    lp.connect(dest);

    partials.forEach((p) => {
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(baseFreq * p.ratio + p.detuneHz, now);

      const peak = gainScale * p.amp;
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(peak, now + softAttack);
      env.gain.exponentialRampToValueAtTime(peak * 0.38, now + p.dur * 0.35);
      env.gain.exponentialRampToValueAtTime(0.0001, now + p.dur);

      osc.connect(env);
      env.connect(lp);
      osc.start(now);
      osc.stop(now + p.dur + 0.12);
    });
  }

  /**
   * Cuerda de seda de Guqin tradicional (cálida, aterciopelada, con deslizamiento suave).
   */
  _playGuqinSilkPluck(freq, amp = 0.11, duration = 5.4, slide = false) {
    if (!this.ctx || this.musicMuted) return;
    const now = this.ctx.currentTime;

    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(Math.min(1150, freq * 3.8), now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(220, freq * 1.15), now + duration * 0.75);
    filter.connect(this.musicGain);

    // Solo senoidales suaves (fundamental + 2º y 3º armónico tenues) -> cero aspereza digital
    const harmonics = [
      { mult: 1, gain: 1.0 },
      { mult: 2, gain: 0.24 },
      { mult: 3, gain: 0.07 }
    ];

    harmonics.forEach((h) => {
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = "sine";

      const targetF = freq * h.mult;
      if (slide) {
        osc.frequency.setValueAtTime(targetF * 0.94, now);
        osc.frequency.exponentialRampToValueAtTime(targetF, now + 0.28);
      } else {
        osc.frequency.setValueAtTime(targetF, now);
      }

      const peak = amp * h.gain;
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(peak, now + 0.045);
      env.gain.exponentialRampToValueAtTime(peak * 0.30, now + 0.85);
      env.gain.exponentialRampToValueAtTime(0.0001, now + duration / h.mult);

      osc.connect(env);
      env.connect(filter);
      osc.start(now);
      osc.stop(now + duration + 0.1);
    });
  }

  /**
   * Flauta Xiao china de bambú (sonido grave, aéreo y contemplativo)
   */
  _playXiaoFlute(freq, duration = 5.2, amp = 0.045) {
    if (!this.ctx || this.musicMuted) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const vib = this.ctx.createOscillator();
    const vibGain = this.ctx.createGain();
    const env = this.ctx.createGain();
    const lp = this.ctx.createBiquadFilter();

    osc.type = "sine";
    osc.frequency.setValueAtTime(freq * 0.985, now);
    osc.frequency.exponentialRampToValueAtTime(freq, now + 0.55);

    vib.type = "sine";
    vib.frequency.value = 3.8;
    vibGain.gain.value = freq * 0.006;
    vib.connect(vibGain);
    vibGain.connect(osc.frequency);

    lp.type = "lowpass";
    lp.frequency.value = 920;

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(amp, now + 1.35);
    env.gain.linearRampToValueAtTime(amp * 0.72, now + duration - 1.4);
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(lp);
    lp.connect(env);
    env.connect(this.musicGain);

    osc.start(now);
    vib.start(now);
    osc.stop(now + duration + 0.1);
    vib.stop(now + duration + 0.1);
  }

  _scheduleTibetanBowl() {
    if (!this.isAmbientPlaying) return;
    if (!this.musicMuted) {
      const f = this.tibetanBowls[Math.floor(Math.random() * this.tibetanBowls.length)];
      this._playTibetanBowl(f, 0.105, 10.5, this.musicGain, 0.75);
    }
    this.bowlTimer = setTimeout(() => this._scheduleTibetanBowl(), 9500 + Math.random() * 6500);
  }

  _scheduleGuqinPhrase() {
    if (!this.isAmbientPlaying) return;
    const phrases = [
      [5, 3, 2, 0],
      [7, 5, 3, 4],
      [3, 5, 6, 5],
      [0, 2, 3, 5]
    ];
    const phrase = phrases[Math.floor(this.stepIndex / 4) % phrases.length];
    const note = this.guqinScale[phrase[this.stepIndex % 4]];

    if (!this.musicMuted) {
      this._playGuqinSilkPluck(note, 0.095, 5.6, Math.random() < 0.45);
      if (this.stepIndex % 7 === 3) {
        setTimeout(() => {
          if (this.isAmbientPlaying && !this.musicMuted) {
            this._playXiaoFlute(note * 1.0, 5.0, 0.042);
          }
        }, 1200);
      }
    }

    this.stepIndex++;
    this.musicTimer = setTimeout(() => this._scheduleGuqinPhrase(), 3400 + Math.random() * 2800);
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
      // Filtro rosa cálido (suena como agua real, no estática aguda)
      b0 = 0.997 * b0 + w * 0.029;
      b1 = 0.985 * b1 + w * 0.032;
      b2 = 0.950 * b2 + w * 0.048;
      data[i] = (b0 + b1 + b2 + w * 0.015) * 1.4;
    }
    return buf;
  }

  /**
   * Inmersión y lavado suave en el cuenco de agua sagrada
   */
  playWaterPlunge() {
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    // 1. Chapoteo orgánico de inmersión (ruido rosa filtrado con barrido grave-medio)
    const dur = 1.65;
    const src = this.ctx.createBufferSource();
    src.buffer = this._createSmoothNoiseBuffer(dur);

    const bp = this.ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(340, now);
    bp.frequency.exponentialRampToValueAtTime(920, now + 0.25);
    bp.frequency.exponentialRampToValueAtTime(420, now + dur);
    bp.Q.value = 1.3;

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.42, now + 0.09);
    env.gain.exponentialRampToValueAtTime(0.18, now + 0.65);
    env.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(bp);
    bp.connect(env);
    env.connect(this.sfxGain);
    src.start(now);

    // 2. Suaves burbujas orgánicas graves de inmersión
    [0.08, 0.24, 0.45, 0.72].forEach((delay, idx) => {
      const t = now + delay;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const f0 = 240 + idx * 45 + Math.random() * 50;
      osc.type = "sine";
      osc.frequency.setValueAtTime(f0, t);
      osc.frequency.exponentialRampToValueAtTime(f0 * 1.65, t + 0.11);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.065, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.16);
    });
  }

  /**
   * Sonido sereno del cuenco vaciándose lentamente
   */
  playWaterDrain() {
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const dur = 1.4;
    const src = this.ctx.createBufferSource();
    src.buffer = this._createSmoothNoiseBuffer(dur);

    const bp = this.ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(680, now);
    bp.frequency.exponentialRampToValueAtTime(240, now + dur);
    bp.Q.value = 1.8;

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.26, now + 0.22);
    env.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(bp);
    bp.connect(env);
    env.connect(this.sfxGain);
    src.start(now);
  }

  playWaterWash() {
    this.playWaterPlunge();
  }

  /**
   * Cuenco tibetano luminoso al culminar la purificación
   */
  playPurifiedChime() {
    this.init();
    if (!this.ctx) return;
    this._playTibetanBowl(293.66, 0.16, 6.2, this.sfxGain, 0.06);
  }

  /**
   * Lanzamiento realista de 3 monedas de bronce antiguo cayendo y asentándose sobre tela/madera
   */
  playCoinToss() {
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    // 3 caídas + 3 rebotes suaves + giro final asentándose
    const hits = [
      { t: 0.12, amp: 0.11, f: 1180, d: 0.18 },
      { t: 0.24, amp: 0.10, f: 1360, d: 0.16 },
      { t: 0.36, amp: 0.12, f: 1090, d: 0.19 },
      { t: 0.58, amp: 0.075, f: 1240, d: 0.13 },
      { t: 0.72, amp: 0.065, f: 1410, d: 0.12 },
      { t: 0.88, amp: 0.05,  f: 1150, d: 0.11 },
      { t: 1.02, amp: 0.035, f: 1290, d: 0.09 }
    ];

    hits.forEach((h) => {
      const t = now + h.t;
      // Cuerpo cálido de bronce (parciales inarmónicos filtrados)
      [1.0, 1.58, 2.24].forEach((ratio, idx) => {
        const osc = this.ctx.createOscillator();
        const env = this.ctx.createGain();
        const lp = this.ctx.createBiquadFilter();

        osc.type = "sine";
        osc.frequency.setValueAtTime(h.f * ratio + (Math.random() * 25 - 12), t);

        lp.type = "lowpass";
        lp.frequency.value = 2200;

        const a = h.amp / (idx + 1.2);
        env.gain.setValueAtTime(0.0001, t);
        env.gain.linearRampToValueAtTime(a, t + 0.006);
        env.gain.exponentialRampToValueAtTime(0.0001, t + h.d / (idx * 0.5 + 1));

        osc.connect(lp);
        lp.connect(env);
        env.connect(this.sfxGain);
        osc.start(t);
        osc.stop(t + h.d + 0.05);
      });

      // Suave golpe sordo contra el paño / madera
      const thud = this.ctx.createOscillator();
      const tg = this.ctx.createGain();
      thud.type = "sine";
      thud.frequency.setValueAtTime(160, t);
      thud.frequency.exponentialRampToValueAtTime(58, t + 0.065);
      tg.gain.setValueAtTime(0.0001, t);
      tg.gain.linearRampToValueAtTime(h.amp * 0.55, t + 0.005);
      tg.gain.exponentialRampToValueAtTime(0.0001, t + 0.075);
      thud.connect(tg);
      tg.connect(this.sfxGain);
      thud.start(t);
      thud.stop(t + 0.09);
    });
  }

  /**
   * Crujido natural y cálido de varillas de bambú / milenrama separándose
   */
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
      bp.frequency.value = 620 + Math.random() * 480;
      bp.Q.value = 2.8;

      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.001, t);
      env.gain.linearRampToValueAtTime(0.24, t + 0.015);
      env.gain.exponentialRampToValueAtTime(0.001, t + dur);

      src.connect(bp);
      bp.connect(env);
      env.connect(this.sfxGain);
      src.start(t);

      // Golpecito de madera hueca de bambú
      const wood = this.ctx.createOscillator();
      const wg = this.ctx.createGain();
      wood.type = "sine";
      wood.frequency.setValueAtTime(420 + Math.random() * 140, t);
      wood.frequency.exponentialRampToValueAtTime(210, t + 0.045);
      wg.gain.setValueAtTime(0.0001, t);
      wg.gain.linearRampToValueAtTime(0.06, t + 0.005);
      wg.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);
      wood.connect(wg);
      wg.connect(this.sfxGain);
      wood.start(t);
      wood.stop(t + 0.07);
    }
  }

  /**
   * Revelación de cada línea con cuenco tibetano sereno (resonancia doble si es mutante)
   */
  playLineReveal(isChanging = false) {
    this.init();
    if (!this.ctx) return;
    if (isChanging) {
      this._playTibetanBowl(220.0, 0.15, 5.2, this.sfxGain, 0.04);
      setTimeout(() => this._playTibetanBowl(329.63, 0.11, 4.6, this.sfxGain, 0.06), 140);
    } else {
      this._playTibetanBowl(185.0, 0.13, 3.8, this.sfxGain, 0.04);
    }
  }

  /**
   * Gran Gong profundo de monasterio tibetano/chino al completar el hexagrama
   */
  playGong() {
    this.init();
    if (!this.ctx) return;
    this._playTibetanBowl(110.0, 0.24, 8.2, this.sfxGain, 0.05);
    setTimeout(() => this._playTibetanBowl(164.81, 0.12, 6.8, this.sfxGain, 0.12), 90);
  }

  /**
   * Toque sereno de pequeño cuenco de meditación (para transiciones / mensajes)
   */
  playBell() {
    this.init();
    if (!this.ctx) return;
    this._playTibetanBowl(293.66, 0.09, 2.8, this.sfxGain, 0.025);
  }

  /**
   * Susurro muy tenue de cuerda de seda al pasar por la rueda
   */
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
    env.gain.linearRampToValueAtTime(0.022, now + 0.02);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
    osc.connect(env);
    env.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.46);
  }
}

window.mysticalAudio = new MysticalAudioEngine();
