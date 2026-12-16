---
description: "Joins parallel Session V4 message-source acknowledgements."
kind: persistence-change
---

# 2026-12-16-message-source-history-merge

[English](2026-12-16-message-source-history-merge.md) | 中文

## 概述

合并排队输入、开发者消息、用户消息及标题请求的 Session V4 来源历史。

## 目录

- [声明](#declaration)
- [兼容性](#compatibility)
- [验证](#verification)
- [开发备注](#dev-note)

<a id="declaration"></a>
## 声明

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
## 兼容性

四个 schema 摘要均与 latest-reminder 前驱及当前源码清单一致。本记录合并 Alpha 3 的并行历史，V4 读写逻辑和历史快照保持原样。

<a id="verification"></a>
## 验证

持久化历史校验器检查两个前驱和四个结果摘要，并将每个根的唯一终点与当前清单核对。

<a id="dev-note"></a>
## 开发备注

无。
