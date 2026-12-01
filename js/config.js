/**
 * Configuración de la aplicación I Ching — El Oráculo de los Cambios
 *
 * NOTA DE SEGURIDAD:
 * La clave API de Gemini está colocada aquí temporalmente por solicitud del usuario
 * para pruebas locales y desarrollo rápido. Antes de publicar el repositorio en público
 * en GitHub Pages, se recomienda reemplazarla por un proxy seguro o permitir que el
 * usuario la ingrese desde el botón de configuración (se guarda solo en su navegador).
 */
window.ICHING_CONFIG = {
  // Clave API temporal de Google Gemini (puede sobrescribirse en la UI vía localStorage)
  DEFAULT_GEMINI_API_KEY: "AIzaSyAgoZUeEHmHaV0oqLXJGbF3PT_UICVT7Qk",

  // Orden de preferencia de modelos Gemini (verificados en vivo con fallback automático)
  GEMINI_MODELS: [
    "gemini-3.5-flash-lite",
    "gemini-3.1-flash-lite",
    "gemini-3-flash-preview",
    "gemini-3.8-flash",
    "gemini-flash-latest"
  ],

  // Parámetros generosos para que Confucio ofrezca interpretaciones completas y profundas
  GENERATION_CONFIG: {
    temperature: 0.82,
    topP: 0.94,
    maxOutputTokens: 8192
  },

  STORAGE_KEY_API: "iching_custom_gemini_key",
  STORAGE_KEY_HISTORY: "iching_consultations_history"
};

window.getGeminiApiKey = function () {
  try {
    const custom = localStorage.getItem(window.ICHING_CONFIG.STORAGE_KEY_API);
    if (custom && custom.trim().length > 10) return custom.trim();
  } catch (_) {}
  return window.ICHING_CONFIG.DEFAULT_GEMINI_API_KEY;
};
