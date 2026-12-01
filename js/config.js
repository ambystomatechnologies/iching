/**
 * Configuración de la aplicación I Ching — El Oráculo de los Cambios
 *
 * SEGURIDAD:
 * No hay ninguna clave API expuesta en el código del navegador.
 * Todas las consultas al Maestro Confucio pasan por el Cloudflare Worker seguro,
 * donde la clave DEEPSEEK_API_KEY permanece cifrada como Secret del servidor.
 */
window.ICHING_CONFIG = {
  // Proxy seguro en Cloudflare Workers (con CORS restringido a GitHub Pages y localhost)
  DEFAULT_PROXY_URL: "https://iching-confucio-proxy.antoniosegura3d.workers.dev",

  // Modelo de DeepSeek para las interpretaciones completas y diálogo contextual
  DEEPSEEK_MODEL: "deepseek-chat",

  // Parámetros generosos para que Confucio ofrezca interpretaciones completas y profundas
  GENERATION_CONFIG: {
    temperature: 0.85,
    max_tokens: 6144
  },

  STORAGE_KEY_PROXY: "iching_custom_proxy_url",
  STORAGE_KEY_HISTORY: "iching_consultations_history"
};

window.getConfuciusProxyUrl = function () {
  try {
    const custom = localStorage.getItem(window.ICHING_CONFIG.STORAGE_KEY_PROXY);
    if (custom && /^https?:\/\//i.test(custom.trim())) {
      return custom.trim().replace(/\/+$/, "");
    }
  } catch (_) {}
  return window.ICHING_CONFIG.DEFAULT_PROXY_URL;
};
