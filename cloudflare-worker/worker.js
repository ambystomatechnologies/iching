/**
 * Cloudflare Worker Proxy para I Ching · Maestro Confucio (DeepSeek API)
 * Desplegado en: https://iching-confucio-proxy.antoniosegura3d.workers.dev
 *
 * Secret requerido en Cloudflare (Settings -> Variables and Secrets):
 *   DEEPSEEK_API_KEY (marcado como Secret cifrado)
 */
const ALLOWED_ORIGINS = [
  "https://ambystomatechnologies.github.io"
];

function isAllowedOrigin(origin) {
  if (!origin) return false;
  if (ALLOWED_ORIGINS.includes(origin)) return true;
  return /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin);
}

function corsHeaders(origin) {
  return {
    "Access-Control-Allow-Origin": isAllowedOrigin(origin) ? origin : ALLOWED_ORIGINS[0],
    "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400"
  };
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const headers = corsHeaders(origin);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers });
    }

    if (request.method === "GET") {
      return new Response(
        JSON.stringify({
          ok: true,
          service: "I Ching · Maestro Confucio Proxy (DeepSeek)",
          configured: Boolean(env.DEEPSEEK_API_KEY)
        }),
        { status: 200, headers: { ...headers, "Content-Type": "application/json" } }
      );
    }

    if (request.method !== "POST") {
      return new Response(JSON.stringify({ error: "Method not allowed" }), {
        status: 405,
        headers: { ...headers, "Content-Type": "application/json" }
      });
    }

    if (!isAllowedOrigin(origin)) {
      return new Response(JSON.stringify({ error: "Origen no autorizado" }), {
        status: 403,
        headers: { ...headers, "Content-Type": "application/json" }
      });
    }

    if (!env.DEEPSEEK_API_KEY) {
      return new Response(JSON.stringify({ error: "Falta configurar el Secret DEEPSEEK_API_KEY en Cloudflare." }), {
        status: 500,
        headers: { ...headers, "Content-Type": "application/json" }
      });
    }

    try {
      const payload = await request.json();
      const messages = Array.isArray(payload.messages) ? payload.messages.slice(-40) : [];
      if (messages.length === 0) {
        return new Response(JSON.stringify({ error: "Mensajes vacíos" }), {
          status: 400,
          headers: { ...headers, "Content-Type": "application/json" }
        });
      }

      const allowedModels = ["deepseek-chat", "deepseek-reasoner"];
      const model = allowedModels.includes(payload.model) ? payload.model : "deepseek-chat";
      const maxTokens = Math.min(8192, Math.max(256, Number(payload.max_tokens) || 4096));
      const temperature = typeof payload.temperature === "number" ? payload.temperature : 0.85;

      const dsRes = await fetch("https://api.deepseek.com/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${env.DEEPSEEK_API_KEY}`
        },
        body: JSON.stringify({
          model,
          messages,
          temperature,
          max_tokens: maxTokens,
          stream: false
        })
      });

      const dsData = await dsRes.json().catch(() => ({}));
      if (!dsRes.ok) {
        const errMsg = dsData?.error?.message || `Error DeepSeek HTTP ${dsRes.status}`;
        return new Response(JSON.stringify({ error: errMsg }), {
          status: dsRes.status,
          headers: { ...headers, "Content-Type": "application/json" }
        });
      }

      const reply = dsData?.choices?.[0]?.message?.content || "";
      return new Response(
        JSON.stringify({
          reply,
          model: dsData.model || model,
          usage: dsData.usage || null
        }),
        { status: 200, headers: { ...headers, "Content-Type": "application/json" } }
      );
    } catch (err) {
      return new Response(JSON.stringify({ error: err.message || "Error interno en el proxy" }), {
        status: 500,
        headers: { ...headers, "Content-Type": "application/json" }
      });
    }
  }
};
