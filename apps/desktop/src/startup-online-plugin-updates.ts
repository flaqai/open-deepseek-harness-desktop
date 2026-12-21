/** Plan optional registry updates before desktop-owned presets are installed. */

import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { gt, prerelease, satisfies, valid, validRange } from 'semver'
import { desktopDictionary } from './desktop-locale.ts'
import { readRecoveryPluginInventory } from './recovery-plugins.ts'

export interface StartupOnlinePluginVersion {
  readonly packageName: string
  readonly version: string
}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

export interface StartupPluginUpdateOffer extends StartupOnlinePluginVersion {
  readonly installedVersion: string
}

/** Text and optional package choices rendered by the local startup page. */
export interface StartupPluginUpdatePrompt {
  readonly title: string
  readonly message: string
  readonly detail?: string
  readonly warning?: string
  readonly offers?: readonly StartupPluginUpdateOffer[]
  readonly accept: string
  readonly dismiss?: string
}

function onlineBinding(spec: string): boolean {
  return registryBinding(spec) || /^(?:npm:|github:|git\+https:\/\/|git\+ssh:\/\/|git@github\.com:)/iu.test(spec)
}

function registryBinding(spec: string): boolean {
  return spec.trim() !== '' && (spec === 'latest' || validRange(spec) !== null)
}

/** A direct online binding takes priority over a preset; stable registry packages can be checked here. */
export async function readStartupOnlinePlugins(
  home: string,
): Promise<{ bindings: Set<string>; candidates: StartupOnlinePluginVersion[] }> {
  const profile = join(home, 'profiles', 'web', 'package.json')
  const { dependencies } = JSON.parse(await readFile(profile, 'utf8')) as { dependencies?: Record<string, string> }
  const bindings = new Set(Object.entries(dependencies ?? {}).filter(([, spec]) => (
    typeof spec === 'string' && onlineBinding(spec)
  )).map(([name]) => name))
  const { plugins } = await readRecoveryPluginInventory(home)
  const candidates = plugins.flatMap((plugin) => {
    const spec = dependencies?.[plugin.packageName]
    if (spec === undefined || !registryBinding(spec) || !plugin.enabled || plugin.installation !== 'installed'
      || plugin.version === undefined || valid(plugin.version) === null) return []
    return [{ packageName: plugin.packageName, version: plugin.version }]
  })
  return { bindings, candidates }
}

/** Verify identity and apply the Loader's engine-first compatibility rules before touching the candidate. */
export function compatibleOnlineUpdate(
  current: StartupOnlinePluginVersion, metadata: unknown, harnessVersion: string, platform: NodeJS.Platform,
): StartupOnlinePluginVersion | undefined {
  if (!record(metadata) || !record(metadata.dsh) || !record(metadata.dsh.bundle)) return undefined
  const version = metadata.version
  const { patch, platforms } = metadata.dsh.bundle
  if (metadata.name !== current.packageName || typeof version !== 'string' || valid(version) === null
    || prerelease(version) !== null || !gt(version, current.version)
    || !(typeof patch === 'string' && patch.length > 0
      || Array.isArray(patch) && patch.length > 0 && patch.every(path => typeof path === 'string' && path.length > 0))
    || (platforms !== undefined && (!Array.isArray(platforms) || !platforms.every(id => typeof id === 'string')
      || !platforms.includes(platform)))) return undefined
  if (metadata.engines !== undefined && !record(metadata.engines)) return undefined
  const engine = metadata.engines?.dsh
  const matchesHost = (range: unknown): boolean => {
    if (typeof range !== 'string' || range.trim() === '') return false
    if (engine === undefined && ['workspace:^', 'workspace:~', 'workspace:*'].includes(range)) return true
    return satisfies(harnessVersion, range, { includePrerelease: true })
  }
  if (engine !== undefined) {
    if (!matchesHost(engine)) return undefined
  } else if (metadata.peerDependencies !== undefined) {
    if (!record(metadata.peerDependencies)) return undefined
    for (const [name, range] of Object.entries(metadata.peerDependencies)) {
      if ((name === '@deepseek-ai/dsh' || name.startsWith('@deepseek-ai/dsh-')) && !matchesHost(range)) return undefined
    }
  }
  return { packageName: current.packageName, version }
}

/** Native copy is independent of the Profile and the plugin market. */
export function startupOnlinePluginUpdateCopy(locale: string) {
  return desktopDictionary(locale, {
    zh: {
      previewTitle: '插件更新 · 开发预览', previewDetail: '使用模拟数据，仅预览界面。',
      previewSkipped: '已跳过更新', previewUpdated: '已模拟更新选中的插件',
      previewReplay: '再试一次', previewClose: '关闭预览',
      title: '更新已安装的插件',
      check: '桌面客户端已升级。要联网检查已安装插件的兼容更新吗？已有在线来源优先，其余预装插件由客户端处理。',
      checkAction: '联网检查', continueAction: '跳过并启动',
      install: '勾选要下载的插件。未勾选的插件保留当前版本。',
      installAction: '下载并更新',
      noUpdates: '没有找到可安装的兼容更新。',
      checkFailed: '部分插件来源未能检查。你可以继续启动。',
      installFailed: '本次插件更新未能完成。将继续启动。',
      responseFailed: '操作未完成，请重试。',
    },
    en: {
      previewTitle: 'Plugin updates · Development preview', previewDetail: 'This preview uses simulated plugin updates.',
      previewSkipped: 'Updates skipped', previewUpdated: 'Simulated updates for selected plugins',
      previewReplay: 'Replay', previewClose: 'Close preview',
      title: 'Update installed plugins',
      check: 'Desktop was upgraded. Check online for compatible updates to installed plugins? Existing online sources take priority over bundled presets.',
      checkAction: 'Check online', continueAction: 'Skip and start',
      install: 'Select plugins to download. Unselected plugins keep their current versions.',
      installAction: 'Download and update',
      noUpdates: 'No installable compatible updates were found.',
      checkFailed: 'Some plugin sources could not be checked. You can continue starting the app.',
      installFailed: 'Plugin updates could not finish. The app will continue starting.',
      responseFailed: 'The action could not be completed. Please try again.',
    },
    ru: {
      previewTitle: 'Обновления плагинов · Предпросмотр для разработчиков', previewDetail: 'Обновления в этом окне имитируются.',
      previewSkipped: 'Обновления пропущены', previewUpdated: 'Обновление выбранных плагинов смоделировано',
      previewReplay: 'Повторить', previewClose: 'Закрыть просмотр',
      title: 'Обновить установленные плагины',
      check: 'Приложение обновлено. Проверить совместимые обновления в сети? Выбранные источники имеют приоритет над встроенными.',
      checkAction: 'Проверить в сети', continueAction: 'Пропустить и запустить',
      install: 'Выберите плагины для загрузки. Остальные сохранят текущую версию.',
      installAction: 'Скачать и обновить',
      noUpdates: 'Совместимых обновлений нет.',
      checkFailed: 'Не удалось проверить некоторые источники. Можно продолжить запуск.',
      installFailed: 'Не удалось завершить обновление плагинов. Запуск продолжится.',
      responseFailed: 'Не удалось выполнить действие. Попробуйте ещё раз.',
    },
    es: {
      previewTitle: 'Actualizaciones de plugins · Vista previa de desarrollo', previewDetail: 'Esta vista simula las actualizaciones.',
      previewSkipped: 'Actualizaciones omitidas', previewUpdated: 'Se simuló la actualización de los plugins seleccionados',
      previewReplay: 'Repetir', previewClose: 'Cerrar vista previa',
      title: 'Actualizar los plugins instalados',
      check: 'La aplicación se actualizó. ¿Buscar actualizaciones compatibles en línea? Las fuentes configuradas tienen prioridad.',
      checkAction: 'Buscar en línea', continueAction: 'Omitir e iniciar',
      install: 'Selecciona los plugins que quieres descargar. Los demás conservarán su versión actual.',
      installAction: 'Descargar y actualizar',
      noUpdates: 'No hay actualizaciones compatibles disponibles.',
      checkFailed: 'No se pudieron consultar algunas fuentes. Puedes continuar con el inicio.',
      installFailed: 'No se pudieron actualizar los plugins. La aplicación seguirá iniciándose.',
      responseFailed: 'No se pudo completar la acción. Inténtalo de nuevo.',
    },
    fr: {
      previewTitle: 'Mises à jour des extensions · Aperçu de développement', previewDetail: 'Cet aperçu simule les mises à jour.',
      previewSkipped: 'Mises à jour ignorées', previewUpdated: 'Mise à jour des extensions sélectionnées simulée',
      previewReplay: 'Rejouer', previewClose: 'Fermer l’aperçu',
      title: 'Mettre à jour les extensions installées',
      check: 'Application mise à jour. Rechercher des mises à jour compatibles en ligne ? Les sources configurées sont prioritaires.',
      checkAction: 'Rechercher en ligne', continueAction: 'Ignorer et démarrer',
      install: 'Sélectionnez les extensions à télécharger. Les autres conserveront leur version actuelle.',
      installAction: 'Télécharger et mettre à jour',
      noUpdates: 'Aucune mise à jour compatible disponible.',
      checkFailed: 'Certaines sources sont inaccessibles. Vous pouvez poursuivre le démarrage.',
      installFailed: 'La mise à jour des extensions a échoué. Le démarrage va se poursuivre.',
      responseFailed: 'Impossible de terminer cette action. Réessayez.',
    },
    'pt-BR': {
      previewTitle: 'Atualizações de plugins · Prévia de desenvolvimento', previewDetail: 'Esta prévia simula as atualizações.',
      previewSkipped: 'Atualizações ignoradas', previewUpdated: 'Atualização dos plugins selecionados simulada',
      previewReplay: 'Repetir', previewClose: 'Fechar prévia',
      title: 'Atualizar plugins instalados',
      check: 'O aplicativo foi atualizado. Buscar atualizações compatíveis online? As fontes configuradas têm prioridade.',
      checkAction: 'Buscar online', continueAction: 'Pular e iniciar',
      install: 'Selecione os plugins para baixar. Os demais manterão a versão atual.',
      installAction: 'Baixar e atualizar',
      noUpdates: 'Nenhuma atualização compatível disponível.',
      checkFailed: 'Não foi possível consultar algumas fontes. Você pode continuar a inicialização.',
      installFailed: 'Não foi possível atualizar os plugins. A inicialização continuará.',
      responseFailed: 'Não foi possível concluir a ação. Tente novamente.',
    },
    de: {
      previewTitle: 'Plugin-Updates · Entwicklervorschau', previewDetail: 'Diese Vorschau simuliert die Updates.',
      previewSkipped: 'Updates übersprungen', previewUpdated: 'Update der ausgewählten Plugins simuliert',
      previewReplay: 'Wiederholen', previewClose: 'Vorschau schließen',
      title: 'Installierte Plugins aktualisieren',
      check: 'App aktualisiert. Online nach kompatiblen Updates suchen? Eingerichtete Onlinequellen haben Vorrang.',
      checkAction: 'Online suchen', continueAction: 'Überspringen und starten',
      install: 'Wähle die Plugins zum Herunterladen aus. Andere Plugins behalten ihre aktuelle Version.',
      installAction: 'Herunterladen und aktualisieren',
      noUpdates: 'Keine kompatiblen Updates verfügbar.',
      checkFailed: 'Einige Quellen konnten nicht geprüft werden. Du kannst die App trotzdem starten.',
      installFailed: 'Die Plugins konnten nicht aktualisiert werden. Die App startet trotzdem.',
      responseFailed: 'Aktion fehlgeschlagen. Versuche es erneut.',
    },
    ja: {
      previewTitle: 'プラグインの更新 · 開発用プレビュー', previewDetail: 'プレビューでは更新をシミュレートします。',
      previewSkipped: '更新をスキップしました', previewUpdated: '選択したプラグインの更新をシミュレートしました',
      previewReplay: 'もう一度試す', previewClose: 'プレビューを閉じる',
      title: 'インストール済みのプラグインを更新',
      check: 'アプリが更新されました。互換性のある更新をオンラインで確認しますか？設定済みの配布元を同梱版より優先します。',
      checkAction: 'オンラインで確認', continueAction: 'スキップして起動',
      install: 'ダウンロードするプラグインを選択してください。選択しなかったものは現在のバージョンを維持します。',
      installAction: 'ダウンロードして更新',
      noUpdates: '互換性のある更新はありません。',
      checkFailed: '一部の配布元を確認できませんでした。起動を続けられます。',
      installFailed: 'プラグインを更新できませんでした。起動を続けます。',
      responseFailed: '操作を完了できませんでした。もう一度お試しください。',
    },
    ko: {
      previewTitle: '플러그인 업데이트 · 개발용 미리 보기', previewDetail: '미리 보기에서는 업데이트를 시뮬레이션합니다.',
      previewSkipped: '업데이트를 건너뛰었습니다', previewUpdated: '선택한 플러그인의 업데이트를 시뮬레이션했습니다',
      previewReplay: '다시 시도', previewClose: '미리 보기 닫기',
      title: '설치된 플러그인 업데이트',
      check: '앱이 업데이트되었습니다. 호환되는 업데이트를 온라인에서 확인할까요? 기존 온라인 소스를 기본 제공 버전보다 우선합니다.',
      checkAction: '온라인에서 확인', continueAction: '건너뛰고 시작',
      install: '다운로드할 플러그인을 선택하세요. 선택하지 않은 플러그인은 현재 버전을 유지합니다.',
      installAction: '다운로드 및 업데이트',
      noUpdates: '호환되는 업데이트가 없습니다.',
      checkFailed: '일부 소스를 확인하지 못했습니다. 앱 시작을 계속할 수 있습니다.',
      installFailed: '플러그인을 업데이트하지 못했습니다. 앱 시작을 계속합니다.',
      responseFailed: '작업을 완료하지 못했습니다. 다시 시도하세요.',
    },
  })
}
