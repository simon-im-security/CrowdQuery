// Title: Settings Script for CrowdQuery
// Description: Manages base URL, CQL presets, and JSON import/export.
// Author: Simon .I

document.addEventListener("DOMContentLoaded", () => {
  const baseUrlInput = document.getElementById("baseUrl");
  const tab1Input = document.getElementById("searchTab1");
  const tab2Input = document.getElementById("searchTab2");
  const tab3Input = document.getElementById("searchTab3");
  const saveButton = document.getElementById("saveSettings");
  const resetButton = document.getElementById("resetDefaults");
  const exportButton = document.getElementById("exportSettings");
  const importButton = document.getElementById("importSettings");
  const importFileInput = document.getElementById("importFileInput");
  const baseUrlError = document.getElementById("baseUrlError");

  const defaultSettings = {
    baseUrl: "https://falcon.us-2.crowdstrike.com",

    tab1: `// Commands for $input - $detectionTime

// Substitutes the input hostname dynamically from the extension
$input

// Filters for events where a command line was executed
| CommandLine=*

// Displays only the selected fields with a maximum of 10,000 rows
| table([
  @timestamp,             // Timestamp of the event
  UserName,               // The user who executed the process
  RawProcessId,           // The process ID assigned by the OS
  CommandLine,            // Full command line used to launch the process
  ImageFileName,          // Actual binary path that was executed
  MD5HashData,            // MD5 hash of the executable
  TargetFileName,         // File targeted by the command (e.g., opened, written)
  TargetDirectoryName,    // Directory path involved in the file operation
  SourceFileName          // File or path the action originated from (e.g., for copies)
], limit=10000)

// Sorts the results by timestamp, showing the most recent events first
| sort(@timestamp, order=desc, limit=10000)`,

    tab2: `// Scripts on $input - $detectionTime

// Filters relevant script control events associated with the input
(#event_simpleName = * or #ecs.version = *) 
| (#event_simpleName = "ScriptControlDetectInfo" and "$input") 
  or (#event_simpleName = "ScriptControlScanInfo" and "$input") 
  or (#event_simpleName = "ScriptControlBlocked" and "$input") 
  or (#event_simpleName = "ScriptControlDotNetMetadata" and "$input") 
  or (#event_simpleName = "ScriptControlErrorEvent" and "$input") 
  or (#event_simpleName = "ScriptControlScan Telemetry" and "$input") 
  or (#event_simpleName = "ScriptFileContentsDetectInfo" and "$input") 
  or (#event_simpleName = "ScriptFileWrittenInfo" and "$input") 

// Limits results to the most recent 1000 matching events
| tail(1000)

// Selects relevant script-related fields for analysis
| table([
  @timestamp,                 // Event timestamp
  ScriptContent,              // The actual content of the script
  ScriptContentBytes,         // Encoded form of the script content
  ScriptContentCodePage,      // Encoding/character set used
  ScriptContentName,          // Script name or source filename
  ScriptContentScanId,        // Unique scan ID associated with script
  ScriptContentSource,        // Where the script was loaded from (e.g., file, memory)
  ScriptControlErrorCode,     // Error code if the script failed to execute
  ScriptEngineInvocationCount,// How many times the script engine was invoked
  ScriptingLanguageId,        // Language identifier (e.g., VBScript, PowerShell)
  ScriptModuleName            // Name of the module that triggered or ran the script
])`,

    tab3: `// Network Connections for $input - $detectionTime
$input

#repo=base_sensor #event_simpleName=NetworkConnectIP4
| in(ComputerName, values=["$input"], ignoreCase=true)
| rename([
  [RemoteAddressIP4, remoteAddressIp4],
  [ComputerName, computerName],
  [LocalPort, localPort],
  [RemotePort, remotePort]
])
| remoteAddressIp4 = *
| remoteAddressIp4 != "127.0.0.1"
| !in(remoteAddressIp4, values=[NONE])

// Join with ProcessRollup2 to get filename, commandLine, hash
| join({
  #repo=base_sensor
  | in(#event_simpleName, values=[ProcessRollup2, SyntheticProcessRollup2])
  | in(ComputerName, values=["$input"], ignoreCase=true)

  | join({
    #repo=base_sensor #event_simpleName=NetworkConnectIP4
    | in(ComputerName, values=["$input"], ignoreCase=true)
    | rename([[RemoteAddressIP4, remoteAddressIp4]])
    | remoteAddressIp4 = *
    | remoteAddressIp4 != "127.0.0.1"
    | !in(remoteAddressIp4, values=[NONE])
  }, field=TargetProcessId, key=ContextProcessId, limit=200000)
}, field=ContextProcessId, key=TargetProcessId, include=[
  FileName,
  MD5HashData,
  CommandLine
], mode=left)

| rename([
  [FileName, filename],
  [CommandLine, commandLine],
  [MD5HashData, md5HashData]
])

| filename =~ wildcard(*, ignoreCase=true, includeEverythingOnAsterisk=true)
| !in(filename, values=[NONE], ignoreCase=true)

// Final cleaned output
| table([
  @timestamp,
  computerName,
  remoteAddressIp4,
  localPort,
  remotePort,
  filename,
  commandLine,
  md5HashData
], limit=20000)`,
  };

  function populateForm(data) {
    baseUrlInput.value = data.baseUrl || defaultSettings.baseUrl;
    tab1Input.value = data.tab1 || defaultSettings.tab1;
    tab2Input.value = data.tab2 || defaultSettings.tab2;
    tab3Input.value = data.tab3 || defaultSettings.tab3;
  }

  function loadSettings() {
    chrome.storage.local.get(["baseUrl", "tab1", "tab2", "tab3"], (data) => {
      populateForm(data);
      if (!data.baseUrl && !data.tab1 && !data.tab2 && !data.tab3) {
        applyDefaults(false);
      }
    });
  }

  function saveSettings() {
    const rawBaseUrl = baseUrlInput.value.trim().replace(/\/+$/, "");
    const tab1 = tab1Input.value.trim();
    const tab2 = tab2Input.value.trim();
    const tab3 = tab3Input.value.trim();

    if (!validateBaseUrl(rawBaseUrl)) {
      showModal("Invalid base URL. Check the format and try again.", false);
      return;
    }

    const settings = {
      baseUrl: rawBaseUrl,
      tab1: validateQuery(tab1, "Tab 1"),
      tab2: validateQuery(tab2, "Tab 2"),
      tab3: validateQuery(tab3, "Tab 3"),
    };

    if (!settings.tab1 || !settings.tab2 || !settings.tab3) {
      return;
    }

    baseUrlInput.value = rawBaseUrl;
    chrome.storage.local.set(settings, () => {
      showModal("Settings saved.", true);
    });
  }

  function applyDefaults(notify = true) {
    populateForm(defaultSettings);
    chrome.storage.local.set(defaultSettings, () => {
      if (notify) showModal("Default queries restored.", true);
    });
  }

  function exportSettings() {
    const payload = {
      version: 1,
      baseUrl: baseUrlInput.value.trim().replace(/\/+$/, ""),
      tab1: tab1Input.value,
      tab2: tab2Input.value,
      tab3: tab3Input.value,
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "crowdquery-presets.json";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showModal("Exported presets to crowdquery-presets.json.", true);
  }

  function handleImportFile(event) {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || "{}"));
        if (!parsed.baseUrl || !parsed.tab1 || !parsed.tab2 || !parsed.tab3) {
          showModal("Invalid preset file: missing baseUrl or tab queries.", false);
          return;
        }
        populateForm(parsed);
        saveSettings();
      } catch {
        showModal("Could not parse JSON file.", false);
      } finally {
        importFileInput.value = "";
      }
    };
    reader.readAsText(file);
  }

  function validateBaseUrl(url) {
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
        throw new Error("Unsupported protocol");
      }
      baseUrlError.style.display = "none";
      return true;
    } catch {
      baseUrlError.style.display = "block";
      baseUrlError.textContent = "Please enter a valid https:// URL.";
      return false;
    }
  }

  function validateQuery(query, tabName) {
    if (!query) {
      showModal(`${tabName} query cannot be empty.`, false);
      return "";
    }
    if (!query.includes("$input")) {
      showModal(`${tabName} query must include the $input placeholder.`, false);
      return "";
    }
    return query;
  }

  function showModal(message, success = true) {
    const existingModal = document.getElementById("settingsModal");
    if (existingModal) existingModal.remove();

    const modal = document.createElement("div");
    modal.id = "settingsModal";
    modal.className = "cq-toast";
    modal.setAttribute("data-type", success ? "success" : "error");
    modal.textContent = message;

    document.body.appendChild(modal);
    requestAnimationFrame(() => modal.setAttribute("data-visible", "true"));

    setTimeout(() => {
      modal.setAttribute("data-visible", "false");
      setTimeout(() => modal.remove(), 220);
    }, 3500);
  }

  saveButton.addEventListener("click", saveSettings);

  if (resetButton) {
    resetButton.addEventListener("click", () => applyDefaults(true));
  }

  if (exportButton) {
    exportButton.addEventListener("click", exportSettings);
  }

  if (importButton && importFileInput) {
    importButton.addEventListener("click", () => importFileInput.click());
    importFileInput.addEventListener("change", handleImportFile);
  }

  loadSettings();
});
