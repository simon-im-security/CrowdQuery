// Title: Popup Script for CrowdQuery
// Description: Manages input, base URL configuration, IOC detection, and time-based detection searches.
// Author: Simon .I

let inputInput,
  detectionTimeInput,
  timeRangeSelect,
  scanButton,
  updateButton,
  copyQueryButton,
  settingsButton,
  recentSearchesContainer,
  iocTypeBadge,
  setNowButton,
  windowPills;

document.addEventListener("DOMContentLoaded", () => {
  inputInput = document.getElementById("inputInput");
  detectionTimeInput = document.getElementById("detectionTimeInput");
  timeRangeSelect = document.getElementById("timeRangeSelect");
  scanButton = document.getElementById("scanButton");
  updateButton = document.getElementById("reloadInvestigationButton");
  copyQueryButton = document.getElementById("copyQueryButton");
  settingsButton = document.getElementById("settingsButton");
  recentSearchesContainer = document.getElementById("recentSearchesContainer");
  iocTypeBadge = document.getElementById("iocTypeBadge");
  setNowButton = document.getElementById("setNowButton");
  windowPills = Array.from(document.querySelectorAll(".cq-pill[data-window]"));

  if (!inputInput || !detectionTimeInput || !scanButton || !updateButton || !timeRangeSelect) {
    console.error("One or more required DOM elements are missing.");
    return;
  }

  loadSettings();

  scanButton.addEventListener("click", executeSearch);
  updateButton.addEventListener("click", updateInvestigationTabs);
  settingsButton.addEventListener("click", () => chrome.runtime.openOptionsPage());

  if (copyQueryButton) {
    copyQueryButton.addEventListener("click", copyExpandedQuery);
  }

  if (setNowButton) {
    setNowButton.addEventListener("click", () => {
      detectionTimeInput.value = formatTimestamp(Date.now());
      if (timeRangeSelect.value === "Select Time Range") {
        timeRangeSelect.value = "3600";
      }
      syncWindowPills();
      saveFields();
    });
  }

  windowPills.forEach((pill) => {
    pill.addEventListener("click", () => {
      const seconds = pill.getAttribute("data-window");
      if (!detectionTimeInput.value.trim()) {
        detectionTimeInput.value = formatTimestamp(Date.now());
      }
      timeRangeSelect.value = seconds;
      syncWindowPills();
      saveFields();
    });
  });

  // Keyboard shortcuts
  inputInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !scanButton.disabled) {
      e.preventDefault();
      executeSearch();
    }
  });

  detectionTimeInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !updateButton.disabled) {
      e.preventDefault();
      updateInvestigationTabs();
    }
  });

  // Live IOC badge + clear detection time when input changes
  inputInput.addEventListener("input", () => {
    updateIocBadge(inputInput.value);
    toggleControls();
  });

  inputInput.addEventListener(
    "input",
    debounce(() => {
      if (inputInput.value.trim()) {
        detectionTimeInput.value = "";
      }
      saveFields();
    }, 300)
  );

  [detectionTimeInput, timeRangeSelect].forEach((el) => {
    el.addEventListener("input", debounce(saveFields, 200));
    el.addEventListener("change", () => {
      syncWindowPills();
      saveFields();
    });
  });

  toggleControls();
});

/**
 * Detect IOC type for quick visual feedback.
 */
function detectIocType(raw) {
  const value = (raw || "").trim();
  if (!value) return null;
  if (/^[a-fA-F0-9]{64}$/.test(value)) return "SHA256";
  if (/^[a-fA-F0-9]{40}$/.test(value)) return "SHA1";
  if (/^[a-fA-F0-9]{32}$/.test(value)) return "MD5";
  if (/^(?:\d{1,3}\.){3}\d{1,3}$/.test(value)) return "IPv4";
  if (/^([0-9a-fA-F]{0,4}:){2,7}[0-9a-fA-F]{0,4}$/.test(value)) return "IPv6";
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return "EMAIL";
  if (/^(?:[a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}$/.test(value)) return "DOMAIN";
  return "HOST";
}

function updateIocBadge(value) {
  if (!iocTypeBadge) return;
  const type = detectIocType(value);
  if (type) {
    iocTypeBadge.textContent = type;
    iocTypeBadge.setAttribute("data-active", "true");
  } else {
    iocTypeBadge.textContent = "AUTO";
    iocTypeBadge.setAttribute("data-active", "false");
  }
}

function syncWindowPills() {
  const current = timeRangeSelect?.value;
  windowPills.forEach((pill) => {
    pill.setAttribute("data-selected", pill.getAttribute("data-window") === current ? "true" : "false");
  });
}

/**
 * Toggle controls based on user input.
 */
function toggleControls() {
  const hasInput = inputInput?.value.trim().length > 0;
  const hasDetectionTime = detectionTimeInput?.value.trim().length > 0;

  try {
    scanButton.disabled = !hasInput;
    if (copyQueryButton) copyQueryButton.disabled = !hasInput;
    updateButton.disabled = !(hasInput && hasDetectionTime);
    timeRangeSelect.disabled = !(hasInput && hasDetectionTime);
  } catch (error) {
    console.error("Error in toggleControls:", error);
  }
}

/**
 * Load saved settings and populate recent searches.
 */
function loadSettings() {
  chrome.storage.local.get(
    ["lastinput", "lastDetectionTime", "lastTimeRange", "inputHistory"],
    (data) => {
      if (!inputInput || !detectionTimeInput || !timeRangeSelect) return;

      inputInput.value = data.lastinput || "";
      detectionTimeInput.value = data.lastDetectionTime || "";
      timeRangeSelect.value = data.lastTimeRange || "Select Time Range";
      updateIocBadge(inputInput.value);
      syncWindowPills();
      updateHistoryDisplay(data.inputHistory || []);
      toggleControls();
    }
  );
}

/**
 * Expand Tab 1 CQL query and copy to clipboard for manual pasting.
 */
function copyExpandedQuery() {
  const input = inputInput.value.trim();
  if (!input) {
    showToast("Enter a hostname or IOC first.", false);
    return;
  }

  chrome.storage.local.get(["tab1"], ({ tab1 }) => {
    if (!tab1) {
      showToast("No Tab 1 query configured. Open Settings to set one.", false);
      return;
    }

    const detectionTime = detectionTimeInput.value.trim();
    const offsetMillis = parseInt(timeRangeSelect.value, 10) * 1000 || 86400000;
    const { startTime, endTime } = detectionTime
      ? parseTimeRange(detectionTime, offsetMillis)
      : { startTime: Date.now() - 7 * 24 * 60 * 60 * 1000, endTime: Date.now() };

    if (!startTime || !endTime) return;

    const expanded = tab1
      .replace(/\$input/g, input)
      .replace(/\$startTime/g, formatTimestamp(startTime))
      .replace(/\$endTime/g, formatTimestamp(endTime))
      .replace(/\$detectionTime/g, detectionTime || "Last 7 Days");

    navigator.clipboard
      .writeText(expanded)
      .then(() => showToast("Copied Tab 1 CQL query to clipboard.", true))
      .catch(() => showToast("Clipboard access denied.", false));
  });
}

/**
 * Update investigation tabs with refreshed URLs based on the last session.
 */
function updateInvestigationTabs() {
  chrome.storage.local.get(
    ["lastInvestigationSession", "tab1", "tab2", "tab3", "baseUrl"],
    (data) => {
      const { baseUrl, tab1, tab2, tab3, lastInvestigationSession } = data;

      if (!baseUrl) {
        showToast("Base URL is not configured. Check Settings.", false);
        return;
      }

      if (!lastInvestigationSession || !lastInvestigationSession.investigationTabIds) {
        showToast("No active investigation tabs found. Launch an investigation first.", false);
        return;
      }

      const { investigationTabIds, input } = lastInvestigationSession;

      if (!input) {
        showToast("No input found in the active session. Launch an investigation first.", false);
        return;
      }

      const detectionTime = detectionTimeInput.value.trim();
      const offsetMillis = parseInt(timeRangeSelect.value, 10) * 1000 || 86400000;
      const { startTime, endTime } = parseTimeRange(detectionTime, offsetMillis);

      if (!startTime || !endTime) {
        showToast("Invalid time range. Unable to update tabs.", false);
        return;
      }

      const formattedDetectionTime = detectionTime
        ? `${new Date(detectionTime).toLocaleString("en-US", {
            month: "short",
            day: "numeric",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
            hour12: false,
          })} (${new Date(detectionTime).toISOString().replace("T", " ").split(".")[0]} UTC)`
        : "No Detection Time";

      saveRecentSearch(input, detectionTime);

      const cleanBaseUrl = baseUrl.replace(/\/+$/, "");
      const investigationUrls = [tab1, tab2, tab3]
        .filter(Boolean)
        .map((query, index) => {
          try {
            const expandedQuery = query
              .replace(/\$input/g, encodeURIComponent(input))
              .replace(/\$startTime/g, encodeURIComponent(formatTimestamp(startTime)))
              .replace(/\$endTime/g, encodeURIComponent(formatTimestamp(endTime)))
              .replace(/\$detectionTime/g, formattedDetectionTime);

            return `${cleanBaseUrl}/investigate/search?query=${encodeURIComponent(
              expandedQuery
            )}&repo=all&start=${startTime}&end=${endTime}`;
          } catch (error) {
            console.error(`Error processing query for Tab ${index + 1}:`, error);
            return null;
          }
        });

      if (investigationUrls.length === 0 || investigationUrls.includes(null)) {
        showToast("No valid queries found. Check Settings.", false);
        return;
      }

      let successCount = 0;

      investigationTabIds.forEach((tabId, index) => {
        const url = investigationUrls[index];
        if (!url) return;

        chrome.tabs.update(tabId, { url }, () => {
          if (chrome.runtime.lastError) {
            console.error(`Error updating tab ${tabId}: ${chrome.runtime.lastError.message}`);
          } else {
            successCount++;
          }

          if (index === investigationTabIds.length - 1) {
            if (successCount > 0) {
              showToast(`Updated ${successCount} investigation tab(s).`, true);
            } else {
              showToast("Could not update tabs (they may have been closed).", false);
            }
          }
        });
      });
    }
  );
}

/**
 * Execute search for detections or investigations.
 */
function executeSearch() {
  const input = inputInput.value.trim();

  if (!input) {
    showToast("Please enter a hostname or IOC first.", false);
    return;
  }

  const endTime = Date.now();
  const startTime = endTime - 7 * 24 * 60 * 60 * 1000;
  const selectedType = "hostname";

  chrome.storage.local.get(["baseUrl", "tab1", "tab2", "tab3"], (config) => {
    const { baseUrl, tab1, tab2, tab3 } = config;

    if (!baseUrl) {
      showToast("Base URL is not configured. Check Settings.", false);
      return;
    }

    const cleanBaseUrl = baseUrl.replace(/\/+$/, "");
    const primaryUrl = `${cleanBaseUrl}/activity-v2/detections?filter=hostname%3A%27${encodeURIComponent(
      input
    )}%27&pageSize=200&start=${startTime}&end=${endTime}`;

    const investigationUrls = [tab1, tab2, tab3]
      .filter(Boolean)
      .map((query) => {
        return `${cleanBaseUrl}/investigate/search?query=${encodeURIComponent(
          query
            .replace(/\$input/g, input)
            .replace(/\$startTime/g, new Date(startTime).toISOString())
            .replace(/\$endTime/g, new Date(endTime).toISOString())
            .replace(/\$detectionTime/g, "Last 7 Days")
        )}&repo=all&start=${startTime}&end=${endTime}`;
      });

    chrome.storage.local.set({
      lastSearchUrls: {
        primaryUrl,
        investigationUrls,
      },
      lastInvestigationSession: {
        input,
        selectedType,
        primaryUrl,
        investigationUrls,
        startTime,
        endTime,
      },
    });

    saveRecentSearch(input, null);

    chrome.runtime.sendMessage(
      {
        action: "checkAndOpenTabs",
        input,
        selectedType,
        start: startTime,
        end: endTime,
        primaryUrl,
        investigationUrls,
      },
      (response) => {
        if (chrome.runtime.lastError) {
          console.error("Message Error:", chrome.runtime.lastError.message);
          showToast("Extension background worker did not respond.", false);
        } else if (response?.success) {
          showToast(`Investigation launched for ${input}`, true);
        } else {
          showToast(response?.message || "Failed to open search tabs. Check settings.", false);
        }
      }
    );
  });
}

/**
 * Parse time range from detection time input.
 */
function parseTimeRange(input, offsetMillis = 86400000) {
  if (!input) {
    const now = Date.now();
    return { startTime: now - offsetMillis, endTime: now + offsetMillis };
  }

  try {
    const detectionTime = new Date(input).getTime();
    if (isNaN(detectionTime)) {
      showToast("Invalid detection time format. Try e.g. 2026-01-15 14:30:00 UTC.", false);
      return { startTime: null, endTime: null };
    }
    return { startTime: detectionTime - offsetMillis, endTime: detectionTime + offsetMillis };
  } catch (error) {
    console.error("Error parsing detection time:", error);
    return { startTime: Date.now() - offsetMillis, endTime: Date.now() + offsetMillis };
  }
}

/**
 * Format timestamp in readable UTC.
 */
function formatTimestamp(timestamp) {
  return new Date(timestamp).toISOString().replace("T", " ").split(".")[0] + " UTC";
}

/**
 * Save the input, detection time, and time range fields.
 */
function saveFields() {
  chrome.storage.local.set({
    lastinput: inputInput.value.trim(),
    lastDetectionTime: detectionTimeInput.value.trim(),
    lastTimeRange: timeRangeSelect.value,
  });

  toggleControls();
}

/**
 * Save the input to recent searches and update the display.
 */
function saveRecentSearch(input, detectionTime) {
  const timestamp = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  let formattedDetectionTime = "Last 7 Days";

  if (detectionTime) {
    const parsedDate = new Date(detectionTime.trim());
    formattedDetectionTime = !isNaN(parsedDate.getTime())
      ? formatTimestamp(parsedDate.getTime())
      : detectionTime.trim();
  }

  chrome.storage.local.get("inputHistory", (data) => {
    const history = data.inputHistory || [];
    const newEntry = { input, detectionTime: formattedDetectionTime, timestamp };
    const updatedHistory = [
      newEntry,
      ...history.filter(
        (item) => item.input !== input || item.detectionTime !== formattedDetectionTime
      ),
    ].slice(0, 10);

    chrome.storage.local.set({ inputHistory: updatedHistory }, () => {
      updateHistoryDisplay(updatedHistory);
    });
  });
}

/**
 * Update the recent searches display using safe DOM APIs.
 */
function updateHistoryDisplay(history) {
  recentSearchesContainer.textContent = "";

  const head = document.createElement("div");
  head.className = "cq-section-head";

  const title = document.createElement("h3");
  title.className = "cq-section-title";
  title.textContent = "Recent";
  head.appendChild(title);

  if (history.length > 0) {
    const clearBtn = document.createElement("button");
    clearBtn.type = "button";
    clearBtn.className = "cq-pill";
    clearBtn.textContent = "Clear";
    clearBtn.addEventListener("click", () => {
      chrome.storage.local.set({ inputHistory: [] }, () => updateHistoryDisplay([]));
    });
    head.appendChild(clearBtn);
  }

  recentSearchesContainer.appendChild(head);

  if (!history.length) {
    const empty = document.createElement("p");
    empty.className = "cq-empty";
    empty.textContent = "No recent searches yet.";
    recentSearchesContainer.appendChild(empty);
    return;
  }

  const list = document.createElement("div");
  list.className = "cq-history-list";

  history.forEach(({ input, detectionTime, timestamp }) => {
    const item = document.createElement("div");
    item.className = "cq-history-item";

    const main = document.createElement("div");
    main.className = "cq-history-main";

    const link = document.createElement("a");
    link.href = "#";
    link.className = "history-link";
    link.textContent = input;
    link.addEventListener("click", (e) => {
      e.preventDefault();
      inputInput.value = input;
      detectionTimeInput.value = detectionTime === "Last 7 Days" ? "" : detectionTime;
      updateIocBadge(input);
      saveFields();
      showToast(`Loaded ${input}`, true);
    });

    const meta = document.createElement("span");
    meta.className = "cq-history-meta";
    meta.textContent = detectionTime || "Last 7 Days";

    main.appendChild(link);
    main.appendChild(meta);

    const time = document.createElement("span");
    time.className = "cq-history-time";
    time.textContent = timestamp || "";

    item.appendChild(main);
    item.appendChild(time);
    list.appendChild(item);
  });

  recentSearchesContainer.appendChild(list);
}

/**
 * Display a subtle bottom toast notification.
 */
function showToast(message, isSuccess = true) {
  const existingToast = document.getElementById("popupToast");
  if (existingToast) existingToast.remove();

  const toast = document.createElement("div");
  toast.id = "popupToast";
  toast.className = "cq-toast";
  toast.setAttribute("data-type", isSuccess ? "success" : "error");
  toast.textContent = message;

  document.body.appendChild(toast);

  requestAnimationFrame(() => toast.setAttribute("data-visible", "true"));

  setTimeout(() => {
    toast.setAttribute("data-visible", "false");
    setTimeout(() => toast.remove(), 220);
  }, 3200);
}

/**
 * Utility to debounce frequent function calls.
 */
function debounce(func, delay) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => func(...args), delay);
  };
}
