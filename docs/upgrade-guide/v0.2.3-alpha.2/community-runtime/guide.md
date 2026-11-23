---
kind: upgrade-guide
description: "The community desktop starts its local Harness and retires the experimental Python PTC adapter."
---

# Community Desktop runtime changes

English | [中文](guide.zh.md)

## Change

The community NAS runtime and device pairing are retired. Desktop starts the local Harness. The former NAS keeps its own sessions, workspaces, and configuration. Official Remote Access remains available through the local Harness.

The desktop startup transaction removes the Desktop-managed Python PTC block from the local Web Profile when it can update the Profile safely. Bundled Python, Office skills and document preview remain available.

## Migration

1. Before upgrading a desktop connected to NAS, export the remote conversations you need from the previous version and back up the NAS workspace. Keep the previous server data independently of this upgrade.
2. Start the upgraded desktop and open **Settings → General** to confirm the local data directory. Import only the local data you want to use.
3. If a custom patch declares `@deepseek-ai/dsh-experimental-ptc-runtime-python`, remove that entry from the custom patch before starting the updated Profile. Confirm **Tools & capabilities → Workspace runtime** still lists the Python environment and Office.
