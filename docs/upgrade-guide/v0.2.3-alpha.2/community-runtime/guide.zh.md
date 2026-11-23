---
kind: upgrade-guide
description: "社区桌面版改为启动本机 Harness，并移除实验性 Python PTC 适配器。"
---

# 社区桌面运行端变更

[English](guide.md) | 中文

## 变更

社区 NAS 运行端和设备配对已移除。桌面版启动本机 Harness。旧 NAS 上的会话、工作区和配置仍留在原服务器。官方远程访问仍可通过本机 Harness 使用。

本机 Web Profile 可以安全更新时，启动事务会移除桌面端生成的 Python PTC 配置块。内置 Python、Office 技能和文档预览继续可用。

## 迁移

1. 升级连接过 NAS 的桌面版之前，从旧版导出需要的远程会话，并备份 NAS 工作区。单独保存旧服务器的数据。
2. 启动新版桌面应用，在**设置 → 通用设置**确认本机数据目录。按需导入要在本机使用的数据。
3. 如果自定义补丁声明了 `@deepseek-ai/dsh-experimental-ptc-runtime-python`，请在启动新版 Profile 前移除该条目。确认**工具与能力 → 工作运行时**仍显示 Python 环境和 Office。
