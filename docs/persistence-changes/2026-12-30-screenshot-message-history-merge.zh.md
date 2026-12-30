---
description: "Joins the optional screenshot coordinate metadata with the community Session V4 message history."
kind: persistence-change
---

# 2026-12-30-screenshot-message-history-merge

[English](2026-12-30-screenshot-message-history-merge.md) | 中文

## 概述

在社区 Session V4 历史中记录排队输入、开发者消息、用户消息及标题请求可携带的截图坐标空间。

## 目录

- [声明](#declaration)
- [兼容性](#compatibility)
- [验证](#verification)
- [开发备注](#dev-note)

<a id="declaration"></a>
## 声明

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
## 兼容性

四个 schema 均与上游截图变更一致。旧版读取器可以忽略可选的 `coordinateSpace` 字段。没有此字段的原有图片引用仍指向相同字节。合并保留社区消息来源和所有历史快照。

<a id="verification"></a>
## 验证

持久化历史校验器检查两个前驱和四个结果摘要，并将每个根的唯一终点与当前清单核对。

<a id="dev-note"></a>
## 开发备注

无。
