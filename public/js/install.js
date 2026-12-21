const installButton = document.getElementById("install-app");
const standaloneMode = matchMedia("(display-mode: standalone)");
let installPrompt;

function updateInstallButton() {
  installButton.hidden = standaloneMode.matches || navigator.standalone === true;
}
updateInstallButton();
standaloneMode.addEventListener("change", updateInstallButton);
window.addEventListener("beforeinstallprompt", event => {
  event.preventDefault();
  installPrompt = event;
});
window.addEventListener("appinstalled", () => {
  installPrompt = null;
  installButton.hidden = true;
  document.getElementById("install-help").close();
});

installButton.addEventListener("click", async () => {
  if (installPrompt) {
    const prompt = installPrompt;
    installPrompt = null;
    try {
      await prompt.prompt();
      await prompt.userChoice;
      return;
    } catch {
      // Fall through to the browser's manual installation steps.
    }
  }
  const appleMobile = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  document.getElementById("install-steps").textContent = appleMobile
    ? "Open this site in Safari, tap Share, choose Add to Home Screen, then tap Add."
    : "Open your browser menu and choose Install app or Add to Home screen. If you don’t see either option, open this site in Chrome or Edge and try again.";
  document.getElementById("install-help").showModal();
});

if ("serviceWorker" in navigator && window.isSecureContext && location.protocol !== "file:") {
  navigator.serviceWorker.register("./sw.js").catch(error => console.warn("Offline setup unavailable.", error));
}
