/**
 * Generador de Documento PDF Místico del I Ching (usando jsPDF local)
 * Crea un pergamino oscuro elegante en modo nocturno-dorado con:
 *  - Marcos ornamentales dobles con motivos chinos en las esquinas
 *  - Símbolo Taijitu y emblema Bagua vectoriales
 *  - Diagramas vectoriales precisos del Hexagrama Principal y del Mutado (con ○ / ×)
 *  - Retrato circular enmarcado del Maestro Confucio
 *  - Pregunta y contexto personal del consultante
 *  - Textos clásicos del Libro de los Cambios (El Juicio, La Imagen, Líneas Mutantes)
 *  - Interpretación completa personalizada del Maestro Confucio y todo el diálogo del chat
 */
window.IChingPdfExporter = (function () {
  // Paleta mística nocturna-dorada
  const BG = [11, 14, 23];          // #0b0e17 obsidiana profunda
  const CARD_BG = [19, 24, 38];     // #131826 azul tinta
  const GOLD = [212, 175, 55];      // #d4af37 oro antiguo
  const GOLD_BRIGHT = [243, 217, 138];
  const GOLD_DIM = [132, 108, 42];
  const IVORY = [242, 234, 218];    // #f2eada marfil cálido legible
  const MUTED = [176, 168, 152];
  const JADE = [72, 215, 200];      // #48d7c8 jade para mutación
  const CRIMSON = [180, 56, 62];    // sello bermellón

  /**
   * Normaliza caracteres fuera de WinAnsi/Latin-1 para evitar glifos rotos en fuentes PDF estándar,
   * preservando TODOS los acentos y signos españoles (á é í ó ú ü ñ ¿ ¡).
   */
  function safePdfText(str) {
    if (!str) return "";
    return String(str)
      .replace(/[“”«»]/g, '"')
      .replace(/[‘’`]/g, "'")
      .replace(/[—–]/g, " - ")
      .replace(/…/g, "...")
      .replace(/•/g, "*")
      .replace(/·/g, " - ")
      // Remover marcas markdown crudas para limpieza en PDF
      .replace(/\*\*\*(.+?)\*\*\*/g, "$1")
      .replace(/\*\*(.+?)\*\*/g, "$1")
      .replace(/\*([^\*\n]+?)\*/g, "$1")
      // Caracteres CJK / símbolos fuera de Latin-1 se renderizan como gráficos vectoriales o se limpian en texto plano
      .replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, "")
      .replace(/[ \t]{2,}/g, " ")
      .trim();
  }

  /**
   * Renderiza un símbolo/caracter chino o glifo Unicode en un PNG transparente de alta resolución vía Canvas
   * para incrustarlo nítidamente en el PDF.
   */
  function renderGlyphToDataUrl(text, colorHex, fontPx = 96, size = 128) {
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = colorHex;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `600 ${fontPx}px "Noto Serif SC", "Songti SC", "SimSun", "MS Mincho", Georgia, serif`;
    ctx.fillText(text, size / 2, size / 2 + 2);
    return canvas.toDataURL("image/png");
  }

  /**
   * Carga la imagen de Confucio en un lienzo circular con borde dorado para el PDF.
   */
  async function loadConfuciusCircleDataUrl() {
    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        const sz = 256;
        const c = document.createElement("canvas");
        c.width = sz;
        c.height = sz;
        const ctx = c.getContext("2d");

        ctx.save();
        ctx.beginPath();
        ctx.arc(sz / 2, sz / 2, sz / 2 - 6, 0, Math.PI * 2);
        ctx.closePath();
        ctx.clip();

        // Recorte cuadrado centrado
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, sz, sz);
        ctx.restore();

        // Marco dorado doble
        ctx.beginPath();
        ctx.arc(sz / 2, sz / 2, sz / 2 - 5, 0, Math.PI * 2);
        ctx.strokeStyle = "#d4af37";
        ctx.lineWidth = 5;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(sz / 2, sz / 2, sz / 2 - 12, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(243, 217, 138, 0.5)";
        ctx.lineWidth = 1.5;
        ctx.stroke();

        resolve(c.toDataURL("image/png"));
      };
      img.onerror = () => resolve(null);
      img.src = "assets/confucius.jpg";
    });
  }

  /**
   * Renderiza una versión artística nítida de la Rueda Circular del I Ching + Taijitu en Canvas para el encabezado del PDF.
   */
  function renderMysticEmblemDataUrl(primaryBinary, transformedBinary) {
    const sz = 360;
    const cx = sz / 2;
    const cy = sz / 2;
    const c = document.createElement("canvas");
    c.width = sz;
    c.height = sz;
    const ctx = c.getContext("2d");

    // Fondo radial místico
    const grad = ctx.createRadialGradient(cx, cy, 10, cx, cy, 175);
    grad.addColorStop(0, "rgba(212,175,55,0.22)");
    grad.addColorStop(0.7, "rgba(18,24,40,0.4)");
    grad.addColorStop(1, "rgba(11,14,23,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, sz, sz);

    // Anillos concéntricos
    [166, 152, 118, 76, 42].forEach((r, idx) => {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.strokeStyle = idx === 0 ? "rgba(212,175,55,0.85)" : "rgba(212,175,55,0.35)";
      ctx.lineWidth = idx === 0 ? 2 : 1;
      ctx.stroke();
    });

    // 8 Trigramas alrededor del anillo Bagua (Fu Xi)
    const bagua = ["111", "110", "101", "100", "011", "010", "001", "000"];
    for (let i = 0; i < 8; i++) {
      const ang = (i * 45 - 90) * (Math.PI / 180);
      const tx = -Math.sin(ang);
      const ty = Math.cos(ang);
      const bits = bagua[i].split("");
      [88, 98, 108].forEach((r, bi) => {
        const mx = cx + r * Math.cos(ang);
        const my = cy + r * Math.sin(ang);
        const span = 15;
        ctx.strokeStyle = "#e8cb73";
        ctx.lineWidth = 3.2;
        ctx.lineCap = "round";
        if (bits[bi] === "1") {
          ctx.beginPath();
          ctx.moveTo(mx - tx * span, my - ty * span);
          ctx.lineTo(mx + tx * span, my + ty * span);
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.moveTo(mx - tx * span, my - ty * span);
          ctx.lineTo(mx - tx * 3.8, my - ty * 3.8);
          ctx.moveTo(mx + tx * 3.8, my + ty * 3.8);
          ctx.lineTo(mx + tx * span, my + ty * span);
          ctx.stroke();
        }
      });
    }

    // 64 marcas radiales en el anillo exterior
    for (let k = 0; k < 64; k++) {
      const ang = (k * (360 / 64) - 90) * (Math.PI / 180);
      ctx.beginPath();
      ctx.moveTo(cx + 122 * Math.cos(ang), cy + 122 * Math.sin(ang));
      ctx.lineTo(cx + 148 * Math.cos(ang), cy + 148 * Math.sin(ang));
      ctx.strokeStyle = k % 8 === 0 ? "rgba(212,175,55,0.75)" : "rgba(212,175,55,0.22)";
      ctx.lineWidth = k % 8 === 0 ? 1.8 : 0.9;
      ctx.stroke();
    }

    // Centro: Taijitu
    const rt = 38;
    ctx.beginPath();
    ctx.arc(cx, cy, rt, 0, Math.PI * 2);
    ctx.fillStyle = "#0b0e17";
    ctx.fill();
    ctx.strokeStyle = "#d4af37";
    ctx.lineWidth = 2.2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, rt, -Math.PI / 2, Math.PI / 2);
    ctx.arc(cx, cy + rt / 2, rt / 2, Math.PI / 2, -Math.PI / 2, false);
    ctx.arc(cx, cy - rt / 2, rt / 2, Math.PI / 2, -Math.PI / 2, true);
    ctx.closePath();
    ctx.fillStyle = "#f2e2bc";
    ctx.fill();

    ctx.beginPath();
    ctx.arc(cx, cy - rt / 2, 5.2, 0, Math.PI * 2);
    ctx.fillStyle = "#0b0e17";
    ctx.fill();

    ctx.beginPath();
    ctx.arc(cx, cy + rt / 2, 5.2, 0, Math.PI * 2);
    ctx.fillStyle = "#f2e2bc";
    ctx.fill();

    return c.toDataURL("image/png");
  }

  /**
   * Renderiza a alta resolución (1400x1400) la RUEDA CIRCULAR COMPLETA RESULTANTE de los 64 hexagramas
   * con el mismo diseño concéntrico oscuro de la app, rotada para coronar el Hexagrama Principal
   * en el cenit (12h) con haz dorado y arco jade hacia el Hexagrama Mutado si existe.
   */
  function renderFullResultWheelDataUrl(primaryBinary, transformedBinary) {
    const sz = 1400;
    const cx = sz / 2;
    const cy = sz / 2;
    const c = document.createElement("canvas");
    c.width = sz;
    c.height = sz;
    const ctx = c.getContext("2d");

    const byBin = new Map();
    if (window.ICHING_DATA && window.ICHING_DATA.hexagrams) {
      window.ICHING_DATA.hexagrams.forEach((h) => byBin.set(h.binary, h));
    }

    // Misma distribución simétrica de 64 sectores que js/wheel.js
    const quadrants = [
      { prefix: "01", startDeg: 0,   dir: -1, quadFill: "#5c4614", ringFills: ["#6c5218", "#503d12", "#3a2d10"] },
      { prefix: "00", startDeg: 90,  dir: -1, quadFill: "#0f3a52", ringFills: ["#144b69", "#0e354b", "#0a2738"] },
      { prefix: "10", startDeg: 180, dir: 1,  quadFill: "#2a3144", ringFills: ["#353e56", "#252c3e", "#1b2130"] },
      { prefix: "11", startDeg: 270, dir: 1,  quadFill: "#64171f", ringFills: ["#781c25", "#56141b", "#3f1016"] }
    ];

    const step = 360 / 64;
    const slots = [];
    const slotMap = new Map();

    quadrants.forEach((q) => {
      for (let k = 0; k < 16; k++) {
        const subVal = q.dir === 1 ? k : 15 - k;
        const binary = q.prefix + subVal.toString(2).padStart(4, "0");
        const startAngle = q.startDeg + k * step;
        const endAngle = startAngle + step;
        const midAngle = startAngle + step / 2;
        const slot = { binary, q, startAngle, endAngle, midAngle, hex: byBin.get(binary) || null };
        slots.push(slot);
        slotMap.set(binary, slot);
      }
    });

    const pSlot = slotMap.get(primaryBinary);
    const tSlot = transformedBinary && transformedBinary !== primaryBinary ? slotMap.get(transformedBinary) : null;
    const rotDeg = pSlot ? -pSlot.midAngle : 0;

    // Fondo radial místico exterior
    const bgGrad = ctx.createRadialGradient(cx, cy, 40, cx, cy, 695);
    bgGrad.addColorStop(0, "rgba(212,175,55,0.22)");
    bgGrad.addColorStop(0.75, "rgba(14,19,32,0.5)");
    bgGrad.addColorStop(1, "rgba(11,14,23,0)");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, sz, sz);

    // Anillo marco exterior fijo
    ctx.beginPath();
    ctx.arc(cx, cy, 668, 0, Math.PI * 2);
    ctx.fillStyle = "#090c15";
    ctx.fill();
    ctx.strokeStyle = "#d4af37";
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, 682, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(212,175,55,0.35)";
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 12]);
    ctx.stroke();
    ctx.setLineDash([]);

    const toRad = (deg) => ((deg - 90) * Math.PI) / 180;

    function fillSector(rIn, rOut, a0, a1, fill, stroke, lw = 1.4) {
      ctx.beginPath();
      ctx.arc(cx, cy, rOut, toRad(a0), toRad(a1));
      ctx.arc(cx, cy, rIn, toRad(a1), toRad(a0), true);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = lw;
        ctx.stroke();
      }
    }

    function drawTangentialLine(r, deg, bit, span, lw, color) {
      const rad = toRad(deg);
      const tx = -Math.sin(rad);
      const ty = Math.cos(rad);
      const mx = cx + r * Math.cos(rad);
      const my = cy + r * Math.sin(rad);
      ctx.strokeStyle = color;
      ctx.lineWidth = lw;
      ctx.lineCap = "round";
      ctx.beginPath();
      if (bit === "1") {
        ctx.moveTo(mx - tx * span, my - ty * span);
        ctx.lineTo(mx + tx * span, my + ty * span);
      } else {
        const gap = span * 0.25;
        ctx.moveTo(mx - tx * span, my - ty * span);
        ctx.lineTo(mx - tx * gap, my - ty * gap);
        ctx.moveTo(mx + tx * gap, my + ty * gap);
        ctx.lineTo(mx + tx * span, my + ty * span);
      }
      ctx.stroke();
    }

    // Rotar el lienzo para alinear el Hexagrama Principal en el cenit (12h)
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((rotDeg * Math.PI) / 180);
    ctx.translate(-cx, -cy);

    // 1. Anillo de 4 Bigramas (r: 92 .. 212)
    quadrants.forEach((q) => {
      const isPath = primaryBinary && primaryBinary.startsWith(q.prefix);
      ctx.save();
      ctx.globalAlpha = isPath ? 1 : 0.34;
      fillSector(92, 212, q.startDeg, q.startDeg + 90, q.quadFill, "rgba(212,175,55,0.5)", 2.2);
      drawTangentialLine(134, q.startDeg + 45, q.prefix[0], 44, 11, "#f6e7c4");
      drawTangentialLine(174, q.startDeg + 45, q.prefix[1], 44, 11, "#f6e7c4");
      ctx.restore();
    });

    // 2. Anillo de 8 Trigramas (r: 212 .. 322)
    for (let o = 0; o < 8; o++) {
      const sample = slots[o * 8];
      const tri = sample.binary.slice(0, 3);
      const isPath = primaryBinary && primaryBinary.startsWith(tri);
      ctx.save();
      ctx.globalAlpha = isPath ? 1 : 0.32;
      fillSector(212, 322, o * 45, (o + 1) * 45, sample.q.ringFills[0], "rgba(212,175,55,0.42)", 1.8);
      [240, 267, 294].forEach((rr, bi) => {
        drawTangentialLine(rr, o * 45 + 22.5, tri[bi], 32, 7.2, "#f5e3be");
      });
      ctx.restore();
    }

    // 3. Anillos de 64 Hexagramas (r: 322 .. 658)
    slots.forEach((s) => {
      const isPrimary = s.binary === primaryBinary;
      const isTrans = tSlot && s.binary === tSlot.binary;
      ctx.save();
      ctx.globalAlpha = isPrimary || isTrans ? 1 : 0.36;

      // Bloque de 6 líneas (322..502)
      const barsBg = isPrimary ? "#8f6916" : isTrans ? "#146355" : s.q.ringFills[1];
      fillSector(322, 502, s.startAngle, s.endAngle, barsBg, isPrimary ? "#fae59e" : isTrans ? "#72edd4" : "rgba(212,175,55,0.28)", isPrimary || isTrans ? 3 : 1.1);

      const lineColor = isPrimary ? "#fff7dc" : isTrans ? "#b8fff0" : "#ead6ad";
      [344, 370, 396, 422, 448, 474].forEach((rr, bi) => {
        drawTangentialLine(rr, s.midAngle, s.binary[bi], 13.5, 4.6, lineColor);
      });

      // Banda Hanzi (502..580)
      fillSector(502, 580, s.startAngle, s.endAngle, isPrimary ? "#4d380a" : isTrans ? "#0e433a" : "#101524", isPrimary ? "#fae59e" : isTrans ? "#6eead0" : "rgba(212,175,55,0.3)", isPrimary || isTrans ? 2.6 : 1);

      // Banda Número Rey Wen (580..656)
      fillSector(580, 656, s.startAngle, s.endAngle, isPrimary ? "#684c0f" : isTrans ? "#12574b" : "#0a0e18", isPrimary ? "#fae59e" : isTrans ? "#6eead0" : "rgba(212,175,55,0.35)", isPrimary || isTrans ? 2.8 : 1.1);

      if (s.hex) {
        // Hanzi
        const rad = toRad(s.midAngle);
        const hx = cx + 541 * Math.cos(rad);
        const hy = cy + 541 * Math.sin(rad);
        ctx.save();
        ctx.translate(hx, hy);
        ctx.rotate((s.midAngle * Math.PI) / 180);
        ctx.fillStyle = isPrimary ? "#fff6d6" : isTrans ? "#9fffe8" : "#dfc26a";
        ctx.font = `700 24px "Noto Serif SC", "Songti SC", "SimSun", Georgia, serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(s.hex.hanzi[0], 0, 1);
        ctx.restore();

        // Número
        const nx = cx + 618 * Math.cos(rad);
        const ny = cy + 618 * Math.sin(rad);
        ctx.save();
        ctx.translate(nx, ny);
        ctx.rotate((s.midAngle * Math.PI) / 180);
        ctx.fillStyle = isPrimary ? "#ffffff" : isTrans ? "#c5fff2" : "#e5d9c0";
        ctx.font = `700 21px Georgia, serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(s.hex.number), 0, 1);
        ctx.restore();
      }

      ctx.restore();
    });

    // 4. Haz dorado envolvente en el Hexagrama Principal + Arco de Mutación en Jade
    if (pSlot) {
      fillSector(92, 660, pSlot.startAngle, pSlot.endAngle, "rgba(244, 218, 136, 0.14)", "#fae59e", 4.5);
    }

    if (pSlot && tSlot) {
      const rArc = 322;
      const p1x = cx + rArc * Math.cos(toRad(pSlot.midAngle));
      const p1y = cy + rArc * Math.sin(toRad(pSlot.midAngle));
      const p2x = cx + rArc * Math.cos(toRad(tSlot.midAngle));
      const p2y = cy + rArc * Math.sin(toRad(tSlot.midAngle));

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(p1x, p1y);
      ctx.quadraticCurveTo(cx, cy, p2x, p2y);
      ctx.strokeStyle = "#66e2c8";
      ctx.lineWidth = 6.5;
      ctx.setLineDash([16, 12]);
      ctx.stroke();
      ctx.setLineDash([]);

      [
        { x: p1x, y: p1y, col: "#fae59e" },
        { x: p2x, y: p2y, col: "#66e2c8" }
      ].forEach((pt) => {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 12, 0, Math.PI * 2);
        ctx.fillStyle = pt.col;
        ctx.fill();
        ctx.strokeStyle = "#090c15";
        ctx.lineWidth = 3;
        ctx.stroke();
      });
      ctx.restore();
    }

    ctx.restore();

    // 5. Centro: Taijitu nítido (sin rotar)
    const rt = 84;
    ctx.beginPath();
    ctx.arc(cx, cy, rt + 7, 0, Math.PI * 2);
    ctx.fillStyle = "#080b13";
    ctx.fill();
    ctx.strokeStyle = "#d4af37";
    ctx.lineWidth = 4.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, rt, 0, Math.PI * 2);
    ctx.fillStyle = "#0b0f1b";
    ctx.fill();

    ctx.beginPath();
    ctx.arc(cx, cy, rt, -Math.PI / 2, Math.PI / 2);
    ctx.arc(cx, cy + rt / 2, rt / 2, Math.PI / 2, -Math.PI / 2, false);
    ctx.arc(cx, cy - rt / 2, rt / 2, Math.PI / 2, -Math.PI / 2, true);
    ctx.closePath();
    ctx.fillStyle = "#f2e2bc";
    ctx.fill();

    ctx.beginPath();
    ctx.arc(cx, cy - rt / 2, 12, 0, Math.PI * 2);
    ctx.fillStyle = "#f2e2bc";
    ctx.fill();

    ctx.beginPath();
    ctx.arc(cx, cy + rt / 2, 12, 0, Math.PI * 2);
    ctx.fillStyle = "#0b0f1b";
    ctx.fill();

    // 6. Puntero dorado en el cenit (12h) señalando el Hexagrama Principal
    ctx.beginPath();
    ctx.moveTo(cx - 18, 12);
    ctx.lineTo(cx + 18, 12);
    ctx.lineTo(cx, 44);
    ctx.closePath();
    ctx.fillStyle = "#fae59e";
    ctx.fill();
    ctx.strokeStyle = "#090c15";
    ctx.lineWidth = 2.5;
    ctx.stroke();

    return c.toDataURL("image/png");
  }

  /**
   * Dibuja un hexagrama vectorial nítido directamente en jsPDF (de abajo hacia arriba: línea 1 abajo, línea 6 arriba).
   */
  function drawVectorHexagram(doc, x, y, width, height, binaryStr, rawLineValues = null, accentColor = GOLD) {
    const lineH = 2.4;
    const stepY = (height - lineH) / 5;
    const gap = width * 0.16;
    const halfW = (width - gap) / 2;

    for (let i = 0; i < 6; i++) {
      // i = 0 es Línea 1 (abajo), i = 5 es Línea 6 (arriba)
      const ly = y + (5 - i) * stepY;
      const bit = binaryStr[i];
      const rawVal = rawLineValues ? rawLineValues[i] : null;
      const isChanging = rawVal === 6 || rawVal === 9;

      doc.setFillColor(...(isChanging ? GOLD_BRIGHT : accentColor));
      if (bit === "1") {
        doc.roundedRect(x, ly, width, lineH, 0.8, 0.8, "F");
      } else {
        doc.roundedRect(x, ly, halfW, lineH, 0.8, 0.8, "F");
        doc.roundedRect(x + halfW + gap, ly, halfW, lineH, 0.8, 0.8, "F");
      }

      // Indicador de línea mutante a la derecha (O para 9 Yang viejo, X para 6 Yin viejo)
      if (isChanging) {
        const mx = x + width + 4.2;
        const my = ly + lineH / 2;
        doc.setDrawColor(...JADE);
        doc.setLineWidth(0.5);
        if (rawVal === 9) {
          doc.circle(mx, my, 1.5, "S");
        } else {
          doc.line(mx - 1.3, my - 1.3, mx + 1.3, my + 1.3);
          doc.line(mx + 1.3, my - 1.3, mx - 1.3, my + 1.3);
        }
      }
    }
  }

  /**
   * Dibuja el fondo obsidiana y el marco ornamental chino en cada página.
   */
  function paintMysticalPageChrome(doc, pageNumber) {
    const W = doc.internal.pageSize.getWidth();
    const H = doc.internal.pageSize.getHeight();

    // Fondo nocturno
    doc.setFillColor(...BG);
    doc.rect(0, 0, W, H, "F");

    // Marco exterior doble dorado
    doc.setDrawColor(...GOLD);
    doc.setLineWidth(0.65);
    doc.rect(8, 8, W - 16, H - 16, "S");

    doc.setDrawColor(...GOLD_DIM);
    doc.setLineWidth(0.28);
    doc.rect(11, 11, W - 22, H - 22, "S");

    // Ornamentos geométricos chinos en las 4 esquinas
    doc.setDrawColor(...GOLD);
    doc.setLineWidth(0.6);
    const corners = [
      [8, 8, 1, 1],
      [W - 8, 8, -1, 1],
      [8, H - 8, 1, -1],
      [W - 8, H - 8, -1, -1]
    ];
    corners.forEach(([cx, cy, dx, dy]) => {
      doc.line(cx + dx * 3, cy + dy * 9, cx + dx * 9, cy + dy * 9);
      doc.line(cx + dx * 9, cy + dy * 3, cx + dx * 9, cy + dy * 9);
      doc.line(cx + dx * 5.5, cy + dy * 5.5, cx + dx * 9, cy + dy * 5.5);
      doc.line(cx + dx * 5.5, cy + dy * 5.5, cx + dx * 5.5, cy + dy * 9);
    });

    // Pie de página
    doc.setFont("times", "italic");
    doc.setFontSize(8.5);
    doc.setTextColor(...MUTED);
    doc.text("I CHING - El Libro de los Cambios | Consulta del Oraculo & Consejo de Confucio", 18, H - 13.5);
    doc.setTextColor(...GOLD);
    doc.text(`Pagina ${pageNumber}`, W - 18, H - 13.5, { align: "right" });
  }

  async function exportReadingPdf(reading, chatHistory = []) {
    if (!window.jspdf || !window.jspdf.jsPDF) {
      throw new Error("La librería jsPDF no se ha cargado correctamente.");
    }
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
    const W = doc.internal.pageSize.getWidth();
    const H = doc.internal.pageSize.getHeight();
    const marginX = 20;
    const contentW = W - marginX * 2;
    let pageNum = 1;
    let cursorY = 22;

    paintMysticalPageChrome(doc, pageNum);

    const ensureSpace = (neededMm) => {
      if (cursorY + neededMm > H - 22) {
        doc.addPage();
        pageNum++;
        paintMysticalPageChrome(doc, pageNum);
        cursorY = 22;
      }
    };

    const drawSectionHeading = (title, subtitle = "") => {
      ensureSpace(18);
      cursorY += 3;
      doc.setDrawColor(...GOLD_DIM);
      doc.setLineWidth(0.35);
      doc.line(marginX, cursorY, W - marginX, cursorY);
      cursorY += 6;

      doc.setFont("times", "bold");
      doc.setFontSize(13.5);
      doc.setTextColor(...GOLD_BRIGHT);
      doc.text(safePdfText(title.toUpperCase()), marginX, cursorY);

      if (subtitle) {
        doc.setFont("times", "italic");
        doc.setFontSize(9.5);
        doc.setTextColor(...MUTED);
        doc.text(safePdfText(subtitle), W - marginX, cursorY, { align: "right" });
      }
      cursorY += 6.5;
    };

    const writeWrappedParagraph = (text, opts = {}) => {
      const {
        font = "times",
        style = "normal",
        size = 10.5,
        color = IVORY,
        indent = 0,
        lineHeight = 5.2,
        spaceAfter = 3.2,
        maxWidth = contentW - indent
      } = opts;
      const clean = safePdfText(text);
      if (!clean) return;

      doc.setFont(font, style);
      doc.setFontSize(size);
      doc.setTextColor(...color);
      const lines = doc.splitTextToSize(clean, maxWidth);

      lines.forEach((ln) => {
        ensureSpace(lineHeight + 2);
        doc.text(ln, marginX + indent, cursorY);
        cursorY += lineHeight;
      });
      cursorY += spaceAfter;
    };

    // ==================== PORTADA / CABECERA MÍSTICA ====================
    const emblemUrl = renderMysticEmblemDataUrl(
      reading.primary.binary,
      reading.transformed ? reading.transformed.binary : null
    );
    doc.addImage(emblemUrl, "PNG", W / 2 - 19, cursorY - 2, 38, 38);
    cursorY += 40;

    doc.setFont("times", "bold");
    doc.setFontSize(22);
    doc.setTextColor(...GOLD_BRIGHT);
    doc.text("I CHING", W / 2, cursorY, { align: "center" });
    cursorY += 6.5;

    doc.setFont("times", "italic");
    doc.setFontSize(12);
    doc.setTextColor(...GOLD);
    doc.text("El Libro de los Cambios - Lectura Personalizada del Oraculo", W / 2, cursorY, { align: "center" });
    cursorY += 6;

    const dateStr = new Date().toLocaleString("es-ES", {
      dateStyle: "long",
      timeStyle: "short"
    });
    doc.setFont("times", "normal");
    doc.setFontSize(9.2);
    doc.setTextColor(...MUTED);
    doc.text(safePdfText(`${dateStr}   |   Metodo: ${reading.methodLabel}`), W / 2, cursorY, { align: "center" });
    cursorY += 8;

    // ==================== CAJA DE PREGUNTA Y CONTEXTO ====================
    if (reading.question || reading.lifeDetails) {
      const qClean = reading.question ? safePdfText(reading.question) : "";
      const dClean = reading.lifeDetails ? safePdfText(reading.lifeDetails) : "";
      doc.setFont("times", "italic");
      doc.setFontSize(11);
      const qLines = qClean ? doc.splitTextToSize(`"${qClean}"`, contentW - 14) : [];
      doc.setFont("times", "normal");
      doc.setFontSize(9.5);
      const dLines = dClean ? doc.splitTextToSize(`Contexto personal: ${dClean}`, contentW - 14) : [];

      const boxH = 10 + qLines.length * 5.2 + (dLines.length ? 3 + dLines.length * 4.6 : 0);
      ensureSpace(boxH + 4);

      doc.setFillColor(...CARD_BG);
      doc.setDrawColor(...GOLD_DIM);
      doc.setLineWidth(0.4);
      doc.roundedRect(marginX, cursorY, contentW, boxH, 2.5, 2.5, "FD");

      let innerY = cursorY + 6;
      doc.setFont("times", "bold");
      doc.setFontSize(8.8);
      doc.setTextColor(...GOLD);
      doc.text("INTENCION DEL CONSULTANTE", marginX + 6, innerY);
      innerY += 5.2;

      if (qLines.length) {
        doc.setFont("times", "italic");
        doc.setFontSize(11);
        doc.setTextColor(...IVORY);
        qLines.forEach((l) => {
          doc.text(l, marginX + 6, innerY);
          innerY += 5.2;
        });
      }
      if (dLines.length) {
        innerY += 1.5;
        doc.setFont("times", "normal");
        doc.setFontSize(9.5);
        doc.setTextColor(...MUTED);
        dLines.forEach((l) => {
          doc.text(l, marginX + 6, innerY);
          innerY += 4.6;
        });
      }
      cursorY += boxH + 7;
    }

    // ==================== TARJETA VISUAL DE HEXAGRAMAS ====================
    const hasMutated = Boolean(reading.transformed);
    const hexCardH = 48;
    ensureSpace(hexCardH + 6);

    doc.setFillColor(...CARD_BG);
    doc.setDrawColor(...GOLD);
    doc.setLineWidth(0.45);
    doc.roundedRect(marginX, cursorY, contentW, hexCardH, 3, 3, "FD");

    const trigrams = window.ICHING_DATA.trigrams;
    const pHex = reading.primary;
    const pUp = trigrams[pHex.upperTrigram];
    const pLo = trigrams[pHex.lowerTrigram];

    // Sello Hanzi en Canvas
    const pHanziUrl = renderGlyphToDataUrl(pHex.hanzi, "#f3d98a", pHex.hanzi.length > 1 ? 58 : 84, 128);

    if (!hasMutated) {
      // Un solo hexagrama centrado con elegancia
      drawVectorHexagram(doc, marginX + 16, cursorY + 9, 34, 30, pHex.binary, reading.lines, GOLD);
      doc.addImage(pHanziUrl, "PNG", marginX + 58, cursorY + 12, 22, 22);

      const tx = marginX + 86;
      doc.setFont("times", "bold");
      doc.setFontSize(8.5);
      doc.setTextColor(...GOLD);
      doc.text("HEXAGRAMA PRINCIPAL (SIN MUTACIONES)", tx, cursorY + 13);

      doc.setFont("times", "bold");
      doc.setFontSize(15);
      doc.setTextColor(...GOLD_BRIGHT);
      doc.text(safePdfText(`#${pHex.number} - ${pHex.name}`), tx, cursorY + 21);

      doc.setFont("times", "italic");
      doc.setFontSize(10.5);
      doc.setTextColor(...IVORY);
      doc.text(safePdfText(`Pinyin: ${pHex.pinyin}`), tx, cursorY + 28);

      doc.setFont("times", "normal");
      doc.setFontSize(9.2);
      doc.setTextColor(...MUTED);
      doc.text(safePdfText(`Superior: ${pUp.name} (${pUp.element})`), tx, cursorY + 35);
      doc.text(safePdfText(`Inferior: ${pLo.name} (${pLo.element})`), tx, cursorY + 40.5);
    } else {
      const tHex = reading.transformed;
      const tUp = trigrams[tHex.upperTrigram];
      const tLo = trigrams[tHex.lowerTrigram];
      const tHanziUrl = renderGlyphToDataUrl(tHex.hanzi, "#48d7c8", tHex.hanzi.length > 1 ? 58 : 84, 128);

      // Izquierda: Principal
      drawVectorHexagram(doc, marginX + 7, cursorY + 10, 26, 28, pHex.binary, reading.lines, GOLD);
      doc.addImage(pHanziUrl, "PNG", marginX + 39, cursorY + 8, 13, 13);

      doc.setFont("times", "bold");
      doc.setFontSize(8);
      doc.setTextColor(...GOLD);
      doc.text("PRESENTE", marginX + 53, cursorY + 13);
      doc.setFontSize(11);
      doc.setTextColor(...GOLD_BRIGHT);
      const pNameLines = doc.splitTextToSize(safePdfText(`#${pHex.number} ${pHex.name}`), 34);
      doc.text(pNameLines, marginX + 53, cursorY + 18.5);
      doc.setFont("times", "normal");
      doc.setFontSize(8);
      doc.setTextColor(...MUTED);
      doc.text(safePdfText(`${pUp.element} / ${pLo.element}`), marginX + 53, cursorY + 33);
      doc.text(safePdfText(`Mutantes: L${reading.changingIndices.join(", L")}`), marginX + 53, cursorY + 38.5);

      // Flecha de mutación en el centro
      const midX = marginX + contentW / 2;
      doc.setDrawColor(...JADE);
      doc.setLineWidth(0.7);
      doc.line(midX - 5, cursorY + 24, midX + 5, cursorY + 24);
      doc.line(midX + 2.5, cursorY + 21.5, midX + 5, cursorY + 24);
      doc.line(midX + 2.5, cursorY + 26.5, midX + 5, cursorY + 24);

      // Derecha: Mutado
      const rx = midX + 10;
      drawVectorHexagram(doc, rx, cursorY + 10, 26, 28, tHex.binary, null, JADE);
      doc.addImage(tHanziUrl, "PNG", rx + 30, cursorY + 8, 13, 13);

      doc.setFont("times", "bold");
      doc.setFontSize(8);
      doc.setTextColor(...JADE);
      doc.text("HORIZONTE MUTADO", rx + 44, cursorY + 13);
      doc.setFontSize(11);
      doc.setTextColor(...IVORY);
      const tNameLines = doc.splitTextToSize(safePdfText(`#${tHex.number} ${tHex.name}`), 34);
      doc.text(tNameLines, rx + 44, cursorY + 18.5);
      doc.setFont("times", "normal");
      doc.setFontSize(8);
      doc.setTextColor(...MUTED);
      doc.text(safePdfText(`${tUp.element} / ${tLo.element}`), rx + 44, cursorY + 33);
    }
    cursorY += hexCardH + 7;

    // ==================== TEXTOS DEL LIBRO DE LOS CAMBIOS ====================
    drawSectionHeading(`I. El Libro de los Cambios - Hexagrama #${pHex.number}`, "Version de Richard Wilhelm");

    writeWrappedParagraph("EL JUICIO", { style: "bold", size: 10, color: GOLD, spaceAfter: 1.5 });
    writeWrappedParagraph(pHex.judgment.quote, { style: "italic", size: 11, color: GOLD_BRIGHT, indent: 4, spaceAfter: 3 });
    pHex.judgment.commentary.slice(0, 3).forEach((para) => {
      writeWrappedParagraph(para, { size: 9.8, color: IVORY, lineHeight: 4.9, spaceAfter: 2.6 });
    });

    writeWrappedParagraph("LA IMAGEN", { style: "bold", size: 10, color: GOLD, spaceAfter: 1.5 });
    writeWrappedParagraph(pHex.image.quote, { style: "italic", size: 11, color: GOLD_BRIGHT, indent: 4, spaceAfter: 3 });
    pHex.image.commentary.forEach((para) => {
      writeWrappedParagraph(para, { size: 9.8, color: IVORY, lineHeight: 4.9, spaceAfter: 2.6 });
    });

    if (reading.changingIndices.length > 0) {
      drawSectionHeading("II. Lineas Mutantes Reveladas", `Lineas ${reading.changingIndices.join(", ")}`);
      reading.changingIndices.forEach((pos) => {
        const ln = pHex.lines.find((l) => l.position === pos);
        if (!ln) return;
        writeWrappedParagraph(`Linea ${pos} - ${ln.title}`, { style: "bold", size: 10.5, color: JADE, spaceAfter: 1.5 });
        writeWrappedParagraph(ln.quote, { style: "italic", size: 10.5, color: GOLD_BRIGHT, indent: 4, spaceAfter: 2.5 });
        ln.commentary.forEach((para) => {
          writeWrappedParagraph(para, { size: 9.7, color: IVORY, lineHeight: 4.8, spaceAfter: 2.5 });
        });
      });
      if (reading.changingIndices.length === 6 && pHex.allChanging) {
        writeWrappedParagraph(pHex.allChanging.title, { style: "bold", size: 10.5, color: JADE, spaceAfter: 1.5 });
        writeWrappedParagraph(pHex.allChanging.quote, { style: "italic", size: 10.5, color: GOLD_BRIGHT, indent: 4, spaceAfter: 2.5 });
        pHex.allChanging.commentary.forEach((para) => {
          writeWrappedParagraph(para, { size: 9.7, color: IVORY, lineHeight: 4.8, spaceAfter: 2.5 });
        });
      }
    }

    if (hasMutated) {
      const tHex = reading.transformed;
      drawSectionHeading(`III. Hexagrama Mutado - #${tHex.number} ${tHex.name}`, "Hacia donde fluye el cambio");
      writeWrappedParagraph("EL JUICIO (HEXAGRAMA MUTADO)", { style: "bold", size: 10, color: JADE, spaceAfter: 1.5 });
      writeWrappedParagraph(tHex.judgment.quote, { style: "italic", size: 10.8, color: GOLD_BRIGHT, indent: 4, spaceAfter: 2.5 });
      tHex.judgment.commentary.slice(0, 2).forEach((para) => {
        writeWrappedParagraph(para, { size: 9.7, color: IVORY, lineHeight: 4.8, spaceAfter: 2.5 });
      });
      writeWrappedParagraph("LA IMAGEN (HEXAGRAMA MUTADO)", { style: "bold", size: 10, color: JADE, spaceAfter: 1.5 });
      writeWrappedParagraph(tHex.image.quote, { style: "italic", size: 10.8, color: GOLD_BRIGHT, indent: 4, spaceAfter: 2.5 });
      tHex.image.commentary.slice(0, 2).forEach((para) => {
        writeWrappedParagraph(para, { size: 9.7, color: IVORY, lineHeight: 4.8, spaceAfter: 2.5 });
      });
    }

    // ==================== CONSEJO Y DIÁLOGO CON EL MAESTRO CONFUCIO ====================
    if (chatHistory && chatHistory.length > 0) {
      // Nueva página dedicada a la interpretación de Confucio si queda poco espacio
      if (cursorY > H - 85) {
        doc.addPage();
        pageNum++;
        paintMysticalPageChrome(doc, pageNum);
        cursorY = 22;
      }

      drawSectionHeading("Consejo Personalizado del Maestro Confucio", "Sabiduria aplicada a tu consulta");

      // Retrato circular de Confucio + cita ceremonial
      const confuciusUrl = await loadConfuciusCircleDataUrl();
      if (confuciusUrl) {
        ensureSpace(32);
        doc.addImage(confuciusUrl, "PNG", marginX, cursorY, 24, 24);
        doc.setFont("times", "bold");
        doc.setFontSize(12);
        doc.setTextColor(...GOLD_BRIGHT);
        doc.text("Maestro Confucio (Kongzi)", marginX + 29, cursorY + 8);
        doc.setFont("times", "italic");
        doc.setFontSize(9.5);
        doc.setTextColor(...MUTED);
        doc.text(
          safePdfText('"Estudiar los cambios con corazon sereno es aprender a caminar en armonia con el Cielo y la Tierra."'),
          marginX + 29,
          cursorY + 14.5,
          { maxWidth: contentW - 30 }
        );
        cursorY += 29;
      }

      // Renderizar cada turno del chat (omitiendo el prompt oculto inicial del sistema, mostrando todas las preguntas del usuario y respuestas de Confucio)
      chatHistory.forEach((turn, idx) => {
        if (turn.displayHidden) return;

        if (turn.role === "user") {
          ensureSpace(16);
          cursorY += 2;
          doc.setFont("times", "bold");
          doc.setFontSize(9.5);
          doc.setTextColor(...JADE);
          doc.text("CONSULTANTE:", marginX, cursorY);
          cursorY += 4.8;
          writeWrappedParagraph(turn.text, {
            style: "italic",
            size: 10,
            color: IVORY,
            indent: 3,
            lineHeight: 4.9,
            spaceAfter: 4
          });
        } else {
          if (idx > 1) {
            ensureSpace(14);
            doc.setFont("times", "bold");
            doc.setFontSize(9.5);
            doc.setTextColor(...GOLD);
            doc.text("MAESTRO CONFUCIO:", marginX, cursorY);
            cursorY += 5;
          }
          // Separar por bloques markdown para dar jerarquía hermosa en el PDF
          const blocks = turn.text.split(/\r?\n/);
          blocks.forEach((rawLine) => {
            const line = rawLine.trim();
            if (!line || /^---+$/.test(line)) return;
            if (/^#{1,3}\s+/.test(line)) {
              const titleText = line.replace(/^#{1,3}\s+/, "");
              writeWrappedParagraph(titleText, {
                style: "bold",
                size: 11,
                color: GOLD_BRIGHT,
                lineHeight: 5.4,
                spaceAfter: 2.2
              });
            } else if (/^>\s*/.test(line)) {
              writeWrappedParagraph(line.replace(/^>\s*/, ""), {
                style: "italic",
                size: 10.2,
                color: GOLD,
                indent: 5,
                lineHeight: 5,
                spaceAfter: 2.8
              });
            } else if (/^[\-\*•]\s+/.test(line)) {
              writeWrappedParagraph("* " + line.replace(/^[\-\*•]\s+/, ""), {
                size: 10,
                color: IVORY,
                indent: 4,
                lineHeight: 4.9,
                spaceAfter: 2
              });
            } else {
              writeWrappedParagraph(line, {
                size: 10.2,
                color: IVORY,
                lineHeight: 5.1,
                spaceAfter: 2.8
              });
            }
          });
          cursorY += 3;
        }
      });
    }

    // ==================== ÚLTIMA PÁGINA: RUEDA CIRCULAR RESULTANTE EN GRANDE ====================
    doc.addPage();
    pageNum++;
    paintMysticalPageChrome(doc, pageNum);

    doc.setFont("times", "bold");
    doc.setFontSize(17);
    doc.setTextColor(...GOLD_BRIGHT);
    doc.text("RUEDA CIRCULAR RESULTANTE DEL I CHING", W / 2, 28, { align: "center" });

    doc.setFont("times", "italic");
    doc.setFontSize(10.5);
    doc.setTextColor(...MUTED);
    doc.text(
      safePdfText("Mandala de los 64 Hexagramas alineado con el resultado de tus lanzamientos"),
      W / 2,
      35,
      { align: "center" }
    );

    const bigWheelUrl = renderFullResultWheelDataUrl(
      pHex.binary,
      hasMutated ? reading.transformed.binary : null
    );
    const wheelMm = 162;
    doc.addImage(bigWheelUrl, "PNG", (W - wheelMm) / 2, 43, wheelMm, wheelMm);

    // Leyenda ceremonial debajo de la gran rueda
    let legY = 43 + wheelMm + 11;
    doc.setFillColor(...CARD_BG);
    doc.setDrawColor(...GOLD_DIM);
    doc.setLineWidth(0.45);
    const legH = hasMutated ? 28 : 20;
    doc.roundedRect(marginX, legY, contentW, legH, 3, 3, "FD");

    doc.setFont("times", "bold");
    doc.setFontSize(11);
    doc.setTextColor(...GOLD_BRIGHT);
    doc.text(
      safePdfText(`Hexagrama Principal (Cenit Dorado): #${pHex.number} - ${pHex.name} (${pHex.pinyin})`),
      W / 2,
      legY + 8.5,
      { align: "center" }
    );

    if (hasMutated) {
      const tHex = reading.transformed;
      doc.setFont("times", "bold");
      doc.setFontSize(10.5);
      doc.setTextColor(...JADE);
      doc.text(
        safePdfText(`Hexagrama Mutado (Arco Jade): #${tHex.number} - ${tHex.name} (${tHex.pinyin})`),
        W / 2,
        legY + 16,
        { align: "center" }
      );
      doc.setFont("times", "italic");
      doc.setFontSize(9.2);
      doc.setTextColor(...MUTED);
      doc.text(
        safePdfText(`Lineas obtenidas (de base a cima): [ ${reading.lines.join("  -  ")} ]   |   Lineas mutantes: ${reading.changingIndices.join(", ")}`),
        W / 2,
        legY + 23,
        { align: "center" }
      );
    } else {
      doc.setFont("times", "italic");
      doc.setFontSize(9.2);
      doc.setTextColor(...MUTED);
      doc.text(
        safePdfText(`Lineas obtenidas (de base a cima): [ ${reading.lines.join("  -  ")} ]   |   Sin lineas mutantes`),
        W / 2,
        legY + 15.5,
        { align: "center" }
      );
    }

    // Sello bermellón tradicional al pie de la página final
    const sealY = Math.min(H - 34, legY + legH + 8);
    const sealX = W / 2 - 7;
    doc.setFillColor(...CRIMSON);
    doc.setDrawColor(...GOLD);
    doc.setLineWidth(0.45);
    doc.roundedRect(sealX, sealY, 14, 14, 1.5, 1.5, "FD");
    const sealGlyph = renderGlyphToDataUrl("易", "#f5e6c4", 82, 128);
    doc.addImage(sealGlyph, "PNG", sealX + 1, sealY + 1, 12, 12);

    const fileName = `I-Ching-Hexagrama-${String(pHex.number).padStart(2, "0")}-${pHex.pinyin
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/\s+/g, "-")}.pdf`;
    doc.save(fileName);
    return fileName;
  }

  return { exportReadingPdf };
})();
