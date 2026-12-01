/**
 * Motor de Sonidos Chinos Místicos (Web Audio API 100% autónomo)
 * Sintetiza música ambiental pentatónica (Guzheng / Flauta Dizi / Cuenco Tibetano)
 * y efectos rituales (agua purificadora, monedas de bronce, palos de milenrama, gong).
 */
class MysticalAudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.reverbNode = null;
    this.isMuted = false;
    this.musicEnabled = true;
    this.sfxEnabled = true;
    this.volume = 0.55;
    this.musicTimer = null;
    this.droneNodes = [];
    this.isAmbientPlaying = false;
    this.lastWashSoundTime = 0;

    // Escala pentatónica china tradicional (Gong en Re / D major pentatonic: D, E, F#, A, B)
    this.scale = [
      293.66, // D4
      329.63, // E4
      369.99, // F#4
      440.00, // A4
      493.88, // B4
      587.33, // D5
      659.25, // E5
      739.99, // F#5
      880.00, // A5
      987.77  // B5
    ];
    this.lowScale = [146.83, 164.81, 185.00, 220.00, 246.94]; // D3..B3
    this.phraseStep = 0;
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

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.isMuted ? 0 : this.volume;

    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = this.musicEnabled ? 0.55 : 0;

    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = this.sfxEnabled ? 0.85 : 0;

    // Reverb algorítmica cálida de templo antiguo
    this.reverbNode = this._createReverbImpulse(3.4, 2.6);
    const wetGain = this.ctx.createGain();
    wetGain.gain.value = 0.42;

    this.musicGain.connect(this.masterGain);
    this.musicGain.connect(this.reverbNode);
    this.sfxGain.connect(this.masterGain);
    this.sfxGain.connect(this.reverbNode);
    this.reverbNode.connect(wetGain);
    wetGain.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);
  }

  _createReverbImpulse(duration, decay) {
    const rate = this.ctx.sampleRate;
    const length = Math.floor(rate * duration);
    const impulse = this.ctx.createBuffer(2, length, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const env = Math.pow(1 - i / length, decay);
        data[i] = (Math.random() * 2 - 1) * env * 0.45;
      }
    }
    const conv = this.ctx.createConvolver();
    conv.buffer = impulse;
    return conv;
  }

  setVolume(val) {
    this.volume = Math.max(0, Math.min(1, val));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.isMuted ? 0 : this.volume, this.ctx.currentTime, 0.08);
    }
  }

  toggleMute() {
    this.init();
    this.isMuted = !this.isMuted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.isMuted ? 0 : this.volume, this.ctx.currentTime, 0.08);
    }
    if (!this.isMuted && this.musicEnabled && !this.isAmbientPlaying) {
      this.startAmbient();
    }
    return this.isMuted;
  }

  toggleMusic() {
    this.init();
    this.musicEnabled = !this.musicEnabled;
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(this.musicEnabled ? 0.55 : 0, this.ctx.currentTime, 0.25);
    }
    if (this.musicEnabled && !this.isAmbientPlaying) {
      this.startAmbient();
    } else if (!this.musicEnabled) {
      this.stopAmbient();
    }
    return this.musicEnabled;
  }

  toggleSfx() {
    this.init();
    this.sfxEnabled = !this.sfxEnabled;
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(this.sfxEnabled ? 0.85 : 0, this.ctx.currentTime, 0.08);
    }
    return this.sfxEnabled;
  }

  startAmbient() {
    this.init();
    if (!this.ctx || this.isAmbientPlaying || !this.musicEnabled) return;
    this.isAmbientPlaying = true;
    this._startMeditationDrone();
    this._scheduleNextGuzhengNote();
  }

  stopAmbient() {
    this.isAmbientPlaying = false;
    if (this.musicTimer) {
      clearTimeout(this.musicTimer);
      this.musicTimer = null;
    }
    this.droneNodes.forEach((n) => {
      try { n.stop(); } catch (_) {}
    });
    this.droneNodes = [];
  }

  _startMeditationDrone() {
    if (!this.ctx) return;
    // Ultra-suave colchón armónico de templo (Re2 + La2)
    const freqs = [73.42, 110.0, 146.83];
    const gains = [0.06, 0.04, 0.025];
    freqs.forEach((f, idx) => {
      const osc = this.ctx.createOscillator();
      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      const g = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();

      osc.type = "sine";
      osc.frequency.value = f;

      filter.type = "lowpass";
      filter.frequency.value = 320;

      lfo.type = "sine";
      lfo.frequency.value = 0.07 + idx * 0.03;
      lfoGain.gain.value = gains[idx] * 0.35;

      g.gain.value = gains[idx];
      lfo.connect(lfoGain);
      lfoGain.connect(g.gain);

      osc.connect(filter);
      filter.connect(g);
      g.connect(this.musicGain);

      osc.start();
      lfo.start();
      this.droneNodes.push(osc, lfo);
    });
  }

  _playGuzhengPluck(freq, duration = 4.2, amp = 0.16, bend = false) {
    if (!this.ctx || !this.musicEnabled || this.isMuted) return;
    const now = this.ctx.currentTime;

    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const env = this.ctx.createGain();

    osc1.type = "triangle";
    osc2.type = "sine";
    osc1.frequency.setValueAtTime(freq, now);
    osc2.frequency.setValueAtTime(freq * 2, now);

    // Sutil vibrato / deslizamiento clásico de cuerda de guzheng
    if (bend) {
      osc1.frequency.setValueAtTime(freq * 0.985, now);
      osc1.frequency.exponentialRampToValueAtTime(freq, now + 0.14);
      osc2.frequency.setValueAtTime(freq * 1.97, now);
      osc2.frequency.exponentialRampToValueAtTime(freq * 2, now + 0.14);
    }

    filter.type = "lowpass";
    filter.frequency.setValueAtTime(Math.min(2600, freq * 5), now);
    filter.frequency.exponentialRampToValueAtTime(freq * 1.3, now + duration * 0.85);
    filter.Q.value = 1.4;

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(amp, now + 0.018);
    env.gain.exponentialRampToValueAtTime(amp * 0.32, now + 0.6);
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    const g2 = this.ctx.createGain();
    g2.gain.value = 0.25;

    osc1.connect(filter);
    osc2.connect(g2);
    g2.connect(filter);
    filter.connect(env);
    env.connect(this.musicGain);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + duration + 0.05);
    osc2.stop(now + duration + 0.05);
  }

  _playDiziBreath(freq, duration = 3.8, amp = 0.055) {
    if (!this.ctx || !this.musicEnabled || this.isMuted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const vib = this.ctx.createOscillator();
    const vibGain = this.ctx.createGain();
    const env = this.ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now);
    vib.frequency.value = 4.6;
    vibGain.gain.value = freq * 0.008;
    vib.connect(vibGain);
    vibGain.connect(osc.frequency);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(amp, now + 0.85);
    env.gain.linearRampToValueAtTime(amp * 0.7, now + duration - 1.0);
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(env);
    env.connect(this.musicGain);

    osc.start(now);
    vib.start(now);
    osc.stop(now + duration + 0.05);
    vib.stop(now + duration + 0.05);
  }

  _scheduleNextGuzhengNote() {
    if (!this.isAmbientPlaying) return;
    // Frases contemplativas espaciadas al estilo música clásica de montaña y agua (Guqin / Guzheng)
    const motifs = [
      [0, 3, 5, 4, 2, 0],
      [5, 7, 8, 5, 3, 4],
      [2, 3, 5, 6, 5, 3],
      [0, 1, 3, 4, 5, 7]
    ];
    const motif = motifs[Math.floor(this.phraseStep / 6) % motifs.length];
    const noteIdx = motif[this.phraseStep % 6];
    const freq = this.scale[noteIdx];
    const shouldBend = Math.random() < 0.35;

    this._playGuzhengPluck(freq, 4.5, 0.13 + Math.random() * 0.04, shouldBend);

    // Ocasional nota grave acompañante
    if (this.phraseStep % 4 === 0) {
      const bassFreq = this.lowScale[noteIdx % this.lowScale.length];
      setTimeout(() => {
        if (this.isAmbientPlaying) {
          this._playGuzhengPluck(bassFreq, 5.2, 0.09, false);
        }
      }, 280);
    }

    // Ocasional flauta de bambú lejana
    if (this.phraseStep % 9 === 5) {
      const fluteFreq = this.scale[(noteIdx + 2) % this.scale.length];
      setTimeout(() => {
        if (this.isAmbientPlaying) {
          this._playDiziBreath(fluteFreq, 4.2, 0.045);
        }
      }, 750);
    }

    this.phraseStep++;
    const nextDelay = 1900 + Math.random() * 2100;
    this.musicTimer = setTimeout(() => this._scheduleNextGuzhengNote(), nextDelay);
  }

  /* ===================== EFECTOS RITUALES ===================== */

  playWaterWash() {
    this.init();
    if (!this.ctx || !this.sfxEnabled || this.isMuted) return;
    const now = this.ctx.currentTime;
    if (now - this.lastWashSoundTime < 0.14) return;
    this.lastWashSoundTime = now;

    // Suave ruido filtrado de agua corriendo + gota cristalina
    const dur = 0.28;
    const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      const env = Math.sin((i / data.length) * Math.PI);
      data[i] = (Math.random() * 2 - 1) * env * 0.35;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(750 + Math.random() * 750, now);
    filter.frequency.exponentialRampToValueAtTime(1400 + Math.random() * 500, now + dur);
    filter.Q.value = 3.2;

    const g = this.ctx.createGain();
    g.gain.value = 0.24;

    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(now);

    // Pequeña gota de agua tonal
    if (Math.random() < 0.55) {
      const drop = this.ctx.createOscillator();
      const dg = this.ctx.createGain();
      const baseF = 600 + Math.random() * 520;
      drop.type = "sine";
      drop.frequency.setValueAtTime(baseF, now);
      drop.frequency.exponentialRampToValueAtTime(baseF * 1.55, now + 0.09);
      dg.gain.setValueAtTime(0.001, now);
      dg.gain.linearRampToValueAtTime(0.06, now + 0.015);
      dg.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
      drop.connect(dg);
      dg.connect(this.sfxGain);
      drop.start(now);
      drop.stop(now + 0.16);
    }
  }

  playPurifiedChime() {
    this.init();
    if (!this.ctx || !this.sfxEnabled || this.isMuted) return;
    // Arpegio ascendente luminoso de campana de jade
    const notes = [587.33, 739.99, 880.0, 1174.66];
    notes.forEach((f, idx) => {
      const t = this.ctx.currentTime + idx * 0.13;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(f, t);
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(0.14, t + 0.015);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 2.4);
      osc.connect(env);
      env.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 2.5);
    });
  }

  playCoinToss() {
    this.init();
    if (!this.ctx || !this.sfxEnabled || this.isMuted) return;
    // Tres monedas de bronce antiguo tintineando y cayendo sobre tela
    const strikes = [0.0, 0.11, 0.23, 0.42, 0.56, 0.72];
    strikes.forEach((offset, idx) => {
      const t = this.ctx.currentTime + offset;
      const baseFreq = 2200 + (idx % 3) * 420 + Math.random() * 240;
      [1, 1.47, 2.31].forEach((ratio, hIdx) => {
        const osc = this.ctx.createOscillator();
        const env = this.ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(baseFreq * ratio, t);
        const amp = (idx < 3 ? 0.08 : 0.05) / (hIdx + 1);
        env.gain.setValueAtTime(0.0001, t);
        env.gain.linearRampToValueAtTime(amp, t + 0.005);
        env.gain.exponentialRampToValueAtTime(0.0001, t + (idx < 3 ? 0.22 : 0.14));
        osc.connect(env);
        env.connect(this.sfxGain);
        osc.start(t);
        osc.stop(t + 0.25);
      });
    });
  }

  playStalkShuffle() {
    this.init();
    if (!this.ctx || !this.sfxEnabled || this.isMuted) return;
    // Sonido suave de varillas de bambú / milenrama rozándose y golpeando la mesa
    for (let i = 0; i < 6; i++) {
      const t = this.ctx.currentTime + i * 0.075 + Math.random() * 0.025;
      const dur = 0.06;
      const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let j = 0; j < data.length; j++) {
        data[j] = (Math.random() * 2 - 1) * Math.exp(-j / (data.length * 0.35));
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;

      const filter = this.ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = 1100 + Math.random() * 900;
      filter.Q.value = 4.5;

      const g = this.ctx.createGain();
      g.gain.value = 0.22;

      src.connect(filter);
      filter.connect(g);
      g.connect(this.sfxGain);
      src.start(t);
    }
  }

  playLineReveal(isChanging = false) {
    this.init();
    if (!this.ctx || !this.sfxEnabled || this.isMuted) return;
    const now = this.ctx.currentTime;
    const notes = isChanging ? [440, 587.33, 880, 1174.66] : [369.99, 587.33];
    notes.forEach((f, idx) => {
      const t = now + idx * 0.06;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = isChanging ? "triangle" : "sine";
      osc.frequency.setValueAtTime(f, t);
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(isChanging ? 0.11 : 0.12, t + 0.02);
      env.gain.exponentialRampToValueAtTime(0.0001, t + (isChanging ? 2.1 : 1.4));
      osc.connect(env);
      env.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 2.2);
    });
  }

  playGong() {
    this.init();
    if (!this.ctx || !this.sfxEnabled || this.isMuted) return;
    const now = this.ctx.currentTime;
    // Gong cálido de templo chino con armónicos inarmónicos suaves
    const partials = [
      { f: 110.0, a: 0.26, d: 5.2 },
      { f: 164.8, a: 0.15, d: 4.5 },
      { f: 220.0, a: 0.12, d: 3.8 },
      { f: 288.0, a: 0.08, d: 3.0 },
      { f: 412.0, a: 0.05, d: 2.2 }
    ];
    partials.forEach((p) => {
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(p.f, now);
      osc.frequency.exponentialRampToValueAtTime(p.f * 0.992, now + p.d);
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(p.a, now + 0.035);
      env.gain.exponentialRampToValueAtTime(0.0001, now + p.d);
      osc.connect(env);
      env.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + p.d + 0.1);
    });
  }

  playBell() {
    this.init();
    if (!this.ctx || !this.sfxEnabled || this.isMuted) return;
    const now = this.ctx.currentTime;
    [587.33, 880.0].forEach((f, idx) => {
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(f, now);
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(idx === 0 ? 0.1 : 0.05, now + 0.015);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 1.8);
      osc.connect(env);
      env.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 1.9);
    });
  }

  playWheelTick(index = 0) {
    if (!this.ctx || this.ctx.state !== "running" || !this.sfxEnabled || this.isMuted) return;
    const now = this.ctx.currentTime;
    if (this._lastTick && now - this._lastTick < 0.09) return;
    this._lastTick = now;

    const freq = this.scale[Math.abs(index) % this.scale.length];
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.032, now + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
    osc.connect(env);
    env.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.38);
  }
}

window.mysticalAudio = new MysticalAudioEngine();
