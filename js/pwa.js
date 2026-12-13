// js/pwa.js

// Service Worker och PWA-registrering

// Skapar en behållare för ett meddelande om att en ny appversion finns
function ensureUpdateToast() {
  // Kontrollera om behållaren redan finns
  let host = document.getElementById("pwaUpdateToastHost");
  if (host) return host;

  host = document.createElement("div");
  host.id = "pwaUpdateToastHost";
  host.style.position = "fixed";
  host.style.left = "0";
  host.style.right = "0";
  host.style.bottom = "0";
  host.style.zIndex = "1080";
  host.style.padding = "0.75rem";
  host.style.display = "flex";
  host.style.justifyContent = "center";
  document.body.appendChild(host);
  return host;
}

// Håller reda på om användaren har avvisat uppdateringsmeddelandet
let dismissedWorker = null;

// Håller reda på om användaren har begärt en uppdatering
let updateRequested = false;

// Visar ett meddelande om att en ny version finns
function showUpdateToast(worker) {

  // Om användaren redan har avvisat uppdateringsmeddelandet, visa det inte igen
  if (!worker || worker === dismissedWorker) return;

  // Hämta behållaren för meddelandet
  const host = ensureUpdateToast();

  // Visa meddelandet 
  host.innerHTML = `
    <div class="toast show align-items-center text-bg-dark border" role="alert" aria-live="assertive" aria-atomic="true"
         style="max-width: 520px; width: 100%;">
      <div class="d-flex">
        <div class="toast-body">
          Ny version finns. Vill du uppdatera?
        </div>
        <div class="d-flex gap-2 align-items-center pe-2">
          <button type="button" class="btn btn-sm btn-primary" id="pwaUpdateNow">Uppdatera</button>
          <button type="button" class="btn btn-sm btn-outline-light" id="pwaUpdateLater">Sen</button>
        </div>
      </div>
    </div>
  `;

  // Lyssna på klick på uppdateringsknappen
  host.querySelector("#pwaUpdateNow")?.addEventListener("click", (event) => {
    const button = event.currentTarget;
    updateRequested = true;
    button.disabled = true;
    button.textContent = "Uppdaterar…";
    worker.postMessage({ type: "SKIP_WAITING" });
  });
  // Lyssna på klick på avvisningsknappen
  host.querySelector("#pwaUpdateLater")?.addEventListener("click", () => {
    dismissedWorker = worker;
    host.innerHTML = "";
  });
}

// Registrerar service worker och hanterar uppdateringar
export async function registerPWA() {
  // Om service workers inte stöds, gör inget
  if (!("serviceWorker" in navigator)) return;

  try {

    // Registrera service worker
    const reg = await navigator.serviceWorker.register("./service-worker.js");

    // Om det redan finns en väntande service worker, visa uppdateringsmeddelandet
    showUpdateToast(reg.waiting);

    // Lyssna på när en ny service worker hittas
    reg.addEventListener("updatefound", () => {
      const newWorker = reg.installing;
      if (!newWorker) return;

      newWorker.addEventListener("statechange", () => {

        // Om den nya service workern är installerad och det redan finns
        // en kontrollerande service worker, visa uppdateringsmeddelandet 
        if (
          newWorker.state === "installed" &&
          navigator.serviceWorker.controller &&
          reg.waiting === newWorker
        ) {
          showUpdateToast(newWorker);
        }
      });
    });

    let hasController = Boolean(navigator.serviceWorker.controller);
    let refreshing = false;
    // Lyssna på när service workern ändras (t.ex. när den nya service workern tar över)
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      const shouldReload = hasController || updateRequested;
      hasController = true;
      if (!shouldReload) return;
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    });

    // Lyssna på när sidan blir synlig igen, och kontrollera om det finns en ny service worker
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState !== "visible") return;
      reg.update().catch((err) => {
        console.warn("PWA-uppdatering kunde inte kontrolleras:", err);
      });
    });

  } catch (err) {
    console.warn("Service worker kunde inte registreras:", err);
  }
}

function ensureOfflineBanner() {
  let banner = document.getElementById("offline-banner");
  if (banner) return banner;

  banner = document.createElement("div");
  banner.id = "offline-banner";
  banner.className = "offline-banner d-none";

  document.body.prepend(banner);
  return banner;
}

let wasOffline = false;

function updateOnlineStatus() {
  const banner = ensureOfflineBanner();

  // Om vi är offline, visa offlinebannern
  if (!navigator.onLine) {
    wasOffline = true;
    banner.textContent = "Du är offline";
    banner.style.background = "#dc3545";
    banner.classList.add("show");
    return;
  }

  // Vi är online men var inte offline innan, gör inget
  if (!wasOffline) return;

  // Vi var offline men är nu online, visa online-bannern
  banner.textContent = "Du är online igen";
  banner.style.background = "#198754";
  banner.classList.add("show");

  // Ta bort online-bannern efter 2 sekunder
  setTimeout(() => {
    banner.classList.remove("show");
  }, 2000);

  wasOffline = false;
}

// Lyssna på online/offline events
window.addEventListener("online", updateOnlineStatus);
window.addEventListener("offline", updateOnlineStatus);

// Kör alltid initial check
updateOnlineStatus();