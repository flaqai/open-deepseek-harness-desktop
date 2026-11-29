---
description: "Joins the official message-source schema history with the community history for Session v4."
kind: persistence-change
---

# 2026-11-29-alpha3-message-source-merge

English | [中文](2026-11-29-alpha3-message-source-merge.zh.md)

## Summary

Join the two acknowledged message-source histories for queued inputs, developer and user messages, and title requests. The resulting schema matches the official Alpha 3 source inventory for these four roots.

## Table of Contents

- [Declaration](#declaration)
- [Compatibility](#compatibility)
- [Verification](#verification)
- [Dev Note](#dev-note)

<a id="declaration"></a>
## Declaration

```yaml persistence-change
schemaVersion: 1
id: 2026-11-29-alpha3-message-source-merge
baseline: false
changes:
  - root: "event:agent/inbox/spliced"
    previous: "2026-11-24-todo-reminder-source"
    mergedPrevious: ["2026-11-12-retry-principal-merge"]
    after: "a6ad7b1b4ecb39b6c2c6ba801bff9d2601e990acf846db7217350fab6d05fea8"
    decision: same-version
  - root: "event:developer/message"
    previous: "2026-11-24-todo-reminder-source"
    mergedPrevious: ["2026-11-12-retry-principal-merge"]
    after: "1fa784dd2338cf16d2641a437ad6f2ae81ad3e2d8e9c8b5f1dd983e1682e2a6f"
    decision: same-version
  - root: "event:session/title-llm-request"
    previous: "2026-11-24-todo-reminder-source"
    mergedPrevious: ["2026-11-12-retry-principal-merge"]
    after: "f2aa1a0423acdb256a598c513fb7bb45d86a13a67080ee34f5dcea6289d7396f"
    decision: same-version
  - root: "event:user/message"
    previous: "2026-11-24-todo-reminder-source"
    mergedPrevious: ["2026-11-12-retry-principal-merge"]
    after: "c234c1ee836693b406782c6dac3abfe3644abc814216ef765ff1bd08682ac1cf"
    decision: same-version
```

<a id="compatibility"></a>
## Compatibility

The v4 reader accepts producer-owned source kinds and retains their JSON fields. Older community records keep their user, retry and historical principal metadata. Older readers can retain newer source kinds such as IM messages, plugin references and Todo reminders as producer metadata, with their message roles and content intact. Stored attribution does not grant runtime authority. Both parent snapshots and the Session format version are preserved.

<a id="verification"></a>
## Verification

Five focused test files passed with 116 tests. They cover v4 source admission in plain and compressed logs, older inbox checkpoint replay, Todo reminder composition, and plugin references. The persistence gate validates a single successor for each affected root.

<a id="dev-note"></a>
## Dev Note

None.
