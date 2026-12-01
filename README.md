```text
  ▄▀▀ █▀▄ ▄▀▄ █   █ █▀▄ ▄▀▄ █ █ █▀▀ █▀▄ █ █
  █   █▀▄ █ █ █ █ █ █ █ █ █ █ █ █▀  █▀▄  █    CrowdStrike Falcon Investigation Helper
  ▀▀▀ ▀ ▀  ▀   ▀ ▀  ▀▀   ▀▀▄ ▀  ▀▀▀ ▀ ▀  ▀    Chrome MV3 · Multi-Tab CQL · Time Pivot
```

![Platform](https://img.shields.io/badge/platform-Chrome%20%7C%20Edge%20(MV3)-1F6FEB?style=flat-square)
![Target](https://img.shields.io/badge/console-CrowdStrike%20Falcon-E02424?style=flat-square)
![Storage](https://img.shields.io/badge/data-100%25%20Local%20Browser-2EA043?style=flat-square)
![Shortcut](https://img.shields.io/badge/shortcut-Ctrl%2BShift%2BY-8957E5?style=flat-square)

## The Problem

Triaging a CrowdStrike Falcon alert means repeating the same tab-juggling loop every time: open Detections for the host, open Event Search for process/command-line activity, open another tab for Script Control telemetry, open a third for Network Connections, then manually adjust the time window across every single tab once you find the exact detection timestamp.

> [!IMPORTANT]
> `CrowdQuery` turns that whole triage loop into one shortcut (`Ctrl+Shift+Y`). Enter a hostname or IOC once to launch your Falcon Detections view plus three pre-built CQL investigation tabs, then pivot all three tabs to a tight `±15m` to `±7d` window around the detection time in one click.

## What it does

| Feature | How it helps during triage |
|---|---|
| **One-click 4-tab launch** | Opens the Falcon Detections page (7-day lookback) alongside 3 customizable Event Search / Next-Gen SIEM CQL tabs in one go |
| **Live time-window pivot (`Update Tabs`)** | Paste a detection timestamp (or click **Now**), pick a quick window (`±15m`, `±1h`, `±6h`, `±24h`, `±7d`), and reload the existing investigation tabs in place without opening duplicates |
| **Auto IOC type badge** | Automatically identifies `HOST`, `IPv4`, `IPv6`, `MD5`, `SHA1`, `SHA256`, `DOMAIN`, or `EMAIL` as you type |
| **Copy CQL** | Expands your Tab 1 query with `$input`, `$detectionTime`, `$startTime`, and `$endTime` and copies it straight to your clipboard |
| **Session-aware login helper** | Checks for an active Falcon session before opening tabs; if expired, opens a clean SSO / Local Login prompt and closes itself automatically once you reach the Falcon dashboard |
| **Export / Import JSON presets** | Share custom CQL query packs across your SOC team or back up your setup from the Settings page |

## Default investigation tabs

| Tab | View | Purpose |
|---|---|---|
| **Primary** | Falcon Detections (`/activity-v2/detections`) | Filtered to the target hostname over the last 7 days |
| **Tab 1** | Commands & Process Activity (CQL) | Command lines, parent/child process details, binary paths, MD5 hashes, and file operations |
| **Tab 2** | Script Control (CQL) | PowerShell, VBScript, and .NET script execution telemetry (`ScriptControl*` / `ScriptFile*`) |
| **Tab 3** | Network Connections (CQL) | `NetworkConnectIP4` joined with `ProcessRollup2` to map remote IPs/ports back to binary, command line, and hash |

All three CQL tabs are fully editable in **Settings** and support `$input`, `$detectionTime`, `$startTime`, and `$endTime` placeholders.

## Typical analyst flow

```diff
1. Press Ctrl+Shift+Y -> enter hostname (e.g. WKSTN-042) -> press Enter
+  Opens Falcon Detections + 3 CQL investigation tabs (last 7 days)

2. Spot the alert timestamp in Falcon -> paste into Detection Time -> click ±1h -> Update Tabs
+  Reloads all 3 investigation tabs in place around the exact detection window

3. Need to paste into a ticket or another search?
+  Click Copy CQL to copy the expanded Tab 1 query straight to clipboard
```

## Install (Load Unpacked)

> [!NOTE]
> Works in Google Chrome, Brave, Arc, and Microsoft Edge (Chromium Manifest V3).

1. Clone or download this repository.
2. Open `chrome://extensions` in your browser.
3. Enable **Developer mode** (top right).
4. Click **Load unpacked** and select the `CrowdQuery` folder.
5. Pin **CrowdQuery** to your toolbar, click the gear icon, and set your **Falcon Base URL** (e.g. `https://falcon.us-2.crowdstrike.com`, `us-1`, `eu-1`, or `gov`).

## Privacy & permissions

- **100% local**: Your base URL, custom CQL queries, theme preference, and recent search history stay inside `chrome.storage.local`. Nothing is sent to third-party servers.
- **Scoped host access**: Host permissions are restricted to `*://*.crowdstrike.com/*` only.
- **No exposed extension internals**: No `<all_urls>` web-accessible resources.
