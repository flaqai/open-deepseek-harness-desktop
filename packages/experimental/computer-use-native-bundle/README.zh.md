---
description: "携带原生 CUA 后端；选择组合包后启用工具，可能需要系统权限。"
kind: "package-bundle"
---

# @deepseek-ai/dsh-computer-use-native-bundle

[English](README.md) | 中文

## 概述

此旧版组合包提供原生 Cua Driver，需要系统权限。桌面版不再预装它。

## 目录

- [使用本包](#use-this-package)
- [理解实现](#understand-the-implementation)
- [进一步探索](#further-exploration)
- [模型体验](#model-experience)
- [已知限制与后续工作](#known-limitations-and-deferred-work)
- [开发备注](#dev-note)

<a id="use-this-package"></a>
## 使用本包

仅供自定义 Profile 使用。请勿与官方电脑操作同时启用。

<a id="understand-the-implementation"></a>
## 理解实现

[`cordis.patch.yml`](cordis.patch.yml) 选择后端，声明依赖携带离线闭包。

<a id="further-exploration"></a>
## 进一步探索

- [后端](../computer-use-cua-driver-native/README.zh.md)

<a id="model-experience"></a>
## 模型体验

### 所选后端的贡献

#### What the model sees

选择组合包后提供 [原生 CUA 后端](../computer-use-cua-driver-native/README.zh.md#model-experience) 的 `cua_driver_native__<tool>` 工具与计算机操作引导。

#### Token effect

所选后端拥有工具定义、引导和返回结果。仅在该后端挂载或其调用产生结果时加入相应 token。

#### KV Cache effect

选择或移除后端会改变工具与引导前缀。保持同一后端可维持前缀稳定；工具结果追加到历史中。

<a id="known-limitations-and-deferred-work"></a>
## 已知限制与后续工作

- 原生 Computer Use 需要支持的平台资源及系统权限。
- 最终离线安装包仍须完成对应平台的打包验收，单元测试不能替代。

<a id="dev-note"></a>
### 开发备注

此层保留可选组合包的安装边界，不将实验后端提升为默认产品服务。
