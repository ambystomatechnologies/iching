// =============================================================================
// Rueda Mística Circular del I Ching (64 Hexagramas en Modo Dark)
// Basada en la geometría concéntrica binaria (Taijitu -> 4 Bigramas -> 8 Trigramas
// -> 16 -> 32 -> 64 Hexagramas -> Hanzi -> Números del Rey Wen).
// Cada línea lanzada (1 a 6) ilumina progresivamente desde el centro hacia afuera
// hasta fijar el Hexagrama Principal y trazar el arco hacia el Hexagrama Mutado.
// =============================================================================

class IChingWheel {
  constructor(containerEl, options = {}) {
    this.container = containerEl;
    this.interactive = options.interactive !== false;
    this.onSelectHexagram = options.onSelectHexagram || null;
    this.onHoverHexagram = options.onHoverHexagram || null;

    this.size = 800;
    this.cx = 400;
    this.cy = 400;
    this.currentRotation = 0;
    this.uid = "w" + Math.random().toString(36).slice(2, 8);

    // Estado de iluminación progresiva
    this.partialBinary = ""; // ej. "101" tras 3 lanzamientos
    this.primaryBinary = null;
    this.transformedBinary = null;

    // Mapa binary -> hexagrama del dataset digitalizado
    this.byBinary = new Map();
    if (window.ICHING_DATA && window.ICHING_DATA.hexagrams) {
      window.ICHING_DATA.hexagrams.forEach((h) => {
        this.byBinary.set(h.binary, h);
      });
    }

    // Construimos las 64 ranuras alrededor del círculo (0..63)
    // Diseño fiel a los 4 cuadrantes de color de la rueda clásica:
    //   Cuadrante Superior Izquierdo (270°..360°): Tai Yang (b0=1, b1=1) - Carmesí Lacado (Hex 1 arriba)
    //   Cuadrante Superior Derecho   (0°..90°):    Shao Yin (b0=0, b1=1) - Oro Imperial
    //   Cuadrante Inferior Derecho   (90°..180°):  Tai Yin  (b0=0, b1=0) - Zafiro / Índigo Nocturno (Hex 2 abajo)
    //   Cuadrante Inferior Izquierdo (180°..270°): Shao Yang (b0=1, b1=0) - Marfil Lunar / Jade Pálido
    this.slots = this._buildSlots();
    this.render();
  }

  _buildSlots() {
    const slots = [];
    // Ordenamiento angular simétrico:
    // Ángulo 0° = 12 en punto (arriba), avanzando en sentido horario (0..360)
    // Cuadrante 0 (0°..90°):    b0=0, b1=1 (Shao Yin - Oro)
    // Cuadrante 1 (90°..180°):  b0=0, b1=0 (Tai Yin - Zafiro, termina en 000000 = Hex 2 a las 6 en punto!)
    // Cuadrante 2 (180°..270°): b0=1, b1=0 (Shao Yang - Marfil Lunar)
    // Cuadrante 3 (270°..360°): b0=1, b1=1 (Tai Yang - Carmesí, termina en 111111 = Hex 1 a las 12 en punto!)
    const quadrants = [
      { prefix: "01", startDeg: 0,   dir: -1, family: "gold" },    // 011111 -> 010000
      { prefix: "00", startDeg: 90,  dir: -1, family: "azure" },   // 001111 -> 000000 (Hex 2 en 180°!)
      { prefix: "10", startDeg: 180, dir: 1,  family: "ivory" },   // 100000 -> 101111
      { prefix: "11", startDeg: 270, dir: 1,  family: "crimson" }  // 110000 -> 111111 (Hex 1 en 360°!)
    ];

    const step = 360 / 64; // 5.625 deg
    let idx = 0;

    quadrants.forEach((q) => {
      for (let k = 0; k < 16; k++) {
        const subVal = q.dir === 1 ? k : 15 - k;
        const subBits = subVal.toString(2).padStart(4, "0");
        const binary = q.prefix + subBits; // b0..b5 (Línea 1 a Línea 6)
        const startAngle = q.startDeg + k * step;
        const endAngle = startAngle + step;
        const midAngle = startAngle + step / 2;
        const hex = this.byBinary.get(binary) || null;
        slots.push({
          index: idx++,
          binary,
          family: q.family,
          startAngle,
          endAngle,
          midAngle,
          hex
        });
      }
    });

    return slots;
  }

  _polar(r, degClockwiseFromTop) {
    const rad = ((degClockwiseFromTop - 90) * Math.PI) / 180;
    return {
      x: this.cx + r * Math.cos(rad),
      y: this.cy + r * Math.sin(rad)
    };
  }

  _sectorPath(rIn, rOut, aStart, aEnd) {
    const p1 = this._polar(rOut, aStart);
    const p2 = this._polar(rOut, aEnd);
    const p3 = this._polar(rIn, aEnd);
    const p4 = this._polar(rIn, aStart);
    const largeArc = aEnd - aStart > 180 ? 1 : 0;
    return [
      `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`,
      `A ${rOut} ${rOut} 0 ${largeArc} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`,
      `L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)}`,
      `A ${rIn} ${rIn} 0 ${largeArc} 0 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)}`,
      "Z"
    ].join(" ");
  }

  _arcLinePath(r, aStart, aEnd) {
    const p1 = this._polar(r, aStart);
    const p2 = this._polar(r, aEnd);
    const largeArc = aEnd - aStart > 180 ? 1 : 0;
    return `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }

  _paletteForFamily(family, level = 0) {
    // Paleta mística en modo dark inspirada en los 4 colores tradicionales de la rueda
    const palettes = {
      crimson: ["#5c1822", "#74202c", "#8c2836", "#a83343"],
      gold:    ["#6e5415", "#8a6a1d", "#a68226", "#c49b32"],
      ivory:   ["#2e3646", "#3d4759", "#4f5c72", "#65748c"],
      azure:   ["#133a54", "#1a4d6e", "#22628a", "#2c79a8"]
    };
    const arr = palettes[family] || palettes.gold;
    return arr[Math.min(arr.length - 1, level)];
  }

  _familyFor2Bits(twoBits) {
    if (twoBits === "11") return "crimson";
    if (twoBits === "01") return "gold";
    if (twoBits === "10") return "ivory";
    return "azure";
  }

  render() {
    const NS = "http://www.w3.org/2000/svg";
    const mk = (tag, attrs = {}, parent = null) => {
      const el = document.createElementNS(NS, tag);
      for (const [k, v] of Object.entries(attrs)) {
        el.setAttribute(k, v);
      }
      if (parent) parent.appendChild(el);
      return el;
    };

    this.container.innerHTML = "";

    const svg = mk("svg", {
      viewBox: `0 0 ${this.size} ${this.size}`,
      class: "iching-wheel-svg",
      role: "img",
      "aria-label": "Calendario circular místico de los 64 hexagramas del I Ching"
    });

    // --- Defs: gradientes y resplandores dorados ---
    const defs = mk("defs", {}, svg);

    const glowGold = mk("filter", { id: `wheelGlowGold_${this.uid}`, x: "-30%", y: "-30%", width: "160%", height: "160%" }, defs);
    mk("feGaussianBlur", { stdDeviation: "4", result: "blur" }, glowGold);
    const mergeGold = mk("feMerge", {}, glowGold);
    mk("feMergeNode", { in: "blur" }, mergeGold);
    mk("feMergeNode", { in: "SourceGraphic" }, mergeGold);

    const glowJade = mk("filter", { id: `wheelGlowJade_${this.uid}`, x: "-30%", y: "-30%", width: "160%", height: "160%" }, defs);
    mk("feGaussianBlur", { stdDeviation: "3.5", result: "blur" }, glowJade);
    const mergeJade = mk("feMerge", {}, glowJade);
    mk("feMergeNode", { in: "blur" }, mergeJade);
    mk("feMergeNode", { in: "SourceGraphic" }, mergeJade);

    const radBg = mk("radialGradient", { id: `wheelCoreBg_${this.uid}`, cx: "50%", cy: "50%", r: "50%" }, defs);
    mk("stop", { offset: "0%", "stop-color": "#1a1714" }, radBg);
    mk("stop", { offset: "70%", "stop-color": "#0d1018" }, radBg);
    mk("stop", { offset: "100%", "stop-color": "#06080d" }, radBg);

    // Halo exterior sutil fijo
    mk("circle", {
      cx: this.cx, cy: this.cy, r: 396,
      fill: `url(#wheelCoreBg_${this.uid})`,
      stroke: "rgba(212, 175, 55, 0.45)",
      "stroke-width": "1.6"
    }, svg);

    // Grupo giratorio de toda la rueda
    const rotor = mk("g", {
      class: "wheel-rotor",
      style: `transform-origin: ${this.cx}px ${this.cy}px;`
    }, svg);
    this.rotorEl = rotor;

    // Guardamos referencias de elementos filtrables por prefijo binario
    this.ringElements = [];

    // -------------------------------------------------------------------------
    // ANILLO 1: 4 Bigramas (r: 56..112)
    // -------------------------------------------------------------------------
    const gRing1 = mk("g", { class: "wheel-ring-bigrams" }, rotor);
    const bigrams = [
      { prefix: "01", start: 0,   end: 90,  family: "gold" },
      { prefix: "00", start: 90,  end: 180, family: "azure" },
      { prefix: "10", start: 180, end: 270, family: "ivory" },
      { prefix: "11", start: 270, end: 360, family: "crimson" }
    ];
    bigrams.forEach((bg) => {
      const grp = mk("g", { class: "wheel-node", "data-prefix": bg.prefix }, gRing1);
      mk("path", {
        d: this._sectorPath(56, 112, bg.start, bg.end),
        fill: this._paletteForFamily(bg.family, 1),
        stroke: "#090b10",
        "stroke-width": "2"
      }, grp);
      // Dibujar las 2 líneas del bigrama (interna b0, externa b1)
      const mid = (bg.start + bg.end) / 2;
      this._drawRadialLineBars(grp, bg.prefix, 74, 96, mid, 26, 4.5, "#f5e6c4");
      this.ringElements.push({ el: grp, prefix: bg.prefix, ring: 2 });
    });

    // -------------------------------------------------------------------------
    // ANILLO 2: 8 Trigramas / Bagua (r: 114..168)
    // -------------------------------------------------------------------------
    const gRing2 = mk("g", { class: "wheel-ring-trigrams" }, rotor);
    for (let i = 0; i < 8; i++) {
      const firstSlot = this.slots[i * 8];
      const prefix3 = firstSlot.binary.slice(0, 3);
      const aStart = i * 45;
      const aEnd = aStart + 45;
      const mid = aStart + 22.5;
      const fam = this._familyFor2Bits(prefix3.slice(1, 3)); // variación armónica como en la imagen
      const grp = mk("g", { class: "wheel-node", "data-prefix": prefix3 }, gRing2);
      mk("path", {
        d: this._sectorPath(114, 168, aStart, aEnd),
        fill: this._paletteForFamily(fam, 0),
        stroke: "#090b10",
        "stroke-width": "1.6"
      }, grp);
      this._drawRadialLineBars(grp, prefix3, 127, 155, mid, 16, 3.6, "#efe0be");
      this.ringElements.push({ el: grp, prefix: prefix3, ring: 3 });
    }

    // -------------------------------------------------------------------------
    // ANILLO 3: 16 Cuadrigramas (r: 170..204)
    // -------------------------------------------------------------------------
    const gRing3 = mk("g", { class: "wheel-ring-16" }, rotor);
    for (let i = 0; i < 16; i++) {
      const firstSlot = this.slots[i * 4];
      const prefix4 = firstSlot.binary.slice(0, 4);
      const aStart = i * 22.5;
      const aEnd = aStart + 22.5;
      const fam = this._familyFor2Bits(prefix4.slice(2, 4));
      const grp = mk("g", { class: "wheel-node", "data-prefix": prefix4 }, gRing3);
      mk("path", {
        d: this._sectorPath(170, 204, aStart, aEnd),
        fill: this._paletteForFamily(fam, 1),
        stroke: "#090b10",
        "stroke-width": "1.2"
      }, grp);
      this._drawRadialLineBars(grp, prefix4.slice(2, 4), 180, 194, (aStart + aEnd) / 2, 11, 2.5, "rgba(245,232,199,0.85)");
      this.ringElements.push({ el: grp, prefix: prefix4, ring: 4 });
    }

    // -------------------------------------------------------------------------
    // ANILLO 4: 32 Pentagramas (r: 206..234)
    // -------------------------------------------------------------------------
    const gRing4 = mk("g", { class: "wheel-ring-32" }, rotor);
    for (let i = 0; i < 32; i++) {
      const firstSlot = this.slots[i * 2];
      const prefix5 = firstSlot.binary.slice(0, 5);
      const aStart = i * 11.25;
      const aEnd = aStart + 11.25;
      const fam = this._familyFor2Bits(prefix5.slice(3, 5));
      const grp = mk("g", { class: "wheel-node", "data-prefix": prefix5 }, gRing4);
      mk("path", {
        d: this._sectorPath(206, 234, aStart, aEnd),
        fill: this._paletteForFamily(fam, 2),
        stroke: "#090b10",
        "stroke-width": "0.9"
      }, grp);
      this.ringElements.push({ el: grp, prefix: prefix5, ring: 5 });
    }

    // -------------------------------------------------------------------------
    // ANILLO 5, 6 y 7: Los 64 Hexagramas (Barras + Hanzi + Número Rey Wen)
    // -------------------------------------------------------------------------
    const gHexes = mk("g", { class: "wheel-ring-64" }, rotor);
    this.hexSlotEls = new Map();

    this.slots.forEach((slot) => {
      const grp = mk("g", {
        class: "wheel-hex-slot",
        "data-binary": slot.binary,
        "data-number": slot.hex ? slot.hex.number : ""
      }, gHexes);

      const famOuter = this._familyFor2Bits(slot.binary.slice(4, 6));

      // Banda 5: 6 líneas del hexagrama (r: 236..312)
      mk("path", {
        d: this._sectorPath(236, 312, slot.startAngle, slot.endAngle),
        fill: this._paletteForFamily(famOuter, 1),
        stroke: "#090b10",
        "stroke-width": "0.9",
        class: "slot-band-hex"
      }, grp);

      // Dibujamos las 6 líneas Yin/Yang radialmente de adentro (L1) hacia afuera (L6)
      for (let bitIdx = 0; bitIdx < 6; bitIdx++) {
        const isYang = slot.binary[bitIdx] === "1";
        const rLine = 244 + bitIdx * 11.8;
        const pad = 0.85;
        if (isYang) {
          mk("path", {
            d: this._arcLinePath(rLine, slot.startAngle + pad, slot.endAngle - pad),
            fill: "none",
            stroke: "#f6e7c1",
            "stroke-width": "3.1",
            "stroke-linecap": "butt",
            class: "hex-mini-bar"
          }, grp);
        } else {
          const gap = 0.65;
          mk("path", {
            d: this._arcLinePath(rLine, slot.startAngle + pad, slot.midAngle - gap),
            fill: "none",
            stroke: "#f6e7c1",
            "stroke-width": "3.1",
            "stroke-linecap": "butt",
            class: "hex-mini-bar"
          }, grp);
          mk("path", {
            d: this._arcLinePath(rLine, slot.midAngle + gap, slot.endAngle - pad),
            fill: "none",
            stroke: "#f6e7c1",
            "stroke-width": "3.1",
            "stroke-linecap": "butt",
            class: "hex-mini-bar"
          }, grp);
        }
      }

      // Banda 6: Carácter Hanzi chino (r: 314..354)
      mk("path", {
        d: this._sectorPath(314, 354, slot.startAngle, slot.endAngle),
        fill: "#111622",
        stroke: "rgba(212, 175, 55, 0.22)",
        "stroke-width": "0.75",
        class: "slot-band-hanzi"
      }, grp);

      if (slot.hex) {
        const hp = this._polar(334, slot.midAngle);
        const hText = mk("text", {
          x: hp.x.toFixed(2),
          y: hp.y.toFixed(2),
          "text-anchor": "middle",
          "dominant-baseline": "central",
          transform: `rotate(${slot.midAngle.toFixed(2)} ${hp.x.toFixed(2)} ${hp.y.toFixed(2)})`,
          class: "wheel-hanzi-label"
        }, grp);
        // Mostrar primer carácter si son dos para que quepa nítido en la celda radial
        hText.textContent = slot.hex.hanzi.length > 1 ? slot.hex.hanzi[0] : slot.hex.hanzi;
      }

      // Banda 7: Número del Rey Wen 1..64 (r: 356..390)
      mk("path", {
        d: this._sectorPath(356, 390, slot.startAngle, slot.endAngle),
        fill: "#0b0e17",
        stroke: "rgba(212, 175, 55, 0.28)",
        "stroke-width": "0.8",
        class: "slot-band-num"
      }, grp);

      if (slot.hex) {
        const np = this._polar(373, slot.midAngle);
        const nText = mk("text", {
          x: np.x.toFixed(2),
          y: np.y.toFixed(2),
          "text-anchor": "middle",
          "dominant-baseline": "central",
          transform: `rotate(${slot.midAngle.toFixed(2)} ${np.x.toFixed(2)} ${np.y.toFixed(2)})`,
          class: "wheel-num-label"
        }, grp);
        nText.textContent = String(slot.hex.number);
      }

      // Interactividad
      if (this.interactive && slot.hex) {
        grp.style.cursor = "pointer";
        grp.addEventListener("mouseenter", () => {
          if (window.mysticalAudio) window.mysticalAudio.playWheelTick(slot.index);
          if (this.onHoverHexagram) this.onHoverHexagram(slot.hex);
        });
        grp.addEventListener("mouseleave", () => {
          if (this.onHoverHexagram) this.onHoverHexagram(null);
        });
        grp.addEventListener("click", () => {
          if (this.onSelectHexagram) this.onSelectHexagram(slot.hex);
        });
      }

      this.hexSlotEls.set(slot.binary, { el: grp, slot });
      this.ringElements.push({ el: grp, prefix: slot.binary, ring: 6 });
    });

    // Capa para arco de transformación (Principal -> Mutado) dentro del rotor
    this.arcLayer = mk("g", { class: "wheel-transform-layer" }, rotor);

    // Anillos dorados finos divisorios
    [56, 113, 169, 205, 235, 313, 355, 390].forEach((r) => {
      mk("circle", {
        cx: this.cx, cy: this.cy, r,
        fill: "none",
        stroke: "rgba(212, 175, 55, 0.35)",
        "stroke-width": r === 390 || r === 56 ? "1.6" : "0.9",
        "pointer-events": "none"
      }, rotor);
    });

    // -------------------------------------------------------------------------
    // CENTRO: Taijitu (Yin-Yang) en modo dark místico
    // -------------------------------------------------------------------------
    const gTaiji = mk("g", { class: "wheel-taijitu" }, rotor);
    const R = 52;
    // Fondo oscuro Yin
    mk("circle", { cx: this.cx, cy: this.cy, r: R, fill: "#0a0d14", stroke: "#d4af37", "stroke-width": "2" }, gTaiji);
    // Mitad derecha clara Yang (marfil dorado lunar)
    mk("path", {
      d: `M ${this.cx} ${this.cy - R} A ${R} ${R} 0 0 1 ${this.cx} ${this.cy + R} A ${R / 2} ${R / 2} 0 0 1 ${this.cx} ${this.cy} A ${R / 2} ${R / 2} 0 0 0 ${this.cx} ${this.cy - R} Z`,
      fill: "#ecd9ad"
    }, gTaiji);
    // Ojo Yin en Yang (arriba)
    mk("circle", { cx: this.cx, cy: this.cy - R / 2, r: 7.5, fill: "#0a0d14" }, gTaiji);
    // Ojo Yang en Yin (abajo)
    mk("circle", { cx: this.cx, cy: this.cy + R / 2, r: 7.5, fill: "#ecd9ad" }, gTaiji);

    // -------------------------------------------------------------------------
    // PUNTERO CENITAL DORADO FIJO (A las 12 en punto, fuera del rotor)
    // -------------------------------------------------------------------------
    const pointer = mk("g", { class: "wheel-zenith-pointer", "pointer-events": "none" }, svg);
    mk("polygon", {
      points: `${this.cx},14 ${this.cx - 10},1 ${this.cx + 10},1`,
      fill: "#f2d680",
      stroke: "#090b10",
      "stroke-width": "1",
      filter: `url(#wheelGlowGold_${this.uid})`
    }, pointer);

    this.svg = svg;
    this.container.appendChild(svg);
  }

  _drawRadialLineBars(parent, bits, rStart, rEnd, midDeg, halfArcSpan, strokeW, color) {
    const NS = "http://www.w3.org/2000/svg";
    const n = bits.length;
    for (let i = 0; i < n; i++) {
      const r = n === 1 ? (rStart + rEnd) / 2 : rStart + (i * (rEnd - rStart)) / (n - 1);
      const isYang = bits[i] === "1";
      if (isYang) {
        const p = document.createElementNS(NS, "path");
        p.setAttribute("d", this._arcLinePath(r, midDeg - halfArcSpan, midDeg + halfArcSpan));
        p.setAttribute("fill", "none");
        p.setAttribute("stroke", color);
        p.setAttribute("stroke-width", strokeW);
        p.setAttribute("stroke-linecap", "round");
        parent.appendChild(p);
      } else {
        const gap = Math.max(2.2, halfArcSpan * 0.2);
        [
          [midDeg - halfArcSpan, midDeg - gap],
          [midDeg + gap, midDeg + halfArcSpan]
        ].forEach(([a1, a2]) => {
          const p = document.createElementNS(NS, "path");
          p.setAttribute("d", this._arcLinePath(r, a1, a2));
          p.setAttribute("fill", "none");
          p.setAttribute("stroke", color);
          p.setAttribute("stroke-width", strokeW);
          p.setAttribute("stroke-linecap", "round");
          parent.appendChild(p);
        });
      }
    }
  }

  // --- Actualiza la rueda progresivamente al caer cada línea (1 a 6) ---
  setProgress(partialBinary, transformedBinary = null) {
    this.partialBinary = partialBinary || "";
    this.primaryBinary = this.partialBinary.length === 6 ? this.partialBinary : null;
    this.transformedBinary = transformedBinary && transformedBinary !== this.primaryBinary ? transformedBinary : null;

    // Limpiar arco previo
    if (this.arcLayer) this.arcLayer.innerHTML = "";

    const len = this.partialBinary.length;

    // Resetear estados
    this.ringElements.forEach(({ el, prefix, ring }) => {
      el.classList.remove("is-dimmed", "is-active-path", "is-primary-hex", "is-transformed-hex");

      if (len === 0) return;

      // Comprobar si este nodo es compatible con el prefijo actual
      const minLen = Math.min(len, prefix.length);
      const matchesPrimary = prefix.slice(0, minLen) === this.partialBinary.slice(0, minLen);
      const matchesTransformed = this.transformedBinary && ring === 6 && prefix === this.transformedBinary;

      if (matchesTransformed) {
        el.classList.add("is-transformed-hex");
      } else if (len === 6 && ring === 6 && prefix === this.primaryBinary) {
        el.classList.add("is-primary-hex");
      } else if (matchesPrimary) {
        if (ring <= len || len === 6) {
          el.classList.add("is-active-path");
        }
      } else {
        el.classList.add("is-dimmed");
      }
    });

    // Rotar suavemente el sector activo hacia la corona cenital (12 en punto)
    if (len > 0) {
      const matchingSlots = this.slots.filter((s) => s.binary.startsWith(this.partialBinary));
      if (matchingSlots.length > 0) {
        // Ángulo promedio del arco activo
        const avgAngle = matchingSlots.reduce((sum, s) => sum + s.midAngle, 0) / matchingSlots.length;
        this.rotateToAngle(-avgAngle);
      }
    } else {
      this.rotateToAngle(0);
    }

    // Si hay hexagrama principal Y mutado, dibujar el arco dorado místico de mutación
    if (this.primaryBinary && this.transformedBinary) {
      this._drawTransformationArc(this.primaryBinary, this.transformedBinary);
    }
  }

  rotateToAngle(targetDeg) {
    // Camino angular más corto desde la rotación actual
    let delta = ((targetDeg - this.currentRotation + 540) % 360) - 180;
    this.currentRotation += delta;
    if (this.rotorEl) {
      this.rotorEl.style.transform = `rotate(${this.currentRotation.toFixed(2)}deg)`;
    }
  }

  _drawTransformationArc(primaryBin, transBin) {
    const pSlot = this.hexSlotEls.get(primaryBin)?.slot;
    const tSlot = this.hexSlotEls.get(transBin)?.slot;
    if (!pSlot || !tSlot || !this.arcLayer) return;

    const NS = "http://www.w3.org/2000/svg";
    const p1 = this._polar(235, pSlot.midAngle);
    const p2 = this._polar(235, tSlot.midAngle);

    // Curva cuadrática suave pasando cerca del centro (Taijitu)
    const path = document.createElementNS(NS, "path");
    path.setAttribute("d", `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} Q ${this.cx} ${this.cy} ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`);
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", "#66c9a8");
    path.setAttribute("stroke-width", "3");
    path.setAttribute("stroke-dasharray", "8 6");
    path.setAttribute("filter", `url(#wheelGlowJade_${this.uid})`);
    path.setAttribute("class", "wheel-transform-arc");
    this.arcLayer.appendChild(path);

    // Puntos luminosos en ambos extremos
    [
      { pt: p1, color: "#f2d680" },
      { pt: p2, color: "#66c9a8" }
    ].forEach(({ pt, color }) => {
      const c = document.createElementNS(NS, "circle");
      c.setAttribute("cx", pt.x.toFixed(1));
      c.setAttribute("cy", pt.y.toFixed(1));
      c.setAttribute("r", "6");
      c.setAttribute("fill", color);
      c.setAttribute("stroke", "#090b10");
      c.setAttribute("stroke-width", "1.5");
      this.arcLayer.appendChild(c);
    });
  }

  reset() {
    this.setProgress("", null);
  }
}

window.IChingWheel = IChingWheel;
