---
description: "Joins parallel Session V4 message-source acknowledgements."
kind: persistence-change
---

# 2026-12-16-message-source-history-merge

English | [中文](2026-12-16-message-source-history-merge.zh.md)

## Summary

Joins both Session V4 message-source history tips for queued inputs, developer and user messages, and title requests.

## Table of Contents

- [Declaration](#declaration)
- [Compatibility](#compatibility)
- [Verification](#verification)
- [Dev Note](#dev-note)

<a id="declaration"></a>
## Declaration

```yaml persistence-change
schemaVersion: 1
id: 2026-12-16-message-source-history-merge
baseline: false
changes:
  - root: "event:agent/inbox/spliced"
    previous: "2026-11-25-latest-reminder-source"
    mergedPrevious: ["2026-11-29-alpha3-message-source-merge"]
    after: "bbaf3b547acc57b787877577452902595597d28b2ca824c5efdbe2a3378143ce"
    decision: same-version
  - root: "event:developer/message"
    previous: "2026-11-25-latest-reminder-source"
    mergedPrevious: ["2026-11-29-alpha3-message-source-merge"]
    after: "25e87e1ff1fa7068e6cee2eeb4ad2ed7b11d3b3b6dd37995642069e7118c5905"
    decision: same-version
  - root: "event:session/title-llm-request"
    previous: "2026-11-25-latest-reminder-source"
    mergedPrevious: ["2026-11-29-alpha3-message-source-merge"]
    after: "72bf31bd7313c210b3a33cfcb67eaebc912d6657c828adf841a8e3d5bdb3f825"
    decision: same-version
  - root: "event:user/message"
    previous: "2026-11-25-latest-reminder-source"
    mergedPrevious: ["2026-11-29-alpha3-message-source-merge"]
    after: "a0a395e3c04af9f7587cfeb37edfaa8a3ec83fd8d61b16b23adaf066557d9409"
    decision: same-version
```

<a id="compatibility"></a>
## Compatibility

The four schema digests match the latest-reminder predecessor and the current source inventory. This acknowledgement joins the parallel Alpha 3 history without changing the V4 writer, reader, or historical snapshots.

<a id="verification"></a>
## Verification

The persistence history verifier checks both predecessors, the four after digests, and a unique tip for each root against the current inventory.

<a id="dev-note"></a>
## Dev Note

None.
