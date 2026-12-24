import { summarizeFailure } from './failure-summary.ts'
/** Interactive startup and recovery workspace installed by the Desktop preload. */

import type { IpcRenderer } from 'electron'
import type { StartupPluginUpdatePrompt } from './startup-online-plugin-updates.ts'
import type {
  DesktopDataHomeSelectionResult,
  DesktopDataHomeStatus,
  DesktopDataHomeSwitchRequest,
  DesktopDataHomeSwitchResult,
} from './desktop-data-home.ts'
import type { PluginSnapshotRestoreSnapshot, PluginSnapshotSummary } from './plugin-snapshot-manager.ts'
import { runRecoverySourceRepair, type RecoverySourceRepairPlan } from './recovery-source-repair.ts'
import type { RecoveryPluginInventory, RecoveryPluginSource, RecoveryPluginSummary } from './recovery-plugins.ts'
import { desktopDictionary } from './desktop-locale.ts'
import { parseDesktopStartupProgress, type DesktopStartupProgress, type DesktopStartupStage } from './startup-progress.ts'

interface LoadingIpcRenderer extends Pick<IpcRenderer, 'invoke'> {
  on(...args: Parameters<IpcRenderer['on']>): void
  removeListener(...args: Parameters<IpcRenderer['removeListener']>): void
}

type RecoveryPanel = 'plugins' | 'snapshots' | 'directory' | 'diagnostics'

/** Delay before the loading page reveals the slow-start details and log action. */
export const STARTUP_SLOW_PROGRESS_DELAY_MS = 40_000

interface LocalizedFailure {
  readonly zh: readonly [title: string, guidance: string]
  readonly en: readonly [title: string, guidance: string]
}

const recoveryFailures: Readonly<Record<string, LocalizedFailure>> = {
  'desktop.legacy-config-writer': {
    zh: ['其他 Profile 正在修改配置', '另一 Profile 的写入尚未结束，因此共享主目录配置未读取或改写。请等待操作完成后重启；锁无法读取时请导出诊断，不要删除活动写锁。'],
    en: ['Another Profile is modifying configuration', 'Another Profile writer has not finished, so the shared home configuration was not read or rewritten. Restart after that operation finishes; export diagnostics if its lock is unreadable and keep active writer locks intact.'],
  },
  'desktop.legacy-tools-mode': {
    zh: ['旧工具模式需要选择', '配置中的 both 已不受支持。请按下方文件和行标识编辑配置，明确选择 native（直接工具）或 ptc（程序调用），然后重启。原配置未改写；也可切换配置目录。'],
    en: ['Choose a supported tools mode', 'The configured both mode is unsupported. Edit the file and row identified below, choose native for direct tools or ptc for program calls, then restart. Original configuration is preserved; you can also switch data directories.'],
  },
  'desktop.legacy-instruction-home': {
    zh: ['旧指令目录需要确认', 'agent-instructions 的 dshHome 已不再生效。该值无法明确等同当前配置目录，因此原配置被保留。请检查下方文件和行标识，确认指令应跟随当前 DSH_HOME 后删除该字段，或切换配置目录，然后重启。'],
    en: ['Review the legacy instruction directory', 'The agent-instructions dshHome field no longer takes effect. Its value cannot be confirmed equivalent to this data directory, so the original configuration is preserved. Review the file and row below, remove the field after confirming instructions should follow the current DSH_HOME, or switch data directories, then restart.'],
  },
  'desktop.legacy-config-invalid': {
    zh: ['无法安全检查旧配置', '下方配置文件无法安全解析。请检查 YAML、文件权限或符号链接后重启，也可导出诊断或切换配置目录。原文件未改写。'],
    en: ['Legacy configuration could not be inspected', 'The configuration file below could not be parsed safely. Check its YAML, permissions, or symbolic links and restart, or export diagnostics or switch data directories. The original file is preserved.'],
  },
  'session.persistence-corrupt': {
    zh: ['会话日志损坏', '一个历史会话文件无法读取。卸载重装不会删除或修复用户数据；请先导出诊断，再备份会话或切换配置目录。'],
    en: ['Corrupt session log', 'A stored session cannot be read. Reinstalling does not remove or repair user data; export diagnostics, then back up the sessions or switch data directories.'],
  },
  'profile.session-persistence-migration': {
    zh: ['会话存储迁移失败', '旧版会话存储未能安全迁移。原始数据会保留，请导出诊断后再处理会话存储。'],
    en: ['Session storage migration failed', 'Legacy session storage could not be migrated safely. The source data is preserved; export diagnostics before changing session storage.'],
  },
  'profile.module-resolution': {
    zh: ['插件或 Bundle 文件缺失', '某个插件依赖无法从当前 Profile 解析。可在插件管理中禁用对应外部插件，或回退到可用的插件快照。'],
    en: ['Plugin or Bundle file is missing', 'A plugin dependency cannot be resolved from this Profile. Disable the affected external plugin or restore a known-good plugin snapshot.'],
  },
  'profile.module-fallback-lock-busy': {
    zh: ['共享依赖写锁未释放', 'Profile 的共享依赖目录仍有写锁。下方会显示持锁 PID；只有系统确认该进程已死亡后，才允许清理这一处锁并重试。'],
    en: ['Shared dependency writer lock was not released', 'The Profile shared-dependency directory is still locked. The owning PID is shown below; this one lock can be removed only after the operating system confirms that process is dead.'],
  },
  'loader.dependency-unavailable': {
    zh: ['插件依赖不可用', '插件声明的运行依赖没有加载成功。请优先禁用相关插件或恢复插件快照。'],
    en: ['Plugin dependency unavailable', 'A runtime dependency required by a plugin did not load. Disable the affected plugin or restore a plugin snapshot first.'],
  },
  'loader.duplicate-entry': {
    zh: ['插件功能与现有功能重名', '两个 Bundle 注册了相同的 Loader 入口。通常需要禁用较旧的第三方增强插件，再重新启动。'],
    en: ['Plugin feature duplicates an existing feature', 'Two Bundles registered the same Loader entry. Usually the older third-party enhancement should be disabled before restarting.'],
  },
  'loader.duplicate-registration': {
    zh: ['插件重复注册服务', '多个插件注册了同一个服务、路由或配置项。请禁用最近安装或被标记异常的插件。'],
    en: ['Plugin registration conflict', 'Multiple plugins registered the same service, route, or setting. Disable the recently installed or flagged plugin.'],
  },
  'loader.unresolved-injection': {
    zh: ['插件所需服务未就绪', '插件一直在等待不存在或未启动的服务。请检查对应插件版本及其依赖。'],
    en: ['Required plugin service did not become ready', 'A plugin is waiting for a service that is missing or did not start. Check the affected plugin version and dependencies.'],
  },
  'loader.lifecycle-failed': {
    zh: ['插件启动失败', '插件在导入或激活阶段抛出错误。可禁用被标记的插件，或恢复到上一个可用快照。'],
    en: ['Plugin failed to start', 'A plugin failed while importing or activating. Disable the flagged plugin or restore the last known-good snapshot.'],
  },
  'loader.rollback-failed': {
    zh: ['插件回滚未完成', '插件启动失败后的清理也未能完成。请不要反复重试，先导出诊断并恢复插件快照。'],
    en: ['Plugin rollback did not complete', 'Cleanup after a plugin startup failure also failed. Do not repeatedly retry; export diagnostics and restore a plugin snapshot.'],
  },
  'profile.immutable-agent-input-mutation': {
    zh: ['插件修改了只读消息', '外部插件尝试修改新版 Harness 的只读 Agent 输入。请禁用不兼容插件并等待其适配当前版本。'],
    en: ['Plugin modified read-only agent input', 'An external plugin tried to mutate read-only Agent input in the current Harness. Disable the incompatible plugin until it is updated.'],
  },
  'profile.session-api-incompatible': {
    zh: ['插件使用了旧版会话接口', '外部插件仍依赖已经变更的 Session API。请禁用或升级对应插件。'],
    en: ['Plugin uses an obsolete Session API', 'An external plugin still depends on a changed Session API. Disable or update the affected plugin.'],
  },
  'profile.host-version-incompatible': {
    zh: ['插件与当前 Harness 版本不兼容', '插件声明的 Host 版本范围不包含当前版本。请升级、降级或禁用该插件。'],
    en: ['Plugin is incompatible with this Harness version', 'The plugin Host range does not include this version. Update, downgrade, or disable the plugin.'],
  },
  'profile.host-dependency-conflict': {
    zh: ['插件核心依赖冲突', '插件要求了与当前 Host 不兼容的核心依赖版本。请恢复插件快照或禁用冲突插件。'],
    en: ['Plugin host dependency conflict', 'A plugin requires a core dependency version incompatible with the current Host. Restore a snapshot or disable the conflicting plugin.'],
  },
  'profile.bundle-invalid': {
    zh: ['插件 Bundle 声明无效', '插件包结构或 Bundle 配置不符合当前格式。请禁用该插件或联系插件作者。'],
    en: ['Invalid plugin Bundle declaration', 'The plugin package structure or Bundle declaration is invalid. Disable it or contact the plugin author.'],
  },
  'profile.orphaned-bundle': {
    zh: ['发现已卸载插件的残留项', 'Profile 仍引用一个已经不存在的插件。可运行检查并修复，或打开配置文件移除残留。'],
    en: ['Removed plugin is still referenced', 'The Profile still references a plugin that no longer exists. Run repair or remove the stale entry from configuration.'],
  },
  'profile.patch-invalid': {
    zh: ['Profile 补丁无效', '用户或主目录补丁无法安全应用。请打开配置文件检查补丁格式、目标路径和不受支持的 YAML 类型。'],
    en: ['Invalid Profile patch', 'A Profile or home patch could not be applied safely. Inspect its format, target path, and unsupported YAML types.'],
  },
  'profile.quarantine-removal-residue': {
    zh: ['隔离插件仍有残留配置', '插件已经隔离，但 Profile 中仍留有引用。运行检查并修复可清理受管残留。'],
    en: ['Quarantined plugin left stale configuration', 'The plugin is quarantined but still referenced by the Profile. Run diagnostic repair to clean managed residue.'],
  },
  'profile.unknown': {
    zh: ['Profile 启动错误尚未归类', '已捕获脱敏证据，但现有规则无法可靠判断责任插件。请导出诊断，不要批量卸载插件。'],
    en: ['Profile startup error is not classified', 'Redacted evidence was captured, but no plugin can be attributed reliably. Export diagnostics instead of removing plugins in bulk.'],
  },
  'config.settings-invalid': {
    zh: ['设置文件格式错误', 'settings.yaml 无法安全解析。请打开配置文件修正 YAML；也可以导出诊断后重置损坏的设置。'],
    en: ['Invalid settings file', 'settings.yaml could not be parsed safely. Correct the YAML, or export diagnostics before resetting the damaged settings.'],
  },
  'config.credentials-invalid': {
    zh: ['凭据文件格式错误', '凭据配置无法解析，但不会在此页面显示密钥内容。请检查凭据文件结构或切换配置目录。'],
    en: ['Invalid credentials file', 'The credentials configuration cannot be parsed; secret values are not shown here. Check its structure or switch data directories.'],
  },
  'pnpm.build-script-blocked': {
    zh: ['插件构建脚本需要授权', '依赖安装被构建许可策略阻止。请仅在确认插件来源可信后批准构建。'],
    en: ['Plugin build script needs approval', 'Dependency installation was blocked by the build-approval policy. Approve only when the plugin source is trusted.'],
  },
  'pnpm.unexpected-store': {
    zh: ['插件依赖存储位置不一致', '当前 node_modules 来自另一个 pnpm store。请使用诊断修复重新冻结依赖，不要手工复制 node_modules。'],
    en: ['Plugin dependency store mismatch', 'The current node_modules belongs to another pnpm store. Use diagnostic repair to freeze dependencies again instead of copying node_modules.'],
  },
  'pnpm.network': {
    zh: ['插件依赖下载失败', '插件安装时网络连接中断。检查下载源或代理后重试；现有 Profile 数据不会因此被删除。'],
    en: ['Plugin dependency download failed', 'The network failed during plugin installation. Check the source or proxy and retry; existing Profile data is not removed.'],
  },
  'pnpm.registry-auth': {
    zh: ['插件仓库拒绝访问', 'Registry 返回了认证或权限错误。请检查私有源凭据及 registry 配置。'],
    en: ['Plugin registry denied access', 'The registry returned an authentication or permission error. Check private registry credentials and configuration.'],
  },
  'pnpm.lockfile': {
    zh: ['插件锁文件不一致', '插件清单与锁文件无法一致解析。请使用检查并修复重新生成受管依赖。'],
    en: ['Plugin lockfile is inconsistent', 'The plugin manifest and lockfile cannot be resolved together. Use diagnostic repair to regenerate managed dependencies.'],
  },
  'pnpm.integrity': {
    zh: ['插件包完整性校验失败', '下载内容与可信校验值不一致。为安全起见不会继续加载，请勿绕过校验。'],
    en: ['Plugin package integrity check failed', 'Downloaded content does not match its trusted integrity value. It will not be loaded; do not bypass this check.'],
  },
  'pnpm.minimum-release-age': {
    zh: ['插件版本尚未达到安全等待期', '所选版本过新或缺少可信发布时间，依赖策略暂时拒绝安装。请等待镜像同步后重试。'],
    en: ['Plugin version has not passed the safety delay', 'The selected version is too new or lacks trusted publish time metadata. Wait for registry synchronization and retry.'],
  },
  'pnpm.patch-failed': {
    zh: ['插件补丁无法应用', '现有补丁与当前依赖内容不匹配。请检查补丁目标版本，不会用忽略补丁的方式继续安装。'],
    en: ['Plugin patch could not be applied', 'The existing patch does not match the current dependency content. Check its target version; installation will not continue by ignoring it.'],
  },
  'pnpm.runtime-version': {
    zh: ['插件依赖要求不同的 Node 版本', '依赖的运行时或模块格式与内置 Node 不兼容。请更换兼容插件版本。'],
    en: ['Plugin dependency requires a different Node version', 'The dependency runtime or module layout is incompatible with the embedded Node. Use a compatible plugin version.'],
  },
  'pnpm.peer-dependency': {
    zh: ['插件的对等依赖冲突', '插件要求的共享依赖版本无法同时满足。请升级或卸载冲突插件，不会强制忽略版本约束。'],
    en: ['Plugin peer dependency conflict', 'The shared dependency versions requested by plugins cannot all be satisfied. Update or remove the conflicting plugin; constraints will not be forced.'],
  },
  'pnpm.supply-chain': {
    zh: ['插件供应链安全检查失败', '依赖来源或覆盖规则触发安全保护。请核实插件来源与锁定信息，不要绕过检查。'],
    en: ['Plugin supply-chain check failed', 'A dependency source or override triggered a safety policy. Verify the plugin source and lock information instead of bypassing the check.'],
  },
  'pnpm.version-resolution': {
    zh: ['找不到所需的插件版本', '配置或锁文件引用的精确版本在当前来源不可用。请检查版本和下载源后重试。'],
    en: ['Required plugin version was not found', 'The exact version referenced by configuration or the lockfile is unavailable from the current source. Check both before retrying.'],
  },
  'pnpm.invalid-dependency': {
    zh: ['插件依赖声明无效', '插件清单包含不受支持的包名或来源格式。请检查插件配置或联系插件作者。'],
    en: ['Invalid plugin dependency declaration', 'The plugin manifest contains an unsupported package name or source format. Inspect its configuration or contact the plugin author.'],
  },
  'pnpm.config-parse': {
    zh: ['pnpm 配置文件格式错误', '工作区或 pnpm 配置无法解析。请修正对应 YAML/JSON 文件后再运行修复。'],
    en: ['Invalid pnpm configuration', 'The workspace or pnpm configuration could not be parsed. Correct the relevant YAML or JSON file before running repair.'],
  },
  'runtime.launch-invalid': {
    zh: ['内置运行环境无法启动', 'Node、pnpm 或 Harness 启动入口不可用。这通常需要修复安装文件，而不是卸载普通插件。'],
    en: ['Embedded runtime could not start', 'The Node, pnpm, or Harness entry point is unavailable. This usually requires repairing the app installation, not removing a normal plugin.'],
  },
  'desktop.harness-startup-failed': {
    zh: ['Harness 启动后立即退出', '没有生成可用的 Profile 分类报告。请展开详情查看退出原因并导出日志；不要在无法归属插件时批量卸载。'],
    en: ['Harness exited during startup', 'No usable Profile classification report was produced. Expand the details and export logs; do not remove plugins in bulk without attribution.'],
  },
  'desktop.harness-http-response': {
    zh: ['本机页面认证或响应失败', 'Harness 已运行，但桌面窗口收到异常 HTTP 响应。点击“继续”会清理旧的本机登录 Cookie，并使用当前启动令牌重新认证；会话和插件不会被删除。'],
    en: ['Local page authentication or response failed', 'Harness is running, but the desktop window received an unexpected HTTP response. Continue clears stale local login cookies and authenticates again with the current startup token; sessions and plugins are preserved.'],
  },
  'desktop.profile-initialize-failed': {
    zh: ['全新 Profile 初始化失败', '首次创建配置时依赖或受管文件没有准备完成。请检查日志、磁盘权限和网络设置，修复后再重试。'],
    en: ['New Profile initialization failed', 'Dependencies or managed files were not prepared during first-time setup. Check logs, disk permissions, and network settings before retrying.'],
  },
  'desktop.plugin-source-preflight-failed': {
    zh: ['插件安装来源无法安全检查', '安装来源预检无法确认当前配置的完整性，插件修改已暂停。请导出诊断查看具体错误，并修复配置读取、路径或权限问题后重试；不会猜测替换用户自定义来源。'],
    en: ['Plugin installation sources could not be checked safely', 'Source preflight could not establish configuration integrity, so plugin changes are paused. Export diagnostics for the specific error, resolve configuration, path or permission issues, then retry. Custom sources are not replaced by guesswork.'],
  },
  'desktop.plugin-archive-missing': {
    zh: ['插件安装来源归档缺失', '安装来源预检发现配置引用的本地归档不存在，插件修改已暂停。请在插件列表查看具体对象；如选择“修复安装来源”，需确认改用应用内置的新版本并保留恢复备份，随后重新验证启动。'],
    en: ['Plugin installation archive is missing', 'Source preflight found a missing local archive referenced by configuration, so plugin changes are paused. Review the affected plugin below. Repair installation source requires confirmation to replace it with the bundled version, keeps a recovery backup, and then revalidates startup.'],
  },
  'desktop.profile-transaction-rollback-failed': {
    zh: ['插件变更无法安全回滚', '安装、更新或卸载插件后的恢复事务未完成。请优先恢复插件快照，不要继续修改当前 Profile。'],
    en: ['Plugin change could not be rolled back safely', 'Recovery after a plugin install, update, or removal did not settle. Restore a plugin snapshot before making more Profile changes.'],
  },
  'desktop.process-guardian-timeout': {
    zh: ['守护进程启动超时', '重试后仍未收到就绪信号。请检查启动日志或导出诊断资料，无需重置进程记录。'],
    en: ['Guardian startup timed out', 'The guardian did not signal readiness after a retry. Check the startup log or export diagnostics. Keep the process record intact.'],
  },
  'desktop.process-guardian-busy': {
    zh: ['尚未确认守护进程退出', '已暂停自动重试，避免同时启动两个守护进程。请保留进程记录并检查启动日志。'],
    en: ['Guardian exit is unconfirmed', 'Automatic retry is paused to avoid running two guardians. Keep the process record and inspect the startup log.'],
  },
  'desktop.process-guardian-unavailable': {
    zh: ['守护进程无法启动', '请检查应用运行文件及启动日志。此错误无法证明进程记录损坏。'],
    en: ['Guardian unavailable', 'Check the application files and startup log. This failure does not imply a damaged process record.'],
  },
  'desktop.process-recovery-blocked': {
    zh: ['后台进程状态阻止启动', '应用无法确认上次受管进程已经退出。请先检查日志，仅在确认记录损坏后重置。'],
    en: ['Background process state blocked startup', 'The app cannot prove that prior managed processes exited. Check the logs first. Reset the process record only if it is damaged.'],
  },
  'desktop.profile-lock-busy': {
    zh: ['配置目录正被另一个操作占用', '检测到仍然存活的 Profile 写锁。请关闭另一个客户端或等待其完成，不会强行抢占该锁。'],
    en: ['Data directory is owned by another operation', 'A live Profile write lock was detected. Close the other client or wait for it to finish; the lock will not be stolen.'],
  },
  'desktop.diagnostic-report-invalid': {
    zh: ['诊断报告本身已损坏', 'Profile 的诊断元数据无法读取，因此不能安全判断具体插件。请导出日志或切换配置目录，不要盲目卸载。'],
    en: ['Diagnostic report is damaged', 'The Profile diagnostic metadata cannot be read, so no plugin can be attributed safely. Export logs or switch data directories instead of removing plugins blindly.'],
  },
}

interface FailurePresentation {
  readonly code: string
  readonly title: string
  readonly guidance: string
  readonly context: string
}

function recoveryFailureCopy(query: URLSearchParams, copy: RecoveryCopy): FailurePresentation | undefined {
  const code = query.get('diagnosticCode')?.slice(0, 120)
  if (code === undefined || !/^[a-z][a-z0-9.-]+$/u.test(code)) return undefined
  const chinese = copy === chineseCopy
  const generic: LocalizedFailure = code.startsWith('pnpm.')
    ? { zh: ['插件依赖处理失败', 'pnpm 未能完成插件依赖操作。请查看错误码和日志，再选择重试、修复或回退快照。'], en: ['Plugin dependency operation failed', 'pnpm could not complete the plugin dependency operation. Inspect the code and log before retrying, repairing, or restoring a snapshot.'] }
    : code.startsWith('loader.') || code.startsWith('profile.')
      ? { zh: ['Profile 或插件无法启动', 'Profile 检查发现插件结构或兼容性问题。请根据相关对象选择禁用、修复或回退快照。'], en: ['Profile or plugin could not start', 'Profile checks found a plugin structure or compatibility problem. Use the affected item to decide whether to disable, repair, or restore.'] }
      : { zh: ['启动错误已被分类', '应用已保留具体诊断码和脱敏证据。请查看详情后选择合适的恢复方式。'], en: ['Startup error classified', 'The app retained a specific diagnostic code and redacted evidence. Review the details before choosing a recovery option.'] }
  const localized = recoveryFailures[code] ?? generic
  const [title, guidance] = chinese ? localized.zh : localized.en
  const contextValues = [
    query.get('packageName')?.slice(0, 240), query.get('entryId')?.slice(0, 240),
    query.get('moduleName')?.slice(0, 240), query.get('nativeCode')?.slice(0, 120),
  ].filter((value): value is string => value !== undefined && value.length > 0)
  return { code, title, guidance, context: contextValues.length === 0 ? '' : copy.affectedContext(contextValues) }
}

function element<T extends Element>(selector: string, narrow?: (value: Element) => value is T): T {
  const result = document.querySelector(selector)
  if (result === null || (narrow !== undefined && !narrow(result))) {
    throw new Error(`desktop: loading page is missing ${selector}`)
  }
  return result as T
}

interface StartupPluginSelection {
  readonly id: string
  readonly prompt: StartupPluginUpdatePrompt
  readonly responseFailed: string
}

function installStartupPluginSelection(ipcRenderer: LoadingIpcRenderer): void {
  const panel = element<HTMLDialogElement>('#startup-plugin-updates')
  const list = element<HTMLElement>('#startup-plugin-update-list')
  const detail = element<HTMLElement>('#startup-plugin-update-detail')
  const status = element<HTMLElement>('#startup-plugin-update-status')
  const skip = element<HTMLButtonElement>('#skip-startup-plugin-updates')
  const apply = element<HTMLButtonElement>('#apply-startup-plugin-updates')
  let activeId: string | undefined
  let refreshId = 0
  const refresh = (): void => {
    const request = ++refreshId
    void (ipcRenderer.invoke('dsh:desktop:startup-plugin-updates:get') as Promise<StartupPluginSelection | undefined>)
      .then((state) => {
        if (request !== refreshId || state === undefined || state.id === activeId) return
        activeId = state.id
        const { prompt } = state
        const offers = prompt.offers ?? []
        element<HTMLElement>('#startup-plugin-update-title').textContent = prompt.title
        element<HTMLElement>('#startup-plugin-update-description').textContent = prompt.message
        detail.textContent = prompt.detail ?? ''
        detail.hidden = !prompt.detail
        status.textContent = prompt.warning ?? ''
        status.hidden = !prompt.warning
        skip.textContent = prompt.dismiss ?? ''
        skip.hidden = prompt.dismiss === undefined
        skip.disabled = false
        apply.textContent = prompt.accept
        apply.disabled = false
        list.hidden = offers.length === 0
        const choices = new Map<string, HTMLInputElement>()
        const selected = (): string[] => [...choices].filter(([, input]) => input.checked).map(([name]) => name)
        const noSelection = (): boolean => offers.length > 0 && selected().length === 0
        list.replaceChildren(...offers.map((offer) => {
          const row = document.createElement('label')
          row.className = 'startup-plugin-update-row'
          const input = document.createElement('input')
          input.type = 'checkbox'
          input.checked = true
          choices.set(offer.packageName, input)
          const label = document.createElement('span')
          const name = document.createElement('strong')
          name.className = 'startup-plugin-update-name'
          name.textContent = offer.packageName
          const versions = document.createElement('span')
          versions.className = 'plugin-version'
          versions.textContent = `${offer.installedVersion} → ${offer.version}`
          label.append(name, versions)
          row.append(input, label)
          input.onchange = () => { if (!skip.disabled) apply.disabled = noSelection() }
          return row
        }))
        const submit = (accepted: boolean): void => {
          if (skip.disabled || activeId !== state.id) return
          skip.disabled = true
          apply.disabled = true
          void ipcRenderer.invoke('dsh:desktop:startup-plugin-updates:select', state.id, accepted, accepted ? selected() : [])
            .then(() => {
              if (activeId === state.id) panel.close()
            }, () => {
              if (activeId !== state.id) return
              skip.disabled = false
              apply.disabled = noSelection()
              status.textContent = state.responseFailed
              status.hidden = false
            })
        }
        skip.onclick = () => { submit(false) }
        apply.onclick = () => { submit(true) }
        panel.oncancel = (event) => {
          event.preventDefault()
          submit(prompt.dismiss === undefined)
        }
        if (!panel.open) panel.showModal()
        if (skip.hidden) apply.focus()
        else skip.focus()
      }, () => {})
  }
  ipcRenderer.on('dsh:startup-plugin-updates', refresh)
  window.addEventListener('unload', () => {
    ipcRenderer.removeListener('dsh:startup-plugin-updates', refresh)
  }, { once: true })
  refresh()
}

function installRepairChoices(ipc: LoadingIpcRenderer, actions: HTMLElement, zh: boolean): void {
  const panel = element<HTMLDialogElement>('#repair-ai')
  const start = element<HTMLButtonElement>('#repair-ai-start')
  const handoff = element<HTMLButtonElement>('#repair-ai-export')
  const close = element<HTMLButtonElement>('#repair-ai-close')
  const copy = element<HTMLButtonElement>('#repair-ai-copy')
  const prompt = element<HTMLTextAreaElement>('#repair-ai-prompt')
  const status = element<HTMLElement>('#repair-ai-status')
  const launch = document.createElement('button')
  launch.type = 'button'
  launch.className = 'primary'
  launch.id = 'repair-ai-open'
  launch.setAttribute('aria-haspopup', 'dialog')
  launch.textContent = zh ? '让 AI 处理' : 'Get AI help'
  actions.prepend(launch)
  element('#repair-ai-title').textContent = launch.textContent
  element('#repair-ai-note').textContent = zh
    ? '仅使用脱敏诊断摘要。打开此窗口不会发送消息。'
    : 'Only a redacted summary is used. Opening this dialog sends nothing.'
  element('#repair-ai-start strong').textContent = zh ? '自行处理' : 'Use the built-in agent'
  element('#repair-ai-start span').textContent = zh
    ? '进入安全模式，自动将故障摘要发送给所选模型。更改配置前会征求你的同意。'
    : 'Enter Safe Mode and send the summary to your selected model. Changes to settings require confirmation.'
  element('#repair-ai-export strong').textContent = zh ? '给其他 AI 处理' : 'Use another AI'
  element('#repair-ai-export span').textContent = zh
    ? '在本地生成诊断文件夹，包含脱敏日志、初步判断和修复指南。请检查后自行分享。'
    : 'Save redacted logs, findings and a repair guide locally. Review the folder before sharing it yourself.'
  const copyLabel = zh ? '复制 AI 提示词' : 'Copy AI prompt'
  copy.textContent = copyLabel
  close.textContent = zh ? '关闭' : 'Close'
  launch.addEventListener('click', () => {
    if (!panel.open) panel.showModal()
    close.focus()
  })
  close.addEventListener('click', () => { panel.close() })
  const busy = (running: boolean): void => {
    start.disabled = handoff.disabled = running
    copy.hidden = true
    prompt.hidden = true
    copy.textContent = copyLabel
  }
  start.addEventListener('click', () => {
    busy(true)
    status.textContent = zh ? '正在进入安全模式…' : 'Opening Safe Mode…'
    void ipc.invoke('dsh:desktop:recovery:ai-start').catch(() => {
      busy(false)
      status.textContent = zh ? '安全模式启动失败。可导出资料交给其他 AI 处理。' : 'Could not start Safe Mode. You can export a folder instead.'
    })
  })
  handoff.addEventListener('click', () => {
    busy(true)
    status.textContent = zh ? '正在整理诊断资料…' : 'Preparing diagnostics…'
    void ipc.invoke('dsh:desktop:recovery:ai-export').then((result: unknown) => {
      busy(false)
      const saved = result as { saved?: unknown; directory?: unknown; prompt?: unknown } | undefined
      if (saved?.saved !== true) {
        status.textContent = ''
        return
      }
      status.textContent = zh ? '已保存诊断文件夹' : 'Diagnostic folder saved'
      if (typeof saved.directory === 'string') status.textContent += `
${saved.directory}`
      if (typeof saved.prompt === 'string' && saved.prompt.length > 0) {
        prompt.value = saved.prompt
        copy.hidden = false
      }
    }, () => {
      busy(false)
      status.textContent = zh ? '导出失败，请选择可写入的文件夹后重试。' : 'Export failed. Choose a writable folder and try again.'
    })
  })
  const copyPrompt = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(prompt.value)
      copy.textContent = zh ? '已复制' : 'Copied'
    } catch {
      prompt.hidden = false
      prompt.select()
      status.textContent = zh ? '请手动复制下方提示词。' : 'Copy the prompt below manually.'
    }
  }
  copy.addEventListener('click', () => { void copyPrompt() })
}

/** Install startup progress and the four peer recovery tools on loading.html. */
export function installLoadingPage(ipcRenderer: LoadingIpcRenderer): void {
  if (!location.pathname.endsWith('/loading.html')) return
  const query = new URLSearchParams(location.search)
  const requestedLocale = query.get('locale') ?? navigator.languages
  const copy = desktopDictionary(requestedLocale, { zh: chineseCopy, en: englishCopy })
  const title = element<HTMLElement>('#title')
  const description = element<HTMLElement>('#description')
  const progress = element<HTMLElement>('#progress')
  const progressBar = element<HTMLElement>('#progress-bar')
  const progressTask = element<HTMLElement>('#progress-task')
  const progressPercent = element<HTMLElement>('#progress-percent')
  const recoveryWorkspace = element<HTMLElement>('#recovery-workspace')
  const recoveryHome = element<HTMLElement>('#recovery-home')
  const recoveryDetail = element<HTMLElement>('#recovery-detail')
  const toggleDetails = element<HTMLButtonElement>('#toggle-details')
  const failureDetails = element<HTMLElement>('#failure-details')
  const failureTitle = element<HTMLElement>('#failure-title')
  const failureMessage = element<HTMLElement>('#failure-message')
  const failureContext = element<HTMLElement>('#failure-context')
  const logPath = element<HTMLElement>('#log-path')
  const slow = element<HTMLElement>('#slow')
  const slowMessage = element<HTMLElement>('#slow-message')
  const openSlowLog = element<HTMLButtonElement>('#open-slow-log')
  const retry = element<HTMLButtonElement>('#retry')
  const exitButton = element<HTMLButtonElement>('#exit')
  const moduleFallbackLockRecovery = element<HTMLElement>('#module-fallback-lock-recovery')
  const moduleFallbackLockTitle = element<HTMLElement>('#module-fallback-lock-title')
  const moduleFallbackLockDetail = element<HTMLElement>('#module-fallback-lock-detail')
  const clearModuleFallbackLock = element<HTMLButtonElement>('#clear-module-fallback-lock')
  const failed = query.get('state') === 'failed'
  const shutdown = query.get('mode') === 'shutdown'
  let currentProgress: DesktopStartupProgress | undefined

  const progressText = (snapshot: DesktopStartupProgress): string => {
    const operation = snapshot.detail === undefined ? undefined : copy.operations[snapshot.detail]
    if (operation !== undefined) return operation
    if (snapshot.detail === undefined) return copy.stages[snapshot.stage]
    return `${copy.stages[snapshot.stage]} · ${snapshot.detail}`
  }
  const renderProgress = (snapshot: DesktopStartupProgress): void => {
    currentProgress = snapshot
    progressBar.style.width = `${snapshot.progress}%`
    progressPercent.textContent = `${snapshot.progress}%`
    progressTask.textContent = progressText(snapshot)
    progress.setAttribute('aria-valuenow', String(snapshot.progress))
    progress.setAttribute('aria-valuetext', progressTask.textContent)
  }
  const initial = parseDesktopStartupProgress({
    stage: query.get('stage'), progress: Number(query.get('progress')),
    detail: query.get('detail') ?? undefined,
  })
  if (initial !== undefined) renderProgress(initial)
  const progressListener = (_event: Electron.IpcRendererEvent, value: unknown): void => {
    const snapshot = parseDesktopStartupProgress(value)
    if (snapshot !== undefined) renderProgress(snapshot)
  }
  if (!failed) {
    ipcRenderer.on('dsh:startup-progress', progressListener)
    window.addEventListener('unload', () => {
      ipcRenderer.removeListener('dsh:startup-progress', progressListener)
    }, { once: true })
    void ipcRenderer.invoke('dsh:desktop:startup-progress:get').then((value: unknown) => {
      const snapshot = parseDesktopStartupProgress(value)
      if (snapshot !== undefined) renderProgress(snapshot)
    }, () => {
      // The query snapshot remains usable when navigation wins this IPC race.
    })
  }
  const openLog = (): void => { void ipcRenderer.invoke('dsh:desktop:log:open') }
  openSlowLog.textContent = copy.logs
  openSlowLog.addEventListener('click', openLog)

  if (!failed) {
    if (!shutdown) installStartupPluginSelection(ipcRenderer)
    title.textContent = shutdown ? copy.shutdownTitle : copy.startupTitle
    description.textContent = shutdown ? copy.shutdownDescription : copy.startupDescription
    let slowTicker: ReturnType<typeof setInterval> | undefined
    const showSlowProgress = (): void => {
      const snapshot = currentProgress
      if (snapshot === undefined) slowMessage.textContent = copy.slow
      else {
        const now = Date.now()
        const elapsed = Math.max(0, Math.floor((now - (snapshot.startedAt ?? now)) / 1_000))
        const remaining = snapshot.deadlineAt === undefined
          ? undefined : Math.max(0, Math.ceil((snapshot.deadlineAt - now) / 1_000))
        slowMessage.textContent = copy.slowDetail(progressText(snapshot), elapsed, remaining)
      }
      slow.hidden = false
    }
    const slowTimer = setTimeout(() => {
      showSlowProgress()
      slowTicker = setInterval(showSlowProgress, 1_000)
    }, STARTUP_SLOW_PROGRESS_DELAY_MS)
    window.addEventListener('unload', () => {
      clearTimeout(slowTimer)
      if (slowTicker !== undefined) clearInterval(slowTicker)
    }, { once: true })
    return
  }

  document.body.classList.add('recovery')
  title.textContent = shutdown ? copy.shutdownFailedTitle : copy.recoveryTitle
  description.textContent = shutdown ? copy.shutdownFailedDescription : copy.recoveryDescription
  progressTask.textContent = shutdown ? copy.cleanupBlocked : copy.paused
  progress.setAttribute('aria-valuetext', shutdown ? copy.cleanupBlocked : copy.paused)
  toggleDetails.hidden = false
  toggleDetails.textContent = copy.viewDetails
  const diagnostic = shutdown ? undefined : recoveryFailureCopy(query, copy)
  if (diagnostic !== undefined) {
    progressTask.textContent = diagnostic.title
    progress.setAttribute('aria-valuetext', diagnostic.title)
    description.textContent = diagnostic.guidance
    failureTitle.textContent = `${diagnostic.title} · ${diagnostic.code}`
    failureMessage.textContent = query.get('evidence') ?? query.get('message') ?? diagnostic.guidance
    failureContext.textContent = diagnostic.context
    failureContext.hidden = diagnostic.context.length === 0
  } else {
    failureTitle.textContent = shutdown ? copy.cleanupBlocked : copy.unknownFailureTitle
    failureMessage.textContent = query.get('message') ?? copy.recoveryDescription
    failureContext.hidden = true
  }
  const summary = document.createElement('p')
  summary.className = 'failure-summary'
  summary.textContent = summarizeFailure(failureMessage.textContent)
  toggleDetails.before(summary)
  failureDetails.hidden = false
  toggleDetails.textContent = copy.hideDetails
  const copyDiagnostic = document.createElement('button')
  copyDiagnostic.type = 'button'
  copyDiagnostic.className = 'action'
  copyDiagnostic.textContent = desktopDictionary(requestedLocale, {
    zh: '复制诊断', en: 'Copy diagnostics', ja: '診断をコピー', es: 'Copiar diagnóstico',
    fr: 'Copier le diagnostic', de: 'Diagnose kopieren', ru: 'Копировать диагностику',
    'pt-BR': 'Copiar diagnóstico', ko: '진단 복사',
  })
  const copyFailure = desktopDictionary(requestedLocale, {
    zh: '复制诊断失败', en: 'Could not copy diagnostics', ja: '診断をコピーできませんでした', es: 'No se pudo copiar el diagnóstico',
    fr: 'Impossible de copier le diagnostic', de: 'Diagnose konnte nicht kopiert werden', ru: 'Не удалось скопировать диагностику',
    'pt-BR': 'Não foi possível copiar o diagnóstico', ko: '진단을 복사하지 못했습니다',
  })
  const originalCopyLabel = copyDiagnostic.textContent
  copyDiagnostic.addEventListener('click', () => {
    copyDiagnostic.disabled = true
    copyDiagnostic.title = ''
    void ipcRenderer.invoke('dsh:desktop:recovery:copy-diagnostic').then(() => {
      copyDiagnostic.textContent = `✓ ${originalCopyLabel}`
    }, (error: unknown) => {
      copyDiagnostic.textContent = copyFailure
      copyDiagnostic.title = `${copyFailure}: ${error instanceof Error ? error.message : String(error)}`
    }).finally(() => {
      copyDiagnostic.disabled = false
      setTimeout(() => { copyDiagnostic.textContent = originalCopyLabel }, 2000)
    })
  })
  const failureActions = document.createElement('div')
  failureActions.className = 'actions'
  const openFailureLogs = document.createElement('button')
  openFailureLogs.type = 'button'; openFailureLogs.className = 'action'; openFailureLogs.textContent = copy.logs
  openFailureLogs.addEventListener('click', openLog)
  failureActions.append(copyDiagnostic, openFailureLogs)
  failureDetails.after(failureActions)
  logPath.textContent = `${copy.logLabel}${query.get('logPath') ?? ''}`
  toggleDetails.addEventListener('click', () => {
    failureDetails.hidden = !failureDetails.hidden
    toggleDetails.textContent = failureDetails.hidden ? copy.viewDetails : copy.hideDetails
  })
  if (shutdown) {
    slow.hidden = false
    slowMessage.textContent = copy.shutdownFailedHint
    retry.textContent = copy.retryCleanup
    exitButton.hidden = true
    const footerHint = element<HTMLElement>('#footer-hint')
    footerHint.textContent = copy.shutdownFailedHint
    recoveryWorkspace.hidden = false
    element<HTMLElement>('#recovery-home').hidden = true
    element<HTMLElement>('#recovery-detail').hidden = true
    retry.addEventListener('click', () => {
      retry.disabled = true
      void ipcRenderer.invoke('dsh:desktop:shutdown:retry').finally(() => { retry.disabled = false })
    })
    return
  }
  recoveryWorkspace.hidden = false
  localizeRecoveryWorkspace(copy)
  installRepairChoices(ipcRenderer, failureActions, copy === chineseCopy)

  if (diagnostic?.code === 'profile.module-fallback-lock-busy') {
    moduleFallbackLockRecovery.hidden = false
    moduleFallbackLockTitle.textContent = copy.moduleFallbackLockTitle
    clearModuleFallbackLock.textContent = copy.moduleFallbackLockAction
    let lockCheckRunning = false
    let lockOwnerPid: number | undefined
    const inspectLock = async (): Promise<void> => {
      if (lockCheckRunning) return
      lockCheckRunning = true
      try {
        const value = await ipcRenderer.invoke('dsh:desktop:module-fallback-lock:get') as {
          state?: unknown
          ownerPid?: unknown
        }
        const ownerPid = typeof value.ownerPid === 'number' && Number.isSafeInteger(value.ownerPid)
          ? value.ownerPid : undefined
        lockOwnerPid = ownerPid
        clearModuleFallbackLock.disabled = value.state !== 'dead'
        retry.disabled = value.state !== 'missing'
        moduleFallbackLockDetail.textContent = copy.moduleFallbackLockState(String(value.state), ownerPid)
      } catch (error) {
        clearModuleFallbackLock.disabled = true
        retry.disabled = true
        moduleFallbackLockDetail.textContent = `${copy.moduleFallbackLockInspectFailed}: ${error instanceof Error ? error.message : String(error)}`
      } finally {
        lockCheckRunning = false
      }
    }
    void inspectLock()
    const lockPoll = setInterval(() => { void inspectLock() }, 2_000)
    window.addEventListener('unload', () => { clearInterval(lockPoll) }, { once: true })
    clearModuleFallbackLock.addEventListener('click', () => {
      if (lockOwnerPid === undefined || !window.confirm(copy.moduleFallbackLockConfirm(lockOwnerPid))) return
      clearModuleFallbackLock.disabled = true
      retry.disabled = true
      moduleFallbackLockDetail.textContent = copy.moduleFallbackLockClearing(lockOwnerPid)
      void ipcRenderer.invoke('dsh:desktop:module-fallback-lock:clear').then(() => {
        moduleFallbackLockDetail.textContent = copy.moduleFallbackLockRestarting
        return ipcRenderer.invoke('dsh:harness:retry')
      }).catch((error: unknown) => {
        moduleFallbackLockDetail.textContent = `${copy.moduleFallbackLockClearFailed}: ${error instanceof Error ? error.message : String(error)}`
        void inspectLock()
      })
    })
  }

  const tabs = [...document.querySelectorAll<HTMLButtonElement>('.tab')]
  const panels = [...document.querySelectorAll<HTMLElement>('.panel')]
  const openPanel = (name: RecoveryPanel): void => {
    recoveryHome.hidden = true
    recoveryDetail.hidden = false
    for (const tab of tabs) {
      const active = tab.dataset.panel === name
      tab.setAttribute('aria-selected', String(active))
      tab.tabIndex = active ? 0 : -1
    }
    for (const panel of panels) panel.hidden = panel.id !== `panel-${name}`
    if (name === 'plugins') void loadPlugins()
  }
  for (const card of document.querySelectorAll<HTMLButtonElement>('[data-open-panel]')) {
    card.addEventListener('click', () => { openPanel(card.dataset.openPanel as RecoveryPanel) })
  }
  for (const tab of tabs) tab.addEventListener('click', () => { openPanel(tab.dataset.panel as RecoveryPanel) })

  const pluginLoading = element<HTMLElement>('#plugin-loading')
  const pluginTable = element<HTMLElement>('#plugin-table')
  const pluginRows = element<HTMLElement>('#plugin-rows')
  const pluginEmpty = element<HTMLElement>('#plugin-empty')
  const protectedComponents = element<HTMLElement>('#protected-components')
  const pluginStatus = element<HTMLElement>('#plugin-status')
  let pluginsLoaded = false
  async function loadPlugins(force = false): Promise<void> {
    if (pluginsLoaded && !force) return
    pluginLoading.hidden = false
    pluginLoading.textContent = copy.pluginLoading
    pluginTable.hidden = true
    pluginEmpty.hidden = true
    pluginStatus.hidden = true
    try {
      const inventory = await ipcRenderer.invoke('dsh:desktop:recovery-plugins:list') as RecoveryPluginInventory
      renderPlugins(inventory)
      pluginsLoaded = true
    } catch (error) {
      pluginLoading.textContent = `${copy.pluginLoadFailed}: ${error instanceof Error ? error.message : String(error)}`
    }
  }
  const renderPlugins = (inventory: RecoveryPluginInventory): void => {
    pluginLoading.hidden = true
    pluginRows.replaceChildren(...inventory.plugins.map(plugin => pluginRow(plugin)))
    pluginTable.hidden = inventory.plugins.length === 0
    pluginEmpty.hidden = inventory.plugins.length !== 0
    protectedComponents.hidden = inventory.protectedCount === 0
    protectedComponents.textContent = copy.protectedComponents(inventory.protectedCount)
  }
  const pluginRow = (plugin: RecoveryPluginSummary): HTMLElement => {
    const row = document.createElement('div')
    row.className = 'plugin-row'
    const name = document.createElement('span')
    name.className = 'plugin-name'
    name.textContent = plugin.packageName
    const version = document.createElement('span')
    version.className = 'plugin-version'
    version.textContent = plugin.version ?? '—'
    const status = document.createElement('span')
    status.className = `plugin-status${plugin.status === 'attention' ? ' attention' : ''}`
    status.textContent = plugin.status === 'attention'
      ? copy.pluginAttention(plugin.diagnosticCode)
      : plugin.status === 'paused' ? copy.pluginPaused : copy.pluginUnverified
    status.title = `${copy.pluginSource(plugin.source)} · ${plugin.installation === 'installed' ? copy.pluginInstalled : copy.pluginMissing}${plugin.recordedDiagnosticCode === undefined ? '' : ` · ${copy.pluginRecorded}: ${plugin.recordedDiagnosticCode}`}`
    const disable = document.createElement('button')
    disable.className = 'plugin-rollback'
    disable.type = 'button'
    disable.disabled = !plugin.enabled
    disable.textContent = plugin.enabled ? copy.disablePlugin : copy.pluginDisabled
    disable.setAttribute('aria-label', `${disable.textContent} ${plugin.packageName}`)
    disable.addEventListener('click', () => {
      if (!window.confirm(copy.disableConfirm(plugin.packageName))) return
      disable.disabled = true
      pluginStatus.hidden = false
      pluginStatus.textContent = copy.disabling(plugin.packageName)
      void ipcRenderer.invoke('dsh:desktop:recovery-plugins:disable', plugin.packageName).then((inventory: unknown) => {
        renderPlugins(inventory as RecoveryPluginInventory)
        pluginStatus.textContent = copy.disabled(plugin.packageName)
      }).catch((error: unknown) => {
        pluginStatus.textContent = `${copy.disableFailed}: ${error instanceof Error ? error.message : String(error)}`
        disable.disabled = false
      })
    })
    const rollback = document.createElement('button')
    rollback.type = 'button'
    rollback.className = 'plugin-rollback'
    rollback.textContent = copy.rollback
    rollback.disabled = plugin.rollbackVersion === undefined
    rollback.title = plugin.rollbackVersion === undefined ? copy.rollbackUnavailable : copy.rollbackTarget(plugin.rollbackVersion)
    rollback.setAttribute('aria-label', `${copy.rollback} ${plugin.packageName}`)
    rollback.addEventListener('click', () => {
      const target = plugin.rollbackVersion
      if (target === undefined || !window.confirm(copy.rollbackConfirm(plugin.packageName, target))) return
      rollback.disabled = true
      disable.disabled = true
      pluginStatus.hidden = false
      pluginStatus.textContent = copy.rollingBack(plugin.packageName)
      void ipcRenderer.invoke('dsh:desktop:recovery-plugins:rollback', plugin.packageName, target).then(() => loadPlugins(true)).then(() => {
        pluginStatus.hidden = false
        pluginStatus.textContent = copy.rolledBack(plugin.packageName, target)
      }).catch((error: unknown) => {
        pluginStatus.textContent = `${copy.rollbackFailed}: ${error instanceof Error ? error.message : String(error)}`
        rollback.disabled = false
        disable.disabled = !plugin.enabled
      })
    })
    const actions = document.createElement('div')
    actions.className = 'plugin-actions'
    if (plugin.repairVersion !== undefined) {
      const repairVersion = plugin.repairVersion
      const repair = document.createElement('button')
      repair.type = 'button'
      repair.className = 'plugin-rollback'
      repair.textContent = copy.repairSource
      const recoveryPluginsSourceRepairPlan = (): Promise<RecoverySourceRepairPlan> => ipcRenderer.invoke(
        'dsh:desktop:recovery-plugins:source-repair-plan',
      ) as Promise<RecoverySourceRepairPlan>
      repair.addEventListener('click', () => {
        repair.disabled = true
        rollback.disabled = true
        disable.disabled = true
        pluginStatus.hidden = false
        pluginStatus.textContent = copy.repairSourcePreparing
        void runRecoverySourceRepair({ packageName: plugin.packageName, version: repairVersion }, {
          getPlan: recoveryPluginsSourceRepairPlan,
          confirm: targets => window.confirm(targets.map(item => copy.repairSourceConfirm(item.packageName, item.version)).join('\n\n')),
          repair: async (selected, approved) => {
            await ipcRenderer.invoke('dsh:desktop:recovery-plugins:repair-source', selected.packageName, selected.version, approved)
          },
        }).then(async (result) => {
          if (result.state === 'prepared') {
            await loadPlugins(true)
            pluginStatus.hidden = false
            pluginStatus.textContent = copy.repairSourcePrepared
          } else if (result.state === 'blocked') {
            pluginStatus.textContent = copy.repairSourceBlocked(result.packages.join(', '))
          } else pluginStatus.hidden = true
        }).catch((error: unknown) => {
          pluginStatus.textContent = `${copy.repairSourceFailed}: ${error instanceof Error ? error.message : String(error)}`
        }).finally(() => {
          repair.disabled = false
          rollback.disabled = plugin.rollbackVersion === undefined
          disable.disabled = !plugin.enabled
        })
      })
      actions.append(repair)
    }
    actions.append(disable, rollback)
    row.append(name, version, status, actions)
    return row
  }

  const snapshotSelect = element<HTMLSelectElement>('#snapshot-select')
  const snapshotNetwork = element<HTMLInputElement>('#snapshot-network')
  const snapshotRestore = element<HTMLButtonElement>('#snapshot-restore')
  const snapshotStatus = element<HTMLElement>('#snapshot-status')
  let restoreOperationId: string | undefined
  snapshotSelect.replaceChildren(new Option(copy.snapshotLoading, ''))
  snapshotSelect.disabled = true
  snapshotRestore.disabled = true
  void ipcRenderer.invoke('dsh:desktop:plugin-snapshots:list').then((value: unknown) => {
    if (!Array.isArray(value)) return
    const snapshots = (value as PluginSnapshotSummary[]).filter(snapshot => snapshot.kind !== 'safety')
    snapshotSelect.replaceChildren(...snapshots.map((snapshot) => {
      const name = snapshot.label ?? (snapshot.kind === 'bootable' ? copy.lastSuccessful : copy.automaticSnapshot)
      return new Option(`${name} · ${new Date(snapshot.createdAt).toLocaleString()}`, snapshot.snapshotId)
    }))
    snapshotSelect.disabled = snapshots.length === 0
    snapshotRestore.disabled = snapshots.length === 0
    if (snapshots.length === 0) snapshotSelect.replaceChildren(new Option(copy.noSnapshots, ''))
  }).catch(() => {
    snapshotSelect.replaceChildren(new Option(copy.noSnapshots, ''))
  })
  const snapshotListener = (_event: Electron.IpcRendererEvent, value: unknown): void => {
    if (value === null || typeof value !== 'object') return
    const status = value as Partial<PluginSnapshotRestoreSnapshot>
    if (typeof status.operationId !== 'string' || typeof status.phase !== 'string'
      || (restoreOperationId !== undefined && status.operationId !== restoreOperationId)) return
    restoreOperationId = status.operationId
    snapshotStatus.hidden = false
    if (status.phase === 'needs-network') {
      snapshotStatus.textContent = status.message ?? copy.snapshotNeedsNetwork
      snapshotNetwork.checked = true
      snapshotRestore.disabled = false
    } else if (status.phase === 'rolled-back') {
      snapshotStatus.textContent = status.message ?? copy.snapshotRolledBack
      snapshotRestore.disabled = false
    } else if (status.phase === 'failed') {
      snapshotStatus.textContent = `${copy.snapshotFailed}${status.message === undefined ? '' : `: ${status.message}`}`
      snapshotRestore.disabled = false
    } else snapshotStatus.textContent = copy.snapshotRunning
  }
  ipcRenderer.on('dsh:desktop:plugin-snapshots:status', snapshotListener)
  window.addEventListener('unload', () => {
    ipcRenderer.removeListener('dsh:desktop:plugin-snapshots:status', snapshotListener)
  }, { once: true })
  snapshotRestore.addEventListener('click', () => {
    if (snapshotSelect.value === '' || !window.confirm(copy.snapshotConfirm)) return
    snapshotRestore.disabled = true
    snapshotStatus.hidden = false
    snapshotStatus.textContent = copy.snapshotRunning
    void ipcRenderer.invoke('dsh:desktop:plugin-snapshots:restore', snapshotSelect.value, snapshotNetwork.checked)
      .then((value: unknown) => {
        if (value !== null && typeof value === 'object') {
          const operationId = (value as { operationId?: unknown }).operationId
          if (typeof operationId === 'string') restoreOperationId = operationId
        }
      }).catch((error: unknown) => {
        snapshotStatus.textContent = `${copy.snapshotFailed}: ${error instanceof Error ? error.message : String(error)}`
        snapshotRestore.disabled = false
      })
  })

  const switchDataHome = element<HTMLButtonElement>('#switch-data-home')
  const directoryError = element<HTMLElement>('#directory-error')
  const showDirectoryError = (value: string): void => {
    directoryError.textContent = value
    directoryError.hidden = false
  }
  switchDataHome.addEventListener('click', () => {
    switchDataHome.disabled = true
    directoryError.hidden = true
    void ipcRenderer.invoke('dsh:desktop:data-home:choose-recovery').then(async (value) => {
      const selection = value as DesktopDataHomeSelectionResult
      if (selection.status === 'cancelled') return
      if (selection.status !== 'selected') {
        showDirectoryError(selection.status === 'unreadable' ? copy.unreadableDataHome : copy.invalidDataHome)
        return
      }
      const request: DesktopDataHomeSwitchRequest = selection.selectionKind === 'empty'
        ? { kind: 'create', selectionId: selection.selectionId }
        : { kind: 'custom', selectionId: selection.selectionId }
      const switched = await ipcRenderer.invoke('dsh:desktop:data-home:switch', request) as DesktopDataHomeSwitchResult
      if (!switched.restarting) showDirectoryError(copy.unchangedDataHome)
    }).catch(() => { showDirectoryError(copy.switchDataHomeFailed) })
      .finally(() => { switchDataHome.disabled = false })
  })
  void ipcRenderer.invoke('dsh:desktop:data-home:get').then((value) => {
    if ((value as DesktopDataHomeStatus).managedExternally) switchDataHome.hidden = true
  }, () => {
    // Keep the action visible when capability probing fails.
  })

  const openLogs = element<HTMLButtonElement>('#open-logs')
  openLogs.addEventListener('click', openLog)
  const resetProcessRecovery = element<HTMLButtonElement>('#reset-process-recovery')
  const exportDiagnostics = element<HTMLButtonElement>('#export-diagnostics')
  const diagnosticsStatus = element<HTMLElement>('#diagnostics-status')
  if (query.get('diagnosticCode') === 'config.credentials-invalid') {
    const button = document.createElement('button')
    const zh = copy === chineseCopy
    button.textContent = zh ? '备份并移出损坏的凭据' : 'Move invalid credentials aside'
    openLogs.after(button)
    const recover = async (): Promise<void> => {
      button.disabled = true
      const result: unknown = await ipcRenderer.invoke('dsh:desktop:recovery:credentials').catch(() => false)
      if (result === false) {
        diagnosticsStatus.hidden = false
        diagnosticsStatus.textContent = zh ? '无法安全移出凭据，请重新启动并检查文件状态。' : 'Cannot safely move credentials. Restart and check the file.'
      }
      button.disabled = result === true
    }
    button.addEventListener('click', () => { void recover() })
  }
  void ipcRenderer.invoke('dsh:desktop:process-recovery:get').then((value: unknown) => {
    const resetAvailable = value !== null && typeof value === 'object'
      && (value as { resetAvailable?: unknown }).resetAvailable === true
    resetProcessRecovery.hidden = !resetAvailable
    if (resetAvailable) retry.disabled = true
  }, () => {
    // The reset remains hidden when capability probing fails.
  })
  resetProcessRecovery.addEventListener('click', () => {
    if (!window.confirm(copy.processRecoveryResetConfirm)) return
    resetProcessRecovery.disabled = true
    diagnosticsStatus.hidden = false
    diagnosticsStatus.textContent = copy.processRecoveryResetting
    void ipcRenderer.invoke('dsh:desktop:process-recovery:reset').catch((error: unknown) => {
      diagnosticsStatus.textContent = `${copy.processRecoveryResetFailed}: ${error instanceof Error ? error.message : String(error)}`
      resetProcessRecovery.disabled = false
    })
  })
  exportDiagnostics.addEventListener('click', () => {
    exportDiagnostics.disabled = true
    diagnosticsStatus.hidden = true
    void ipcRenderer.invoke('dsh:desktop:recovery:export').then((value: unknown) => {
      const result = value as { saved?: unknown; fileName?: unknown }
      if (result.saved === true) {
        diagnosticsStatus.textContent = `${copy.exported}${typeof result.fileName === 'string' ? `：${result.fileName}` : ''}`
        diagnosticsStatus.hidden = false
      }
    }).catch((error: unknown) => {
      diagnosticsStatus.textContent = `${copy.exportFailed}: ${error instanceof Error ? error.message : String(error)}`
      diagnosticsStatus.hidden = false
    }).finally(() => { exportDiagnostics.disabled = false })
  })
  retry.addEventListener('click', () => {
    retry.disabled = true
    void ipcRenderer.invoke('dsh:harness:retry').catch((error: unknown) => {
      const hint = element<HTMLElement>('#footer-hint')
      hint.textContent = error instanceof Error ? error.message : String(error)
    }).finally(() => { retry.disabled = false })
  })
  exitButton.addEventListener('click', () => {
    exitButton.disabled = true
    void ipcRenderer.invoke('dsh:desktop:recovery:exit')
  })
}

interface RecoveryCopy {
  readonly startupTitle: string
  readonly startupDescription: string
  readonly shutdownTitle: string
  readonly shutdownDescription: string
  readonly shutdownFailedTitle: string
  readonly shutdownFailedDescription: string
  readonly shutdownFailedHint: string
  readonly cleanupBlocked: string
  readonly retryCleanup: string
  readonly recoveryTitle: string
  readonly recoveryDescription: string
  readonly unknownFailureTitle: string
  readonly affectedContext: (values: readonly string[]) => string
  readonly paused: string
  readonly viewDetails: string
  readonly hideDetails: string
  readonly logs: string
  readonly logLabel: string
  readonly slow: string
  readonly slowDetail: (task: string, elapsed: number, remaining?: number) => string
  readonly stages: Record<DesktopStartupStage, string>
  readonly operations: Record<string, string>
  readonly pluginLoading: string
  readonly pluginLoadFailed: string
  readonly pluginSource: (source: RecoveryPluginSource) => string
  readonly pluginPaused: string
  readonly pluginUnverified: string
  readonly pluginInstalled: string
  readonly pluginMissing: string
  readonly pluginRecorded: string
  readonly repairSource: string
  readonly repairSourceConfirm: (name: string, version: string) => string
  readonly repairSourcePreparing: string
  readonly repairSourcePrepared: string
  readonly repairSourceFailed: string
  readonly repairSourceBlocked: (packages: string) => string
  readonly pluginAttention: (code?: string) => string
  readonly protectedComponents: (count: number) => string
  readonly disablePlugin: string
  readonly pluginDisabled: string
  readonly rollback: string
  readonly rollbackUnavailable: string
  readonly rollbackTarget: (version: string) => string
  readonly rollbackConfirm: (name: string, version: string) => string
  readonly rollingBack: (name: string) => string
  readonly rolledBack: (name: string, version: string) => string
  readonly rollbackFailed: string
  readonly disableConfirm: (name: string) => string
  readonly disabling: (name: string) => string
  readonly disabled: (name: string) => string
  readonly disableFailed: string
  readonly snapshotLoading: string
  readonly lastSuccessful: string
  readonly automaticSnapshot: string
  readonly noSnapshots: string
  readonly snapshotConfirm: string
  readonly snapshotFailed: string
  readonly snapshotRunning: string
  readonly snapshotNeedsNetwork: string
  readonly snapshotRolledBack: string
  readonly invalidDataHome: string
  readonly unreadableDataHome: string
  readonly unchangedDataHome: string
  readonly switchDataHomeFailed: string
  readonly exported: string
  readonly exportFailed: string
  readonly processRecoveryResetConfirm: string
  readonly processRecoveryResetting: string
  readonly processRecoveryResetFailed: string
  readonly moduleFallbackLockTitle: string
  readonly moduleFallbackLockAction: string
  readonly moduleFallbackLockState: (state: string, ownerPid?: number) => string
  readonly moduleFallbackLockInspectFailed: string
  readonly moduleFallbackLockConfirm: (ownerPid: number) => string
  readonly moduleFallbackLockClearing: (ownerPid: number) => string
  readonly moduleFallbackLockRestarting: string
  readonly moduleFallbackLockClearFailed: string
}

const chineseCopy: RecoveryCopy = {
  startupTitle: '正在启动 DeepSeek Harness', startupDescription: '正在准备本地运行环境与预设插件。会话和凭据仅保存在本机。',
  shutdownTitle: '正在安全关闭 DeepSeek Harness', shutdownDescription: '正在停止任务并回收受管进程。确认配置不再被占用后才会退出或重启。',
  shutdownFailedTitle: '后台进程回收未完成', shutdownFailedDescription: '已阻止退出或重启，避免另一个 Harness 进程在配置仍被占用时启动。',
  shutdownFailedHint: '请查看日志了解未退出的任务，然后重试回收。这里不会提供绕过检查的强制重启。',
  cleanupBlocked: '安全关闭已暂停', retryCleanup: '重试回收',
  recoveryTitle: '诊断模式', recoveryDescription: '正常启动已暂停。当前仅开放诊断与恢复工具，请查看原因、日志或选择一种恢复方式。',
  unknownFailureTitle: '启动原因尚未分类', affectedContext: values => `相关对象：${values.join(' · ')}`,
  paused: '启动已暂停', viewDetails: '查看错误详情', hideDetails: '收起错误详情', logs: '打开日志目录', logLabel: '日志：',
  slow: '启动时间较长，你可以打开 Harness 日志查看当前进度。',
  slowDetail: (task, elapsed, remaining) => remaining === undefined ? `${task} 已运行 ${elapsed} 秒。应用会自动降级或显示可恢复错误，不会无限等待。` : `${task} 已运行 ${elapsed} 秒，最迟约 ${remaining} 秒后自动降级。`,
  stages: { 'preparing-desktop': '正在准备桌面环境', 'preparing-runtime': '准备应用组件', 'checking-profile': '检查配置', 'verifying-plugin': '正在校验插件', 'extracting-plugin': '正在解压插件', 'configuring-plugin': '准备预设插件', 'starting-harness': '启动客户端', 'restarting-harness': '正在重新启动 Harness', 'waiting-background-tasks': '正在等待或取消后台修改任务', 'stopping-harness': '正在请求 Harness 和插件正常停止', 'reclaiming-processes': '正在回收受管进程树', 'checking-shutdown': '正在确认配置目录已解除占用', ready: '启动完成' },
  operations: { 'runtime-archive-verification': '正在校验本地运行组件', 'runtime-archive-extraction': '正在解压本地运行组件', 'prebuilt-profile-verification': '正在校验首次启动配置', 'prebuilt-profile-extraction': '正在解压首次启动配置', 'profile-read-only-check': '正在只读检查插件兼容性', 'profile-lock-wait': 'Profile 正被其他操作占用，等待其完成', 'profile-lock-diagnostics': 'Profile 正被其他操作占用，正在打开诊断模式', 'profile-diagnostics-ready': '诊断工具已就绪，正常 Profile 仍保持暂停', 'profile-check-timeout': '兼容性检查已超时，已跳过异常步骤并继续启动', 'online-plugin-check': '正在联网检查插件更新', 'online-plugin-selection': '请选择要更新的插件', 'online-plugin-download': '正在下载选中的插件更新', 'profile-repair': '正在修复 Profile', 'profile-initialize': '正在初始化全新 Profile', 'profile-initialize-failed': '全新 Profile 初始化失败', 'process-recovery-blocked': '后台进程恢复未完成，已打开诊断模式' },
  pluginLoading: '正在读取已安装插件…', pluginLoadFailed: '无法读取插件清单',
  pluginSource: source => ({ registry: '在线安装', bundled: '桌面预装', local: '本地来源', other: '其他来源' })[source],
  pluginPaused: '因插件环境暂停而未启动', pluginUnverified: '尚未验证启动', pluginInstalled: '已检测到安装文件', pluginMissing: '未检测到安装文件', pluginRecorded: '历史诊断记录',
  repairSourceBlocked: packages => `暂时无法修复：${packages} 的缺失来源没有匹配的内置版本。请先恢复这些自定义安装来源，再重试；未修改任何插件。`,
  repairSource: '修复安装来源', repairSourceConfirm: (name, version) => `将 ${name} 的失效本地安装来源替换为应用内置的 ${version} 版本？将保留恢复备份，不修改会话和凭据；这是版本替换，不是找回原版安装包。`,
  repairSourcePreparing: '正在准备安装来源修复…', repairSourcePrepared: '修复已准备，请重新尝试启动以验证。', repairSourceFailed: '安装来源修复失败',
  pluginAttention: code => code === 'desktop.plugin-archive-missing' ? '安装来源归档缺失' : code === 'desktop.plugin-operation-blocked' ? '安装操作被其他依赖阻断' : '需要检查',
  protectedComponents: count => `核心组件 ${count} 项 · 已锁定保护`, disablePlugin: '禁用', pluginDisabled: '已禁用',
  rollback: '回退至上一版本', rollbackUnavailable: '未找到可恢复的旧版本快照。可查看“回退插件快照”。',
  rollbackTarget: version => `回退至 ${version}`,
  rollbackConfirm: (name, version) => `将 ${name} 回退至历史快照记录的 ${version}？可能需要联网下载。仅更改此插件，不恢复其他插件或配置；完成后请重新尝试启动。`,
  rollingBack: name => `正在回退 ${name}…`,
  rolledBack: (name, version) => `${name} 的 ${version} 回退已准备。请重新尝试启动以应用并验证插件。`, rollbackFailed: '插件回退失败',
  disableConfirm: name => `禁用 ${name}？插件文件和配置会保留，重新启动后生效。`,
  disabling: name => `正在准备禁用 ${name}…`,
  disabled: name => `${name} 已准备禁用。可继续禁用其他插件，再点击“重新尝试启动”。`,
  disableFailed: '插件禁用失败',
  snapshotLoading: '正在读取快照…', lastSuccessful: '最近成功启动', automaticSnapshot: '自动快照', noSnapshots: '没有可用的插件快照',
  snapshotConfirm: '将恢复所选插件快照。会话、凭据和插件配置不会改变。是否继续？', snapshotFailed: '插件快照恢复失败', snapshotRunning: '正在校验、恢复并重新启动…', snapshotNeedsNetwork: '本地缓存不完整，原状态已恢复。允许联网后可重试。', snapshotRolledBack: '所选快照未能安全启动，已自动恢复到操作前状态。',
  invalidDataHome: '请选择受支持的 DSH 配置目录，或选择一个完全空的目录来新建配置。', unreadableDataHome: '无法读取所选目录，请检查目录权限后重试。', unchangedDataHome: '当前已在使用这个配置目录，请选择其他目录。', switchDataHomeFailed: '配置目录切换失败，请重试或查看日志。',
  exported: '诊断报告已导出', exportFailed: '诊断报告导出失败',
  processRecoveryResetConfirm: '仅重置后台进程恢复记录并重新启动，不会删除会话、配置、插件或凭据。是否继续？',
  processRecoveryResetting: '后台进程恢复记录已隔离，正在重新启动…', processRecoveryResetFailed: '无法重置后台进程恢复记录',
  moduleFallbackLockTitle: '共享依赖写锁', moduleFallbackLockAction: '确认进程已死亡后清理锁并重试',
  moduleFallbackLockState: (state, ownerPid) => state === 'dead'
    ? `持锁 PID ${ownerPid ?? '未知'} 已死亡，可以安全清理这一处锁。`
    : state === 'alive' ? `持锁 PID ${ownerPid ?? '未知'} 仍在运行。请先关闭对应进程，页面会自动重新检查。`
      : state === 'unknown' ? `无法确认持锁 PID ${ownerPid ?? '未知'} 是否已死亡，因此不会清理。`
        : state === 'missing' ? '写锁已经不存在，可以直接重新尝试启动。'
          : '写锁内容无效，无法可靠确认持锁进程，因此不会自动清理。',
  moduleFallbackLockInspectFailed: '无法检查共享依赖写锁',
  moduleFallbackLockConfirm: ownerPid => `系统已确认持锁 PID ${ownerPid} 死亡。仅删除 profiles/node_modules.lock 并重新启动，不修改插件、会话或凭据。是否继续？`,
  moduleFallbackLockClearing: ownerPid => `正在再次确认 PID ${ownerPid} 并清理失效锁…`, moduleFallbackLockRestarting: '失效锁已清理，正在重新启动…', moduleFallbackLockClearFailed: '无法安全清理共享依赖写锁',
}

const englishCopy: RecoveryCopy = {
  startupTitle: 'Starting DeepSeek Harness', startupDescription: 'Preparing the local runtime and preset plugins. Your sessions and credentials stay on this machine.',
  shutdownTitle: 'Closing DeepSeek Harness safely', shutdownDescription: 'Stopping tasks and reclaiming managed processes. Exit or restart continues only after the Profile is no longer in use.',
  shutdownFailedTitle: 'Background process cleanup did not complete', shutdownFailedDescription: 'Exit or restart was blocked so another Harness cannot start while the Profile may still be in use.',
  shutdownFailedHint: 'Inspect the log for the task that is still running, then retry cleanup. There is no force-restart bypass.',
  cleanupBlocked: 'Safe shutdown paused', retryCleanup: 'Retry cleanup',
  recoveryTitle: 'Diagnostics mode', recoveryDescription: 'Normal startup is paused. Only diagnostic and recovery tools are available until you inspect the cause or choose a recovery option.',
  unknownFailureTitle: 'Startup cause is not yet classified', affectedContext: values => `Affected: ${values.join(' · ')}`,
  paused: 'Startup paused', viewDetails: 'View error details', hideDetails: 'Hide error details', logs: 'Open log folder', logLabel: 'Log: ',
  slow: 'Startup is taking longer than expected. Open the Harness log to inspect its progress.',
  slowDetail: (task, elapsed, remaining) => remaining === undefined ? `${task} has run for ${elapsed}s. The app will degrade or show a recoverable error instead of waiting forever.` : `${task} has run for ${elapsed}s and will degrade in about ${remaining}s at the latest.`,
  stages: { 'preparing-desktop': 'Preparing desktop environment', 'preparing-runtime': 'Preparing application components', 'checking-profile': 'Checking configuration', 'verifying-plugin': 'Verifying plugin', 'extracting-plugin': 'Extracting plugin', 'configuring-plugin': 'Preparing preset plugins', 'starting-harness': 'Starting the client', 'restarting-harness': 'Restarting Harness', 'waiting-background-tasks': 'Waiting for or cancelling background mutations', 'stopping-harness': 'Requesting Harness and plugins to stop cleanly', 'reclaiming-processes': 'Reclaiming managed process trees', 'checking-shutdown': 'Confirming the Profile is no longer in use', ready: 'Startup complete' },
  operations: { 'runtime-archive-verification': 'Verifying local runtime components', 'runtime-archive-extraction': 'Extracting local runtime components', 'prebuilt-profile-verification': 'Verifying the first-start Profile', 'prebuilt-profile-extraction': 'Extracting the first-start Profile', 'profile-read-only-check': 'Checking configuration without changes', 'profile-lock-wait': 'Waiting for the operation that owns the Profile', 'profile-lock-diagnostics': 'Another operation owns the Profile; opening Diagnostics', 'profile-diagnostics-ready': 'Diagnostic tools are ready; the normal Profile remains paused', 'profile-check-timeout': 'Compatibility check timed out; skipped the step and continued startup', 'online-plugin-check': 'Checking for plugin updates online', 'online-plugin-selection': 'Select plugins to update', 'online-plugin-download': 'Downloading selected plugin updates', 'profile-repair': 'Repairing the Profile', 'profile-initialize': 'Initializing a new Profile', 'profile-initialize-failed': 'New Profile initialization failed', 'process-recovery-blocked': 'Background process recovery did not complete; Diagnostics is open' },
  pluginLoading: 'Loading installed plugins…', pluginLoadFailed: 'Could not load the plugin list',
  pluginSource: source => ({ registry: 'Online install', bundled: 'Desktop preset', local: 'Local source', other: 'Other source' })[source],
  pluginPaused: 'Not started: Profile paused', pluginUnverified: 'Startup not verified', pluginInstalled: 'Installation files detected', pluginMissing: 'Installation files not detected', pluginRecorded: 'Previous diagnostic record',
  repairSourceBlocked: packages => `Repair blocked: ${packages} have missing sources without matching bundled versions. Restore these custom sources before retrying; no plugin was changed.`,
  repairSource: 'Repair installation source', repairSourceConfirm: (name, version) => `Replace the missing local installation source for ${name} with bundled version ${version}? A recovery backup is retained; sessions and credentials remain unchanged. This replaces the version rather than recovering the original archive.`,
  repairSourcePreparing: 'Preparing installation-source repair…', repairSourcePrepared: 'Repair prepared. Retry startup to verify it.', repairSourceFailed: 'Installation-source repair failed',
  pluginAttention: code => code === 'desktop.plugin-archive-missing' ? 'Installation archive missing' : code === 'desktop.plugin-operation-blocked' ? 'Installation blocked by another dependency' : 'Inspection required',
  protectedComponents: count => `${count} core components · protected`, disablePlugin: 'Disable', pluginDisabled: 'Disabled',
  rollback: 'Roll back version', rollbackUnavailable: 'No restorable previous version was found. Check Plugin snapshots.',
  rollbackTarget: version => `Restore ${version}`,
  rollbackConfirm: (name, version) => `Restore ${name} to ${version} recorded in a previous snapshot? A network download may be required. Only this plugin is changed; other plugins and settings are not restored. Retry startup afterwards.`,
  rollingBack: name => `Rolling back ${name}…`,
  rolledBack: (name, version) => `Rollback of ${name} to ${version} is prepared. Retry startup to apply and verify the plugin.`, rollbackFailed: 'Plugin rollback failed',
  disableConfirm: name => `Disable ${name}? Its files and settings will be retained. The change takes effect on restart.`,
  disabling: name => `Preparing to disable ${name}…`,
  disabled: name => `${name} is staged for disablement. You can disable other plugins, then retry startup.`,
  disableFailed: 'Plugin disablement failed',
  snapshotLoading: 'Loading snapshots…', lastSuccessful: 'Last successful startup', automaticSnapshot: 'Automatic snapshot', noSnapshots: 'No plugin snapshots are available',
  snapshotConfirm: 'Restore the selected plugin snapshot? Sessions, credentials, and plugin configuration will not change.', snapshotFailed: 'Plugin snapshot restore failed', snapshotRunning: 'Verifying, restoring, and restarting…', snapshotNeedsNetwork: 'The local cache is incomplete and the prior state was restored. Allow network access to retry.', snapshotRolledBack: 'The selected snapshot did not start safely, so the pre-restore state was restored.',
  invalidDataHome: 'Choose a supported DSH data directory, or a completely empty folder for a new configuration.', unreadableDataHome: 'The selected directory cannot be read. Check its permissions and try again.', unchangedDataHome: 'This configuration directory is already active. Choose a different directory.', switchDataHomeFailed: 'Could not switch the configuration directory. Retry or inspect the log.',
  exported: 'Diagnostic report exported', exportFailed: 'Could not export the diagnostic report',
  processRecoveryResetConfirm: 'Reset only the background-process recovery record and restart? Sessions, settings, plugins, and credentials are not removed.',
  processRecoveryResetting: 'The background-process recovery record was quarantined. Restarting…', processRecoveryResetFailed: 'Could not reset the background-process recovery record',
  moduleFallbackLockTitle: 'Shared dependency writer lock', moduleFallbackLockAction: 'Verify the process is dead, clear the lock, and retry',
  moduleFallbackLockState: (state, ownerPid) => state === 'dead'
    ? `Owning PID ${ownerPid ?? 'unknown'} is dead. This one lock can be removed safely.`
    : state === 'alive' ? `Owning PID ${ownerPid ?? 'unknown'} is still running. Close that process; this page will check again automatically.`
      : state === 'unknown' ? `The operating system cannot confirm whether PID ${ownerPid ?? 'unknown'} is dead, so the lock will not be removed.`
        : state === 'missing' ? 'The writer lock no longer exists. You can retry startup directly.'
          : 'The writer lock is invalid, so its owner cannot be verified and it will not be removed automatically.',
  moduleFallbackLockInspectFailed: 'Could not inspect the shared dependency writer lock',
  moduleFallbackLockConfirm: ownerPid => `The operating system confirmed that owning PID ${ownerPid} is dead. Only profiles/node_modules.lock will be removed before startup is retried; plugins, sessions, and credentials are unchanged. Continue?`,
  moduleFallbackLockClearing: ownerPid => `Checking PID ${ownerPid} again and removing the stale lock…`, moduleFallbackLockRestarting: 'The stale lock was removed; retrying startup…', moduleFallbackLockClearFailed: 'Could not safely remove the shared dependency writer lock',
}

function localizeRecoveryWorkspace(copy: RecoveryCopy): void {
  const text: Record<string, [string, string]> = {
    '#home-title': ['选择修复方式', 'Choose a recovery option'], '#home-subtitle': ['四种方式相互独立，无需按顺序操作。', 'These options are independent and can be used in any order.'],
    '#card-plugins-title': ['管理插件', 'Manage plugins'], '#card-plugins-description': ['禁用最近安装或异常的外部插件。', 'Disable recently installed or unhealthy external plugins.'], '#card-plugins-action': ['打开插件管理 →', 'Open plugin manager →'],
    '#card-snapshots-title': ['回退插件快照', 'Roll back plugin snapshot'], '#card-snapshots-description': ['恢复到之前保存的插件状态。', 'Restore a previously saved plugin state.'], '#card-snapshots-action': ['查看快照 →', 'View snapshots →'],
    '#card-directory-title': ['切换配置目录', 'Switch data directory'], '#card-directory-description': ['使用其他配置，或在空目录重新开始。', 'Use another configuration or begin again in an empty folder.'], '#card-directory-action': ['选择目录 →', 'Choose directory →'],
    '#card-diagnostics-title': ['导出诊断', 'Export diagnostics'], '#card-diagnostics-description': ['保存脱敏日志，便于进一步排查。', 'Save a redacted report for further troubleshooting.'], '#card-diagnostics-action': ['导出诊断 →', 'Export diagnostics →'],
    '#tab-plugins': ['插件管理', 'Plugin manager'], '#tab-snapshots': ['回退插件快照', 'Plugin snapshots'], '#tab-directory': ['切换配置目录', 'Data directory'], '#tab-diagnostics': ['导出诊断', 'Diagnostics'],
    '#plugins-title': ['检查已安装的插件', 'Check installed plugins'], '#plugins-description': ['核心组件已保护，会话和凭据不受影响。', 'Core components are protected. Sessions and credentials are not affected.'], '#plugin-column-name': ['插件', 'Plugin'], '#plugin-column-version': ['版本', 'Version'], '#plugin-column-status': ['状态', 'Status'], '#plugin-empty': ['没有已安装的外部插件。', 'No external plugins are installed.'],
    '#snapshot-title': ['回退插件快照', 'Roll back plugin snapshot'], '#snapshot-description': ['仅恢复插件依赖、版本、顺序和构建许可，不会改变会话、凭据和插件配置。', 'Only plugin dependencies, versions, order and build permissions are restored.'], '#snapshot-restore': ['恢复快照', 'Restore snapshot'],
    '#directory-title': ['切换配置目录', 'Switch data directory'], '#directory-description': ['选择另一套已有配置，或选择空文件夹创建新配置。', 'Choose another existing configuration, or select an empty folder to create a new one.'], '#switch-data-home': ['选择目录', 'Choose directory'],
    '#diagnostics-title': ['导出诊断', 'Export diagnostics'], '#diagnostics-description': ['导出脱敏的启动与插件摘要，或打开本机日志目录进一步检查。', 'Export a redacted startup and plugin summary, or open the local log folder for deeper inspection.'], '#export-diagnostics': ['导出报告', 'Export report'], '#open-logs': ['打开日志目录', 'Open log folder'], '#reset-process-recovery': ['重置后台进程记录', 'Reset background process record'],
    '#safe-note': ['诊断模式不会加载当前 Profile 的第三方插件，也不会修改会话和凭据。', 'Diagnostics mode does not load third-party plugins from the active Profile or modify sessions and credentials.'], '#footer-hint': ['“继续”会先关闭诊断环境，再重新尝试正常启动。', 'Continue closes the diagnostic environment before retrying normal startup.'], '#exit': ['退出', 'Quit'], '#retry': ['重新尝试启动', 'Retry startup'],
  }
  const chinese = copy === chineseCopy
  for (const [selector, values] of Object.entries(text)) element<HTMLElement>(selector).textContent = values[chinese ? 0 : 1]
  element<HTMLElement>('.tabs').setAttribute('aria-label', chinese ? '修复选项' : 'Recovery options')
  const network = element<HTMLLabelElement>('.snapshot-network')
  const input = element<HTMLInputElement>('#snapshot-network')
  network.replaceChildren(input, ` ${chinese ? '本地缓存不完整时允许联网下载' : 'Allow network if the local cache is incomplete'}`)
}
