// js/pwa.js
function ensureUpdateToast() {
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

let dismissedWorker = null;
let updateRequested = false;

function showUpdateToast(worker) {
  if (!worker || worker === dismissedWorker) return;

  const host = ensureUpdateToast();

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

  host.querySelector("#pwaUpdateNow")?.addEventListener("click", (event) => {
    const button = event.currentTarget;
    updateRequested = true;
    button.disabled = true;
    button.textContent = "Uppdaterar…";
    worker.postMessage({ type: "SKIP_WAITING" });
  });
  host.querySelector("#pwaUpdateLater")?.addEventListener("click", () => {
    dismissedWorker = worker;
    host.innerHTML = "";
  });
}

export async function registerPWA() {
  if (!("serviceWorker" in navigator)) return;

  try {
    const reg = await navigator.serviceWorker.register("./service-worker.js");

    showUpdateToast(reg.waiting);

    reg.addEventListener("updatefound", () => {
      const newWorker = reg.installing;
      if (!newWorker) return;

      newWorker.addEventListener("statechange", () => {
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
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      const shouldReload = hasController || updateRequested;
      hasController = true;
      if (!shouldReload) return;
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    });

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

  if (!navigator.onLine) {
    wasOffline = true;
    banner.textContent = "Du är offline";
    banner.style.background = "#dc3545";
    banner.classList.add("show");
    return;
  }

  if (!wasOffline) return;

  banner.textContent = "Du är online igen";
  banner.style.background = "#198754";
  banner.classList.add("show");

  setTimeout(() => {
    banner.classList.remove("show");
  }, 2000);

  wasOffline = false;
}

window.addEventListener("online", updateOnlineStatus);
window.addEventListener("offline", updateOnlineStatus);

// Kör alltid initial check
updateOnlineStatus();