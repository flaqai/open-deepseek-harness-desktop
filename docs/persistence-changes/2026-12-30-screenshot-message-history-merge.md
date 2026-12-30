---
description: "Joins the optional screenshot coordinate metadata with the community Session V4 message history."
kind: persistence-change
---

# 2026-12-30-screenshot-message-history-merge

English | [中文](2026-12-30-screenshot-message-history-merge.zh.md)

## Summary

Records the optional screenshot coordinate space for queued inputs, developer and user messages, and title requests in the community Session V4 history.

## Table of Contents

- [Declaration](#declaration)
- [Compatibility](#compatibility)
- [Verification](#verification)
- [Dev Note](#dev-note)

<a id="declaration"></a>
## Declaration

```yaml persistence-change
schemaVersion: 1
id: 2026-12-30-screenshot-message-history-merge
baseline: false
changes:
  - root: "event:agent/inbox/spliced"
    previous: "2026-12-16-browser-screenshot-css-viewport"
    mergedPrevious: ["2026-12-16-message-source-history-merge"]
    after: "064abf4a542493ad90cdd42f52ed034337eea53d31e0fc9e5f07199f5151b409"
    decision: same-version
  - root: "event:developer/message"
    previous: "2026-12-16-browser-screenshot-css-viewport"
    mergedPrevious: ["2026-12-16-message-source-history-merge"]
    after: "2e8625ba2484145038031ef1e70c05298574d4ecd35b80b2974d5ea4888df597"
    decision: same-version
  - root: "event:session/title-llm-request"
    previous: "2026-12-16-browser-screenshot-css-viewport"
    mergedPrevious: ["2026-12-16-message-source-history-merge"]
    after: "934873e3036cb8354cc0677f821b6b61f2bc5d83fb56154bd7a3027a9118986a"
    decision: same-version
  - root: "event:user/message"
    previous: "2026-12-16-browser-screenshot-css-viewport"
    mergedPrevious: ["2026-12-16-message-source-history-merge"]
    after: "41f33aa1ade0e3abfbe9faf9651c900ee02162a549b4d8e9cfaa07835cfd3cec"
    decision: same-version
```

<a id="compatibility"></a>
## Compatibility

The four schemas match the upstream screenshot change. Older readers can ignore the optional `coordinateSpace` field. Existing image references without that field still identify the same bytes. The merge keeps the community message sources and all previous snapshots.

<a id="verification"></a>
## Verification

The persistence history verifier checks both predecessors, the four after digests, and a unique tip for each root against the current inventory.

<a id="dev-note"></a>
## Dev Note

None.
