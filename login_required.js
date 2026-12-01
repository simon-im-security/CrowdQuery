/*
  Title: Login Script for CrowdQuery.
  Description: Handles dynamic login URLs and closes the login tab once Falcon dashboard loads.
  Author: Simon .I
*/

document.addEventListener("DOMContentLoaded", () => {
  chrome.storage.local.get(["baseUrl"], (data) => {
    const baseUrl = data.baseUrl ? data.baseUrl.replace(/\/+$/, "") : "";

    if (baseUrl) {
      const ssoUrl = `${baseUrl}/login/sso`;
      const localUrl = `${baseUrl}/login`;

      const localLoginBtn = document.getElementById("localLogin");
      const ssoLoginBtn = document.getElementById("ssoLogin");

      if (localLoginBtn) localLoginBtn.href = localUrl;
      if (ssoLoginBtn) ssoLoginBtn.href = ssoUrl;
    } else {
      const container = document.querySelector(".container");
      if (!container) return;

      container.innerHTML = `
        <div class="cq-login-head">
          <img src="icons/64.png" alt="CrowdQuery">
          <h1>Base URL Not Set</h1>
        </div>
        <p>Configure your CrowdStrike Falcon Base URL in CrowdQuery settings before signing in.</p>
        <div class="button-group">
          <a href="#" id="settingsLink" class="cq-btn cq-btn-primary local-login">Open Settings</a>
        </div>
      `;

      const settingsLink = document.getElementById("settingsLink");
      if (settingsLink) {
        settingsLink.addEventListener("click", (e) => {
          e.preventDefault();
          chrome.runtime.openOptionsPage();
        });
      }
    }
  });
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === "complete" && tab?.url && tab.url.includes("/dashboards")) {
    chrome.tabs.remove(tabId);
  }
});
