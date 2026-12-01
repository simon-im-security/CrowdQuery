// CrowdQuery — Shared Theme Helper (dark default, persisted in chrome.storage.local)

(function initTheme() {
  const applyTheme = (theme) => {
    const resolved = theme === "light" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", resolved);
    const toggleBtn = document.getElementById("themeToggle");
    if (toggleBtn) {
      toggleBtn.title = resolved === "dark" ? "Switch to light mode" : "Switch to dark mode";
      toggleBtn.setAttribute("aria-label", toggleBtn.title);
    }
  };

  if (typeof chrome !== "undefined" && chrome.storage?.local) {
    chrome.storage.local.get("cqTheme", ({ cqTheme }) => applyTheme(cqTheme));
  } else {
    applyTheme("dark");
  }

  document.addEventListener("DOMContentLoaded", () => {
    const toggleBtn = document.getElementById("themeToggle");
    if (!toggleBtn) return;

    toggleBtn.addEventListener("click", () => {
      const current = document.documentElement.getAttribute("data-theme") || "dark";
      const next = current === "dark" ? "light" : "dark";
      applyTheme(next);
      if (typeof chrome !== "undefined" && chrome.storage?.local) {
        chrome.storage.local.set({ cqTheme: next });
      }
    });
  });
})();
