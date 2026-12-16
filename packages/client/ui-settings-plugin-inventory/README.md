---
description: "Tool setup, plugin recovery, and compatibility diagnostics for Community Desktop."
kind: "package-reference"
---

# @deepseek-ai/dsh-client-ui-settings-plugin-inventory

English | [中文](README.zh.md)

Tools and capabilities, plugin restore, and diagnostics register their own navigation icons through `settings.section.icon`.

## Summary

This plugin contributes Tools & capabilities, Plugin restore, and Diagnostics to Settings, plus a discovery entry for new conversations. Diagnostics reads the Host plugin inventory and dependency health. Desktop also supplies snapshots, startup degradation records, and recovery actions.

## Table of Contents

- [Use this package](#use-this-package)
- [Understand the implementation](#understand-the-implementation)
- [Further Exploration](#further-exploration)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

-----

<a id="use-this-package"></a>
## Use this package

Locally supplied Native Computer Use displays **Enable now** on its card and Native confirmation button, is reported as preinstalled and configured without package installation only after explicit user activation. Its presence does not start a service or request operating-system permissions. The MCP provider remains a separate download. Download averages count preinstalled choices as zero additional bytes.

Browser Use reports locally supplied Playwright and Chrome DevTools backends as preinstalled. Selecting one only configures and enables it; it does not run npm installation. Attach mode requires an explicit debugging endpoint. A missing local Chrome/Chromium is reported visibly without downloading a browser.

Open **Diagnostics** to inspect load, quarantine, and dependency health records. Use **Plugin restore** to reinstall selected plugins from an import. The separate Plugins page manages the ordinary plugin inventory.

The separate **Tools & capabilities** section puts the experimental Browser Use, Computer Use, and Auto review cards first, followed by external product connections. Both groups use the same two-column grid and collapse to one column in a narrow settings panel. Browser Use exposes the Playwright MCP, Chrome DevTools MCP, and Stagehand choices plus isolated-launch or existing-browser attachment guidance; Computer Use exposes Cua Driver Native and MCP choices and names the operating-system permission boundary. The setup dialog resolves the current choice to a reviewed, exact-version provider and configures preinstalled choices directly or downloads other choices through the controlled installer, with terminal output, progress, pause, and stop controls on the card. Visible isolated Playwright/DevTools detects and reuses an installed system Chrome or Chromium executable with an isolated profile rather than downloading Chrome for Testing. These recipes configure the shared service in a guarded, restart-applied Profile composition. Existing-browser attachment requires a debugging endpoint and Stagehand requires model credentials, so the UI does not claim that a restart alone enables them. Auto review uses the same controlled installer and remains current-session-only after activation.

A failed installation with pending pnpm build permissions offers **Allow these scripts and retry**. The action displays the exact package names and persistent permission scope, then retries the original package spec and activation choice. One click approves the entire displayed group, which can include pending packages from earlier attempts. Closing the page grants no permission.

Local Desktop automatically enables preinstalled Playwright when a local browser is available and no browser preference has been recorded. Explicit backend choices and disabled configurations remain unchanged; other capabilities remain opt-in. MCP services retain their Session-owned lifecycle.

Capability cards show audited, uncached npm archive download estimates on the left of their actions; multi-provider cards average their provider measurements, and provider options show individual estimates. Ranges cover supported systems; missing measurements stay unknown, and additional unmeasured downloads use a lower-bound mark and a visible warning. Existing dependencies and caches can reduce actual transfers. Linux estimates target glibc. Refresh measurements with `pnpm exec tsx scripts/generate-capability-download-sizes.ts`; `--check` validates their installation targets without network access.

-----

<a id="understand-the-implementation"></a>
## Understand the implementation

<details>
<summary>Implementation internals — click to expand</summary>

Settings pages register through `settings.section`, with icons through `settings.section.icon`. Diagnostics reads the Host inventory when it mounts. Preset installation, restoration and dependency repair use the controlled desktop transaction or the corresponding Host operation. The global quarantine notice checks once on mount and refreshes on a host reconnect or a plugin change. Hidden windows defer pending checks until visible. Idle windows never poll the inventory.

</details>

-----

<a id="further-exploration"></a>
## Further Exploration

- [ui-settings](../ui-settings/README.md) provides the Settings extension points.
- [plugin-inventory](../../host/plugin-inventory/README.md) supplies Host inventory and dependency health.

-----

<a id="model-experience"></a>
## Model Experience

None, as the package is a browser-side inventory projection that registers nothing model-facing.

#### KV Cache effect

None; this package neither assembles nor sends a provider request.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>


- Desktop snapshots, imported plugin restoration and startup diagnostics require the Desktop bridge. Browser pages can use Host-provided diagnostics.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

None.

</details>
