/**
 * Controlador PWA — Registro de Service Worker y Botón "Instalar" en la barra superior.
 * Soporta instalación nativa con un clic (Chrome, Edge, Brave, Android)
 * y guía personalizada clara para iOS Safari / Firefox / casos ya instalados.
 */
(function () {
  "use strict";

  let deferredInstallPrompt = null;

  function isRunningStandalone() {
    return (
      window.matchMedia("(display-mode: standalone)").matches ||
      window.navigator.standalone === true
    );
  }

  function showPwaToast(msg) {
    const container = document.getElementById("toast-container");
    if (!container) return;
    const t = document.createElement("div");
    t.className = "toast";
    t.textContent = msg;
    container.appendChild(t);
    setTimeout(() => {
      t.style.opacity = "0";
      t.style.transform = "translateY(8px)";
      t.style.transition = "all 0.3s ease";
      setTimeout(() => t.remove(), 320);
    }, 3600);
  }

  function buildInstallHelpHtml() {
    const ua = navigator.userAgent || "";
    const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const isFirefox = /Firefox/i.test(ua);
    const isFileProtocol = window.location.protocol === "file:";

    if (isFileProtocol) {
      return `
        <p style="color:var(--text-warm); margin-top:0;">
          Para instalar el <strong>I Ching</strong> como aplicación (PWA), ábrela mediante servidor web seguro:
        </p>
        <ol class="pwa-help-list">
          <li>En tu PC local, ejecuta <code>go.bat</code> (se abrirá en <code>http://127.0.0.1:8080/</code>).</li>
          <li>En internet, ábrela desde tu URL de <strong>GitHub Pages (HTTPS)</strong>.</li>
        </ol>`;
    }

    if (isIOS) {
      return `
        <p style="color:var(--text-warm); margin-top:0;">
          En <strong>iPhone / iPad (Safari)</strong> puedes instalar el I Ching en tu pantalla de inicio en dos pasos:
        </p>
        <ol class="pwa-help-list">
          <li>Pulsa el botón <strong>Compartir</strong> (ícono de cuadrado con flecha hacia arriba ⎋) en la barra inferior de Safari.</li>
          <li>Desliza y selecciona <strong>«Añadir a pantalla de inicio»</strong> y pulsa <strong>Añadir</strong>.</li>
        </ol>`;
    }

    if (isFirefox) {
      return `
        <p style="color:var(--text-warm); margin-top:0;">
          Firefox en escritorio no muestra el diálogo automático de instalación PWA. Puedes instalarla abriendo esta misma URL en <strong>Chrome, Edge o Brave</strong> (o en Firefox móvil mediante el menú <strong>⋮ → Instalar</strong>).
        </p>`;
    }

    return `
      <p style="color:var(--text-warm); margin-top:0;">
        Tu navegador está listo para instalar <strong>I Ching · El Libro de los Cambios</strong> como aplicación independiente con acceso sin conexión:
      </p>
      <ol class="pwa-help-list">
        <li>Busca el ícono de <strong>Instalar aplicación</strong> (pantalla con flecha ⬇) en el extremo derecho de la barra de direcciones, o</li>
        <li>Abre el menú del navegador (<strong>⋮</strong> o <strong>⋯</strong>) → <strong>Aplicaciones / Guardar y compartir</strong> → <strong>Instalar «I Ching»</strong>.</li>
      </ol>
      <p style="font-size:0.84rem; color:var(--text-muted); margin-bottom:0;">
        Nota: Si ya la habías instalado anteriormente en este perfil, el navegador oculta el cuadro automático hasta abrirla desde tus aplicaciones.
      </p>`;
  }

  function initPwa() {
    const installBtn = document.getElementById("btn-install-pwa");
    const helpModal = document.getElementById("pwa-help-modal");
    const helpBody = document.getElementById("pwa-help-body");
    const closeHelpBtn = document.getElementById("btn-close-pwa-help");

    // Registrar Service Worker (solo en http(s), no en file://)
    if ("serviceWorker" in navigator && window.location.protocol !== "file:") {
      window.addEventListener("load", () => {
        navigator.serviceWorker.register("./sw.js", { scope: "./" }).catch((err) => {
          console.warn("[I Ching PWA] Registro de Service Worker omitido:", err);
        });
      });
    }

    if (!installBtn) return;

    // Si ya se abrió como app instalada, ocultar el botón "Instalar"
    if (isRunningStandalone()) {
      installBtn.style.display = "none";
      return;
    }

    // Capturar el evento nativo de instalación PWA (Chrome, Edge, Brave, Android)
    window.addEventListener("beforeinstallprompt", (event) => {
      event.preventDefault();
      deferredInstallPrompt = event;
      installBtn.style.display = "inline-flex";
      installBtn.classList.add("is-ready");
      installBtn.title = "Instalar I Ching como aplicación en tu dispositivo";
    });

    // Evento cuando la instalación finaliza con éxito
    window.addEventListener("appinstalled", () => {
      deferredInstallPrompt = null;
      installBtn.style.display = "none";
      if (window.mysticalAudio && typeof window.mysticalAudio.playPurifiedChime === "function") {
        window.mysticalAudio.playPurifiedChime();
      }
      showPwaToast("✦ ¡I Ching instalado como aplicación PWA!");
    });

    // Acción al hacer clic en el botón superior "Instalar"
    installBtn.addEventListener("click", async () => {
      if (window.mysticalAudio && typeof window.mysticalAudio.playBell === "function") {
        window.mysticalAudio.playBell();
      }

      if (deferredInstallPrompt) {
        try {
          deferredInstallPrompt.prompt();
          const choice = await deferredInstallPrompt.userChoice;
          if (choice && choice.outcome === "accepted") {
            showPwaToast("✨ Instalando I Ching en tu dispositivo...");
          }
          deferredInstallPrompt = null;
          installBtn.classList.remove("is-ready");
        } catch (err) {
          console.warn("[I Ching PWA] Error en prompt de instalación:", err);
        }
        return;
      }

      // Si el navegador aún no emitió beforeinstallprompt (ej. Safari iOS, Firefox, etc.), mostrar guía clara
      if (helpModal && helpBody) {
        helpBody.innerHTML = buildInstallHelpHtml();
        helpModal.classList.add("open");
      }
    });

    if (closeHelpBtn && helpModal) {
      closeHelpBtn.addEventListener("click", () => helpModal.classList.remove("open"));
      helpModal.addEventListener("click", (e) => {
        if (e.target === helpModal) helpModal.classList.remove("open");
      });
    }
  }

  document.addEventListener("DOMContentLoaded", initPwa);
})();
