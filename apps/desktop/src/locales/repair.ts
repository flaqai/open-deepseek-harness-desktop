import { desktopDictionary } from '../desktop-locale.ts'

/** Desktop-confirmed messages. An Agent never supplies approval wording. */
export function repairCopy(locale: string) {
  return desktopDictionary(locale, {
    zh: {
      failed: '安全模式无法启动。可导出脱敏资料继续排查。',
      diagnostics: '诊断模式',
      confirm: '允许在副本中修复插件依赖并复检？可能需要下载依赖。返回诊断页重试启动后才会启用。',
      discard: '放弃本次助手准备的修复副本？',
      buttons: ['取消', '允许'],
    },
    en: {
      failed: 'Safe mode could not start. Export diagnostics for offline review.',
      diagnostics: 'Diagnostics',
      confirm: 'Repair and verify plugin dependencies in a copy? Downloads may be required. Changes apply on retry from Diagnostics.',
      discard: 'Discard the repair candidate prepared by this assistant?',
      buttons: ['Cancel', 'Allow'],
    },
  })
}
