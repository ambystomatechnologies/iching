/**
 * I Ching — El Libro de los Cambios
 * Controlador principal de la aplicación:
 *  - Header compacto con ícono de instrumento chino (Pipa) y menú desplegable superior derecho
 *  - Barra ultra-delgada de progreso: flujo de agua que arrastra una flor de loto
 *  - Cuenco de purificación con agua viva en movimiento: al tocar caen, se lavan y el cuenco se vacía
 *  - Altar unificado: Rueda circular dark + lanzamiento dinámico directo debajo + hexagrama espectral sobre la rueda
 *  - Revelación con rueda resultante debajo del hexagrama, Libro Richard Wilhelm, Confucio (DeepSeek) y PDF al final
 */
(function () {
  "use strict";

  const DATA = window.ICHING_DATA;
  const TRIGRAMS = DATA.trigrams;
  const HEXAGRAMS = DATA.hexagrams;
  const HEX_BY_NUM = new Map(HEXAGRAMS.map((h) => [h.number, h]));
  const HEX_BY_BIN = new Map(HEXAGRAMS.map((h) => [h.binary, h]));
  const AUDIO = window.mysticalAudio;
  const CONFUCIUS = window.confuciusOracle;

  const LINE_NAMES = [
    "Línea 1 de 6 · La Base",
    "Línea 2 de 6 · Segundo Lugar",
    "Línea 3 de 6 · Tercer Lugar",
    "Línea 4 de 6 · Cuarto Lugar",
    "Línea 5 de 6 · Quinto Lugar",
    "Línea 6 de 6 · La Cima"
  ];

  const LOTUS_STEP_PERCENT = { 1: 12, 2: 34, 3: 56, 4: 78, 5: 96 };

  const state = {
    view: "ritual",       // 'ritual' | 'book' | 'wheel'
    step: 1,              // 1..5
    mode: "virtual",      // 'virtual' | 'physical'
    method: "coins",      // 'coins' | 'stalks'

    // Paso 2: Cuenco de agua viva (virtual)
    washPhase: "ready",   // 'ready' | 'washing' | 'draining' | 'pure'
    basinWaterLevel: 1,   // 1 (lleno) -> 0 (vacío)
    washRipples: [],
    washSparkles: [],
    washAnimId: null,
    washTime: 0,

    // Paso 3: Pregunta e intención
    question: "",
    lifeDetails: "",

    // Paso 4: Tirada de las 6 líneas
    lines: [],
    castLogs: [],
    isAnimatingCast: false,
    lastCoinFaces: [3, 2, 3],
    spectralHideTimer: null,

    // Estado Palos Virtuales
    stalkSubStep: 0,
    stalkRemaining: 49,
    stalkDivisions: [],
    stalkLeftCount: 24,
    stalkRightCount: 25,

    // Estado Modo Físico
    physCoins: [3, 3, 2],
    physStalkDivs: [5, 4, 8],

    // Paso 5: Resultado y Biblioteca
    currentReading: null,
    activeBookTab: "primary",
    bookSelectedHex: 1,
    bookShowingGuide: false
  };

  let homeWheel = null;
  let ritualWheel = null;
  let resultWheel = null;
  let explorerWheel = null;
  let audioStarted = false;

  const $ = (id) => document.getElementById(id);

  /* =========================================================================
     UTILIDADES GENERALES
     ========================================================================= */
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
    if (!container) return;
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

  function ensureAmbientAudio() {
    if (audioStarted) {
      if (AUDIO.isMusicActive() && !AUDIO.isAmbientPlaying) {
        AUDIO.tryAutoStart();
      }
      return;
    }
    audioStarted = true;
    AUDIO.tryAutoStart();
    syncMusicIcon();
  }

  function syncMusicIcon() {
    const btn = $("btn-toggle-music");
    if (!btn) return;
    const active = AUDIO.isMusicActive();
    btn.classList.toggle("is-muted", !active);
    btn.setAttribute("aria-pressed", String(active));
  }

  function getMethodLabel() {
    const modeTxt = state.mode === "virtual" ? "Lanzamiento virtual" : "Lanzamiento en la vida real";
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
    const w = 72;
    const h = 84;
    const barH = 8.5;
    const gapY = (h - 6 * barH) / 5;
    const breakGap = 14;
    const halfW = (w - breakGap) / 2;
    let svg = `<svg class="hex-diagram-svg" viewBox="0 0 ${w + 18} ${h}" aria-hidden="true">`;

    for (let i = 0; i < 6; i++) {
      const y = (5 - i) * (barH + gapY);
      const bit = binaryStr[i];
      const raw = rawLines ? rawLines[i] : null;
      const isChanging = raw === 6 || raw === 9;
      const fill = isChanging ? "#66e2c8" : colorHex;

      if (bit === "1") {
        svg += `<rect x="0" y="${y.toFixed(1)}" width="${w}" height="${barH}" rx="3.5" fill="${fill}" />`;
      } else {
        svg += `<rect x="0" y="${y.toFixed(1)}" width="${halfW}" height="${barH}" rx="3.5" fill="${fill}" />`;
        svg += `<rect x="${halfW + breakGap}" y="${y.toFixed(1)}" width="${halfW}" height="${barH}" rx="3.5" fill="${fill}" />`;
      }

      if (isChanging) {
        const cx = w + 10;
        const cy = y + barH / 2;
        if (raw === 9) {
          svg += `<circle cx="${cx}" cy="${cy.toFixed(1)}" r="4.2" fill="none" stroke="#f4da88" stroke-width="1.8" />`;
        } else {
          svg += `<path d="M ${cx - 3.6} ${(cy - 3.6).toFixed(1)} L ${cx + 3.6} ${(cy + 3.6).toFixed(1)} M ${cx + 3.6} ${(cy - 3.6).toFixed(1)} L ${cx - 3.6} ${(cy + 3.6).toFixed(1)}" stroke="#f4da88" stroke-width="1.8" stroke-linecap="round" />`;
        }
      }
    }
    svg += "</svg>";
    return svg;
  }

  /* =========================================================================
     PARTÍCULAS AMBIENTALES SUAVES (INCIENSO Y ESTRELLAS)
     ========================================================================= */
  function initAmbientCanvas() {
    const canvas = $("ambient-canvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    let width = 0, height = 0;
    const particles = [];

    const resize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener("resize", resize);

    for (let i = 0; i < 42; i++) {
      particles.push({
        x: Math.random() * width,
        y: Math.random() * height,
        r: 0.7 + Math.random() * 1.8,
        vy: -0.12 - Math.random() * 0.24,
        vx: (Math.random() - 0.5) * 0.16,
        alpha: 0.12 + Math.random() * 0.4,
        phase: Math.random() * Math.PI * 2,
        isJade: Math.random() < 0.25
      });
    }

    function frame() {
      ctx.clearRect(0, 0, width, height);
      particles.forEach((p) => {
        p.y += p.vy;
        p.x += p.vx + Math.sin(p.phase) * 0.11;
        p.phase += 0.011;
        if (p.y < -10) { p.y = height + 10; p.x = Math.random() * width; }
        if (p.x < -10) p.x = width + 10;
        if (p.x > width + 10) p.x = -10;
        const pulse = p.alpha * (0.65 + 0.35 * Math.sin(p.phase * 1.4));
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = p.isJade
          ? `rgba(88, 209, 181, ${pulse.toFixed(3)})`
          : `rgba(228, 194, 98, ${pulse.toFixed(3)})`;
        ctx.fill();
      });
      requestAnimationFrame(frame);
    }
    frame();
  }

  /* =========================================================================
     NAVEGACIÓN, MENÚ DESPLEGABLE Y BARRA DE AGUA CON LOTO
     ========================================================================= */
  function closeNavDropdown() {
    const menu = $("nav-dropdown");
    const trigger = $("btn-nav-menu");
    if (menu) menu.classList.remove("open");
    if (trigger) trigger.setAttribute("aria-expanded", "false");
  }

  function switchView(viewName) {
    state.view = viewName;
    closeNavDropdown();

    document.querySelectorAll(".view-section").forEach((sec) => {
      sec.classList.toggle("active", sec.id === `view-${viewName}`);
    });
    document.querySelectorAll(".nav-dropdown-item").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.view === viewName);
    });

    const lotusBar = $("lotus-sticky-bar");
    if (lotusBar) {
      lotusBar.classList.toggle("is-hidden", viewName !== "ritual");
    }

    if (viewName === "wheel" && !explorerWheel) {
      initExplorerWheel();
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function updateLotusProgress(stepNum) {
    const pct = LOTUS_STEP_PERCENT[stepNum] || 12;
    const bar = $("lotus-progress");
    const water = $("lotus-stream-water");
    const lotus = $("lotus-float-anchor");
    if (bar) bar.setAttribute("aria-valuenow", String(stepNum));
    if (water) water.style.width = `${pct}%`;
    if (lotus) lotus.style.left = `${pct}%`;
  }

  function goToStep(stepNum) {
    state.step = stepNum;
    updateLotusProgress(stepNum);

    document.querySelectorAll(".ritual-stage").forEach((el) => {
      el.classList.toggle("active", el.id === `stage-${stepNum}`);
    });

    if (stepNum === 2) setupWashStage();
    if (stepNum === 4) setupCastingStage();
    if (stepNum === 5) setupResultStage();

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function initHeaderAndMenu() {
    $("brand-home").addEventListener("click", () => switchView("ritual"));

    // Menú desplegable superior derecho
    const trigger = $("btn-nav-menu");
    const dropdown = $("nav-dropdown");

    trigger.addEventListener("click", (e) => {
      e.stopPropagation();
      const willOpen = !dropdown.classList.contains("open");
      dropdown.classList.toggle("open", willOpen);
      trigger.setAttribute("aria-expanded", String(willOpen));
    });

    document.addEventListener("click", (e) => {
      if (!dropdown.contains(e.target) && !trigger.contains(e.target)) {
        closeNavDropdown();
      }
    });

    document.querySelectorAll(".nav-dropdown-item").forEach((btn) => {
      btn.addEventListener("click", () => {
        ensureAmbientAudio();
        switchView(btn.dataset.view);
      });
    });

    // Botón único de instrumento tradicional chino (silencia / activa música de fondo)
    $("btn-toggle-music").addEventListener("click", () => {
      audioStarted = true;
      const isNowOn = AUDIO.toggleMusic();
      syncMusicIcon();
      showToast(isNowOn ? "🎵 Música tibetana y china activada" : "Música ambiental silenciada");
    });

    syncMusicIcon();
    updateLotusProgress(1);
  }

  /* =========================================================================
     PASO 1: RUEDA INICIAL INTERACTIVA + ELECCIÓN DE CAMINO Y MÉTODO
     ========================================================================= */
  function initHomeWheel() {
    const mount = $("home-wheel-container");
    const preview = $("home-wheel-preview");
    if (!mount || !preview) return;

    let selectedHex = null;

    const renderHomeSymbol = (hex, isLocked = false) => {
      if (!hex) return;
      const up = TRIGRAMS[hex.upperTrigram];
      const lo = TRIGRAMS[hex.lowerTrigram];
      const shortQuote = hex.judgment.quote.length > 150
        ? hex.judgment.quote.slice(0, 148) + "…"
        : hex.judgment.quote;

      preview.innerHTML = `
        <div class="home-wheel-card-row">
          ${buildHexagramSvg(hex.binary, null, "#f4da88")}
          <div style="min-width:0; flex:1;">
            <div style="font-family:var(--font-display); font-size:1.02rem; color:var(--gold-bright); line-height:1.25;">
              #${hex.number} ${escapeHtml(hex.name)} <span style="font-family:var(--font-hanzi); color:var(--gold);">${escapeHtml(hex.hanzi)}</span>
            </div>
            <div style="font-size:0.8rem; color:var(--text-muted); margin-top:2px;">
              ${escapeHtml(hex.pinyin)} · ${up.unicode} ${escapeHtml(up.element)} sobre ${lo.unicode} ${escapeHtml(lo.element)}
            </div>
            <p class="home-wheel-quote">${escapeHtml(shortQuote)}</p>
          </div>
        </div>
        ${isLocked ? `
          <div class="home-wheel-actions">
            <button type="button" class="btn btn-ghost btn-sm" id="btn-home-wheel-open-book">📖 Leer completo en el Libro</button>
            <button type="button" class="btn btn-ghost btn-sm" id="btn-home-wheel-clear">↺ Ver toda la rueda</button>
          </div>` : ""}`;

      if (isLocked) {
        $("btn-home-wheel-open-book")?.addEventListener("click", () => window.openHexagramInBook(hex.number));
        $("btn-home-wheel-clear")?.addEventListener("click", () => {
          selectedHex = null;
          homeWheel.reset();
          preview.innerHTML = `<span class="home-wheel-hint">✦ Toca cualquier símbolo de la rueda circular para contemplar su significado</span>`;
        });
      }
    };

    homeWheel = new window.IChingWheel(mount, {
      interactive: true,
      onHoverHexagram: (hex) => {
        if (hex && !selectedHex) renderHomeSymbol(hex, false);
      },
      onSelectHexagram: (hex) => {
        if (!hex) return;
        ensureAmbientAudio();
        selectedHex = hex;
        homeWheel.setProgress(hex.binary, null);
        AUDIO.playBell();
        renderHomeSymbol(hex, true);
      }
    });
  }

  function initStep1() {
    initHomeWheel();

    document.querySelectorAll(".method-option").forEach((btn) => {
      btn.addEventListener("click", () => {
        ensureAmbientAudio();
        document.querySelectorAll(".method-option").forEach((b) => b.classList.remove("selected"));
        btn.classList.add("selected");
        state.mode = btn.dataset.mode;
        state.method = btn.dataset.method;
        AUDIO.playBell();
      });
    });

    $("btn-start-ritual").addEventListener("click", () => {
      ensureAmbientAudio();
      AUDIO.playBell();
      goToStep(2);
    });
  }

  /* =========================================================================
     PASO 2: CUENCO CON AGUA VIVA -> AL TOCAR CAEN, SE LAVAN Y SE VACÍA
     ========================================================================= */
  function setupWashStage() {
    const isVirtual = state.mode === "virtual";
    const isCoins = state.method === "coins";

    $("wash-virtual-wrap").style.display = isVirtual ? "flex" : "none";
    $("wash-physical-wrap").style.display = isVirtual ? "none" : "block";

    if (!isVirtual) {
      $("wash-title").textContent = isCoins
        ? "Purificación de tus Monedas Reales"
        : "Purificación de tus Palos de Milenrama";
      $("wash-lead").textContent =
        "Antes de consultar al oráculo en la vida real, dedica un instante sereno a purificar tus manos y tus elementos físicos.";
      return;
    }

    $("wash-title").textContent = isCoins
      ? "Purificación de las Monedas en Agua Sagrada"
      : "Purificación de los Palos en Agua Sagrada";
    $("wash-lead").textContent = isCoins
      ? "El agua clara disuelve el rumor del mundo y renueva la claridad del bronce antiguo."
      : "El agua fresca limpia y armoniza el haz de cincuenta varillas de milenrama antes del oráculo.";

    // Reiniciar estado del cuenco lleno de agua viva
    state.washPhase = "ready";
    state.basinWaterLevel = 1;
    state.washRipples = [];
    state.washSparkles = [];

    const basin = $("sacred-basin");
    const items = $("basin-items");
    const gleam = $("wash-gleam-layer");
    const nextBtn = $("btn-wash-next");

    basin.classList.remove("is-pure");
    gleam.classList.remove("is-active");
    nextBtn.style.display = "none";
    items.className = "basin-items is-hovering";

    if (isCoins) {
      items.innerHTML = [0, 1, 2]
        .map(
          (i) => `
          <div class="basin-coin" style="transform: translateY(${i === 1 ? -10 : 12}px) rotate(${(i - 1) * 14}deg);">
            <span class="coin-glyph-top">乾</span>
            <span class="coin-glyph-bot">寶</span>
          </div>`
        )
        .join("");
      $("wash-status-msg").textContent = "Toca las monedas para sumergirlas en las aguas purificadoras";
    } else {
      const bars = Array.from({ length: 18 }, (_, i) => {
        const h = 165 + Math.sin(i * 0.7) * 16;
        return `<span class="basin-stalk-bar" style="height:${h.toFixed(0)}px;"></span>`;
      }).join("");
      items.innerHTML = `<div class="basin-stalks">${bars}</div>`;
      $("wash-status-msg").textContent = "Toca los palos para sumergirlos en las aguas purificadoras";
    }

    startLivingWaterLoop();
  }

  function startLivingWaterLoop() {
    if (state.washAnimId) cancelAnimationFrame(state.washAnimId);
    const canvas = $("wash-canvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const W = canvas.width;
    const H = canvas.height;
    const cx = W / 2;
    const cy = H / 2;

    function draw() {
      if (state.step !== 2 || state.view !== "ritual" || state.mode !== "virtual") {
        state.washAnimId = null;
        return;
      }

      state.washTime += 0.024;
      if (state.washPhase === "draining" && state.basinWaterLevel > 0) {
        state.basinWaterLevel = Math.max(0, state.basinWaterLevel - 0.0135);
      }

      ctx.clearRect(0, 0, W, H);
      const lvl = state.basinWaterLevel;

      if (lvl > 0.01) {
        ctx.save();
        // Al vaciarse el cuenco, el agua se contrae en un remolino sereno hacia el centro
        const waterRadius = 210 * Math.pow(lvl, 0.55);
        ctx.beginPath();
        ctx.arc(cx, cy, waterRadius, 0, Math.PI * 2);
        ctx.clip();

        // Fondo líquido vivo con gradiente aguamarina nocturno
        const grad = ctx.createRadialGradient(
          cx + Math.cos(state.washTime * 0.7) * 26,
          cy + Math.sin(state.washTime * 0.6) * 22,
          12,
          cx,
          cy,
          waterRadius
        );
        grad.addColorStop(0, `rgba(62, 168, 165, ${(0.44 * lvl).toFixed(3)})`);
        grad.addColorStop(0.5, `rgba(22, 74, 92, ${(0.72 * lvl).toFixed(3)})`);
        grad.addColorStop(1, `rgba(9, 25, 38, ${(0.88 * lvl).toFixed(3)})`);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, W, H);

        // Ondas suaves en movimiento continuo (corrientes de agua viva)
        for (let k = 0; k < 5; k++) {
          const phase = (state.washTime * 0.55 + k * 0.2) % 1;
          const rWave = 24 + phase * (waterRadius - 12);
          const alpha = Math.sin(phase * Math.PI) * 0.24 * lvl;
          ctx.beginPath();
          ctx.ellipse(
            cx + Math.sin(state.washTime + k) * 6,
            cy + Math.cos(state.washTime * 0.8 + k) * 6,
            rWave,
            rWave * 0.94,
            state.washTime * 0.25 + k,
            0,
            Math.PI * 2
          );
          ctx.strokeStyle = `rgba(148, 238, 224, ${alpha.toFixed(3)})`;
          ctx.lineWidth = 1.6;
          ctx.stroke();
        }

        // Cáusticas / reflejos lunares danzando sobre el agua
        for (let j = 0; j < 7; j++) {
          const ang = state.washTime * (0.35 + (j % 3) * 0.14) + j * 0.9;
          const dist = (42 + (j * 23) % 118) * Math.pow(lvl, 0.6);
          const gx = cx + Math.cos(ang) * dist;
          const gy = cy + Math.sin(ang * 1.1) * dist;
          ctx.beginPath();
          ctx.arc(gx, gy, 18 + Math.sin(state.washTime * 1.5 + j) * 5, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(180, 245, 236, ${(0.065 * lvl).toFixed(3)})`;
          ctx.fill();
        }

        // Borde brillante del remolino mientras se vacía
        if (state.washPhase === "draining") {
          ctx.beginPath();
          ctx.arc(cx, cy, Math.max(2, waterRadius - 2), 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(165, 244, 230, ${(0.55 * lvl).toFixed(3)})`;
          ctx.lineWidth = 3;
          ctx.stroke();
        }

        ctx.restore();
      }

      // Ondas de chapoteo al sumergir las monedas o palos
      for (let i = state.washRipples.length - 1; i >= 0; i--) {
        const rp = state.washRipples[i];
        rp.r += rp.speed;
        rp.alpha *= 0.955;
        if (rp.alpha < 0.02 || rp.r > rp.maxR) {
          state.washRipples.splice(i, 1);
          continue;
        }
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
        ctx.strokeStyle = rp.gold
          ? `rgba(244, 218, 136, ${rp.alpha.toFixed(3)})`
          : `rgba(148, 240, 226, ${rp.alpha.toFixed(3)})`;
        ctx.lineWidth = rp.width || 2.2;
        ctx.stroke();
      }

      // Destellos dorados cuando quedan limpias y relucientes
      for (let i = state.washSparkles.length - 1; i >= 0; i--) {
        const sp = state.washSparkles[i];
        sp.y -= sp.vy;
        sp.alpha *= 0.965;
        if (sp.alpha < 0.02) {
          state.washSparkles.splice(i, 1);
          continue;
        }
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(250, 232, 162, ${sp.alpha.toFixed(3)})`;
        ctx.fill();
      }

      state.washAnimId = requestAnimationFrame(draw);
    }

    state.washAnimId = requestAnimationFrame(draw);
  }

  function triggerSacredDipAndDrain() {
    ensureAmbientAudio();
    if (state.washPhase !== "ready") return;
    state.washPhase = "washing";

    const isCoins = state.method === "coins";
    const items = $("basin-items");
    const basin = $("sacred-basin");
    const gleam = $("wash-gleam-layer");

    // 1. Caída e inmersión en el agua en movimiento
    AUDIO.playWaterPlunge();
    items.className = "basin-items is-dropping";
    $("wash-status-msg").textContent = isCoins
      ? "Las monedas se sumergen y el agua sagrada purifica el bronce..."
      : "Los palos de milenrama se sumergen en el agua clara...";

    // Varias ondas concéntricas de chapoteo
    for (let i = 0; i < 6; i++) {
      setTimeout(() => {
        state.washRipples.push({
          x: 210 + (Math.random() - 0.5) * 90,
          y: 210 + (Math.random() - 0.5) * 90,
          r: 10,
          maxR: 175 + Math.random() * 35,
          speed: 2.6 + Math.random() * 1.1,
          alpha: 0.85,
          gold: i >= 3,
          width: 2.4
        });
      }, i * 160);
    }

    setTimeout(() => {
      items.className = "basin-items is-washing";
    }, 620);

    // 2. El cuenco se vacía suavemente
    setTimeout(() => {
      state.washPhase = "draining";
      AUDIO.playWaterDrain();
      $("wash-status-msg").textContent = "Las aguas se retiran, dejando solo claridad y pureza...";
    }, 1500);

    // 3. Quedan limpias y relucientes sobre el cuenco vacío
    setTimeout(() => {
      state.washPhase = "pure";
      state.basinWaterLevel = 0;
      AUDIO.playPurifiedChime();
      items.className = "basin-items is-gleaming";
      basin.classList.add("is-pure");
      gleam.classList.add("is-active");

      for (let s = 0; s < 18; s++) {
        state.washSparkles.push({
          x: 110 + Math.random() * 200,
          y: 120 + Math.random() * 180,
          r: 1.5 + Math.random() * 2.6,
          vy: 0.35 + Math.random() * 0.6,
          alpha: 0.95
        });
      }

      $("wash-status-msg").textContent = isCoins
        ? "✦ Las monedas descansan limpias y relucientes. Puedes continuar."
        : "✦ Los 50 palos descansan limpios y relucientes. Puedes continuar.";
      $("btn-wash-next").style.display = "inline-flex";
    }, 2850);
  }

  function initStep2() {
    const basin = $("sacred-basin");
    basin.addEventListener("click", triggerSacredDipAndDrain);
    basin.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        triggerSacredDipAndDrain();
      }
    });

    $("btn-wash-back").addEventListener("click", () => goToStep(1));
    $("btn-wash-next").addEventListener("click", () => {
      AUDIO.playBell();
      goToStep(3);
    });

    $("btn-wash-back-phys").addEventListener("click", () => goToStep(1));
    $("btn-wash-next-phys").addEventListener("click", () => {
      ensureAmbientAudio();
      AUDIO.playPurifiedChime();
      goToStep(3);
    });
  }

  /* =========================================================================
     PASO 3: PREGUNTA E INTENCIÓN
     ========================================================================= */
  function initStep3() {
    document.querySelectorAll("[data-prompt]").forEach((chip) => {
      chip.addEventListener("click", () => {
        $("input-question").value = chip.dataset.prompt;
        $("input-question").focus();
      });
    });

    $("btn-intention-back").addEventListener("click", () => goToStep(2));
    $("btn-intention-next").addEventListener("click", () => {
      ensureAmbientAudio();
      state.question = $("input-question").value.trim();
      state.lifeDetails = $("input-life-details").value.trim();
      AUDIO.playBell();
      goToStep(4);
    });
  }

  /* =========================================================================
     PASO 4: ALTAR UNIFICADO (RUEDA + LANZAMIENTO DIRECTO + ESPECTRO SOBRE RUEDA)
     ========================================================================= */
  function setupCastingStage() {
    if (!ritualWheel) {
      ritualWheel = new window.IChingWheel($("ritual-wheel-container"), {
        interactive: true,
        onSelectHexagram: (hex) => {
          if (hex) showToast(`#${hex.number} ${hex.hanzi} — ${hex.name}`);
        }
      });
    }

    renderHexLinesStack();
    renderCastingDock();
    syncRitualWheel();
    if (state.lines.length === 6) {
      showSpectralHexagram(true);
    } else {
      clearSpectralOverlay();
    }
  }

  function clearSpectralOverlay() {
    if (state.spectralHideTimer) {
      clearTimeout(state.spectralHideTimer);
      state.spectralHideTimer = null;
    }
    const overlay = $("wheel-spectral-overlay");
    if (overlay) {
      overlay.classList.remove("is-visible", "is-final");
      overlay.innerHTML = "";
    }
  }

  /**
   * Proyecta el hexagrama que se está formando sobre la rueda circular:
   *  - Líneas 1..5: aparición espectral luminosa por 2.2s mientras se forma (sin necesidad de bajar la pantalla).
   *  - Línea 6: permanece manifestado de forma espectral brillante sobre la rueda completa.
   */
  function showSpectralHexagram(isFinal = false) {
    const overlay = $("wheel-spectral-overlay");
    if (!overlay || state.lines.length === 0) return;

    if (state.spectralHideTimer) {
      clearTimeout(state.spectralHideTimer);
      state.spectralHideTimer = null;
    }

    const w = 128;
    const h = 140;
    const barH = 13;
    const gapY = (h - 6 * barH) / 5;
    const breakGap = 24;
    const halfW = (w - breakGap) / 2;
    const latestIdx = state.lines.length - 1;

    let barsSvg = `<svg class="spectral-hex-svg" viewBox="0 0 ${w + 26} ${h}" aria-hidden="true">`;
    for (let i = 0; i < 6; i++) {
      const y = (5 - i) * (barH + gapY);
      const val = state.lines[i];
      if (val === undefined) {
        barsSvg += `<rect x="4" y="${(y + barH / 2 - 1).toFixed(1)}" width="${w - 8}" height="2" rx="1" fill="rgba(244,218,136,0.18)" />`;
        continue;
      }
      const info = lineValueInfo(val);
      const isNewest = i === latestIdx && !isFinal;
      const fill = info.changing ? "#7ef4db" : isNewest ? "#fff4c6" : "#f4da88";
      const opacity = isFinal ? 0.96 : isNewest ? 1 : 0.78;

      if (info.bit === "1") {
        barsSvg += `<rect x="0" y="${y.toFixed(1)}" width="${w}" height="${barH}" rx="5" fill="${fill}" fill-opacity="${opacity}" />`;
      } else {
        barsSvg += `<rect x="0" y="${y.toFixed(1)}" width="${halfW}" height="${barH}" rx="5" fill="${fill}" fill-opacity="${opacity}" />`;
        barsSvg += `<rect x="${halfW + breakGap}" y="${y.toFixed(1)}" width="${halfW}" height="${barH}" rx="5" fill="${fill}" fill-opacity="${opacity}" />`;
      }

      if (info.changing) {
        const cx = w + 14;
        const cy = y + barH / 2;
        if (val === 9) {
          barsSvg += `<circle cx="${cx}" cy="${cy.toFixed(1)}" r="6" fill="none" stroke="#9fffe8" stroke-width="2.4" />`;
        } else {
          barsSvg += `<path d="M ${cx - 5.2} ${(cy - 5.2).toFixed(1)} L ${cx + 5.2} ${(cy + 5.2).toFixed(1)} M ${cx + 5.2} ${(cy - 5.2).toFixed(1)} L ${cx - 5.2} ${(cy + 5.2).toFixed(1)}" stroke="#9fffe8" stroke-width="2.4" stroke-linecap="round" />`;
        }
      }
    }
    barsSvg += "</svg>";

    let titleHtml = "";
    let subHtml = "";

    if (isFinal) {
      const pBin = state.lines.map((v) => lineValueInfo(v).bit).join("");
      const mBin = state.lines.map((v) => lineValueInfo(v).transBit).join("");
      const p = HEX_BY_BIN.get(pBin);
      const t = mBin !== pBin ? HEX_BY_BIN.get(mBin) : null;
      titleHtml = `<div class="spectral-hex-label">#${p.number} ${p.hanzi} · ${escapeHtml(p.name)}</div>`;
      subHtml = t
        ? `<div class="spectral-hex-sub">Muta hacia #${t.number} ${t.hanzi} · ${escapeHtml(t.name)}</div>`
        : `<div class="spectral-hex-sub">${escapeHtml(p.pinyin)} · Hexagrama estable</div>`;
    } else {
      const lastInfo = lineValueInfo(state.lines[latestIdx]);
      titleHtml = `<div class="spectral-hex-label">Línea ${state.lines.length} de 6</div>`;
      subHtml = `<div class="spectral-hex-sub">${lastInfo.short}</div>`;
    }

    overlay.innerHTML = `<div class="spectral-card">${barsSvg}${titleHtml}${subHtml}</div>`;
    overlay.classList.toggle("is-final", isFinal);
    // Reflow para animación suave
    void overlay.offsetWidth;
    overlay.classList.add("is-visible");

    if (!isFinal) {
      state.spectralHideTimer = setTimeout(() => {
        overlay.classList.remove("is-visible");
      }, 2150);
    }
  }

  function syncRitualWheel() {
    const partialBin = state.lines.map((v) => lineValueInfo(v).bit).join("");
    let transformedBin = null;
    if (state.lines.length === 6) {
      const mutBin = state.lines.map((v) => lineValueInfo(v).transBit).join("");
      if (mutBin !== partialBin) transformedBin = mutBin;
    }

    if (ritualWheel) {
      ritualWheel.setProgress(partialBin, transformedBin);
    }

    const count = state.lines.length;
    const remaining = Math.pow(2, 6 - count);
    const badge = $("ritual-wheel-candidates");
    if (count === 0) badge.textContent = "64 caminos";
    else if (count < 6) badge.textContent = `${remaining} hexagramas`;
    else badge.textContent = transformedBin ? "Hexagrama + Mutación" : "Destino Revelado";
  }

  function renderHexLinesStack() {
    const stack = $("hex-lines-stack");
    const count = state.lines.length;
    $("lines-count-badge").textContent = `${count} / 6 líneas`;

    let html = "";
    for (let i = 0; i < 6; i++) {
      const val = state.lines[i];
      const isCurrent = i === count;
      if (val !== undefined) {
        const info = lineValueInfo(val);
        const barHtml = info.bit === "1"
          ? `<div class="bar-yang"></div>`
          : `<div class="bar-yin"><span></span><span></span></div>`;
        html += `
          <div class="hex-line-slot is-revealed ${info.changing ? "is-changing" : ""}">
            <span class="slot-index-label">Línea ${i + 1}</span>
            <div class="slot-bar-wrap">${barHtml}</div>
            <span class="slot-meta">${info.changing ? `<span class="mut-badge">${info.short}</span>` : info.short}</span>
          </div>`;
      } else {
        html += `
          <div class="hex-line-slot ${isCurrent ? "is-current" : ""}">
            <span class="slot-index-label">Línea ${i + 1}</span>
            <div class="slot-bar-wrap"><div class="bar-placeholder"></div></div>
            <span class="slot-meta" style="color:var(--text-muted);">${isCurrent ? "Siguiente" : "—"}</span>
          </div>`;
      }
    }
    stack.innerHTML = html;

    const logEl = $("cast-log-list");
    if (state.castLogs.length === 0) {
      logEl.innerHTML = `<div style="font-style:italic; text-align:center;">Cada lanzamiento quedará registrado aquí...</div>`;
    } else {
      logEl.innerHTML = state.castLogs
        .map((entry, idx) => `<div><strong style="color:var(--gold);">L${idx + 1}:</strong> ${escapeHtml(entry)}</div>`)
        .join("");
      logEl.scrollTop = logEl.scrollHeight;
    }

    const completeCta = $("cast-complete-cta");
    if (count === 6) {
      const pBin = state.lines.map((v) => lineValueInfo(v).bit).join("");
      const mBin = state.lines.map((v) => lineValueInfo(v).transBit).join("");
      const primary = HEX_BY_BIN.get(pBin);
      const transformed = mBin !== pBin ? HEX_BY_BIN.get(mBin) : null;
      $("altar-heading").textContent = "✦ Hexagrama Completo";
      $("cast-complete-preview").innerHTML = transformed
        ? `<strong>#${primary.number} ${primary.name} (${primary.hanzi})</strong> <span style="color:var(--jade);">→ #${transformed.number} ${transformed.name} (${transformed.hanzi})</span>`
        : `<strong>#${primary.number} ${primary.name} (${primary.hanzi})</strong> · Sin mutaciones`;
      completeCta.style.display = "block";
    } else {
      $("altar-heading").textContent = LINE_NAMES[count];
      completeCta.style.display = "none";
    }
  }

  function recordLine(value, detailNote) {
    if (state.lines.length >= 6) return;
    state.lines.push(value);
    state.castLogs.push(detailNote);

    const info = lineValueInfo(value);
    AUDIO.playLineReveal(info.changing);

    renderHexLinesStack();
    syncRitualWheel();

    const isComplete = state.lines.length === 6;
    showSpectralHexagram(isComplete);

    if (isComplete) {
      setTimeout(() => AUDIO.playGong(), 300);
    } else {
      state.stalkSubStep = 0;
      state.stalkDivisions = [];
      state.stalkRemaining = 49;
    }
    renderCastingDock();
  }

  /**
   * Renderiza las 3 monedas o palos DIRECTAMENTE debajo de la rueda circular
   * (sin texto redundante y sin botón de Reiniciar para respetar el destino del I Ching).
   */
  function renderCastingDock() {
    const box = $("cast-interactive-box");
    const count = state.lines.length;

    if (count >= 6) {
      box.style.display = "none";
      return;
    }
    box.style.display = "block";

    // ---------- 1. VIRTUAL: 3 MONEDAS TOCABLES DIRECTAMENTE ----------
    if (state.mode === "virtual" && state.method === "coins") {
      box.innerHTML = `
        <div class="coins-tappable-stage" id="coins-tap-stage" role="button" tabindex="0" aria-label="Toca las tres monedas para lanzar la línea ${count + 1}">
          <div class="coins-arena">
            ${[0, 1, 2]
              .map((i) => {
                const face = state.lastCoinFaces[i];
                const isYin = count > 0 && face === 2;
                return `
                  <div class="cast-coin ${isYin ? "is-yin" : ""}" id="vcoin-${i}">
                    <span class="coin-label-top">${count > 0 ? (face === 3 ? "陽" : "陰") : "乾"}</span>
                    <span class="coin-label-bot">${count > 0 ? face : "寶"}</span>
                    <span class="coin-val-pill" id="vcoin-lbl-${i}">${count > 0 ? (face === 3 ? "Yang (3)" : "Yin (2)") : "Tocar"}</span>
                  </div>`;
              })
              .join("")}
          </div>
          <div class="tap-cue" id="vcoin-tap-cue">✦ Toca las monedas para lanzar la Línea ${count + 1} de 6</div>
        </div>`;

      const stage = $("coins-tap-stage");
      stage.addEventListener("click", performVirtualCoinToss);
      stage.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          performVirtualCoinToss();
        }
      });
      return;
    }

    // ---------- 2. VIRTUAL: 50 PALOS TOCABLES DIRECTAMENTE ----------
    if (state.mode === "virtual" && state.method === "stalks") {
      const makeMiniStalks = (n) => {
        const visible = Math.min(22, Math.max(4, n));
        return Array.from({ length: visible }, (_, k) => `<span class="mini-stalk" style="height:${34 + (k % 3) * 5}px"></span>`).join("");
      };

      box.innerHTML = `
        <div class="stalks-tappable-stage" id="stalks-tap-stage" role="button" tabindex="0" aria-label="Toca los palos de milenrama para dividir y formar la línea ${count + 1}">
          <div class="stalks-arena" style="margin:4px 0 6px; min-height:96px;">
            <div class="stalk-heaps">
              <div class="stalk-heap-box stalk-heap-left">
                <div class="stalk-visual-row">${makeMiniStalks(state.stalkLeftCount)}</div>
                <div style="font-size:0.74rem; color:var(--gold-bright);">Cielo · ${state.stalkLeftCount}</div>
              </div>
              <div class="stalk-heap-box stalk-heap-right">
                <div class="stalk-visual-row">${makeMiniStalks(state.stalkRightCount)}</div>
                <div style="font-size:0.74rem; color:var(--jade);">Tierra · ${state.stalkRightCount}</div>
              </div>
            </div>
            <div class="stalk-division-pills">
              ${[0, 1, 2]
                .map((d) => {
                  const rem = state.stalkDivisions[d];
                  return `<span class="div-pill ${rem ? "is-filled" : ""}">${rem ? `Div ${d + 1}: ${rem}` : `Div ${d + 1}`}</span>`;
                })
                .join("")}
            </div>
          </div>
          <div class="tap-cue" style="margin-top:8px;" id="stalk-tap-cue">✦ Toca los palos de milenrama para revelar la Línea ${count + 1} de 6</div>
        </div>`;

      const stage = $("stalks-tap-stage");
      stage.addEventListener("click", performAnimatedYarrowLine);
      stage.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          performAnimatedYarrowLine();
        }
      });
      return;
    }

    // ---------- 3. VIDA REAL: TRES MONEDAS FÍSICAS ----------
    if (state.mode === "physical" && state.method === "coins") {
      const sum = state.physCoins[0] + state.physCoins[1] + state.physCoins[2];
      const info = lineValueInfo(sum);
      box.innerHTML = `
        <div class="physical-coins-row" style="margin:6px 0 10px;">
          ${state.physCoins
            .map(
              (val, idx) => `
              <button type="button" class="phys-coin-toggle ${val === 3 ? "is-yang" : "is-yin"}" data-pcoin="${idx}">
                <span style="font-size:0.7rem; color:var(--text-muted);">Moneda ${idx + 1}</span>
                <span class="phys-coin-disc">${val === 3 ? "陽" : "陰"}</span>
                <strong style="font-size:0.8rem; color:${val === 3 ? "var(--gold-bright)" : "var(--jade)"};">
                  ${val === 3 ? "Sello (3)" : "Cara (2)"}
                </strong>
              </button>`
            )
            .join("")}
        </div>
        <button type="button" class="btn btn-gold btn-sm" id="btn-commit-phys-coins" style="width:100%; max-width:340px;">
          ✓ Registrar Línea ${count + 1} · ${info.short}
        </button>
        <div class="quick-line-grid" style="margin-top:10px;">
          <button type="button" class="quick-line-btn is-mutating" data-qval="6"><strong>6</strong><span>Yin ×</span></button>
          <button type="button" class="quick-line-btn" data-qval="7"><strong>7</strong><span>Yang</span></button>
          <button type="button" class="quick-line-btn" data-qval="8"><strong>8</strong><span>Yin</span></button>
          <button type="button" class="quick-line-btn is-mutating" data-qval="9"><strong>9</strong><span>Yang ○</span></button>
        </div>`;

      box.querySelectorAll("[data-pcoin]").forEach((btn) => {
        btn.addEventListener("click", () => {
          ensureAmbientAudio();
          const idx = Number(btn.dataset.pcoin);
          state.physCoins[idx] = state.physCoins[idx] === 3 ? 2 : 3;
          AUDIO.playBell();
          renderCastingDock();
        });
      });

      $("btn-commit-phys-coins").addEventListener("click", () => {
        ensureAmbientAudio();
        const faces = state.physCoins.map((v) => (v === 3 ? "Sello(3)" : "Cara(2)")).join(" + ");
        recordLine(sum, `Monedas reales: ${faces} = ${sum} (${info.short})`);
      });

      box.querySelectorAll("[data-qval]").forEach((btn) => {
        btn.addEventListener("click", () => {
          ensureAmbientAudio();
          const v = Number(btn.dataset.qval);
          const inf = lineValueInfo(v);
          recordLine(v, `Monedas reales: ${inf.name}`);
        });
      });
      return;
    }

    // ---------- 4. VIDA REAL: PALOS DE MILENRAMA FÍSICOS ----------
    const stalkVal = computeYarrowLineValue(state.physStalkDivs);
    const stalkInfo = lineValueInfo(stalkVal);
    box.innerHTML = `
      <div class="stalk-manual-row" style="margin:4px 0 10px;">
        <div class="stalk-manual-col">
          <label>1ª Div (5 / 9)</label>
          <div class="stalk-val-toggle">
            <button type="button" class="stalk-val-btn ${state.physStalkDivs[0] === 5 ? "active" : ""}" data-sdiv="0" data-sval="5">5</button>
            <button type="button" class="stalk-val-btn ${state.physStalkDivs[0] === 9 ? "active" : ""}" data-sdiv="0" data-sval="9">9</button>
          </div>
        </div>
        <div class="stalk-manual-col">
          <label>2ª Div (4 / 8)</label>
          <div class="stalk-val-toggle">
            <button type="button" class="stalk-val-btn ${state.physStalkDivs[1] === 4 ? "active" : ""}" data-sdiv="1" data-sval="4">4</button>
            <button type="button" class="stalk-val-btn ${state.physStalkDivs[1] === 8 ? "active" : ""}" data-sdiv="1" data-sval="8">8</button>
          </div>
        </div>
        <div class="stalk-manual-col">
          <label>3ª Div (4 / 8)</label>
          <div class="stalk-val-toggle">
            <button type="button" class="stalk-val-btn ${state.physStalkDivs[2] === 4 ? "active" : ""}" data-sdiv="2" data-sval="4">4</button>
            <button type="button" class="stalk-val-btn ${state.physStalkDivs[2] === 8 ? "active" : ""}" data-sdiv="2" data-sval="8">8</button>
          </div>
        </div>
      </div>
      <button type="button" class="btn btn-gold btn-sm" id="btn-commit-phys-stalks" style="width:100%; max-width:340px;">
        ✓ Registrar Línea ${count + 1} · ${stalkInfo.short}
      </button>
      <div class="quick-line-grid" style="margin-top:10px;">
        <button type="button" class="quick-line-btn is-mutating" data-qval="6"><strong>6</strong><span>Yin ×</span></button>
        <button type="button" class="quick-line-btn" data-qval="7"><strong>7</strong><span>Yang</span></button>
        <button type="button" class="quick-line-btn" data-qval="8"><strong>8</strong><span>Yin</span></button>
        <button type="button" class="quick-line-btn is-mutating" data-qval="9"><strong>9</strong><span>Yang ○</span></button>
      </div>`;

    box.querySelectorAll("[data-sdiv]").forEach((btn) => {
      btn.addEventListener("click", () => {
        ensureAmbientAudio();
        state.physStalkDivs[Number(btn.dataset.sdiv)] = Number(btn.dataset.sval);
        AUDIO.playStalkShuffle();
        renderCastingDock();
      });
    });

    $("btn-commit-phys-stalks").addEventListener("click", () => {
      ensureAmbientAudio();
      recordLine(stalkVal, `Palos reales (${state.physStalkDivs.join("·")}) = ${stalkVal} (${stalkInfo.short})`);
    });

    box.querySelectorAll("[data-qval]").forEach((btn) => {
      btn.addEventListener("click", () => {
        ensureAmbientAudio();
        const v = Number(btn.dataset.qval);
        const inf = lineValueInfo(v);
        recordLine(v, `Palos reales: ${inf.name}`);
      });
    });
  }

  /**
   * Lanzamiento virtual dinámico de 3 monedas: suben al aire, giran en 3D, rebotan y se asientan.
   */
  function performVirtualCoinToss() {
    ensureAmbientAudio();
    if (state.isAnimatingCast || state.lines.length >= 6) return;
    state.isAnimatingCast = true;

    const stage = $("coins-tap-stage");
    const cue = $("vcoin-tap-cue");
    if (stage) stage.classList.add("is-busy");
    if (cue) cue.textContent = "Las monedas giran en el aire...";

    AUDIO.playCoinToss();

    const rand = new Uint32Array(3);
    window.crypto.getRandomValues(rand);
    const results = Array.from(rand, (r) => (r % 2 === 0 ? 2 : 3));
    state.lastCoinFaces = results;

    [0, 1, 2].forEach((i) => {
      const el = $(`vcoin-${i}`);
      if (!el) return;
      el.classList.remove("fly-0", "fly-1", "fly-2", "is-yin");
      void el.offsetWidth;
      el.classList.add(`fly-${i}`);
    });

    // Al caer y rebotar (~920ms), revelar caras mientras terminan de asentarse
    setTimeout(() => {
      results.forEach((v, i) => {
        const el = $(`vcoin-${i}`);
        const lbl = $(`vcoin-lbl-${i}`);
        if (el) {
          el.classList.toggle("is-yin", v === 2);
          el.querySelector(".coin-label-top").textContent = v === 3 ? "陽" : "陰";
          el.querySelector(".coin-label-bot").textContent = String(v);
        }
        if (lbl) lbl.textContent = v === 3 ? "Sello · Yang (3)" : "Cara · Yin (2)";
      });
    }, 840);

    setTimeout(() => {
      const sum = results[0] + results[1] + results[2];
      const info = lineValueInfo(sum);
      state.isAnimatingCast = false;
      const detail = `${results.map((v) => (v === 3 ? "Sello(3)" : "Cara(2)")).join(" + ")} = ${sum} (${info.short})`;
      recordLine(sum, detail);
    }, 1360);
  }

  /**
   * Algoritmo clásico auténtico de las 50 varillas de milenrama (probabilidades 1/16, 5/16, 7/16, 3/16).
   */
  function singleYarrowOperation(totalStalks) {
    const rand = new Uint32Array(1);
    window.crypto.getRandomValues(rand);
    const minH = Math.max(5, Math.floor(totalStalks * 0.25));
    const maxH = Math.min(totalStalks - 5, Math.floor(totalStalks * 0.75));
    const left = minH + (rand[0] % (maxH - minH + 1));
    const right = totalStalks - left;
    const remLeft = left % 4 === 0 ? 4 : left % 4;
    const remRight = (right - 1) % 4 === 0 ? 4 : (right - 1) % 4;
    const removed = 1 + remLeft + remRight;
    return { left, right, removed, remaining: totalStalks - removed };
  }

  function computeYarrowLineValue(remainders) {
    return remainders.reduce((acc, r) => acc + (r <= 5 ? 3 : 2), 0);
  }

  /**
   * Al tocar los palos debajo de la rueda, realiza dinámicamente las 3 divisiones tradicionales animadas.
   */
  function performAnimatedYarrowLine() {
    ensureAmbientAudio();
    if (state.isAnimatingCast || state.lines.length >= 6) return;
    state.isAnimatingCast = true;

    state.stalkDivisions = [];
    state.stalkRemaining = 49;
    state.stalkSubStep = 0;

    const runDivision = () => {
      AUDIO.playStalkShuffle();
      const op = singleYarrowOperation(state.stalkRemaining);
      state.stalkLeftCount = op.left;
      state.stalkRightCount = op.right;
      state.stalkDivisions.push(op.removed);
      state.stalkRemaining = op.remaining;
      state.stalkSubStep++;

      renderCastingDock();
      const stage = $("stalks-tap-stage");
      const cue = $("stalk-tap-cue");
      if (stage) {
        stage.classList.add("is-sweeping");
        stage.style.pointerEvents = "none";
      }
      if (cue) cue.textContent = `División ${state.stalkSubStep} de 3 · Cielo ${op.left} / Tierra ${op.right} (resto ${op.removed})`;

      if (state.stalkSubStep < 3) {
        setTimeout(runDivision, 560);
      } else {
        setTimeout(() => {
          const val = computeYarrowLineValue(state.stalkDivisions);
          const info = lineValueInfo(val);
          const remStr = state.stalkDivisions.join(" · ");
          state.isAnimatingCast = false;
          recordLine(val, `50 Palos (restos ${remStr}) = ${val} (${info.short})`);
        }, 560);
      }
    };

    runDivision();
  }

  function initStep4() {
    $("btn-reveal-oracle").addEventListener("click", () => {
      AUDIO.playGong();
      goToStep(5);
    });
  }

  /* =========================================================================
     PASO 5: REVELACIÓN, RUEDA RESULTANTE, LIBRO DIGITALIZADO, CONFUCIO Y PDF
     ========================================================================= */
  function buildReadingObject() {
    const primaryBin = state.lines.map((v) => lineValueInfo(v).bit).join("");
    const mutatedBin = state.lines.map((v) => lineValueInfo(v).transBit).join("");
    const primary = HEX_BY_BIN.get(primaryBin);
    const transformed = mutatedBin !== primaryBin ? HEX_BY_BIN.get(mutatedBin) : null;
    const changingIndices = [];
    state.lines.forEach((v, idx) => {
      if (v === 6 || v === 9) changingIndices.push(idx + 1);
    });

    return {
      primary,
      transformed,
      lines: [...state.lines],
      changingIndices,
      methodLabel: getMethodLabel(),
      question: state.question.trim(),
      lifeDetails: state.lifeDetails.trim(),
      timestamp: new Date().toISOString()
    };
  }

  function setupResultStage() {
    if (state.lines.length !== 6) {
      goToStep(4);
      return;
    }

    const prevSig = state.currentReading
      ? `${state.currentReading.lines.join("")}|${state.currentReading.question}|${state.currentReading.lifeDetails}`
      : "";

    const reading = buildReadingObject();
    const newSig = `${reading.lines.join("")}|${reading.question}|${reading.lifeDetails}`;
    state.currentReading = reading;

    const p = reading.primary;
    const pUp = TRIGRAMS[p.upperTrigram];
    const pLo = TRIGRAMS[p.lowerTrigram];

    $("result-meta-kicker").textContent = `${reading.methodLabel} · Líneas [${reading.lines.join(" - ")}]`;

    let pairHtml = `
      <div class="hex-hero-pill">
        ${buildHexagramSvg(p.binary, reading.lines, "#f4da88")}
        <div>
          <div style="font-size:0.72rem; letter-spacing:0.14em; color:var(--gold); text-transform:uppercase; font-family:var(--font-display);">Hexagrama Principal</div>
          <div style="display:flex; align-items:baseline; gap:10px; margin:2px 0; flex-wrap:wrap;">
            <span class="hex-hanzi-big">${p.hanzi}</span>
            <strong style="font-family:var(--font-display); font-size:1.14rem; color:var(--gold-bright);">#${p.number} · ${escapeHtml(p.name)}</strong>
          </div>
          <div style="font-size:0.84rem; color:var(--text-muted);">
            ${escapeHtml(p.pinyin)} · ${pUp.unicode} ${escapeHtml(pUp.element)} sobre ${pLo.unicode} ${escapeHtml(pLo.element)}
          </div>
        </div>
      </div>`;

    if (reading.transformed) {
      const t = reading.transformed;
      const tUp = TRIGRAMS[t.upperTrigram];
      const tLo = TRIGRAMS[t.lowerTrigram];
      pairHtml += `
        <div class="mutation-arrow">
          <span>Mutantes: L${reading.changingIndices.join(", L")}</span>
          <span class="arrow-glyph">⟶</span>
          <span>Transformación</span>
        </div>
        <div class="hex-hero-pill is-transformed">
          ${buildHexagramSvg(t.binary, null, "#58d1b5")}
          <div>
            <div style="font-size:0.72rem; letter-spacing:0.14em; color:var(--jade); text-transform:uppercase; font-family:var(--font-display);">Hexagrama Mutado</div>
            <div style="display:flex; align-items:baseline; gap:10px; margin:2px 0; flex-wrap:wrap;">
              <span class="hex-hanzi-big">${t.hanzi}</span>
              <strong style="font-family:var(--font-display); font-size:1.14rem; color:#9fffe8;">#${t.number} · ${escapeHtml(t.name)}</strong>
            </div>
            <div style="font-size:0.84rem; color:var(--text-muted);">
              ${escapeHtml(t.pinyin)} · ${tUp.unicode} ${escapeHtml(tUp.element)} sobre ${tLo.unicode} ${escapeHtml(tLo.element)}
            </div>
          </div>
        </div>`;
    }
    $("result-hex-pair").innerHTML = pairHtml;

    // Rueda circular resultante directamente debajo del dibujo del hexagrama
    if (!resultWheel) {
      resultWheel = new window.IChingWheel($("result-wheel-container"), {
        interactive: true,
        onSelectHexagram: (hex) => {
          if (hex) showToast(`#${hex.number} ${hex.hanzi} — ${hex.name}`);
        }
      });
    }
    resultWheel.setProgress(p.binary, reading.transformed ? reading.transformed.binary : null);

    $("result-wheel-legend").innerHTML = reading.transformed
      ? `<span><strong style="color:var(--gold-bright);">● Principal:</strong> #${p.number} ${p.hanzi} ${escapeHtml(p.name)}</span>
         <span><strong style="color:var(--jade);">● Mutado:</strong> #${reading.transformed.number} ${reading.transformed.hanzi} ${escapeHtml(reading.transformed.name)}</span>`
      : `<span><strong style="color:var(--gold-bright);">● Hexagrama Fijado:</strong> #${p.number} ${p.hanzi} ${escapeHtml(p.name)}</span>`;

    $("result-edit-question").value = reading.question;
    $("result-edit-details").value = reading.lifeDetails;

    state.activeBookTab = "primary";
    renderResultBookTabs();
    renderResultBookContent();

    if (prevSig !== newSig || CONFUCIUS.chatHistory.length === 0) {
      summonConfuciusInitial();
    }
  }

  function renderResultBookTabs() {
    const r = state.currentReading;
    if (!r) return;
    const tabs = [{ id: "primary", label: `Hexagrama #${r.primary.number} (${r.primary.hanzi})` }];
    if (r.changingIndices.length > 0) {
      tabs.push({ id: "changing", label: `Líneas Mutantes (${r.changingIndices.length})` });
    }
    if (r.transformed) {
      tabs.push({ id: "transformed", label: `Mutado #${r.transformed.number} (${r.transformed.hanzi})` });
    }

    $("result-book-tabs").innerHTML = tabs
      .map(
        (t) => `<button type="button" class="book-tab-btn ${state.activeBookTab === t.id ? "active" : ""}" data-btab="${t.id}">${t.label}</button>`
      )
      .join("");

    document.querySelectorAll("[data-btab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.activeBookTab = btn.dataset.btab;
        renderResultBookTabs();
        renderResultBookContent();
      });
    });
  }

  function buildHexagramBookHtml(hex, activeChangingPositions = []) {
    const up = TRIGRAMS[hex.upperTrigram];
    const lo = TRIGRAMS[hex.lowerTrigram];
    const mutSet = new Set(activeChangingPositions);

    const linesHtml = hex.lines
      .map((ln) => {
        const isMut = mutSet.has(ln.position);
        return `
          <div class="book-line-card ${isMut ? "is-active-changing" : ""}">
            <div class="book-line-header">
              <span class="book-line-title">Línea ${ln.position} · ${escapeHtml(ln.title)}</span>
              <div class="line-badges">
                ${isMut ? `<span class="mini-badge badge-mut">✦ Línea Mutante</span>` : ""}
                ${ln.governing ? `<span class="mini-badge badge-gov">○ Gobernante</span>` : ""}
                ${ln.constituent ? `<span class="mini-badge badge-gov">★ Constituyente</span>` : ""}
              </div>
            </div>
            <blockquote class="book-oracle-quote" style="font-size:1.05rem; margin-bottom:8px;">${escapeHtml(ln.quote)}</blockquote>
            <div class="book-prose">${ln.commentary.map((p) => `<p>${escapeHtml(p)}</p>`).join("")}</div>
          </div>`;
      })
      .join("");

    const allChangingHtml = hex.allChanging
      ? `<div class="book-line-card ${activeChangingPositions.length === 6 ? "is-active-changing" : ""}">
          <div class="book-line-header">
            <span class="book-line-title">${escapeHtml(hex.allChanging.title)}</span>
          </div>
          <blockquote class="book-oracle-quote" style="font-size:1.05rem;">${escapeHtml(hex.allChanging.quote)}</blockquote>
          <div class="book-prose">${hex.allChanging.commentary.map((p) => `<p>${escapeHtml(p)}</p>`).join("")}</div>
        </div>`
      : "";

    const noteHtml = hex.note
      ? `<div class="book-block"><h3 class="book-block-title">Nota Tradicional</h3><div class="book-prose"><p>${escapeHtml(hex.note)}</p></div></div>`
      : "";

    return `
      <div class="book-block">
        <div style="display:flex; align-items:center; gap:16px; margin-bottom:14px; flex-wrap:wrap;">
          ${buildHexagramSvg(hex.binary, null, "#d4af37")}
          <div>
            <div style="font-family:var(--font-display); font-size:1.3rem; color:var(--gold-bright);">
              ${hex.number}. ${escapeHtml(hex.name)} <span style="font-family:var(--font-hanzi); color:var(--gold);">${hex.hanzi}</span>
            </div>
            <div style="font-family:var(--font-serif); font-style:italic; color:var(--text-warm); font-size:1.02rem;">
              ${escapeHtml(hex.pinyin)}${hex.subtitle ? ` — ${escapeHtml(hex.subtitle)}` : ""}
            </div>
            <div style="font-size:0.84rem; color:var(--text-muted); margin-top:4px;">
              <strong>Superior:</strong> ${up.unicode} ${escapeHtml(up.name)} (${escapeHtml(up.element)}) &nbsp;|&nbsp;
              <strong>Inferior:</strong> ${lo.unicode} ${escapeHtml(lo.name)} (${escapeHtml(lo.element)})
            </div>
          </div>
        </div>
        <div class="book-prose">${hex.intro.map((p) => `<p>${escapeHtml(p)}</p>`).join("")}</div>
      </div>

      <div class="book-block">
        <h3 class="book-block-title">El Juicio</h3>
        <blockquote class="book-oracle-quote">${escapeHtml(hex.judgment.quote)}</blockquote>
        <div class="book-prose">${hex.judgment.commentary.map((p) => `<p>${escapeHtml(p)}</p>`).join("")}</div>
      </div>

      <div class="book-block">
        <h3 class="book-block-title">La Imagen</h3>
        <blockquote class="book-oracle-quote">${escapeHtml(hex.image.quote)}</blockquote>
        <div class="book-prose">${hex.image.commentary.map((p) => `<p>${escapeHtml(p)}</p>`).join("")}</div>
      </div>

      <div class="book-block">
        <h3 class="book-block-title">Las Diferentes Líneas</h3>
        ${linesHtml}
        ${allChangingHtml}
      </div>
      ${noteHtml}`;
  }

  function renderResultBookContent() {
    const r = state.currentReading;
    if (!r) return;
    const el = $("result-book-content");

    if (state.activeBookTab === "primary") {
      el.innerHTML = buildHexagramBookHtml(r.primary, r.changingIndices);
    } else if (state.activeBookTab === "transformed" && r.transformed) {
      el.innerHTML = buildHexagramBookHtml(r.transformed, []);
    } else if (state.activeBookTab === "changing") {
      const cards = r.changingIndices
        .map((pos) => {
          const ln = r.primary.lines.find((l) => l.position === pos);
          if (!ln) return "";
          return `
            <div class="book-line-card is-active-changing">
              <div class="book-line-header">
                <span class="book-line-title">Línea ${ln.position} · ${escapeHtml(ln.title)}</span>
                <span class="mini-badge badge-mut">✦ Mutante en tu Tirada</span>
              </div>
              <blockquote class="book-oracle-quote" style="font-size:1.08rem;">${escapeHtml(ln.quote)}</blockquote>
              <div class="book-prose">${ln.commentary.map((p) => `<p>${escapeHtml(p)}</p>`).join("")}</div>
            </div>`;
        })
        .join("");

      el.innerHTML = `
        <div class="book-block">
          <h3 class="book-block-title">Líneas Mutantes en #${r.primary.number} ${escapeHtml(r.primary.name)}</h3>
          ${cards}
        </div>`;
    }
    el.scrollTop = 0;
  }

  /* =========================================================================
     MAESTRO CONFUCIO (IA CONTEXTUAL DEEPSEEK)
     ========================================================================= */
  function setConfuciusThinking(thinking) {
    $("confucius-thinking").style.display = thinking ? "flex" : "none";
    $("confucius-frame").classList.toggle("is-thinking", thinking);
    $("confucius-status").textContent = thinking
      ? "● Contemplando el oráculo..."
      : "● En diálogo sereno";
    $("btn-send-chat").disabled = thinking;
    $("btn-reconsult-confucius").disabled = thinking;
  }

  function renderChatFeed() {
    const feed = $("confucius-chat-feed");
    feed.innerHTML = "";
    CONFUCIUS.chatHistory.forEach((turn) => {
      if (turn.displayHidden) return;
      const div = document.createElement("div");
      if (turn.role === "user") {
        div.className = "chat-msg chat-msg-user";
        div.innerHTML = `
          <div class="chat-msg-role">Tú · Consultante</div>
          <div>${escapeHtml(turn.text).replace(/\n/g, "<br>")}</div>`;
      } else {
        div.className = "chat-msg chat-msg-confucius";
        div.innerHTML = `
          <div class="chat-msg-role">✦ Maestro Confucio · 孔子</div>
          <div>${CONFUCIUS.constructor.renderMarkdown(turn.text)}</div>`;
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
      await CONFUCIUS.generateInitialInterpretation(state.currentReading);
      AUDIO.playBell();
      renderChatFeed();
    } catch (err) {
      feed.innerHTML = `
        <div class="chat-msg chat-msg-confucius" style="border-left-color:#e05a64;">
          <div class="chat-msg-role" style="color:#ff9ba3;">Aviso de conexión</div>
          <p>No fue posible recibir la respuesta del Maestro Confucio en este instante: <code>${escapeHtml(err.message)}</code></p>
          <button type="button" class="btn btn-gold btn-sm" id="btn-retry-confucius">↻ Reintentar Consulta</button>
        </div>`;
      $("btn-retry-confucius").addEventListener("click", summonConfuciusInitial);
      showToast("Error al consultar al Maestro Confucio. Puedes reintentar.", true);
    } finally {
      setConfuciusThinking(false);
    }
  }

  async function sendChatMessage(text) {
    const clean = (text || "").trim();
    if (!clean || CONFUCIUS.isThinking) return;
    ensureAmbientAudio();

    const feed = $("confucius-chat-feed");
    const tempDiv = document.createElement("div");
    tempDiv.className = "chat-msg chat-msg-user";
    tempDiv.innerHTML = `<div class="chat-msg-role">Tú · Consultante</div><div>${escapeHtml(clean).replace(/\n/g, "<br>")}</div>`;
    feed.appendChild(tempDiv);
    feed.scrollTop = feed.scrollHeight;

    setConfuciusThinking(true);
    try {
      await CONFUCIUS.sendFollowUp(clean);
      AUDIO.playBell();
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
        const val = input.value;
        if (!val.trim()) return;
        input.value = "";
        sendChatMessage(val);
      }
    });

    document.querySelectorAll("[data-chat]").forEach((btn) => {
      btn.addEventListener("click", () => sendChatMessage(btn.dataset.chat));
    });

    $("btn-reconsult-confucius").addEventListener("click", () => {
      state.question = $("result-edit-question").value.trim();
      state.lifeDetails = $("result-edit-details").value.trim();
      $("input-question").value = state.question;
      $("input-life-details").value = state.lifeDetails;
      state.currentReading = buildReadingObject();
      $("result-context-accordion").open = false;
      summonConfuciusInitial();
    });

    $("btn-download-pdf").addEventListener("click", async () => {
      if (!state.currentReading) return;
      const btn = $("btn-download-pdf");
      const orig = btn.textContent;
      btn.disabled = true;
      btn.textContent = "⏳ Generando pergamino PDF...";
      try {
        const fname = await window.IChingPdfExporter.exportReadingPdf(
          state.currentReading,
          CONFUCIUS.chatHistory
        );
        AUDIO.playPurifiedChime();
        showToast(`📜 PDF descargado: ${fname}`);
      } catch (err) {
        showToast(`No se pudo generar el PDF: ${err.message}`, true);
      } finally {
        btn.disabled = false;
        btn.textContent = orig;
      }
    });

    $("btn-new-consultation").addEventListener("click", () => {
      state.lines = [];
      state.castLogs = [];
      state.washPhase = "ready";
      state.basinWaterLevel = 1;
      state.stalkSubStep = 0;
      state.stalkDivisions = [];
      state.stalkRemaining = 49;
      state.currentReading = null;
      CONFUCIUS.chatHistory = [];
      clearSpectralOverlay();
      if (ritualWheel) ritualWheel.reset();
      goToStep(1);
    });
  }

  /* =========================================================================
     VISTA 2: BIBLIOTECA COMPLETA DE LOS 64 HEXAGRAMAS + MATRIZ BAGUA 8x8
     ========================================================================= */
  function initBookLibrary() {
    const searchInput = $("book-search-input");
    const listEl = $("book-catalog-list");
    const readerEl = $("book-full-reader");
    const matrixPanel = $("bagua-matrix-panel");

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
            </button>`;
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
      readerEl.innerHTML = buildHexagramBookHtml(hex, []);
      readerEl.scrollTop = 0;
      renderCatalog(searchInput.value);
      if (scrollOnMobile && window.innerWidth <= 1060) {
        readerEl.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }

    function openBookGuide() {
      state.bookShowingGuide = true;
      const g = DATA.guide || {};
      const sec = (title, arr) => `
        <div class="book-block">
          <h3 class="book-block-title">${title}</h3>
          <div class="book-prose">${(arr || []).map((p) => `<p>${escapeHtml(p)}</p>`).join("")}</div>
        </div>`;
      readerEl.innerHTML =
        sec("Introducción Tradicional al I Ching", g.intro) +
        sec("Primer Método: Con Varillas de Milenrama", g.yarrow) +
        sec("Segundo Método: Con Tres Monedas", g.coins);
      readerEl.scrollTop = 0;
      renderCatalog(searchInput.value);
      if (window.innerWidth <= 1060) {
        readerEl.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }

    searchInput.addEventListener("input", () => renderCatalog(searchInput.value));
    $("btn-toggle-bagua").addEventListener("click", () => {
      matrixPanel.style.display = matrixPanel.style.display === "none" ? "block" : "none";
    });
    $("btn-show-book-guide").addEventListener("click", openBookGuide);

    window.openHexagramInBook = (num) => {
      switchView("book");
      openBookHexagram(num, true);
    };

    renderCatalog("");
    openBookHexagram(1, false);
  }

  /* =========================================================================
     VISTA 3: EXPLORADOR INTERACTIVO DE LA RUEDA CIRCULAR
     ========================================================================= */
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
            <div style="font-family:var(--font-display); font-size:1.3rem; color:var(--gold-bright);">
              ${escapeHtml(hex.name)} <span style="font-family:var(--font-hanzi); color:var(--gold);">${escapeHtml(hex.hanzi)}</span>
            </div>
            <div style="font-size:0.86rem; color:var(--text-muted);">
              ${escapeHtml(hex.pinyin)} · ${up.unicode} ${up.element} sobre ${lo.unicode} ${lo.element}
            </div>
          </div>
        </div>
        <blockquote class="book-oracle-quote" style="font-size:1.06rem; margin-bottom:14px;">${escapeHtml(hex.judgment.quote)}</blockquote>
        <button type="button" class="btn btn-gold btn-sm" id="btn-explorer-open-book">📖 Leer Capítulo Completo en el Libro →</button>`;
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
        ensureAmbientAudio();
        lockedHex = hex;
        explorerWheel.setProgress(hex.binary, null);
        AUDIO.playBell();
        renderPreview(hex, true);
      }
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    initAmbientCanvas();
    initHeaderAndMenu();
    initStep1();
    initStep2();
    initStep3();
    initStep4();
    initStep5();
    initBookLibrary();
    // Iniciar música tibetana y china automáticamente al entrar (y desbloqueo inmediato al primer toque en móviles)
    AUDIO.tryAutoStart();
  });
})();
