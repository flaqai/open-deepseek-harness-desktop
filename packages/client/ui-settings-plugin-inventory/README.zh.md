---
description: "社区桌面版的工具配置、插件恢复与兼容性诊断。"
kind: "package-reference"
---

# @deepseek-ai/dsh-client-ui-settings-plugin-inventory

[English](README.md) | 中文

工具与能力、插件恢复及诊断通过 `settings.section.icon` 注册各自的导航图标。

## 概述

本插件提供「工具与能力」「插件恢复」及「诊断」三个设置入口，并在新会话页提供插件发现。诊断调用 Host 的插件清单和依赖健康接口。桌面端还提供快照、启动降级记录及恢复操作。

## 目录

- [使用本包](#use-this-package)
- [理解实现](#understand-the-implementation)
- [进一步探索](#further-exploration)
- [模型体验](#model-experience)
- [已知限制与延期工作](#known-limitations-and-deferred-work)
- [开发备注](#dev-note)

-----

<a id="use-this-package"></a>
## 使用本包

本地提供的 Native Computer Use 标为已预装，卡片及 Native 确认按钮显示「立即启用」，只有用户显式启用时才执行配置，不安装依赖。仅预装不会启动服务或请求操作系统权限。MCP 后端仍需单独下载；平均下载量把已预装选项按零新增字节计算。

Browser Use 将本地提供的 Playwright 与 Chrome DevTools 标为已预装。选择后仅配置并启用，不运行 npm 安装。连接现有浏览器必须填写调试地址；本机缺少 Chrome／Chromium 时显示明确提示，不下载浏览器。

打开**诊断**可检查加载、隔离和依赖健康记录。通过**插件恢复**选择要从导入记录重新安装的插件。普通插件管理由独立的插件页面负责。

独立的「**工具与能力**」分区会先展示 Browser Use、Computer Use 与 Auto review，再展示外部产品连接。上下两组共用同一套双栏网格，窄设置面板中统一收成单栏。Browser Use 提供 Playwright MCP、Chrome DevTools MCP、Stagehand，以及隔离启动或连接现有浏览器的说明；Computer Use 提供 Cua Driver Native、MCP 选择，并明确操作系统权限边界。配置弹窗会把当前选择解析为经过审核的固定版本 Provider，预装项直接配置，其余项通过受控安装器下载，并在卡片中提供终端输出、进度、暂停与停止。可见的隔离 Playwright/DevTools 会识别并复用本机已安装的 Chrome 或 Chromium 可执行程序，通过隔离配置运行，不会另外下载 Chrome for Testing；该配方和两种 Computer Use 都会连同共享能力层一起安装，并写进由事务保护、重启后生效的 Profile 组合。连接现有浏览器和 Stagehand 在补齐端点或模型凭据前只下载，不会错误提示“仅重启即可启用”。Auto review 沿用同一受控安装流程，激活后仍只作用于当前会话。

安装失败且存在待审批的 pnpm 构建权限时，页面提供“允许这些脚本并重试”。该操作展示准确包名和持久授权范围，再使用原来的包规格及启用选项重试。一次点击批准整个列表，其中可能包括此前安装留下的待审批包。关闭页面不会授予权限。

本机桌面在已有浏览器且尚未记录浏览器偏好时自动启用预装的 Playwright。明确选择的后端和关闭配置保持不变，其余能力仍按需启用。MCP 服务继续遵循 Session 所有的生命周期。

能力卡片在操作区左侧显示经过核实的无缓存 npm 压缩包下载估算；多后端卡片取后端平均值，各后端选项显示自身估算。范围覆盖支持的系统；缺失数据保持未知，额外下载未测量时显示下限标记和可见提示。已有依赖及缓存可减少实际下载量。Linux 按 glibc 统计。运行 `pnpm exec tsx scripts/generate-capability-download-sizes.ts` 刷新测量，添加 `--check` 可断网校验安装目标。

-----

<a id="understand-the-implementation"></a>
## 理解实现

<details>
<summary>实现细节——点击展开</summary>

设置页通过 `settings.section` 注册，各自的图标通过 `settings.section.icon` 注册。诊断组件挂载后读取 Host 清单。预装、恢复和依赖修复通过桌面事务或 Host 提供的受控入口执行。全局隔离提醒在挂载时检查一次，运行端重连或插件变化时刷新。隐藏窗口会将待处理的检查推迟到窗口可见时。闲置窗口不会轮询插件清单。

</details>

-----

<a id="further-exploration"></a>
## 进一步探索

- [ui-settings](../ui-settings/README.zh.md) 提供设置入口。
- [plugin-inventory](../../host/plugin-inventory/README.zh.md) 提供 Host 清单和依赖健康信息。

-----

<a id="model-experience"></a>
## 模型体验

无。该包是浏览器端清单投影，不注册任何面向模型的内容。

#### KV Cache 影响

无；该包既不组装也不发送提供方请求。

## 已知限制与延期工作

<a id="known-limitations-and-deferred-work"></a>


- 桌面快照、导入恢复和启动诊断需要桌面桥接能力。浏览器页面可使用 Host 提供的诊断接口。

<a id="dev-note"></a>
### 开发备注

<details>
<summary>维护者的工作上下文——点击展开</summary>

无。

</details>
