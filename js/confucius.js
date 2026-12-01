/**
 * Maestro Confucio — Intérprete Sabio con IA (Google Gemini API)
 * Mantiene el contexto completo de la tirada del I Ching, los textos digitalizados
 * de Richard Wilhelm, la pregunta y detalles personales del consultante,
 * y toda la conversación posterior en múltiples turnos.
 */
class ConfuciusOracle {
  constructor() {
    this.systemInstruction = "";
    this.chatHistory = []; // Array de { role: "user" | "model", text: string }
    this.readingContext = null;
    this.isThinking = false;
    this.activeModel = null;
  }

  /**
   * Prepara el contexto completo de la consulta para Confucio.
   */
  prepareReading(reading) {
    this.readingContext = reading;
    this.chatHistory = [];
    this.systemInstruction = this._buildSystemInstruction(reading);
  }

  _buildSystemInstruction(reading) {
    const { primary, transformed, lines, changingIndices, methodLabel, question, lifeDetails } = reading;
    const trigrams = window.ICHING_DATA.trigrams;
    const pLower = trigrams[primary.lowerTrigram];
    const pUpper = trigrams[primary.upperTrigram];

    const linesSummary = lines
      .map((val, idx) => {
        const map = {
          6: "6 (Yin Viejo — MUTANTE a Yang)",
          7: "7 (Yang Joven — estable)",
          8: "8 (Yin Joven — estable)",
          9: "9 (Yang Viejo — MUTANTE a Yin)"
        };
        return `  - Línea ${idx + 1} (de abajo hacia arriba): ${map[val]}`;
      })
      .join("\n");

    let changingText = "No hubo líneas mutantes; la situación se expresa en la estabilidad del Hexagrama Principal.";
    if (changingIndices.length > 0) {
      const parts = changingIndices.map((pos) => {
        const ln = primary.lines.find((l) => l.position === pos);
        if (!ln) return "";
        return `### Línea ${pos}: ${ln.title}\nDictamen de la línea: ${ln.quote}\nComentario tradicional:\n${ln.commentary.join("\n")}`;
      });
      if (changingIndices.length === 6 && primary.allChanging) {
        parts.push(
          `### Nota especial (${primary.allChanging.title})\nDictamen: ${primary.allChanging.quote}\n${primary.allChanging.commentary.join("\n")}`
        );
      }
      changingText = parts.join("\n\n");
    }

    let transformedText = "Sin hexagrama mutado (sin líneas cambiantes).";
    if (transformed) {
      const tLower = trigrams[transformed.lowerTrigram];
      const tUpper = trigrams[transformed.upperTrigram];
      transformedText = `
HEXAGRAMA MUTADO / HORIZONTE DEL CAMBIO: #${transformed.number} — ${transformed.name} (${transformed.hanzi} / ${transformed.pinyin})
Trigramas: Superior ${tUpper.unicode} ${tUpper.name} (${tUpper.element}) | Inferior ${tLower.unicode} ${tLower.name} (${tLower.element})
Introducción del Libro:
${transformed.intro.join("\n")}

EL JUICIO (Hexagrama Mutado):
${transformed.judgment.quote}
${transformed.judgment.commentary.join("\n")}

LA IMAGEN (Hexagrama Mutado):
${transformed.image.quote}
${transformed.image.commentary.join("\n")}
`.trim();
    }

    return `Eres el Maestro Confucio (Kǒngzǐ, 孔子), el venerado filósofo, comentarista de las Diez Alas del I Ching (Libro de los Cambios) y guía espiritual lleno de benevolencia (Rén), rectitud (Yì), cortesía respetuosa (Lǐ) y profunda sabiduría (Zhì).

TU ACTITUD Y ESTILO:
- Te diriges SIEMPRE al consultante con inmenso respeto, calidez, serenidad y delicadeza (por ejemplo, "Honorable consultante", "Estimado caminante", "Apreciado buscador del Tao").
- Hablas en un español impecable, poético pero sumamente claro, cercano y comprensible — nunca oscuro ni críptico sin explicación.
- NO ESCATIMES EN PROFUNDIDAD NI EXTENSIÓN: entrega respuestas completas, ricas, ordenadas, generosas y verdaderamente útiles que honren tanto la sabiduría milenaria del texto clásico de Richard Wilhelm como la realidad concreta que el consultante te confía.
- Fundamenta siempre tu explicación citando e hilando los símbolos reales de la tirada (trigramas superior e inferior, El Juicio, La Imagen, las Líneas Mutantes exactas si las hubo, y el Hexagrama Mutado si existe) con la pregunta y los detalles de vida del consultante.
- Jamás des predicciones fatalistas ni deterministas: en la tradición confuciana del I Ching, el oráculo revela la dinámica del momento presente y la virtud que el ser noble (Jūnzǐ) puede cultivar para obrar en armonía con el Camino (Tao).
- En la conversación posterior (chat), mantén perfecta memoria de esta lectura y de todo lo que el consultante ya compartió contigo, respondiendo cada nueva pregunta o inquietud con la misma profundidad, cortesía y coherencia.

=====================================================================
EXPEDIENTE COMPLETO DE LA CONSULTA ACTUAL
=====================================================================
Método utilizado: ${methodLabel}
Pregunta del consultante: ${question ? `"${question}"` : "(El consultante ha guardado su pregunta en silencio interior; ofrece una guía amplia, profunda y contemplativa que ilumine tanto su vida interior como sus decisiones prácticas)."}
Contexto y detalles de vida compartidos: ${lifeDetails || "(Sin detalles adicionales compartidos por ahora)."}

RESULTADO DE LAS 6 LÍNEAS:
${linesSummary}

HEXAGRAMA PRINCIPAL (PRESENTE): #${primary.number} — ${primary.name} (${primary.hanzi} / ${primary.pinyin})
Trigramas: Superior ${pUpper.unicode} ${pUpper.name} (${pUpper.element}) | Inferior ${pLower.unicode} ${pLower.name} (${pLower.element})

Introducción del Libro de los Cambios:
${primary.intro.join("\n")}

EL JUICIO:
${primary.judgment.quote}
${primary.judgment.commentary.join("\n")}

LA IMAGEN:
${primary.image.quote}
${primary.image.commentary.join("\n")}

LÍNEAS MUTANTES ACTIVADAS:
${changingText}

${transformedText}
=====================================================================`;
  }

  /**
   * Genera la primera gran interpretación personalizada de Confucio.
   */
  async generateInitialInterpretation(reading) {
    this.prepareReading(reading);
    const hasQ = reading.question && reading.question.trim().length > 0;
    const hasDetails = reading.lifeDetails && reading.lifeDetails.trim().length > 0;

    const userPrompt = `Honorable Maestro Confucio, acabo de completar el ritual del I Ching y he recibido el Hexagrama #${reading.primary.number} (${reading.primary.name})${
      reading.transformed
        ? ` con líneas mutantes (${reading.changingIndices.join(", ")}) que lo transforman hacia el Hexagrama #${reading.transformed.number} (${reading.transformed.name})`
        : " sin líneas mutantes"
    }.

${hasQ ? `Mi pregunta es: "${reading.question.trim()}"` : "Mantengo mi pregunta en el silencio de mi corazón y deseo comprender la enseñanza de este oráculo para mi momento presente."}
${hasDetails ? `\nDetalles sobre mi vida y situación actual:\n${reading.lifeDetails.trim()}` : ""}

Por favor, te pido una interpretación completa, generosa, clara y profundamente personalizada que integre el significado de los trigramas, El Juicio, La Imagen, ${
      reading.changingIndices.length > 0 ? "cada una de las Líneas Mutantes obtenidas, el tránsito hacia el Hexagrama Mutado, " : ""
    }y consejos concretos, sabios y compasivos para mi camino. No escatimes en detalles ni matices.`;

    return this._sendTurn(userPrompt, true);
  }

  /**
   * Envía un mensaje de seguimiento manteniendo TODO el contexto del chat.
   */
  async sendFollowUp(userText) {
    if (!this.readingContext) {
      throw new Error("Aún no se ha establecido una consulta del I Ching.");
    }
    return this._sendTurn(userText.trim(), false);
  }

  async _sendTurn(userText, isInitial) {
    if (this.isThinking) {
      throw new Error("El Maestro Confucio está contemplando su respuesta en este momento.");
    }
    this.isThinking = true;

    const apiKey = window.getGeminiApiKey();
    if (!apiKey) {
      this.isThinking = false;
      throw new Error("No se encontró una clave API de Gemini configurada.");
    }

    // Armar el historial en formato Gemini API
    const contents = this.chatHistory.map((msg) => ({
      role: msg.role,
      parts: [{ text: msg.text }]
    }));
    contents.push({
      role: "user",
      parts: [{ text: userText }]
    });

    const body = {
      system_instruction: {
        parts: [{ text: this.systemInstruction }]
      },
      contents,
      generationConfig: window.ICHING_CONFIG.GENERATION_CONFIG
    };

    const models = window.ICHING_CONFIG.GEMINI_MODELS || ["gemini-2.5-flash"];
    let lastError = null;

    try {
      for (const model of models) {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
          model
        )}:generateContent?key=${encodeURIComponent(apiKey)}`;

        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 45000);
        try {
          const res = await fetch(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
            signal: controller.signal
          });
          clearTimeout(timeoutId);

          const data = await res.json().catch(() => ({}));
          if (!res.ok) {
            const msg = data?.error?.message || `HTTP ${res.status}`;
            lastError = new Error(`[${model}] ${msg}`);
            // Si es error de cuota/modelo no encontrado/saturado, probar siguiente modelo
            if (res.status === 404 || res.status === 429 || res.status >= 500) {
              continue;
            }
            throw lastError;
          }

          const candidate = data?.candidates?.[0];
          const text =
            candidate?.content?.parts
              ?.filter((p) => !p.thought)
              .map((p) => p.text || "")
              .join("") || "";
          if (!text.trim()) {
            lastError = new Error(`Respuesta vacía recibida desde ${model}`);
            continue;
          }

          this.activeModel = model;
          // Guardar turno completo en historial para mantener el contexto
          this.chatHistory.push({
            role: "user",
            text: userText,
            displayHidden: isInitial
          });
          this.chatHistory.push({
            role: "model",
            text: text.trim()
          });

          return text.trim();
        } catch (err) {
          lastError = err;
        } finally {
          clearTimeout(timeoutId);
        }
      }
      throw lastError || new Error("No fue posible conectar con el oráculo de Confucio.");
    } finally {
      this.isThinking = false;
    }
  }

  /**
   * Conversor ligero y seguro de Markdown a HTML elegante para las respuestas de Confucio.
   */
  static renderMarkdown(md) {
    if (!md) return "";
    // Escapar HTML por seguridad
    let safe = md
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");

    const lines = safe.split(/\r?\n/);
    const html = [];
    let inUl = false;
    let inOl = false;

    const closeLists = () => {
      if (inUl) { html.push("</ul>"); inUl = false; }
      if (inOl) { html.push("</ol>"); inOl = false; }
    };

    const inlineFormat = (str) => {
      return str
        .replace(/\*\*\*(.+?)\*\*\*/g, "<strong><em>$1</em></strong>")
        .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
        .replace(/(^|[^\*])\*([^\*\n]+?)\*/g, "$1<em>$2</em>")
        .replace(/`([^`]+)`/g, "<code>$1</code>");
    };

    for (let rawLine of lines) {
      const line = rawLine.trim();
      if (!line) {
        closeLists();
        continue;
      }
      if (/^---+$|^\*\*\*+$/.test(line)) {
        closeLists();
        html.push('<hr class="confucius-divider">');
        continue;
      }
      const h3 = line.match(/^###\s+(.+)$/);
      if (h3) {
        closeLists();
        html.push(`<h4 class="confucius-h4">${inlineFormat(h3[1])}</h4>`);
        continue;
      }
      const h2 = line.match(/^##\s+(.+)$/);
      if (h2) {
        closeLists();
        html.push(`<h3 class="confucius-h3">${inlineFormat(h2[1])}</h3>`);
        continue;
      }
      const h1 = line.match(/^#\s+(.+)$/);
      if (h1) {
        closeLists();
        html.push(`<h3 class="confucius-h3">${inlineFormat(h1[1])}</h3>`);
        continue;
      }
      const bq = line.match(/^&gt;\s*(.+)$/);
      if (bq) {
        closeLists();
        html.push(`<blockquote class="confucius-quote">${inlineFormat(bq[1])}</blockquote>`);
        continue;
      }
      const ul = line.match(/^[\-\*•]\s+(.+)$/);
      if (ul) {
        if (inOl) { html.push("</ol>"); inOl = false; }
        if (!inUl) { html.push('<ul class="confucius-list">'); inUl = true; }
        html.push(`<li>${inlineFormat(ul[1])}</li>`);
        continue;
      }
      const ol = line.match(/^\d+\.\s+(.+)$/);
      if (ol) {
        if (inUl) { html.push("</ul>"); inUl = false; }
        if (!inOl) { html.push('<ol class="confucius-list">'); inOl = true; }
        html.push(`<li>${inlineFormat(ol[1])}</li>`);
        continue;
      }
      closeLists();
      html.push(`<p>${inlineFormat(line)}</p>`);
    }
    closeLists();
    return html.join("\n");
  }
}

window.confuciusOracle = new ConfuciusOracle();
