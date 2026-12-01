/**
 * I Ching — El Libro de los Cambios
 * Orquestador principal de la aplicación:
 *  - Partículas ambientales místicas
 *  - Ritual paso a paso (Virtual Monedas / Virtual 50 Palos / Físico Monedas / Físico Palos)
 *  - Cuenco interactivo de lavado/purificación en agua sagrada
 *  - Rueda circular en modo dark reactiva en vivo
 *  - Lector digitalizado completo de los 64 hexagramas (Richard Wilhelm) + Matriz Bagua 8x8
 *  - Santuario del Maestro Confucio con Gemini API + Chat contextual multi-turno
 *  - Descarga en PDF místico
 */
(function () {
  "use strict";

  const DATA = window.ICHING_DATA;
  const TRIGRAMS = DATA.trigrams;
  const HEXAGRAMS = DATA.hexagrams;
  const HEX_BY_NUM = new Map(HEXAGRAMS.map((h) => [h.number, h]));
  const HEX_BY_BIN = new Map(HEXAGRAMS.map((h) => [h.binary, h]));

  const LINE_NAMES = [
    "Línea 1 · Base",
    "Línea 2 · Segundo Lugar",
    "Línea 3 · Tercer Lugar",
    "Línea 4 · Cuarto Lugar",
    "Línea 5 · Quinto Lugar",
    "Línea 6 · Cima"
  ];

  // =========================================================================
  // ESTADO GLOBAL DE LA SESIÓN
  // =========================================================================
  const state = {
    view: "ritual",      // 'ritual' | 'book' | 'wheel'
    step: 1,             // 1..5
    maxStepReached: 1,
    mode: "virtual",     // 'virtual' | 'physical'
    method: "coins",     // 'coins' | 'stalks'

    // Paso 2: Purificación
    washProgress: 0,
    isPurified: false,
    washRipples: [],
    washSparkles: [],
    autoWashRunning: false,

    // Paso 3: Pregunta e intención
    question: "",
    lifeDetails: "",

    // Paso 4: Tirada de las 6 líneas
    lines: [],           // Valores 6, 7, 8, 9 (índice 0 = Línea 1 abajo .. índice 5 = Línea 6 arriba)
    castLogs: [],        // Anotaciones textuales de cada lanzamiento
    isAnimatingCast: false,
    lastCoinFaces: [3, 2, 3],

    // Estado de Palos Virtuales (3 divisiones por línea)
    stalkSubStep: 0,     // 0, 1, 2
    stalkRemaining: 49,
    stalkDivisions: [],  // Ej. [5, 8, 4]
    stalkLeftCount: 24,
    stalkRightCount: 25,

    // Estado de Modo Físico
    physCoins: [3, 3, 2],      // 2 = Cara (Yin), 3 = Sello (Yang)
    physStalkDivs: [5, 4, 8],  // div1 in [5,9], div2 in [4,8], div3 in [4,8]

    // Paso 5: Lectura completa y resultado
    currentReading: null,
    activeBookTab: "primary",
    bookSelectedHex: 1,
    bookShowingGuide: false
  };

  let ritualWheel = null;
  let explorerWheel = null;
  let washAnimFrame = null;

  // =========================================================================
  // UTILIDADES GENERALES
  // =========================================================================
  const $ = (id) => document.getElementById(id);

  function escapeHtml(str) {
    if (!str) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function showToast(msg, isError = false) {
    const container = $("toast-container");
    const t = document.createElement("div");
    t.className = "toast" + (isError ? " is-error" : "");
    t.textContent = msg;
    container.appendChild(t);
    setTimeout(() => {
      t.style.opacity = "0";
      t.style.transform = "translateY(8px)";
      t.style.transition = "all 0.3s ease";
      setTimeout(() => t.remove(), 320);
    }, 3600);
  }

  function getMethodLabel() {
    const modeTxt = state.mode === "virtual" ? "Ritual Virtual" : "Tirada Física (Vida Real)";
    const methTxt = state.method === "coins" ? "Tres Monedas Chinas" : "50 Palos de Milenrama (Aquilea)";
    return `${modeTxt} · ${methTxt}`;
  }

  function lineValueInfo(val) {
    switch (val) {
      case 6: return { val: 6, bit: "0", transBit: "1", changing: true,  name: "Yin Viejo (6)",  short: "6 · Yin Mutante ×", mark: "×" };
      case 7: return { val: 7, bit: "1", transBit: "1", changing: false, name: "Yang Joven (7)", short: "7 · Yang",          mark: "" };
      case 8: return { val: 8, bit: "0", transBit: "0", changing: false, name: "Yin Joven (8)",  short: "8 · Yin",           mark: "" };
      case 9: return { val: 9, bit: "1", transBit: "0", changing: true,  name: "Yang Viejo (9)", short: "9 · Yang Mutante ○", mark: "○" };
      default: return null;
    }
  }

  function buildHexagramSvg(binaryStr, rawLines = null, colorHex = "#f4da88") {
    const w = 72, h = 84;
    const barH = 8.5;
    const gapY = (h - 6 * barH) / 5;
    const breakGap = 14;
    const halfW = (w - breakGap) / 2;
    let svg = `<svg class="hex-diagram-svg" viewBox="0 0 ${w + 18} ${h}" aria-hidden="true">`;

    for (let i = 0; i < 6; i++) {
      // i=0 es línea 1 (abajo), i=5 es línea 6 (arriba)
      const y = (5 - i) * (barH + gapY);
      const bit = binaryStr[i];
      const raw = rawLines ? rawLines[i] : null;
      const isChanging = raw === 6 || raw === 9;
      const fill = isChanging ? "#66e2c8" : colorHex;

      if (bit === "1") {
        svg += `<rect x="0" y="${y.toFixed(1)}" width="${w}" height="${barH}" rx="3.5" fill="${fill}" />`;
      } else {
        svg += `<rect x="0" y="${y.toFixed(1)}" width="${halfW}" height="${barH}" rx="3.5" fill="${fill}" />`;
        svg += `<rect x="${(halfW + breakGap).toFixed(1)}" y="${y.toFixed(1)}" width="${halfW}" height="${barH}" rx="3.5" fill="${fill}" />`;
      }

      if (isChanging) {
        const cx = w + 10;
        const cy = y + barH / 2;
        if (raw === 9) {
          svg += `<circle cx="${cx}" cy="${cy.toFixed(1)}" r="4.5" fill="none" stroke="#66e2c8" stroke-width="2" />`;
        } else {
          svg += `<line x1="${cx - 4}" y1="${(cy - 4).toFixed(1)}" x2="${cx + 4}" y2="${(cy + 4).toFixed(1)}" stroke="#66e2c8" stroke-width="2" stroke-linecap="round" />`;
          svg += `<line x1="${cx + 4}" y1="${(cy - 4).toFixed(1)}" x2="${cx - 4}" y2="${(cy + 4).toFixed(1)}" stroke="#66e2c8" stroke-width="2" stroke-linecap="round" />`;
        }
      }
    }
    svg += "</svg>";
    return svg;
  }

  // =========================================================================
  // PARTÍCULAS AMBIENTALES MÍSTICAS DE FONDO
  // =========================================================================
  function initAmbientCanvas() {
    const canvas = $("ambient-canvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    let W = 0, H = 0;

    const particles = Array.from({ length: 46 }, () => ({
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      r: 0.7 + Math.random() * 1.9,
      vy: -0.14 - Math.random() * 0.28,
      vx: (Math.random() - 0.5) * 0.16,
      alpha: 0.18 + Math.random() * 0.45,
      hue: Math.random() < 0.78 ? "212, 175, 55" : "88, 209, 181"
    }));

    function resize() {
      W = canvas.width = window.innerWidth;
      H = canvas.height = window.innerHeight;
    }
    resize();
    window.addEventListener("resize", resize);

    function tick() {
      ctx.clearRect(0, 0, W, H);
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        if (p.y < -10) { p.y = H + 10; p.x = Math.random() * W; }
        if (p.x < -10) p.x = W + 10;
        if (p.x > W + 10) p.x = -10;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${p.hue}, ${p.alpha})`;
        ctx.fill();
      }
      requestAnimationFrame(tick);
    }
    tick();
  }

  // =========================================================================
  // NAVEGACIÓN PRINCIPAL Y CONTROLES DE AUDIO / CONFIGURACIÓN
  // =========================================================================
  function switchView(viewName) {
    state.view = viewName;
    document.querySelectorAll(".view-section").forEach((sec) => {
      sec.classList.toggle("active", sec.id === `view-${viewName}`);
    });
    document.querySelectorAll(".nav-tab").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.view === viewName);
    });

    if (viewName === "wheel" && !explorerWheel) {
      initExplorerWheel();
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function goToStep(stepNum) {
    state.step = stepNum;
    if (stepNum > state.maxStepReached) state.maxStepReached = stepNum;

    document.querySelectorAll(".ritual-stage").forEach((el) => {
      el.classList.toggle("active", el.id === `stage-${stepNum}`);
    });

    document.querySelectorAll("#ritual-stepper .step-pill").forEach((pill) => {
      const n = Number(pill.dataset.step);
      pill.classList.toggle("is-active", n === stepNum);
      pill.classList.toggle("is-done", n < stepNum || (n <= state.maxStepReached && n !== stepNum));
    });

    if (stepNum === 2) setupWashStage();
    if (stepNum === 4) setupCastingStage();
    if (stepNum === 5) setupResultStage();

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function initHeaderAndAudioControls() {
    $("brand-home").addEventListener("click", () => switchView("ritual"));

    document.querySelectorAll(".nav-tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        window.mysticalAudio.init();
        switchView(btn.dataset.view);
      });
    });

    document.querySelectorAll("#ritual-stepper .step-pill").forEach((pill) => {
      pill.addEventListener("click", () => {
        const target = Number(pill.dataset.step);
        if (target <= state.maxStepReached && target !== state.step) {
          goToStep(target);
        }
      });
    });

    const btnMusic = $("btn-toggle-music");
    const btnSfx = $("btn-toggle-sfx");
    const btnMute = $("btn-toggle-mute");
    const slider = $("volume-slider");

    btnMusic.addEventListener("click", () => {
      const on = window.mysticalAudio.toggleMusic();
      btnMusic.classList.toggle("is-off", !on);
      showToast(on ? "🎵 Música china mística activada" : "Música ambiental pausada");
    });

    btnSfx.addEventListener("click", () => {
      const on = window.mysticalAudio.toggleSfx();
      btnSfx.classList.toggle("is-off", !on);
      showToast(on ? "🔔 Sonidos rituales activados" : "Sonidos rituales desactivados");
    });

    btnMute.addEventListener("click", () => {
      const muted = window.mysticalAudio.toggleMute();
      btnMute.textContent = muted ? "🔇" : "🔊";
      btnMute.classList.toggle("is-off", muted);
    });

    slider.addEventListener("input", () => {
      window.mysticalAudio.init();
      window.mysticalAudio.setVolume(Number(slider.value) / 100);
    });

    // Modal de configuración del servidor proxy seguro (DeepSeek / Cloudflare Worker)
    const modal = $("settings-modal");
    const input = $("settings-api-input");
    const status = $("settings-key-status");

    function refreshProxyStatus() {
      const custom = localStorage.getItem(window.ICHING_CONFIG.STORAGE_KEY_PROXY);
      if (custom && custom.trim()) {
        status.textContent = "● Usando URL de proxy personalizada guardada en este navegador.";
        input.value = custom;
      } else {
        status.textContent = "● Conectado al proxy seguro de DeepSeek en Cloudflare (clave cifrada en servidor).";
        input.value = "";
      }
    }

    $("btn-open-settings").addEventListener("click", () => {
      refreshProxyStatus();
      modal.classList.add("open");
    });

    $("btn-close-settings").addEventListener("click", () => modal.classList.remove("open"));
    modal.addEventListener("click", (e) => {
      if (e.target === modal) modal.classList.remove("open");
    });

    $("btn-save-settings").addEventListener("click", () => {
      const val = input.value.trim();
      if (val && /^https?:\/\//i.test(val)) {
        localStorage.setItem(window.ICHING_CONFIG.STORAGE_KEY_PROXY, val.replace(/\/+$/, ""));
        showToast("URL de servidor proxy personalizada guardada.");
      } else if (!val) {
        localStorage.removeItem(window.ICHING_CONFIG.STORAGE_KEY_PROXY);
        showToast("Se restauró el proxy seguro predeterminado.");
      } else {
        showToast("Ingresa una URL válida que empiece por https://", true);
        return;
      }
      modal.classList.remove("open");
    });
  }

  // =========================================================================
  // PASO 1: ELECCIÓN DE CAMINO Y MÉTODO
  // =========================================================================
  function initStep1() {
    document.querySelectorAll(".method-option").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".method-option").forEach((b) => b.classList.remove("selected"));
        btn.classList.add("selected");
        state.mode = btn.dataset.mode;
        state.method = btn.dataset.method;
        window.mysticalAudio.init();
        window.mysticalAudio.playBell();
      });
    });

    $("btn-start-ritual").addEventListener("click", () => {
      window.mysticalAudio.init();
      window.mysticalAudio.startAmbient();
      window.mysticalAudio.playBell();

      // Reiniciar lavado si cambió el método
      state.washProgress = 0;
      state.isPurified = false;
      goToStep(2);
    });
  }

  // =========================================================================
  // PASO 2: PURIFICACIÓN RITUAL — LAVADO EN AGUA SAGRADA
  // =========================================================================
  function setupWashStage() {
    const isCoins = state.method === "coins";
    const isPhys = state.mode === "physical";
    const objLabel = isCoins ? "tus Tres Monedas" : "tus 50 Palos de Milenrama";

    $("wash-kicker").textContent = isPhys
      ? "Paso 2 · Preparación y Purificación Real"
      : "Paso 2 · Purificación Ritual en Agua Clara";

    $("wash-title").textContent = isPhys
      ? `Purifica tus Manos y ${objLabel}`
      : `Lava y Purifica ${objLabel} en el Cuenco Sagrado`;

    $("wash-lead").textContent = isPhys
      ? `En la tradición viva del I Ching, antes de lanzar ${isCoins ? "las monedas" : "los palos"} reales se enjuagan con agua limpia para despejar la mente. Puedes acompañar tu limpieza real deslizando sobre el cuenco o avanzar cuando estés listo.`
      : `Al igual que en el ritual tradicional, lava ${isCoins ? "las tres monedas de bronce" : "el haz de varillas de milenrama"} en el agua clara deslizando tu cursor o dedo sobre el cuenco hasta que el brillo dorado quede completamente purificado.`;

    // Dibujar los elementos sumergidos dentro del cuenco
    const basinItems = $("basin-items");
    if (isCoins) {
      basinItems.innerHTML = [0, 1, 2]
        .map(
          (i) => `
          <div class="basin-coin" style="transform: rotate(${(i - 1) * 14}deg) translateY(${i === 1 ? -14 : 12}px);">
            <span class="coin-glyph-top">乾</span>
            <span class="coin-glyph-bot">寶</span>
          </div>`
        )
        .join("");
    } else {
      const bars = Array.from({ length: 18 }, (_, i) => {
        const h = 175 + ((i * 19) % 32);
        return `<div class="basin-stalk-bar" style="height:${h}px;"></div>`;
      }).join("");
      basinItems.innerHTML = `<div class="basin-stalks">${bars}</div>`;
    }

    // En modo físico permitimos continuar de inmediato aunque igual puedan disfrutar del cuenco
    if (isPhys) {
      $("btn-wash-next").disabled = false;
      $("btn-auto-wash").textContent = "💧 Simular Purificación en Agua";
    } else {
      $("btn-wash-next").disabled = !state.isPurified;
      $("btn-auto-wash").textContent = "💧 Sumergir y Lavar en Agua";
    }

    updateWashVisuals();
    startWashCanvasLoop();
  }

  function updateWashVisuals() {
    const pct = Math.min(100, Math.round(state.washProgress));
    $("wash-percent").textContent = `${pct}%`;
    $("wash-progress-fill").style.width = `${pct}%`;

    const tarnishOpacity = Math.max(0, 1 - pct / 100);
    $("wash-tarnish").style.opacity = tarnishOpacity.toFixed(2);
    $("basin-items").style.filter = `brightness(${(0.58 + (pct / 100) * 0.62).toFixed(2)}) saturate(${(0.45 + (pct / 100) * 0.85).toFixed(2)})`;
    $("sacred-basin").classList.toggle("is-pure", pct >= 100);

    $("chk-wash-1").classList.toggle("is-checked", pct >= 30);
    $("chk-wash-2").classList.toggle("is-checked", pct >= 65);
    $("chk-wash-3").classList.toggle("is-checked", pct >= 100);

    const status = $("wash-status-msg");
    const hint = $("wash-hint");
    if (pct === 0) {
      status.textContent = "Sumerge tus manos en el agua clara y frota suavemente en círculos...";
      hint.textContent = "✨ Desliza suavemente sobre el agua";
    } else if (pct < 40) {
      status.textContent = "El agua clara disipa el polvo del mundo cotidiano...";
      hint.textContent = "💧 Continúa lavando suavemente...";
    } else if (pct < 80) {
      status.textContent = state.method === "coins"
        ? "El bronce antiguo recobra su resplandor dorado..."
        : "Las varillas de milenrama se llenan de calma y claridad...";
      hint.textContent = "✨ Casi purificados...";
    } else if (pct < 100) {
      status.textContent = "Secando suavemente entre el aroma sereno del incienso...";
      hint.textContent = "🕯️ Último instante de purificación...";
    } else {
      status.textContent = "✦ Elementos completamente purificados y consagrados para el oráculo.";
      hint.textContent = "✦ Purificación Completa";
      if (!state.isPurified) {
        state.isPurified = true;
        $("btn-wash-next").disabled = false;
        window.mysticalAudio.playPurifiedChime();
        showToast("✦ Tus elementos han sido purificados.");
      }
    }
  }

  function addWashInteraction(relX, relY, amount = 2.4) {
    state.washRipples.push({ x: relX, y: relY, r: 6, maxR: 85 + Math.random() * 55, alpha: 0.72 });
    if (Math.random() < 0.65) {
      state.washSparkles.push({
        x: relX + (Math.random() - 0.5) * 32,
        y: relY + (Math.random() - 0.5) * 32,
        vy: -0.7 - Math.random() * 0.9,
        alpha: 0.95,
        size: 1.5 + Math.random() * 2.5
      });
    }
    window.mysticalAudio.playWaterWash();
    if (state.washProgress < 100) {
      state.washProgress = Math.min(100, state.washProgress + amount);
      updateWashVisuals();
    }
  }

  function startWashCanvasLoop() {
    if (washAnimFrame) return;
    const canvas = $("wash-canvas");
    const ctx = canvas.getContext("2d");

    function render() {
      if (state.step !== 2) {
        washAnimFrame = null;
        return;
      }
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Ondas concéntricas de agua
      for (let i = state.washRipples.length - 1; i >= 0; i--) {
        const rp = state.washRipples[i];
        rp.r += 1.9;
        rp.alpha *= 0.955;
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(130, 232, 215, ${rp.alpha.toFixed(3)})`;
        ctx.lineWidth = 1.8;
        ctx.stroke();
        if (rp.r >= rp.maxR || rp.alpha < 0.02) {
          state.washRipples.splice(i, 1);
        }
      }

      // Destellos dorados de purificación
      for (let i = state.washSparkles.length - 1; i >= 0; i--) {
        const sp = state.washSparkles[i];
        sp.y += sp.vy;
        sp.alpha *= 0.95;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.size, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(248, 224, 146, ${sp.alpha.toFixed(3)})`;
        ctx.fill();
        if (sp.alpha < 0.03) state.washSparkles.splice(i, 1);
      }

      washAnimFrame = requestAnimationFrame(render);
    }
    washAnimFrame = requestAnimationFrame(render);
  }

  function initStep2() {
    const basin = $("sacred-basin");
    const canvas = $("wash-canvas");
    let isPointerDown = false;
    let lastPt = null;

    function getLocalCoords(clientX, clientY) {
      const rect = basin.getBoundingClientRect();
      return {
        x: ((clientX - rect.left) / rect.width) * canvas.width,
        y: ((clientY - rect.top) / rect.height) * canvas.height
      };
    }

    basin.addEventListener("pointerdown", (e) => {
      isPointerDown = true;
      const pt = getLocalCoords(e.clientX, e.clientY);
      lastPt = pt;
      addWashInteraction(pt.x, pt.y, 4.5);
    });

    window.addEventListener("pointerup", () => {
      isPointerDown = false;
      lastPt = null;
    });

    basin.addEventListener("pointermove", (e) => {
      // Permite lavar tanto arrastrando como deslizando suavemente sobre el agua
      if (state.step !== 2) return;
      const pt = getLocalCoords(e.clientX, e.clientY);
      if (lastPt) {
        const dist = Math.hypot(pt.x - lastPt.x, pt.y - lastPt.y);
        if (dist < 14) return;
      }
      lastPt = pt;
      addWashInteraction(pt.x, pt.y, isPointerDown ? 3.2 : 1.9);
    });

    // Botón accesible de lavado guiado automático (onda suave en espiral)
    $("btn-auto-wash").addEventListener("click", () => {
      if (state.autoWashRunning) return;
      if (state.washProgress >= 100) {
        state.washProgress = 0;
        state.isPurified = false;
      }
      state.autoWashRunning = true;
      let angle = 0;
      const timer = setInterval(() => {
        if (state.step !== 2 || state.washProgress >= 100) {
          clearInterval(timer);
          state.autoWashRunning = false;
          return;
        }
        angle += 0.65;
        const cx = 210 + Math.cos(angle) * 78;
        const cy = 210 + Math.sin(angle) * 78;
        addWashInteraction(cx, cy, 5.2);
      }, 110);
    });

    $("btn-wash-back").addEventListener("click", () => goToStep(1));
    $("btn-wash-next").addEventListener("click", () => {
      window.mysticalAudio.playBell();
      goToStep(3);
    });
  }

  // =========================================================================
  // PASO 3: INTENCIÓN, PREGUNTA Y DETALLES DE VIDA
  // =========================================================================
  function initStep3() {
    document.querySelectorAll("#stage-3 .chip-btn").forEach((chip) => {
      chip.addEventListener("click", () => {
        $("input-question").value = chip.dataset.prompt;
        $("input-question").focus();
      });
    });

    $("btn-intention-back").addEventListener("click", () => goToStep(2));

    $("btn-intention-next").addEventListener("click", () => {
      state.question = $("input-question").value.trim();
      state.lifeDetails = $("input-life-details").value.trim();
      window.mysticalAudio.playBell();
      goToStep(4);
    });
  }

  // =========================================================================
  // PASO 4: ALTAR DE CONSULTA + RUEDA CIRCULAR INTERACTIVA (6 LÍNEAS)
  // =========================================================================
  function setupCastingStage() {
    if (!ritualWheel) {
      ritualWheel = new window.IChingWheel($("ritual-wheel-container"), {
        interactive: true,
        onHoverHexagram: (hex) => {
          const info = $("ritual-wheel-info");
          if (hex) {
            const up = TRIGRAMS[hex.upperTrigram];
            const lo = TRIGRAMS[hex.lowerTrigram];
            info.innerHTML = `<strong>#${hex.number} ${escapeHtml(hex.hanzi)} · ${escapeHtml(hex.name)}</strong> (${up.unicode} ${up.element} sobre ${lo.unicode} ${lo.element})`;
          } else {
            refreshWheelStatusText();
          }
        },
        onSelectHexagram: (hex) => {
          showToast(`Hexagrama #${hex.number}: ${hex.name} (${hex.hanzi})`);
        }
      });
    }

    $("altar-method-kicker").textContent = getMethodLabel();
    renderHexBuilderStack();
    renderCastInteractiveBox();
    updateWheelFromLines();
  }

  function refreshWheelStatusText() {
    const info = $("ritual-wheel-info");
    const cand = $("ritual-wheel-candidates");
    const n = state.lines.length;
    const remaining = Math.pow(2, 6 - n);

    if (n === 0) {
      info.textContent = "Lanza o registra la Línea 1 (Base) para despertar el mandala circular.";
      cand.textContent = "64 caminos abiertos";
    } else if (n < 3) {
      cand.textContent = `${remaining} hexagramas en resonancia`;
      info.textContent = `Líneas 1 a ${n} reveladas · La rueda se alinea con el bigrama naciente.`;
    } else if (n === 3) {
      const lowerBin = state.lines.slice(0, 3).map((v) => lineValueInfo(v).bit).join("");
      const tri = Object.values(TRIGRAMS).find((t) => t.binary === lowerBin);
      cand.textContent = "8 hexagramas posibles";
      info.innerHTML = `Trigrama Inferior revelado: <strong>${tri.unicode} ${tri.hanzi} ${tri.name} (${tri.element})</strong>`;
    } else if (n < 6) {
      cand.textContent = `${remaining} hexagramas restantes`;
      info.textContent = `Línea ${n} inscrita · El oráculo converge hacia tu hexagrama...`;
    } else {
      const pBin = state.lines.map((v) => lineValueInfo(v).bit).join("");
      const tBin = state.lines.map((v) => lineValueInfo(v).transBit).join("");
      const pHex = HEX_BY_BIN.get(pBin);
      const tHex = pBin !== tBin ? HEX_BY_BIN.get(tBin) : null;
      cand.textContent = tHex ? `#${pHex.number} → #${tHex.number}` : `Hexagrama #${pHex.number}`;
      info.innerHTML = tHex
        ? `<strong>#${pHex.number} ${pHex.hanzi} ${escapeHtml(pHex.name)}</strong> muta hacia <strong style="color:var(--jade);">#${tHex.number} ${tHex.hanzi} ${escapeHtml(tHex.name)}</strong>`
        : `<strong>#${pHex.number} ${pHex.hanzi} ${escapeHtml(pHex.name)}</strong> (estable, sin mutaciones)`;
    }
  }

  function updateWheelFromLines() {
    if (!ritualWheel) return;
    const partialBin = state.lines.map((v) => lineValueInfo(v).bit).join("");
    let transBin = null;
    if (state.lines.length === 6) {
      const tb = state.lines.map((v) => lineValueInfo(v).transBit).join("");
      if (tb !== partialBin) transBin = tb;
    }
    ritualWheel.setProgress(partialBin, transBin);
    refreshWheelStatusText();
  }

  function renderHexBuilderStack() {
    const stack = $("hex-lines-stack");
    const nextIdx = state.lines.length;
    $("lines-count-badge").textContent = `${nextIdx} / 6 líneas`;

    stack.innerHTML = "";
    for (let i = 0; i < 6; i++) {
      const val = state.lines[i];
      const info = val ? lineValueInfo(val) : null;
      const slot = document.createElement("div");
      slot.className = "hex-line-slot";
      if (i === nextIdx) slot.classList.add("is-current");
      if (info) {
        slot.classList.add("is-revealed");
        if (info.changing) slot.classList.add("is-changing");
      }

      let barHtml = `<div class="bar-placeholder"></div>`;
      if (info) {
        barHtml = info.bit === "1"
          ? `<div class="bar-yang"></div>`
          : `<div class="bar-yin"><span></span><span></span></div>`;
      }

      const metaHtml = info
        ? (info.changing ? `<span class="mut-badge">${info.short}</span>` : info.short)
        : (i === nextIdx ? `<span style="color:var(--gold);">Esperando...</span>` : "—");

      slot.innerHTML = `
        <span class="slot-index-label">L${i + 1} ${i === 0 ? "Base" : i === 5 ? "Cima" : ""}</span>
        <div class="slot-bar-wrap">${barHtml}</div>
        <span class="slot-meta">${metaHtml}</span>
      `;
      stack.appendChild(slot);
    }

    // Actualizar bitácora de anotaciones
    const logEl = $("cast-log-list");
    if (state.castLogs.length === 0) {
      logEl.innerHTML = `<div style="font-style:italic; text-align:center;">Las anotaciones de cada lanzamiento aparecerán aquí...</div>`;
    } else {
      logEl.innerHTML = state.castLogs
        .map((txt, idx) => `<div><strong style="color:var(--gold);">L${idx + 1}:</strong> ${escapeHtml(txt)}</div>`)
        .join("");
      logEl.scrollTop = logEl.scrollHeight;
    }

    // Mostrar botón final si ya están las 6 líneas
    const done = state.lines.length === 6;
    $("cast-complete-cta").style.display = done ? "block" : "none";
    if (done) {
      const pBin = state.lines.map((v) => lineValueInfo(v).bit).join("");
      const tBin = state.lines.map((v) => lineValueInfo(v).transBit).join("");
      const pHex = HEX_BY_BIN.get(pBin);
      const tHex = pBin !== tBin ? HEX_BY_BIN.get(tBin) : null;
      $("cast-complete-preview").innerHTML = tHex
        ? `Se ha revelado <strong>#${pHex.number} ${pHex.hanzi} — ${escapeHtml(pHex.name)}</strong>, en transformación hacia <strong style="color:var(--jade);">#${tHex.number} ${tHex.hanzi} — ${escapeHtml(tHex.name)}</strong>.`
        : `Se ha revelado el Hexagrama <strong>#${pHex.number} ${pHex.hanzi} — ${escapeHtml(pHex.name)}</strong>.`;
    }
  }

  function recordLine(val, logDetail) {
    if (state.lines.length >= 6) return;
    const info = lineValueInfo(val);
    state.lines.push(val);
    state.castLogs.push(`${logDetail} → ${info.name}`);

    // Reiniciar sub-estado de palos para la próxima línea
    state.stalkSubStep = 0;
    state.stalkRemaining = 49;
    state.stalkDivisions = [];
    state.stalkLeftCount = 24;
    state.stalkRightCount = 25;

    if (state.lines.length === 6) {
      window.mysticalAudio.playGong();
    } else {
      window.mysticalAudio.playLineReveal(info.changing);
    }

    renderHexBuilderStack();
    renderCastInteractiveBox();
    updateWheelFromLines();
  }

  function undoLastLine() {
    if (state.lines.length === 0) return;
    state.lines.pop();
    state.castLogs.pop();
    state.stalkSubStep = 0;
    state.stalkRemaining = 49;
    state.stalkDivisions = [];
    renderHexBuilderStack();
    renderCastInteractiveBox();
    updateWheelFromLines();
  }

  // --- Lógica matemática auténtica de 50 palos de milenrama (Aquilea) ---
  function performOneYarrowDivision(currentN) {
    // División intuitiva humana aproximada al centro (con variación natural)
    const minL = Math.max(6, Math.floor(currentN * 0.25));
    const maxL = Math.min(currentN - 6, Math.ceil(currentN * 0.75));
    const left = minL + Math.floor(Math.random() * (maxL - minL + 1));
    const right = currentN - left;

    // 1 palo de la derecha entre el meñique y anular
    const rightAfterOne = right - 1;
    const remLeft = left % 4 === 0 ? 4 : left % 4;
    const remRight = rightAfterOne % 4 === 0 ? 4 : rightAfterOne % 4;
    const removed = 1 + remLeft + remRight; // 1ª div: 5 ó 9 | 2ª y 3ª div: 4 ú 8
    const nextN = currentN - removed;
    return { left, right, removed, nextN };
  }

  function stalkDivisionsToLineValue(divs) {
    // 5 ó 4 vale 3; 9 ó 8 vale 2 -> suma en {6, 7, 8, 9}
    return divs.reduce((sum, r) => sum + (r <= 5 ? 3 : 2), 0);
  }

  function renderCastInteractiveBox() {
    const box = $("cast-interactive-box");
    const heading = $("altar-heading");
    const lineIdx = state.lines.length;

    if (lineIdx >= 6) {
      heading.textContent = "✦ Las Seis Líneas han sido Reveladas";
      box.innerHTML = `
        <p style="font-family:var(--font-serif); font-size:1.12rem; color:var(--gold-bright); margin:6px 0 12px;">
          El hexagrama está completo y fijado en la Rueda Circular del I Ching.
        </p>
        <div style="display:flex; justify-content:center; gap:10px; flex-wrap:wrap;">
          <button type="button" class="btn btn-ghost btn-sm" id="btn-undo-complete">← Corregir última línea</button>
        </div>
      `;
      $("btn-undo-complete").addEventListener("click", undoLastLine);
      return;
    }

    heading.textContent = `${state.mode === "virtual" ? "Lanzamiento" : "Registro"} · ${LINE_NAMES[lineIdx]}`;

    // -------------------- A. VIRTUAL: 3 MONEDAS --------------------
    if (state.mode === "virtual" && state.method === "coins") {
      const faces = state.lastCoinFaces;
      box.innerHTML = `
        <div class="coins-arena" id="coins-arena">
          ${faces
            .map(
              (f, i) => `
              <div class="cast-coin ${f === 2 ? "is-yin" : ""}" id="vcoin-${i}">
                <span class="coin-label-top">${f === 3 ? "乾" : "陰"}</span>
                <span class="coin-label-bot">${f === 3 ? "陽" : "坤"}</span>
                <span class="coin-val-pill">${f === 3 ? "Sello · Yang (3)" : "Cara · Yin (2)"}</span>
              </div>`
            )
            .join("")}
        </div>
        <p id="coin-toss-feedback" style="font-size:0.86rem; color:var(--text-muted); margin:16px 0 14px;">
          Sostén tu pregunta en silencio y lanza las tres monedas purificadas.
        </p>
        <button type="button" class="btn btn-gold" id="btn-toss-coins">🪙 Lanzar las 3 Monedas (Línea ${lineIdx + 1})</button>
      `;

      $("btn-toss-coins").addEventListener("click", () => {
        if (state.isAnimatingCast || state.lines.length >= 6) return;
        state.isAnimatingCast = true;
        $("btn-toss-coins").disabled = true;
        window.mysticalAudio.playCoinToss();

        const newFaces = [0, 1, 2].map(() => (Math.random() < 0.5 ? 2 : 3));
        state.lastCoinFaces = newFaces;

        [0, 1, 2].forEach((i) => {
          const el = $(`vcoin-${i}`);
          el.classList.remove("tossing");
          void el.offsetWidth;
          el.classList.add("tossing");
        });

        setTimeout(() => {
          const sum = newFaces[0] + newFaces[1] + newFaces[2];
          const detail = newFaces.map((f) => (f === 3 ? "Sello(3)" : "Cara(2)")).join(" + ") + ` = ${sum}`;
          state.isAnimatingCast = false;
          recordLine(sum, detail);
        }, 840);
      });
      return;
    }

    // -------------------- B. VIRTUAL: 50 PALOS DE MILENRAMA --------------------
    if (state.mode === "virtual" && state.method === "stalks") {
      const sub = state.stalkSubStep;
      const lCount = Math.min(22, Math.max(4, Math.round(state.stalkLeftCount / 2)));
      const rCount = Math.min(22, Math.max(4, Math.round(state.stalkRightCount / 2)));
      const divs = state.stalkDivisions;

      box.innerHTML = `
        <div class="stalks-arena">
          <div style="font-size:0.78rem; color:var(--gold);">
            1 palo apartado (Taiji) · <strong>${state.stalkRemaining}</strong> varillas activas en el altar
          </div>
          <div class="stalk-heaps">
            <div class="stalk-heap-box">
              <div class="stalk-visual-row">${Array(lCount).fill('<span class="mini-stalk"></span>').join("")}</div>
              <div style="font-size:0.75rem; color:var(--text-warm);">Cielo (Izq): ${state.stalkLeftCount}</div>
            </div>
            <div class="stalk-heap-box">
              <div class="stalk-visual-row">${Array(rCount).fill('<span class="mini-stalk"></span>').join("")}</div>
              <div style="font-size:0.75rem; color:var(--text-warm);">Tierra (Der): ${state.stalkRightCount}</div>
            </div>
          </div>
          <div class="stalk-division-pills">
            ${[0, 1, 2]
              .map((idx) => {
                const v = divs[idx];
                return `<span class="div-pill ${v ? "is-filled" : ""}">Div ${idx + 1}: ${v ? `${v} (${v <= 5 ? "3" : "2"})` : "—"}</span>`;
              })
              .join("")}
          </div>
        </div>
        <div style="display:flex; justify-content:center; gap:10px; flex-wrap:wrap;">
          <button type="button" class="btn btn-gold" id="btn-stalk-step">🎋 Dividir Varillas (Paso ${sub + 1} de 3)</button>
          <button type="button" class="btn btn-jade btn-sm" id="btn-stalk-full-line">✦ Línea Completa (3 divisiones)</button>
        </div>
      `;

      $("btn-stalk-step").addEventListener("click", () => {
        if (state.isAnimatingCast) return;
        window.mysticalAudio.playStalkShuffle();
        const res = performOneYarrowDivision(state.stalkRemaining);
        state.stalkLeftCount = res.left;
        state.stalkRightCount = res.right;
        state.stalkRemaining = res.nextN;
        state.stalkDivisions.push(res.removed);
        state.stalkSubStep++;

        if (state.stalkSubStep >= 3) {
          const val = stalkDivisionsToLineValue(state.stalkDivisions);
          const detail = `Palos [${state.stalkDivisions.join(" · ")}] = ${val}`;
          recordLine(val, detail);
        } else {
          renderCastInteractiveBox();
        }
      });

      $("btn-stalk-full-line").addEventListener("click", () => {
        if (state.isAnimatingCast) return;
        state.isAnimatingCast = true;
        $("btn-stalk-step").disabled = true;
        $("btn-stalk-full-line").disabled = true;

        const runRemaining = () => {
          window.mysticalAudio.playStalkShuffle();
          const res = performOneYarrowDivision(state.stalkRemaining);
          state.stalkLeftCount = res.left;
          state.stalkRightCount = res.right;
          state.stalkRemaining = res.nextN;
          state.stalkDivisions.push(res.removed);
          state.stalkSubStep++;

          if (state.stalkSubStep >= 3) {
            const val = stalkDivisionsToLineValue(state.stalkDivisions);
            const detail = `Palos [${state.stalkDivisions.join(" · ")}] = ${val}`;
            state.isAnimatingCast = false;
            recordLine(val, detail);
          } else {
            renderCastInteractiveBox();
            setTimeout(runRemaining, 320);
          }
        };
        runRemaining();
      });
      return;
    }

    // -------------------- C. FÍSICO (VIDA REAL): 3 MONEDAS --------------------
    if (state.mode === "physical" && state.method === "coins") {
      const sum = state.physCoins[0] + state.physCoins[1] + state.physCoins[2];
      const preview = lineValueInfo(sum);
      box.innerHTML = `
        <p style="font-size:0.86rem; color:var(--text-warm); margin:0 0 8px;">
          Lanza tus 3 monedas reales y toca cada una aquí para indicar cómo cayó:
        </p>
        <div class="physical-coins-row">
          ${state.physCoins
            .map(
              (v, i) => `
              <button type="button" class="phys-coin-toggle ${v === 3 ? "is-yang" : "is-yin"}" data-cidx="${i}">
                <span class="phys-coin-disc">${v === 3 ? "陽" : "陰"}</span>
                <strong style="font-size:0.8rem;">Moneda ${i + 1}</strong>
                <span style="font-size:0.74rem; color:var(--gold-bright);">${v === 3 ? "Sello · Yang (3)" : "Cara · Yin (2)"}</span>
              </button>`
            )
            .join("")}
        </div>
        <div style="margin:10px 0 14px; font-family:var(--font-serif); font-size:1.1rem; color:var(--gold-bright);">
          Resultado de esta tirada: <strong>${sum} — ${preview.name}</strong>
        </div>
        <div style="display:flex; justify-content:center; gap:10px; flex-wrap:wrap;">
          <button type="button" class="btn btn-gold" id="btn-commit-phys-coins">✦ Registrar Línea ${lineIdx + 1}</button>
          ${lineIdx > 0 ? `<button type="button" class="btn btn-ghost btn-sm" id="btn-undo-phys">← Deshacer</button>` : ""}
        </div>
        <div style="margin-top:14px; padding-top:12px; border-top:1px solid rgba(212,175,55,0.16);">
          <div style="font-size:0.74rem; color:var(--text-muted); margin-bottom:6px;">O elige directamente el valor obtenido:</div>
          <div class="quick-line-grid">
            <button type="button" class="quick-line-btn is-mutating" data-qval="6"><strong>6</strong><span>Yin Mutante ×</span></button>
            <button type="button" class="quick-line-btn" data-qval="7"><strong>7</strong><span>Yang Joven</span></button>
            <button type="button" class="quick-line-btn" data-qval="8"><strong>8</strong><span>Yin Joven</span></button>
            <button type="button" class="quick-line-btn is-mutating" data-qval="9"><strong>9</strong><span>Yang Mutante ○</span></button>
          </div>
        </div>
      `;

      box.querySelectorAll(".phys-coin-toggle").forEach((btn) => {
        btn.addEventListener("click", () => {
          const i = Number(btn.dataset.cidx);
          state.physCoins[i] = state.physCoins[i] === 3 ? 2 : 3;
          window.mysticalAudio.playBell();
          renderCastInteractiveBox();
        });
      });

      $("btn-commit-phys-coins").addEventListener("click", () => {
        const s = state.physCoins[0] + state.physCoins[1] + state.physCoins[2];
        const desc = "Monedas reales: " + state.physCoins.map((f) => (f === 3 ? "Sello(3)" : "Cara(2)")).join(" + ") + ` = ${s}`;
        recordLine(s, desc);
      });

      if ($("btn-undo-phys")) $("btn-undo-phys").addEventListener("click", undoLastLine);

      box.querySelectorAll(".quick-line-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          const v = Number(btn.dataset.qval);
          recordLine(v, `Monedas reales (valor directo ${v})`);
        });
      });
      return;
    }

    // -------------------- D. FÍSICO (VIDA REAL): PALOS DE MILENRAMA --------------------
    const d = state.physStalkDivs;
    const sumStalk = stalkDivisionsToLineValue(d);
    const prevStalk = lineValueInfo(sumStalk);
    box.innerHTML = `
      <p style="font-size:0.86rem; color:var(--text-warm); margin:0 0 8px;">
        Selecciona los restos de tus 3 divisiones físicas con los palos de milenrama:
      </p>
      <div class="stalk-manual-row">
        <div class="stalk-manual-col">
          <label>1ª División (5 ó 9)</label>
          <div class="stalk-val-toggle">
            <button type="button" class="stalk-val-btn ${d[0] === 5 ? "active" : ""}" data-div="0" data-val="5">5 (3)</button>
            <button type="button" class="stalk-val-btn ${d[0] === 9 ? "active" : ""}" data-div="0" data-val="9">9 (2)</button>
          </div>
        </div>
        <div class="stalk-manual-col">
          <label>2ª División (4 ú 8)</label>
          <div class="stalk-val-toggle">
            <button type="button" class="stalk-val-btn ${d[1] === 4 ? "active" : ""}" data-div="1" data-val="4">4 (3)</button>
            <button type="button" class="stalk-val-btn ${d[1] === 8 ? "active" : ""}" data-div="1" data-val="8">8 (2)</button>
          </div>
        </div>
        <div class="stalk-manual-col">
          <label>3ª División (4 ú 8)</label>
          <div class="stalk-val-toggle">
            <button type="button" class="stalk-val-btn ${d[2] === 4 ? "active" : ""}" data-div="2" data-val="4">4 (3)</button>
            <button type="button" class="stalk-val-btn ${d[2] === 8 ? "active" : ""}" data-div="2" data-val="8">8 (2)</button>
          </div>
        </div>
      </div>
      <div style="margin:10px 0 14px; font-family:var(--font-serif); font-size:1.1rem; color:var(--gold-bright);">
        Resultado calculado: <strong>${sumStalk} — ${prevStalk.name}</strong>
      </div>
      <div style="display:flex; justify-content:center; gap:10px; flex-wrap:wrap;">
        <button type="button" class="btn btn-gold" id="btn-commit-phys-stalks">✦ Registrar Línea ${lineIdx + 1}</button>
        ${lineIdx > 0 ? `<button type="button" class="btn btn-ghost btn-sm" id="btn-undo-stalks">← Deshacer</button>` : ""}
      </div>
      <div style="margin-top:14px; padding-top:12px; border-top:1px solid rgba(212,175,55,0.16);">
        <div style="font-size:0.74rem; color:var(--text-muted); margin-bottom:6px;">O ingresa directamente el número de línea resultante:</div>
        <div class="quick-line-grid">
          <button type="button" class="quick-line-btn is-mutating" data-qval="6"><strong>6</strong><span>Yin Mutante ×</span></button>
          <button type="button" class="quick-line-btn" data-qval="7"><strong>7</strong><span>Yang Joven</span></button>
          <button type="button" class="quick-line-btn" data-qval="8"><strong>8</strong><span>Yin Joven</span></button>
          <button type="button" class="quick-line-btn is-mutating" data-qval="9"><strong>9</strong><span>Yang Mutante ○</span></button>
        </div>
      </div>
    `;

    box.querySelectorAll(".stalk-val-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.physStalkDivs[Number(btn.dataset.div)] = Number(btn.dataset.val);
        renderCastInteractiveBox();
      });
    });

    $("btn-commit-phys-stalks").addEventListener("click", () => {
      const val = stalkDivisionsToLineValue(state.physStalkDivs);
      recordLine(val, `Palos reales [${state.physStalkDivs.join(" · ")}] = ${val}`);
    });

    if ($("btn-undo-stalks")) $("btn-undo-stalks").addEventListener("click", undoLastLine);

    box.querySelectorAll(".quick-line-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const v = Number(btn.dataset.qval);
        recordLine(v, `Palos reales (valor directo ${v})`);
      });
    });
  }

  function initStep4() {
    $("btn-reset-casting").addEventListener("click", () => {
      state.lines = [];
      state.castLogs = [];
      state.stalkSubStep = 0;
      state.stalkRemaining = 49;
      state.stalkDivisions = [];
      state.currentReading = null;
      renderHexBuilderStack();
      renderCastInteractiveBox();
      updateWheelFromLines();
      showToast("Altar reiniciado para una nueva tirada.");
    });

    $("btn-reveal-oracle").addEventListener("click", () => {
      if (state.lines.length !== 6) return;
      buildCurrentReading();
      goToStep(5);
    });
  }

  function buildCurrentReading() {
    const primaryBin = state.lines.map((v) => lineValueInfo(v).bit).join("");
    const transformedBin = state.lines.map((v) => lineValueInfo(v).transBit).join("");
    const changingIndices = [];
    state.lines.forEach((v, i) => {
      if (v === 6 || v === 9) changingIndices.push(i + 1);
    });

    const primary = HEX_BY_BIN.get(primaryBin);
    const transformed = primaryBin !== transformedBin ? HEX_BY_BIN.get(transformedBin) : null;

    state.currentReading = {
      primary,
      transformed,
      lines: [...state.lines],
      changingIndices,
      methodLabel: getMethodLabel(),
      question: state.question,
      lifeDetails: state.lifeDetails,
      timestamp: new Date().toISOString()
    };
  }

  // =========================================================================
  // PASO 5: REVELACIÓN, TEXTO DEL LIBRO, MAESTRO CONFUCIO IA Y PDF
  // =========================================================================
  function setupResultStage() {
    if (!state.currentReading) return;
    const r = state.currentReading;

    $("result-meta-kicker").textContent = `Oráculo Revelado · ${r.methodLabel}`;
    $("result-edit-question").value = r.question || "";
    $("result-edit-details").value = r.lifeDetails || "";

    // 1. Renderizar cabecera de hexagramas
    const pUp = TRIGRAMS[r.primary.upperTrigram];
    const pLo = TRIGRAMS[r.primary.lowerTrigram];
    let pairHtml = `
      <div class="hex-hero-pill">
        ${buildHexagramSvg(r.primary.binary, r.lines, "#f4da88")}
        <div>
          <div style="font-size:0.72rem; letter-spacing:0.12em; text-transform:uppercase; color:var(--gold);">Hexagrama Principal (Presente)</div>
          <div style="display:flex; align-items:baseline; gap:10px; margin:2px 0;">
            <span class="hex-hanzi-big">${escapeHtml(r.primary.hanzi)}</span>
            <div>
              <div style="font-family:var(--font-display); font-size:1.18rem; color:var(--gold-bright);">#${r.primary.number} · ${escapeHtml(r.primary.name)}</div>
              <div style="font-size:0.84rem; color:var(--text-muted);">${escapeHtml(r.primary.pinyin)} · ${pUp.unicode} ${pUp.element} / ${pLo.unicode} ${pLo.element}</div>
            </div>
          </div>
        </div>
      </div>
    `;

    if (r.transformed) {
      const tUp = TRIGRAMS[r.transformed.upperTrigram];
      const tLo = TRIGRAMS[r.transformed.lowerTrigram];
      pairHtml += `
        <div class="mutation-arrow">
          <span class="arrow-glyph">⟶</span>
          <span>Líneas ${r.changingIndices.join(", ")}</span>
        </div>
        <div class="hex-hero-pill is-transformed">
          ${buildHexagramSvg(r.transformed.binary, null, "#58d1b5")}
          <div>
            <div style="font-size:0.72rem; letter-spacing:0.12em; text-transform:uppercase; color:var(--jade);">Hexagrama Mutado (Horizonte)</div>
            <div style="display:flex; align-items:baseline; gap:10px; margin:2px 0;">
              <span class="hex-hanzi-big">${escapeHtml(r.transformed.hanzi)}</span>
              <div>
                <div style="font-family:var(--font-display); font-size:1.18rem; color:#9effea;">#${r.transformed.number} · ${escapeHtml(r.transformed.name)}</div>
                <div style="font-size:0.84rem; color:var(--text-muted);">${escapeHtml(r.transformed.pinyin)} · ${tUp.unicode} ${tUp.element} / ${tLo.unicode} ${tLo.element}</div>
              </div>
            </div>
          </div>
        </div>
      `;
    }
    $("result-hex-pair").innerHTML = pairHtml;

    // 2. Renderizar pestañas y texto completo del Libro Digitalizado
    state.activeBookTab = "primary";
    renderResultBookTabs();
    renderResultBookContent();

    // 3. Invocar automáticamente al Maestro Confucio si aún no ha interpretado esta lectura
    if (window.confuciusOracle.readingContext !== r || window.confuciusOracle.chatHistory.length === 0) {
      summonConfuciusInitial();
    }
  }

  function renderResultBookTabs() {
    const r = state.currentReading;
    const tabsEl = $("result-book-tabs");
    const tabs = [{ id: "primary", label: `Principal (#${r.primary.number})` }];
    if (r.changingIndices.length > 0) {
      tabs.push({ id: "changing", label: `Líneas Mutantes (${r.changingIndices.length})` });
    }
    if (r.transformed) {
      tabs.push({ id: "transformed", label: `Mutado (#${r.transformed.number})` });
    }

    tabsEl.innerHTML = tabs
      .map(
        (t) => `<button type="button" class="book-tab-btn ${state.activeBookTab === t.id ? "active" : ""}" data-btab="${t.id}">${t.label}</button>`
      )
      .join("");

    tabsEl.querySelectorAll(".book-tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.activeBookTab = btn.dataset.btab;
        renderResultBookTabs();
        renderResultBookContent();
      });
    });
  }

  function buildHexagramBookHtml(hex, activeChangingPositions = [], onlyChangingLines = false) {
    const up = TRIGRAMS[hex.upperTrigram];
    const lo = TRIGRAMS[hex.lowerTrigram];
    let html = "";

    if (!onlyChangingLines) {
      html += `
        <div class="book-block">
          <div style="display:flex; align-items:center; gap:16px; margin-bottom:14px;">
            ${buildHexagramSvg(hex.binary, null, "#f4da88")}
            <div>
              <div style="font-family:var(--font-display); font-size:1.3rem; color:var(--gold-bright);">
                #${hex.number} · ${escapeHtml(hex.name)} <span style="font-family:var(--font-hanzi); color:var(--gold);">${escapeHtml(hex.hanzi)}</span>
              </div>
              <div style="font-family:var(--font-serif); font-style:italic; color:var(--text-muted); font-size:1rem;">
                Pinyin: ${escapeHtml(hex.pinyin)} ${hex.subtitle ? `· (${escapeHtml(hex.subtitle)})` : ""}
              </div>
              <div style="font-size:0.84rem; color:var(--text-warm); margin-top:4px;">
                <strong>Superior:</strong> ${up.unicode} ${up.hanzi} ${up.name} (${up.element}) &nbsp;|&nbsp;
                <strong>Inferior:</strong> ${lo.unicode} ${lo.hanzi} ${lo.name} (${lo.element})
              </div>
            </div>
          </div>
          <div class="book-prose">${hex.intro.map((p) => `<p>${escapeHtml(p)}</p>`).join("")}</div>
        </div>

        <div class="book-block">
          <h3 class="book-block-title">✦ El Juicio</h3>
          <blockquote class="book-oracle-quote">${escapeHtml(hex.judgment.quote)}</blockquote>
          <div class="book-prose">${hex.judgment.commentary.map((p) => `<p>${escapeHtml(p)}</p>`).join("")}</div>
        </div>

        <div class="book-block">
          <h3 class="book-block-title">✦ La Imagen</h3>
          <blockquote class="book-oracle-quote">${escapeHtml(hex.image.quote)}</blockquote>
          <div class="book-prose">${hex.image.commentary.map((p) => `<p>${escapeHtml(p)}</p>`).join("")}</div>
        </div>
      `;
    }

    const linesToShow = onlyChangingLines
      ? hex.lines.filter((l) => activeChangingPositions.includes(l.position))
      : hex.lines;

    html += `<div class="book-block"><h3 class="book-block-title">${onlyChangingLines ? "✦ Líneas Mutantes Activadas en tu Tirada" : "✦ Las Seis Líneas"}</h3>`;

    linesToShow.forEach((ln) => {
      const isActive = activeChangingPositions.includes(ln.position);
      html += `
        <div class="book-line-card ${isActive ? "is-active-changing" : ""}">
          <div class="book-line-header">
            <span class="book-line-title">Línea ${ln.position} · ${escapeHtml(ln.title)}</span>
            <div class="line-badges">
              ${isActive ? `<span class="mini-badge badge-mut">✦ Línea Mutante en tu Tirada</span>` : ""}
              ${ln.governing ? `<span class="mini-badge badge-gov">○ Trazo Gobernante</span>` : ""}
              ${ln.constituent ? `<span class="mini-badge badge-gov">★ Trazo Constituyente</span>` : ""}
            </div>
          </div>
          <blockquote class="book-oracle-quote" style="font-size:1.08rem; padding:10px 14px; margin-bottom:8px;">${escapeHtml(ln.quote)}</blockquote>
          <div class="book-prose">${ln.commentary.map((p) => `<p>${escapeHtml(p)}</p>`).join("")}</div>
        </div>
      `;
    });

    if (hex.allChanging && (!onlyChangingLines || activeChangingPositions.length === 6)) {
      html += `
        <div class="book-line-card ${activeChangingPositions.length === 6 ? "is-active-changing" : ""}">
          <div class="book-line-header">
            <span class="book-line-title">${escapeHtml(hex.allChanging.title)}</span>
            ${activeChangingPositions.length === 6 ? `<span class="mini-badge badge-mut">✦ Todas las líneas mutaron</span>` : ""}
          </div>
          <blockquote class="book-oracle-quote" style="font-size:1.08rem; padding:10px 14px; margin-bottom:8px;">${escapeHtml(hex.allChanging.quote)}</blockquote>
          <div class="book-prose">${hex.allChanging.commentary.map((p) => `<p>${escapeHtml(p)}</p>`).join("")}</div>
        </div>
      `;
    }

    if (hex.note && !onlyChangingLines) {
      html += `<div class="book-prose" style="margin-top:14px; font-style:italic; color:var(--text-muted);"><p><strong>Nota tradicional:</strong> ${escapeHtml(hex.note)}</p></div>`;
    }
    html += `</div>`;
    return html;
  }

  function renderResultBookContent() {
    const r = state.currentReading;
    const container = $("result-book-content");
    if (state.activeBookTab === "primary") {
      container.innerHTML = buildHexagramBookHtml(r.primary, r.changingIndices, false);
    } else if (state.activeBookTab === "changing") {
      container.innerHTML = buildHexagramBookHtml(r.primary, r.changingIndices, true);
    } else if (state.activeBookTab === "transformed" && r.transformed) {
      container.innerHTML = buildHexagramBookHtml(r.transformed, [], false);
    }
    container.scrollTop = 0;
  }

  // --- Interacción con Maestro Confucio (Gemini API + Chat Contextual) ---
  function setConfuciusThinking(thinking) {
    $("confucius-thinking").style.display = thinking ? "flex" : "none";
    $("confucius-frame").classList.toggle("is-thinking", thinking);
    $("btn-send-chat").disabled = thinking;
    $("btn-reconsult-confucius").disabled = thinking;
    $("confucius-status").textContent = thinking
      ? "✦ Contemplando los trigramas..."
      : `● En presencia serena${window.confuciusOracle.activeModel ? ` (${window.confuciusOracle.activeModel})` : ""}`;
  }

  function renderChatFeed() {
    const feed = $("confucius-chat-feed");
    feed.innerHTML = "";
    window.confuciusOracle.chatHistory.forEach((turn) => {
      if (turn.displayHidden) return;
      const div = document.createElement("div");
      if (turn.role === "user") {
        div.className = "chat-msg chat-msg-user";
        div.innerHTML = `
          <div class="chat-msg-role">Tú · Consultante</div>
          <div>${escapeHtml(turn.text).replace(/\n/g, "<br>")}</div>
        `;
      } else {
        div.className = "chat-msg chat-msg-confucius";
        div.innerHTML = `
          <div class="chat-msg-role">✦ Maestro Confucio · 孔子</div>
          <div>${window.ConfuciusOracle ? window.ConfuciusOracle.renderMarkdown(turn.text) : window.confuciusOracle.constructor.renderMarkdown(turn.text)}</div>
        `;
      }
      feed.appendChild(div);
    });
    feed.scrollTop = feed.scrollHeight;
  }

  async function summonConfuciusInitial() {
    const feed = $("confucius-chat-feed");
    feed.innerHTML = "";
    setConfuciusThinking(true);
    try {
      await window.confuciusOracle.generateInitialInterpretation(state.currentReading);
      window.mysticalAudio.playBell();
      renderChatFeed();
    } catch (err) {
      feed.innerHTML = `
        <div class="chat-msg chat-msg-confucius" style="border-left-color:#e05a64;">
          <div class="chat-msg-role" style="color:#ff9ba3;">Aviso de conexión con el oráculo IA</div>
          <p>No fue posible recibir la respuesta del Maestro Confucio en este instante: <code>${escapeHtml(err.message)}</code></p>
          <p>Puedes leer el texto completo del Libro de los Cambios en el panel derecho o reintentar la consulta.</p>
          <button type="button" class="btn btn-gold btn-sm" id="btn-retry-confucius">↻ Reintentar Consulta con Confucio</button>
        </div>
      `;
      $("btn-retry-confucius").addEventListener("click", summonConfuciusInitial);
      showToast("Error al consultar al Maestro Confucio. Puedes reintentar.", true);
    } finally {
      setConfuciusThinking(false);
    }
  }

  async function sendChatMessage(text) {
    const clean = text.trim();
    if (!clean || window.confuciusOracle.isThinking) return;

    // Mostrar mensaje optimista del usuario de inmediato
    const feed = $("confucius-chat-feed");
    const tempDiv = document.createElement("div");
    tempDiv.className = "chat-msg chat-msg-user";
    tempDiv.innerHTML = `<div class="chat-msg-role">Tú · Consultante</div><div>${escapeHtml(clean).replace(/\n/g, "<br>")}</div>`;
    feed.appendChild(tempDiv);
    feed.scrollTop = feed.scrollHeight;

    setConfuciusThinking(true);
    try {
      await window.confuciusOracle.sendFollowUp(clean);
      window.mysticalAudio.playBell();
      renderChatFeed();
    } catch (err) {
      tempDiv.remove();
      showToast(`No se pudo enviar tu mensaje: ${err.message}`, true);
    } finally {
      setConfuciusThinking(false);
    }
  }

  function initStep5() {
    const form = $("confucius-chat-form");
    const input = $("confucius-chat-input");

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const val = input.value;
      if (!val.trim()) return;
      input.value = "";
      sendChatMessage(val);
    });

    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        form.requestSubmit();
      }
    });

    document.querySelectorAll("#confucius-quick-prompts .chip-btn").forEach((chip) => {
      chip.addEventListener("click", () => {
        sendChatMessage(chip.dataset.chat);
      });
    });

    $("btn-reconsult-confucius").addEventListener("click", () => {
      if (!state.currentReading) return;
      state.question = $("result-edit-question").value.trim();
      state.lifeDetails = $("result-edit-details").value.trim();
      state.currentReading.question = state.question;
      state.currentReading.lifeDetails = state.lifeDetails;
      $("input-question").value = state.question;
      $("input-life-details").value = state.lifeDetails;
      $("result-context-accordion").open = false;
      summonConfuciusInitial();
    });

    $("btn-download-pdf").addEventListener("click", async () => {
      if (!state.currentReading) return;
      const btn = $("btn-download-pdf");
      const orig = btn.textContent;
      btn.disabled = true;
      btn.textContent = "⏳ Creando Pergamino PDF...";
      try {
        const fname = await window.IChingPdfExporter.exportReadingPdf(
          state.currentReading,
          window.confuciusOracle.chatHistory
        );
        window.mysticalAudio.playPurifiedChime();
        showToast(`📜 PDF descargado: ${fname}`);
      } catch (err) {
        showToast(`Error generando PDF: ${err.message}`, true);
      } finally {
        btn.disabled = false;
        btn.textContent = orig;
      }
    });

    $("btn-new-consultation").addEventListener("click", () => {
      state.lines = [];
      state.castLogs = [];
      state.washProgress = 0;
      state.isPurified = false;
      state.currentReading = null;
      state.maxStepReached = 1;
      state.stalkSubStep = 0;
      state.stalkRemaining = 49;
      state.stalkDivisions = [];
      window.confuciusOracle.chatHistory = [];
      window.confuciusOracle.readingContext = null;
      if (ritualWheel) ritualWheel.reset();
      goToStep(1);
    });
  }

  // =========================================================================
  // VISTA 2: EL LIBRO COMPLETO (64 HEXAGRAMAS + MATRIZ BAGUA 8x8 + GUÍA)
  // =========================================================================
  function initBookLibrary() {
    const searchInput = $("book-search-input");
    const listEl = $("book-catalog-list");
    const readerEl = $("book-full-reader");
    const matrixPanel = $("bagua-matrix-panel");

    // Construir Tabla de Trigramas 8x8 (Clásica del libro)
    const triOrder = ["qian", "zhen", "kan", "gen", "kun", "xun", "li", "dui"];
    let tableHtml = `<table class="bagua-table"><thead><tr><th>Inf \\ Sup</th>`;
    triOrder.forEach((k) => {
      const t = TRIGRAMS[k];
      tableHtml += `<th>${t.unicode}<br>${t.element}</th>`;
    });
    tableHtml += `</tr></thead><tbody>`;
    triOrder.forEach((loKey) => {
      const lo = TRIGRAMS[loKey];
      tableHtml += `<tr><th>${lo.unicode} ${lo.element}</th>`;
      triOrder.forEach((upKey) => {
        const bin = lo.binary + TRIGRAMS[upKey].binary;
        const h = HEX_BY_BIN.get(bin);
        tableHtml += `<td><button type="button" class="bagua-cell-btn" data-hexnum="${h.number}" title="#${h.number} ${escapeHtml(h.name)}"><strong>${h.number}</strong><br>${escapeHtml(h.hanzi)}</button></td>`;
      });
      tableHtml += `</tr>`;
    });
    tableHtml += `</tbody></table>`;
    matrixPanel.innerHTML = tableHtml;

    matrixPanel.querySelectorAll(".bagua-cell-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        openBookHexagram(Number(btn.dataset.hexnum), true);
        matrixPanel.style.display = "none";
      });
    });

    function renderCatalog(filterText = "") {
      const q = filterText.trim().toLowerCase();
      const filtered = HEXAGRAMS.filter((h) => {
        if (!q) return true;
        return (
          String(h.number) === q ||
          h.name.toLowerCase().includes(q) ||
          h.pinyin.toLowerCase().includes(q) ||
          h.hanzi.includes(q) ||
          (h.subtitle && h.subtitle.toLowerCase().includes(q)) ||
          h.judgment.quote.toLowerCase().includes(q)
        );
      });

      listEl.innerHTML = filtered
        .map((h) => {
          const up = TRIGRAMS[h.upperTrigram];
          const lo = TRIGRAMS[h.lowerTrigram];
          return `
            <button type="button" class="hex-catalog-item ${!state.bookShowingGuide && state.bookSelectedHex === h.number ? "active" : ""}" data-num="${h.number}">
              <span class="catalog-num">#${h.number}</span>
              <span class="catalog-glyph">${h.unicode}</span>
              <span class="catalog-info">
                <div class="catalog-name">${escapeHtml(h.name)} <span style="font-family:var(--font-hanzi); color:var(--gold);">${escapeHtml(h.hanzi)}</span></div>
                <div class="catalog-meta">${escapeHtml(h.pinyin)} · ${up.element} / ${lo.element}</div>
              </span>
            </button>
          `;
        })
        .join("");

      listEl.querySelectorAll(".hex-catalog-item").forEach((item) => {
        item.addEventListener("click", () => openBookHexagram(Number(item.dataset.num), true));
      });
    }

    function openBookHexagram(num, scrollOnMobile = false) {
      state.bookSelectedHex = num;
      state.bookShowingGuide = false;
      const hex = HEX_BY_NUM.get(num);
      if (!hex) return;
      readerEl.innerHTML = buildHexagramBookHtml(hex, [], false);
      readerEl.scrollTop = 0;
      renderCatalog(searchInput.value);
      if (scrollOnMobile && window.innerWidth <= 1060) {
        readerEl.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }

    function openBookGuide() {
      state.bookShowingGuide = true;
      const g = DATA.guide;
      readerEl.innerHTML = `
        <div class="book-block">
          <h3 class="book-block-title">✦ Introducción al I Ching (Libro de los Cambios)</h3>
          <div class="book-prose">${g.intro.map((p) => `<p>${escapeHtml(p)}</p>`).join("")}</div>
        </div>
        <div class="book-block">
          <h3 class="book-block-title">✦ Primer Método: Con Varillas Vegetales (Milenrama)</h3>
          <div class="book-prose">${g.yarrow.map((p) => `<p>${escapeHtml(p)}</p>`).join("")}</div>
        </div>
        <div class="book-block">
          <h3 class="book-block-title">✦ Segundo Método: Con Tres Monedas</h3>
          <div class="book-prose">${g.coins.map((p) => `<p>${escapeHtml(p)}</p>`).join("")}</div>
        </div>
      `;
      readerEl.scrollTop = 0;
      renderCatalog(searchInput.value);
    }

    $("btn-toggle-bagua").addEventListener("click", () => {
      matrixPanel.style.display = matrixPanel.style.display === "none" ? "block" : "none";
    });
    $("btn-show-book-guide").addEventListener("click", openBookGuide);
    searchInput.addEventListener("input", () => renderCatalog(searchInput.value));

    // Exponer para abrir desde la Rueda Exploradora
    window.openHexagramInBook = (num) => {
      switchView("book");
      openBookHexagram(num);
    };

    renderCatalog("");
    openBookHexagram(1);
  }

  // =========================================================================
  // VISTA 3: EXPLORADOR DE LA RUEDA CIRCULAR EN MODO DARK
  // =========================================================================
  function initExplorerWheel() {
    const card = $("explorer-selected-card");
    const renderPreview = (hex, locked = false) => {
      if (!hex) return;
      const up = TRIGRAMS[hex.upperTrigram];
      const lo = TRIGRAMS[hex.lowerTrigram];
      card.innerHTML = `
        <div style="display:flex; align-items:center; gap:18px; margin-bottom:14px;">
          ${buildHexagramSvg(hex.binary, null, "#f4da88")}
          <div>
            <div style="font-size:0.74rem; letter-spacing:0.12em; text-transform:uppercase; color:var(--gold);">
              ${locked ? "✦ Hexagrama Seleccionado" : "Vista Previa"} · #${hex.number}
            </div>
            <div style="font-family:var(--font-display); font-size:1.35rem; color:var(--gold-bright);">
              ${escapeHtml(hex.name)} <span style="font-family:var(--font-hanzi); color:var(--gold);">${escapeHtml(hex.hanzi)}</span>
            </div>
            <div style="font-size:0.86rem; color:var(--text-muted);">
              ${escapeHtml(hex.pinyin)} · ${up.unicode} ${up.element} sobre ${lo.unicode} ${lo.element}
            </div>
          </div>
        </div>
        <blockquote class="book-oracle-quote" style="font-size:1.08rem; margin-bottom:14px;">${escapeHtml(hex.judgment.quote)}</blockquote>
        <button type="button" class="btn btn-gold btn-sm" id="btn-explorer-open-book">📖 Leer Capítulo Completo en el Libro →</button>
      `;
      $("btn-explorer-open-book").addEventListener("click", () => window.openHexagramInBook(hex.number));
    };

    let lockedHex = null;
    explorerWheel = new window.IChingWheel($("explorer-wheel-container"), {
      interactive: true,
      onHoverHexagram: (hex) => {
        if (hex) renderPreview(hex, false);
        else if (lockedHex) renderPreview(lockedHex, true);
      },
      onSelectHexagram: (hex) => {
        lockedHex = hex;
        explorerWheel.setProgress(hex.binary, null);
        window.mysticalAudio.playBell();
        renderPreview(hex, true);
      }
    });
  }

  // =========================================================================
  // INICIALIZACIÓN DE TODA LA APLICACIÓN
  // =========================================================================
  document.addEventListener("DOMContentLoaded", () => {
    initAmbientCanvas();
    initHeaderAndAudioControls();
    initStep1();
    initStep2();
    initStep3();
    initStep4();
    initStep5();
    initBookLibrary();
  });
})();
