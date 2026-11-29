---
description: "合并 Session v4 的官方和社区消息来源 schema 历史。"
kind: persistence-change
---

# 2026-11-29-alpha3-message-source-merge

[English](2026-11-29-alpha3-message-source-merge.md) | 中文

## 概述

合并排队输入、开发者消息、用户消息和标题请求的两条已确认消息来源历史。这四个根类型的合并结果与官方 Alpha 3 的源码清单一致。

## 目录

- [声明](#declaration)
- [兼容性](#compatibility)
- [验证](#verification)
- [开发备注](#dev-note)

<a id="declaration"></a>
## 声明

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
## 兼容性

v4 读取器接受由各自功能定义的来源类型，并保留其 JSON 字段。旧社区记录中的用户、重试和历史身份字段仍可读取。旧读取器也能保留 IM 消息、插件引用和待办提醒等新来源的元数据、消息角色和内容。持久化身份字段不会授予运行时权限。两条父记录的快照与会话格式版本均予以保留。

<a id="verification"></a>
## 验证

5 个聚焦测试文件共 116 项测试通过，覆盖普通和压缩日志的 v4 来源读取、旧版收件队列检查点回放、待办提醒组合和插件引用。持久化检查验证每个受影响的根类型均有唯一后继记录。

<a id="dev-note"></a>
## 开发备注

无。
