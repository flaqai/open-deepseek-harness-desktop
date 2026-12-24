!include "FileFunc.nsh"
!include "LogicLib.nsh"
!include "nsDialogs.nsh"

!define CLI_PATH_REGISTRY_KEY "Software\FLAQ.AI\DeepSeek Harness"
!define CLI_PATH_REGISTRY_VALUE "CliPathRegistered"
!define CLI_PATH_DIRECTORY_VALUE "CliPathDirectory"

Var DesktopOldDirectory
Var DesktopDiagnosticDirectory
Var DesktopRegistrationRoot

# This include is expanded before electron-builder inserts MUI_LANGUAGE, so the
# symbolic LANG_* constants do not exist yet. Use stable Windows LCIDs instead.
LangString CliPageTitle 2052 "命令行工具"
LangString CliPageTitle 1033 "Command-line tool"
LangString CliPageSubtitle 2052 "选择是否在终端中直接使用客户端内置的 dsh"
LangString CliPageSubtitle 1033 "Choose whether the desktop-managed dsh is available in terminals"
LangString CliPathCheckbox 2052 "将 dsh 添加到当前用户 PATH"
LangString CliPathCheckbox 1033 "Add dsh to the current-user PATH"
LangString CliPathDescription 2052 "不会注册 npm 或 pnpm，也不会修改 DSH_HOME。dsh 会跟随客户端中选择的数据目录；安装后请打开新的终端窗口。"
LangString CliPathDescription 1033 "npm, pnpm, and DSH_HOME are not changed. dsh follows the data directory selected in the desktop app. Open a new terminal after installation."
LangString CliConflict 2052 "检测到 PATH 中已有其他 dsh。此选项默认关闭；强制勾选会让客户端内置 dsh 优先。"
LangString CliConflict 1033 "Another dsh was found on PATH. This option stays off by default; selecting it makes the desktop-managed dsh take priority."
LangString CliPathFailure 2052 "无法更新当前用户 PATH。应用已正常安装，但 dsh 命令尚未注册。"
LangString CliPathFailure 1033 "The current-user PATH could not be updated. The app was installed, but dsh was not registered."
LangString AppProcessesRunning 2052 "检测到以下由 Open DeepSeek Harness Desktop 安装目录启动的进程。继续后，安装程序会先请求它们正常退出，随后关闭仍在运行的进程。"
LangString AppProcessesRunning 1033 "The following processes were started from the Open DeepSeek Harness Desktop installation. Continuing asks them to exit and then closes any that remain."
LangString AppProcessesRemain 2052 "仍有进程无法关闭。它们可能使用了更高权限。请根据下方的 PID 和路径手动关闭，然后重试。"
LangString AppProcessesRemain 1033 "Some processes could not be closed, possibly because they run with higher privileges. Close the listed PIDs and paths, then retry."
LangString AppProcessInspectionFailed 2052 "安装程序无法安全检查 Open DeepSeek Harness Desktop 进程。为避免损坏安装，本次操作已停止。"
LangString AppProcessInspectionFailed 1033 "The installer could not safely inspect Open DeepSeek Harness Desktop processes. Installation has stopped to avoid corrupting the application."
LangString UpgradeCleanupFailed 2052 "旧版本卸载失败或安装注册信息损坏，本次升级已停止，未写入新版本文件。具体失败文件未知；旧版本是否恢复需检查日志，不能据此确认旧版可用。请关闭占用程序或使用匹配权限后重新运行安装包。"
LangString UpgradeCleanupFailed 1033 "The previous version could not be uninstalled, or its installation registration is invalid. Upgrade stopped before copying new files. The failed file is unknown; restoration of the old version is not confirmed. Review the logs, close locking programs or use matching privileges, then run the installer again."
LangString OrphanRegistrationConfirm 2052 "已确认旧程序目录不存在，但仍有本应用的安装记录。是否先备份并移除这些残留记录，然后继续全新安装？$\r$\n$\r$\n只处理下方注册范围中的本应用记录，不会删除任何用户的配置、历史或其他个人数据。请先关闭其他安装程序。$\r$\n注册范围：$DesktopRegistrationRoot$\r$\n旧目录：$DesktopOldDirectory$\r$\n备份目录：$DesktopDiagnosticDirectory"
LangString OrphanRegistrationConfirm 1033 "The previous application directory is missing, but this app's installation records remain. Back up and remove these verified stale records, then continue with a new installation?$\r$\n$\r$\nOnly this app's records in the registry scope below are affected. All users' settings, history, and other personal data are preserved. Close other installers first.$\r$\nRegistry scope: $DesktopRegistrationRoot$\r$\nOld directory: $DesktopOldDirectory$\r$\nBackups: $DesktopDiagnosticDirectory"
LangString OrphanRegistrationStopped 2052 "旧程序目录已不存在，安装记录尚未清理。本次未写入新文件。请交互式运行安装包并确认修复，或使用仓库 tools/windows-install-repair 中的修复工具；静默安装不会自动删除注册信息。"
LangString OrphanRegistrationStopped 1033 "The previous application directory is missing and its installation records remain. No new files were written. Run the installer interactively and confirm repair, or use the tool in the repository's tools/windows-install-repair folder. Silent installation does not remove registration automatically."
LangString UninstallRegistrationChanged 2052 "卸载器与当前安装记录的目录或版本不一致，或无法安全确认所属关系。卸载已在移除文件和个人数据之前停止。请使用当前安装目录中的卸载器，或保留日志联系支持。"
LangString UninstallRegistrationChanged 1033 "This uninstaller does not match the registered installation directory or version, or ownership could not be verified safely. Uninstall stopped before removing files or personal data. Use the uninstaller in the current installation, or keep the diagnostics and contact support."
LangString InstallerDiagnosticsFailed 2052 "无法创建或写入安装诊断日志。为避免无法追踪的安装失败，本次操作已停止。请检查临时目录权限和磁盘空间。"
LangString InstallerDiagnosticsFailed 1033 "Installation diagnostics could not be created or written. Installation stopped. Check temporary-directory permissions and free disk space."
LangString InstallerExtractFailed 2052 "安装包解压失败，安装尚未完成。旧版可能已经卸载，不能确认旧版仍可用。请保留日志并检查磁盘空间或重新下载安装包。"
LangString InstallerExtractFailed 1033 "Package extraction failed; installation is incomplete. The previous version may already have been removed and is not confirmed usable. Keep the logs, check free disk space, or download the installer again."
LangString InstallerCopyFailed 2052 "新文件写入或完整性核验失败，安装不完整，未登记新版本成功。旧版可能已经卸载，本次未恢复旧版。请保留日志，排除文件占用、磁盘空间或权限问题后重新运行安装包。"
LangString InstallerCopyFailed 1033 "Writing or verifying the new files failed. Installation is incomplete; the new version was not registered as successful. The previous version may already have been removed and was not restored. Keep the logs, resolve file locks, disk space or permissions, then run the installer again."
LangString UninstallFilesFailed 2052 "应用文件移除失败，卸载已停止，尚未清理命令行注册、快捷方式和卸载注册信息，也未按本次选择删除个人数据。请保留诊断日志；文件恢复结果以日志为准，不能据此确认应用仍可用。"
LangString UninstallFilesFailed 1033 "Application-file removal failed. Uninstall stopped before command-line registration, shortcuts, uninstall registration, or the selected personal data were removed. Keep the diagnostics. File restoration is recorded in the logs; the application is not confirmed usable."
LangString UninstallDataPageTitle 2052 "本地配置和数据"
LangString UninstallDataPageTitle 1033 "Local configuration and data"
LangString UninstallDataPageSubtitle 2052 "选择卸载应用后是否保留个人数据"
LangString UninstallDataPageSubtitle 1033 "Choose whether personal data remains after uninstalling the app"
LangString UninstallDataCheckbox 2052 "同时删除本应用的本地配置和数据"
LangString UninstallDataCheckbox 1033 "Also delete this app's local configuration and data"
LangString UninstallDataDescription 2052 "包括对话历史、模型与凭据设置、插件、插件快照、日志、缓存和桌面偏好。删除可释放磁盘空间，并可能清除由损坏配置引起的错误。"
LangString UninstallDataDescription 1033 "Includes conversation history, model and credential settings, plugins, plugin snapshots, logs, caches, and desktop preferences. Deleting can free disk space and may clear errors caused by damaged configuration."
LangString UninstallDataExternal 2052 "手动选择并直接复用的官方 .dsh、其他外部配置目录，以及同一应用根目录内的源码开发版数据均不会被删除。"
LangString UninstallDataExternal 1033 "A directly reused official .dsh, another external data directory, and source-development data inside the same app root are all preserved."
LangString UninstallDataWarning 2052 "警告：删除后无法恢复。请先备份需要保留的历史记录、配置和插件数据。"
LangString UninstallDataWarning 1033 "Warning: deletion cannot be undone. Back up any history, configuration, and plugin data that you want to keep."
LangString UninstallDataConfirm 2052 "确定要永久删除本应用的全部本地配置和数据吗？$\r$\n$\r$\n其中包括对话历史、模型与凭据设置、插件和快照。此操作无法撤销。"
LangString UninstallDataConfirm 1033 "Permanently delete all local configuration and data owned by this app?$\r$\n$\r$\nThis includes conversation history, model and credential settings, plugins, and snapshots. This cannot be undone."
LangString UninstallDataDeleteFailed 2052 "部分安装版数据无法删除，可能仍被其他进程占用。卸载完成后请关闭相关程序，再清理下列目录中除 development 以外的内容：$\r$\n$APPDATA\open-deepseek-harness-desktop"
LangString UninstallDataDeleteFailed 1033 "Some installed-app data could not be deleted, possibly because another process is still using it. After uninstalling, close that program and remove the contents below except development:$\r$\n$APPDATA\open-deepseek-harness-desktop"

Var ProcessGuardOutput
Var DesktopRegistrationPowerShellPath

# Persistent, unique per invocation; never put the only evidence in PLUGINSDIR.
!macro DesktopEnsureDiagnostics
  ${If} $DesktopDiagnosticDirectory == ""
    GetTempFileName $DesktopDiagnosticDirectory "$TEMP"
    Delete "$DesktopDiagnosticDirectory"
    StrCpy $DesktopDiagnosticDirectory "$DesktopDiagnosticDirectory.dsh-install"
    ClearErrors
    CreateDirectory "$DesktopDiagnosticDirectory"
    IfErrors 0 +4
      SetErrorLevel 43
      MessageBox MB_OK|MB_ICONSTOP "$(InstallerDiagnosticsFailed)" /SD IDOK
      Quit
    DetailPrint "Installer diagnostics: $DesktopDiagnosticDirectory"
  ${EndIf}
!macroend

!macro DesktopLog TEXT
  !insertmacro DesktopEnsureDiagnostics
  ClearErrors
  FileOpen $3 "$DesktopDiagnosticDirectory\installer.log" a
  IfErrors 0 +4
    SetErrorLevel 43
    MessageBox MB_OK|MB_ICONSTOP "$(InstallerDiagnosticsFailed)" /SD IDOK
    Quit
  # NSIS append mode preserves contents but starts at offset zero.
  FileSeek $3 0 END
  IfErrors 0 +5
    FileClose $3
    SetErrorLevel 43
    MessageBox MB_OK|MB_ICONSTOP "$(InstallerDiagnosticsFailed)" /SD IDOK
    Quit
  FileWriteUTF16LE $3 "${TEXT}$\r$\n"
  IfErrors 0 +5
    FileClose $3
    SetErrorLevel 43
    MessageBox MB_OK|MB_ICONSTOP "$(InstallerDiagnosticsFailed)" /SD IDOK
    Quit
  FileClose $3
!macroend

# Resolve electron-builder's symbolic shell context before crossing the PowerShell boundary.
# Explicit HKCU checks during an all-users upgrade must remain HKCU.
!macro DesktopResolveRegistrationRoot ROOT_KEY
  StrCpy $DesktopRegistrationRoot "${ROOT_KEY}"
  ${If} $DesktopRegistrationRoot == "SHELL_CONTEXT"
    StrCpy $DesktopRegistrationRoot "HKEY_CURRENT_USER"
    ${If} $installMode == "all"
      StrCpy $DesktopRegistrationRoot "HKEY_LOCAL_MACHINE"
    ${EndIf}
  ${EndIf}
!macroend

!macro DesktopRegistrationHelpers
  InitPluginsDir
  File /oname=$PLUGINSDIR\windows-registration.ps1 "${BUILD_RESOURCES_DIR}\windows-registration.ps1"
  File /oname=$PLUGINSDIR\installer-registration.ps1 "${BUILD_RESOURCES_DIR}\installer-registration.ps1"
  StrCpy $DesktopRegistrationPowerShellPath "$SYSDIR\WindowsPowerShell\v1.0\powershell.exe"
  # A 32-bit NSIS process must export the same 64-bit registry view it inspected.
  IfFileExists "$WINDIR\Sysnative\WindowsPowerShell\v1.0\powershell.exe" 0 +2
    StrCpy $DesktopRegistrationPowerShellPath "$WINDIR\Sysnative\WindowsPowerShell\v1.0\powershell.exe"
!macroend

!macro DesktopCheckProcesses DIRECTORY
  !insertmacro DesktopEnsureDiagnostics
  InitPluginsDir
  File /oname=$PLUGINSDIR\installer-process-guard.ps1 "${BUILD_RESOURCES_DIR}\installer-process-guard.ps1"
  System::Call 'kernel32::GetCurrentProcessId() i.r9'
  nsExec::ExecToStack '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "$PLUGINSDIR\installer-process-guard.ps1" -Action inspect -InstallDirectory "${DIRECTORY}" -AdditionalInstallDirectory "$INSTDIR" -AppExecutable "${APP_EXECUTABLE_FILENAME}" -ExcludeProcessId $9 -DiagnosticDirectory "$DesktopDiagnosticDirectory"'
  Pop $0
  Pop $ProcessGuardOutput
  DetailPrint "$ProcessGuardOutput"
  ${If} $0 == 10
    ${StdUtils.GetParameter} $1 "DSHAUTO" ""
    ${If} $1 == "1"
      !insertmacro DesktopLog "automatic-update-refused active-processes"
      SetErrorLevel 20
      Quit
    ${EndIf}
    ${IfNot} ${Silent}
      MessageBox MB_OKCANCEL|MB_ICONEXCLAMATION "$(AppProcessesRunning)$\r$\n$ProcessGuardOutput" IDOK +3
        SetErrorLevel 1
        Quit
    ${EndIf}
    nsExec::ExecToStack '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "$PLUGINSDIR\installer-process-guard.ps1" -Action stop -InstallDirectory "${DIRECTORY}" -AdditionalInstallDirectory "$INSTDIR" -AppExecutable "${APP_EXECUTABLE_FILENAME}" -ExcludeProcessId $9 -DiagnosticDirectory "$DesktopDiagnosticDirectory"'
    Pop $0
    Pop $ProcessGuardOutput
    DetailPrint "$ProcessGuardOutput"
  ${EndIf}
  ${If} $0 != 0
    !insertmacro DesktopLog "process-inspection-stopped result=$0 directory=${DIRECTORY}"
    MessageBox MB_OK|MB_ICONSTOP "$(AppProcessInspectionFailed)$\r$\n$ProcessGuardOutput$\r$\n$DesktopDiagnosticDirectory" /SD IDOK
    SetErrorLevel 20
    Quit
  ${EndIf}
!macroend

!macro customCheckAppRunning
  !insertmacro DesktopEnsureDiagnostics
  !insertmacro DesktopLog "process-check target=$INSTDIR"
  # No process lookup is needed for an empty, new target directory.
  IfFileExists "$INSTDIR\${APP_EXECUTABLE_FILENAME}" process_guard_inspect
  IfFileExists "$INSTDIR\resources\*.*" process_guard_inspect
  Goto process_guard_done
  process_guard_inspect:
  !insertmacro DesktopCheckProcesses "$INSTDIR"
  process_guard_done:
!macroend

!ifndef BUILD_UNINSTALLER
  Var CliPathCheckboxHandle
  Var CliPathRequested
  Var DesktopOldUninstaller
  Var DesktopOldUninstallerName
  Var DesktopUninstallArguments
  Var DesktopRegistrationResult

  !macro customUnInstallCheck
    Call DesktopHandleOldUninstallResult
  !macroend

  !macro customUnInstallCheckCurrentUser
    Call DesktopHandleOldUninstallResult
  !macroend

  # Invoked inside uninstallOldVersion before the upstream generic retry loop.
  !macro customUninstallOldVersion
    StrCpy $DesktopOldDirectory "$installationDir"
    StrCpy $DesktopOldUninstaller "$uninstallerFileName"
    ${GetFileName} "$DesktopOldUninstaller" $DesktopOldUninstallerName
    StrCpy $DesktopUninstallArguments "$0"
    !insertmacro DesktopResolveRegistrationRoot "$rootKey"
    !insertmacro DesktopLog "uninstall-start mode=$DesktopUninstallArguments old=$DesktopOldDirectory target=$INSTDIR uninstaller=$DesktopOldUninstaller"
    Call DesktopTryOrphanRegistrationRepair
    ${If} $DesktopRegistrationResult == 10
      StrCpy $R0 0
      ClearErrors
      Return
    ${ElseIf} $DesktopRegistrationResult != 0
      StrCpy $R0 3
      ClearErrors
      Return
    ${EndIf}
    !insertmacro DesktopCheckProcesses "$DesktopOldDirectory"
    File /oname=$PLUGINSDIR\installer-upgrade.ps1 "${BUILD_RESOURCES_DIR}\installer-upgrade.ps1"
    File /oname=$PLUGINSDIR\installer-removal.ps1 "${BUILD_RESOURCES_DIR}\installer-removal.ps1"
    File /oname=$PLUGINSDIR\installer-removal-native.cs "${BUILD_RESOURCES_DIR}\installer-removal-native.cs"
    nsExec::ExecToStack '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "$PLUGINSDIR\installer-upgrade.ps1" -InstallDirectory "$DesktopOldDirectory" -UninstallerPath "$DesktopOldUninstaller" -UninstallerName "$DesktopOldUninstallerName" -AppExecutable "${APP_EXECUTABLE_FILENAME}" -UninstallArguments "$DesktopUninstallArguments" -TemporaryDirectory "$PLUGINSDIR" -DiagnosticDirectory "$DesktopDiagnosticDirectory"'
    Pop $R0
    Pop $ProcessGuardOutput
    DetailPrint "$ProcessGuardOutput"
    !insertmacro DesktopLog "uninstall-result=$R0 old=$DesktopOldDirectory failed-file=unknown"
    ClearErrors
  !macroend

  !macro customUninstallMissingRegistration
    !insertmacro readReg $DesktopOldDirectory "$rootKey" "${INSTALL_REGISTRY_KEY}" InstallLocation
    !insertmacro DesktopResolveRegistrationRoot "$rootKey"
    ${If} $DesktopOldDirectory != ""
      !insertmacro DesktopLog "uninstall-invalid-registration mode=$rootKey old=$DesktopOldDirectory missing=UninstallString"
      Call DesktopTryOrphanRegistrationRepair
      ${If} $DesktopRegistrationResult == 10
        StrCpy $R0 0
      ${Else}
        StrCpy $R0 3
      ${EndIf}
    ${EndIf}
  !macroend

  !macro customInvalidUninstallRegistration
    StrCpy $R0 3
    !insertmacro DesktopLog "uninstall-invalid-registration mode=$rootKey missing=installation-directory-or-uninstaller"
  !macroend

  !macro customExtractUsing7za FILE
    !insertmacro DesktopLog "extract-start mode=$installMode target=$INSTDIR"
    # An unregistered or incompletely removed installation must not be overlaid.
    IfFileExists "$INSTDIR\${APP_EXECUTABLE_FILENAME}" desktop_payload_old_remains
    IfFileExists "$INSTDIR\resources\*.*" desktop_payload_old_remains
    Goto desktop_payload_extract
    desktop_payload_old_remains:
      !insertmacro DesktopLog "copy-refused previous-application-or-runtime-remains"
      MessageBox MB_OK|MB_ICONSTOP "$(UpgradeCleanupFailed)$\r$\n$DesktopDiagnosticDirectory" /SD IDOK
      SetErrorLevel 3
      Quit
    desktop_payload_extract:
    CreateDirectory "$PLUGINSDIR\7z-out"
    !ifdef APP_ARM64
      !define DSH_EXTRACTOR_ARCH arm64
    !else
      !define DSH_EXTRACTOR_ARCH x64
    !endif
    File /oname=$PLUGINSDIR\desktop-7za.exe "${BUILD_RESOURCES_DIR}\..\..\..\.artifacts\desktop-runtime-win-${DSH_EXTRACTOR_ARCH}\installer\7za.exe"
    File /oname=$PLUGINSDIR\7zip-COPYING "${BUILD_RESOURCES_DIR}\..\..\..\.artifacts\desktop-runtime-win-${DSH_EXTRACTOR_ARCH}\installer\COPYING"
    File /oname=$PLUGINSDIR\7zip-LICENSE.txt "${BUILD_RESOURCES_DIR}\..\..\..\.artifacts\desktop-runtime-win-${DSH_EXTRACTOR_ARCH}\installer\LICENSE.txt"
    !undef DSH_EXTRACTOR_ARCH
    File /oname=$PLUGINSDIR\installer-extract.ps1 "${BUILD_RESOURCES_DIR}\installer-extract.ps1"
    nsExec::ExecToStack '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "$PLUGINSDIR\installer-extract.ps1" -Extractor "$PLUGINSDIR\desktop-7za.exe" -Archive "${FILE}" -Destination "$PLUGINSDIR\7z-out" -DiagnosticDirectory "$DesktopDiagnosticDirectory"'
    Pop $R0
    Pop $ProcessGuardOutput
    DetailPrint "$ProcessGuardOutput"
    ${If} $R0 != 0
      Goto desktop_payload_extract_failed
    ${EndIf}
    SetOutPath "$INSTDIR"
    !insertmacro DesktopLog "extract-complete"
    File /oname=$PLUGINSDIR\installer-payload.ps1 "${BUILD_RESOURCES_DIR}\installer-payload.ps1"
    File /oname=$PLUGINSDIR\installer-version.ps1 "${BUILD_RESOURCES_DIR}\installer-version.ps1"
    nsExec::ExecToStack '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "$PLUGINSDIR\installer-payload.ps1" -SourceDirectory "$PLUGINSDIR\7z-out" -InstallDirectory "$INSTDIR" -AppExecutable "${APP_EXECUTABLE_FILENAME}" -ExpectedVersion "${VERSION}" -DiagnosticDirectory "$DesktopDiagnosticDirectory"'
    Pop $R0
    Pop $ProcessGuardOutput
    DetailPrint "$ProcessGuardOutput"
    ${If} $R0 != 0
      !insertmacro DesktopLog "copy-failed result=$R0 installation=incomplete old-version-not-restored"
      MessageBox MB_OK|MB_ICONSTOP "$(InstallerCopyFailed)$\r$\n$ProcessGuardOutput$\r$\n$DesktopDiagnosticDirectory" /SD IDOK
      SetErrorLevel 42
      Quit
    ${EndIf}
    !insertmacro DesktopLog "copy-verified version=${VERSION}"
    Goto desktop_payload_done
    desktop_payload_extract_failed:
      !insertmacro DesktopLog "extract-failed result=$R0 installation=incomplete $ProcessGuardOutput"
      MessageBox MB_OK|MB_ICONSTOP "$(InstallerExtractFailed)$\r$\n$DesktopDiagnosticDirectory" /SD IDOK
      SetErrorLevel 44
      Quit
    desktop_payload_done:
  !macroend

  !macro customInit
    !insertmacro DesktopLog "installer-init mode=$installMode target=$INSTDIR"
    StrCpy $CliPathRequested "0"
    ReadRegDWORD $0 HKCU "${CLI_PATH_REGISTRY_KEY}" "${CLI_PATH_REGISTRY_VALUE}"
    ${If} $0 == 1
      StrCpy $CliPathRequested "1"
    ${EndIf}
    ${StdUtils.GetParameter} $1 "ADDCLI" ""
    ${If} $1 == "1"
      StrCpy $CliPathRequested "1"
    ${ElseIf} $1 == "0"
      StrCpy $CliPathRequested "0"
    ${EndIf}
  !macroend

  !macro customPageAfterChangeDir
    Page custom CliPathPageCreate CliPathPageLeave
  !macroend

  # Electron Builder inserts customHeader after MUI2 and selected languages.
  !macro customHeader
    Function DesktopTryOrphanRegistrationRepair
      !insertmacro DesktopRegistrationHelpers
      nsExec::ExecToStack '"$DesktopRegistrationPowerShellPath" -NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "$PLUGINSDIR\installer-registration.ps1" -Action inspect -RegistryRoot "$DesktopRegistrationRoot" -ExpectedInstallDirectory "$DesktopOldDirectory"'
      Pop $DesktopRegistrationResult
      Pop $ProcessGuardOutput
      DetailPrint "$ProcessGuardOutput"
      !insertmacro DesktopLog "registration-inspect result=$DesktopRegistrationResult $ProcessGuardOutput"
      ${If} $DesktopRegistrationResult != 10
        Return
      ${EndIf}
      !insertmacro DesktopLog "orphan-registration-verified mode=$DesktopRegistrationRoot old=$DesktopOldDirectory"
      ${If} ${Silent}
        !insertmacro DesktopLog "orphan-registration-stopped reason=silent-no-consent"
        DetailPrint "$(OrphanRegistrationStopped)"
        SetErrorLevel 45
        Quit
      ${EndIf}
      MessageBox MB_YESNO|MB_DEFBUTTON2|MB_ICONEXCLAMATION "$(OrphanRegistrationConfirm)" /SD IDNO IDYES desktop_orphan_confirmed
        !insertmacro DesktopLog "orphan-registration-stopped reason=user-declined"
        DetailPrint "$(OrphanRegistrationStopped)"
        SetErrorLevel 45
        Quit
      desktop_orphan_confirmed:
      nsExec::ExecToStack '"$DesktopRegistrationPowerShellPath" -NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "$PLUGINSDIR\installer-registration.ps1" -Action repair -RegistryRoot "$DesktopRegistrationRoot" -ExpectedInstallDirectory "$DesktopOldDirectory" -DiagnosticDirectory "$DesktopDiagnosticDirectory" -Confirmed'
      Pop $DesktopRegistrationResult
      Pop $ProcessGuardOutput
      DetailPrint "$ProcessGuardOutput"
      !insertmacro DesktopLog "registration-repair result=$DesktopRegistrationResult $ProcessGuardOutput"
      ${If} $DesktopRegistrationResult == 0
        StrCpy $DesktopRegistrationResult 10
        !insertmacro DesktopLog "orphan-registration-repaired old=$DesktopOldDirectory new-install-target=$INSTDIR"
      ${EndIf}
    FunctionEnd

    Function DesktopHandleOldUninstallResult
      IfErrors desktop_uninstall_failed
      ${If} $R0 == 0
        Return
      ${EndIf}
      desktop_uninstall_failed:
      !insertmacro DesktopLog "uninstall-stopped result=$R0 failed-file=unknown restoration=unverified"
      MessageBox MB_OK|MB_ICONSTOP "$(UpgradeCleanupFailed)$\r$\n$ProcessGuardOutput$\r$\n$DesktopDiagnosticDirectory" /SD IDOK
      SetErrorLevel 2
      Quit
    FunctionEnd

    Function CliPathPageCreate
      ${If} ${Silent}
        Abort
      ${EndIf}
      !insertmacro MUI_HEADER_TEXT "$(CliPageTitle)" "$(CliPageSubtitle)"
      nsDialogs::Create 1018
      Pop $0
      ${If} $0 == error
        Abort
      ${EndIf}
      ${NSD_CreateCheckbox} 0 8u 100% 18u "$(CliPathCheckbox)"
      Pop $CliPathCheckboxHandle
      ${If} $CliPathRequested == "1"
        ${NSD_Check} $CliPathCheckboxHandle
      ${EndIf}
      ${NSD_CreateLabel} 12u 34u 94% 42u "$(CliPathDescription)"
      Pop $0
      nsExec::ExecToStack 'where.exe dsh'
      Pop $0
      Pop $1
      ${If} $0 == 0
        ${NSD_CreateLabel} 12u 80u 94% 36u "$(CliConflict)$\r$\n$1"
        Pop $0
        ${If} $CliPathRequested != "1"
          ${NSD_Uncheck} $CliPathCheckboxHandle
        ${EndIf}
      ${EndIf}
      nsDialogs::Show
    FunctionEnd

    Function CliPathPageLeave
      ${NSD_GetState} $CliPathCheckboxHandle $CliPathRequested
    FunctionEnd
  !macroend

  !macro customInstall
    # Re-read the opt-in in the instance that executes the install section.
    # Assisted installers can cross an outer/inner boundary after .onInit, so a
    # Var populated only by customInit is not a reliable silent-install input.
    ${StdUtils.GetParameter} $1 "ADDCLI" ""
    ${If} $1 == "1"
      StrCpy $CliPathRequested "1"
    ${ElseIf} $1 == "0"
      StrCpy $CliPathRequested "0"
    ${EndIf}
    DetailPrint "Desktop CLI PATH requested: $CliPathRequested"
    ${If} $CliPathRequested == "1"
      ReadRegStr $2 HKCU "${CLI_PATH_REGISTRY_KEY}" "${CLI_PATH_DIRECTORY_VALUE}"
      ${If} $2 != ""
      ${AndIf} $2 != "$INSTDIR\resources\cli-bin"
        nsExec::ExecToLog '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "$INSTDIR\resources\cli-bin\manage-path.ps1" -Action remove -Directory "$2"'
      ${EndIf}
      nsExec::ExecToStack '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "$INSTDIR\resources\cli-bin\manage-path.ps1" -Action add -Directory "$INSTDIR\resources\cli-bin"'
      Pop $0
      Pop $1
      ${If} $0 == 0
        WriteRegDWORD HKCU "${CLI_PATH_REGISTRY_KEY}" "${CLI_PATH_REGISTRY_VALUE}" 1
        WriteRegStr HKCU "${CLI_PATH_REGISTRY_KEY}" "${CLI_PATH_DIRECTORY_VALUE}" "$INSTDIR\resources\cli-bin"
      ${Else}
        DetailPrint "Desktop CLI PATH registration failed (exit $0): $1"
        DeleteRegValue HKCU "${CLI_PATH_REGISTRY_KEY}" "${CLI_PATH_REGISTRY_VALUE}"
        DeleteRegValue HKCU "${CLI_PATH_REGISTRY_KEY}" "${CLI_PATH_DIRECTORY_VALUE}"
        MessageBox MB_OK|MB_ICONEXCLAMATION "$(CliPathFailure)$\r$\n$1" /SD IDOK
      ${EndIf}
    ${Else}
      ReadRegDWORD $0 HKCU "${CLI_PATH_REGISTRY_KEY}" "${CLI_PATH_REGISTRY_VALUE}"
      ${If} $0 == 1
        nsExec::ExecToLog '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "$INSTDIR\resources\cli-bin\manage-path.ps1" -Action remove -Directory "$INSTDIR\resources\cli-bin"'
        DeleteRegValue HKCU "${CLI_PATH_REGISTRY_KEY}" "${CLI_PATH_REGISTRY_VALUE}"
        DeleteRegValue HKCU "${CLI_PATH_REGISTRY_KEY}" "${CLI_PATH_DIRECTORY_VALUE}"
      ${EndIf}
    ${EndIf}
  !macroend
!endif

!macro customUnInit
  # Initialization must not alter PATH, credentials, or personal data. Embed
  # helpers here so file removal never depends on installed resources.
  InitPluginsDir
  StrCpy $DesktopOldDirectory "$INSTDIR"
  File /oname=$PLUGINSDIR\manage-path.ps1 "${BUILD_RESOURCES_DIR}\cli-bin\manage-path.ps1"
  File /oname=$PLUGINSDIR\installer-removal.ps1 "${BUILD_RESOURCES_DIR}\installer-removal.ps1"
  File /oname=$PLUGINSDIR\installer-removal-native.cs "${BUILD_RESOURCES_DIR}\installer-removal-native.cs"
  !insertmacro DesktopRegistrationHelpers
!macroend

!ifdef BUILD_UNINSTALLER
  !macro customUnWelcomePage
    !insertmacro MUI_UNPAGE_WELCOME
    UninstPage custom un.UninstallDataPageCreate un.UninstallDataPageLeave
  !macroend

  # As with the installer's CLI page, these functions must be emitted after
  # Electron Builder loads MUI2. The BUILD_UNINSTALLER bootstrap includes this
  # file before MUI_HEADER_TEXT exists.
  !macro customHeader
    Function un.UninstallDataPageCreate
      ${If} ${Silent}
        Abort
      ${EndIf}
      # Updater-driven uninstalls must never offer destructive data removal.
      # Re-evaluate the marker in each relevant callback instead of carrying
      # custom NSIS variables through electron-builder's two compile passes.
      ${GetParameters} $R0
      ${GetOptions} $R0 "--updated" $R1
      ${IfNot} ${Errors}
        Abort
      ${EndIf}
      !insertmacro MUI_HEADER_TEXT "$(UninstallDataPageTitle)" "$(UninstallDataPageSubtitle)"
      nsDialogs::Create 1018
      Pop $0
      ${If} $0 == error
        Abort
      ${EndIf}
      ${NSD_CreateCheckbox} 0 8u 100% 20u "$(UninstallDataCheckbox)"
      Pop $R9
      ${NSD_Uncheck} $R9
      ${NSD_CreateLabel} 12u 36u 94% 48u "$(UninstallDataDescription)"
      Pop $0
      ${NSD_CreateLabel} 12u 86u 94% 38u "$(UninstallDataExternal)"
      Pop $0
      ${NSD_CreateLabel} 12u 128u 94% 32u "$(UninstallDataWarning)"
      Pop $0
      SetCtlColors $0 0xA7272D transparent
      nsDialogs::Show
    FunctionEnd

    Function un.UninstallDataPageLeave
      ${NSD_GetState} $R9 $0
      ${If} $0 == ${BST_CHECKED}
        MessageBox MB_YESNO|MB_DEFBUTTON2|MB_ICONEXCLAMATION "$(UninstallDataConfirm)" /SD IDNO IDYES uninstall_data_confirmed
        ${NSD_Uncheck} $R9
        WriteINIStr "$PLUGINSDIR\desktop-uninstall.ini" "data" "delete" "0"
        Abort
        uninstall_data_confirmed:
        WriteINIStr "$PLUGINSDIR\desktop-uninstall.ini" "data" "delete" "1"
      ${Else}
        WriteINIStr "$PLUGINSDIR\desktop-uninstall.ini" "data" "delete" "0"
      ${EndIf}
    FunctionEnd
  !macroend

  Function un.RemoveInstalledDesktopData
    Push $0
    Push $1
    Push $2
    StrCpy $R8 "0"
    StrCpy $0 "$APPDATA\open-deepseek-harness-desktop"
    ClearErrors
    FindFirst $1 $2 "$0\*.*"
    IfErrors uninstall_data_scan_done
    uninstall_data_scan_next:
      StrCmp $2 "." uninstall_data_scan_continue
      StrCmp $2 ".." uninstall_data_scan_continue
      StrCmp $2 "development" uninstall_data_scan_continue
      IfFileExists "$0\$2\*.*" 0 uninstall_data_delete_file
        RMDir /r "$0\$2"
        IfFileExists "$0\$2\*.*" 0 uninstall_data_scan_continue
        StrCpy $R8 "1"
        Goto uninstall_data_scan_continue
      uninstall_data_delete_file:
        Delete "$0\$2"
        IfFileExists "$0\$2" 0 uninstall_data_scan_continue
        StrCpy $R8 "1"
      uninstall_data_scan_continue:
        ClearErrors
        FindNext $1 $2
        IfErrors uninstall_data_scan_close
        Goto uninstall_data_scan_next
    uninstall_data_scan_close:
      FindClose $1
    uninstall_data_scan_done:
      RMDir "$0"
      Pop $2
      Pop $1
      Pop $0
  FunctionEnd

  !macro customUnInstall
    # Upstream invokes this before customRemoveFiles. Defer all irreversible
    # CLI and optional personal-data effects until the file phase succeeds.
  !macroend

  !macro customRemoveFiles
    !insertmacro DesktopEnsureDiagnostics
    !insertmacro DesktopLog "uninstall-files-start target=$INSTDIR"
    StrCpy $DesktopRegistrationRoot "HKEY_CURRENT_USER"
    ${If} $installMode == "all"
      StrCpy $DesktopRegistrationRoot "HKEY_LOCAL_MACHINE"
    ${EndIf}
    nsExec::ExecToStack '"$DesktopRegistrationPowerShellPath" -NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "$PLUGINSDIR\installer-registration.ps1" -Action validateUninstall -RegistryRoot "$DesktopRegistrationRoot" -ExpectedInstallDirectory "$INSTDIR" -ExpectedVersion "${VERSION}"'
    Pop $0
    Pop $ProcessGuardOutput
    ${If} $0 != 0
      !insertmacro DesktopLog "uninstall-registration-refused result=$0 $ProcessGuardOutput"
      MessageBox MB_OK|MB_ICONSTOP "$(UninstallRegistrationChanged)$\r$\n$ProcessGuardOutput$\r$\n$DesktopDiagnosticDirectory" /SD IDOK
      SetErrorLevel 3
      Abort
    ${EndIf}
    # Neither NSIS's recursive RMDir nor its upgrade Rename loop supports the
    # installed long-path layout. The helper owns staging and failure recovery.
    SetOutPath "$TEMP"
    nsExec::ExecToStack '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "$PLUGINSDIR\installer-removal.ps1" -InstallDirectory "$INSTDIR" -UninstallerName "${UNINSTALL_FILENAME}" -DiagnosticDirectory "$DesktopDiagnosticDirectory"'
    Pop $0
    Pop $ProcessGuardOutput
    DetailPrint "$ProcessGuardOutput"
    ${If} $0 != 0
      !insertmacro DesktopLog "uninstall-files-failed result=$0 metadata-cleanup=not-started"
      MessageBox MB_OK|MB_ICONSTOP "$(UninstallFilesFailed)$\r$\n$ProcessGuardOutput$\r$\n$DesktopDiagnosticDirectory" /SD IDOK
      SetErrorLevel 2
      Abort
    ${EndIf}
    !insertmacro DesktopLog "uninstall-files-complete"
    # The helper deliberately excludes the exact uninstaller. NSIS normally
    # runs a temporary copy; an in-place upgrade fallback may retain itself
    # until the validated upgrade bridge removes it after process exit.
    ClearErrors
    Delete "$INSTDIR\${UNINSTALL_FILENAME}"
    RMDir "$INSTDIR"
    ClearErrors

    ReadRegStr $2 HKCU "${CLI_PATH_REGISTRY_KEY}" "${CLI_PATH_DIRECTORY_VALUE}"
    ${If} $2 == ""
      StrCpy $2 "$INSTDIR\resources\cli-bin"
    ${EndIf}
    nsExec::ExecToStack '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "$PLUGINSDIR\manage-path.ps1" -Action remove -Directory "$2"'
    Pop $0
    Pop $1
    DetailPrint "Desktop CLI PATH cleanup exit $0: $1"
    ${If} $0 == 0
      DeleteRegValue HKCU "${CLI_PATH_REGISTRY_KEY}" "${CLI_PATH_REGISTRY_VALUE}"
      DeleteRegValue HKCU "${CLI_PATH_REGISTRY_KEY}" "${CLI_PATH_DIRECTORY_VALUE}"
    ${EndIf}

    ${GetParameters} $R0
    ${GetOptions} $R0 "--updated" $R1
    ${IfNot} ${Errors}
      DetailPrint "Preserving application-owned local configuration and data during update"
    ${Else}
      ${GetOptions} $R0 "/KEEP_APP_DATA" $R1
      ${IfNot} ${Errors}
        DetailPrint "Preserving application-owned local configuration and data as requested"
      ${Else}
        ReadINIStr $R0 "$PLUGINSDIR\desktop-uninstall.ini" "data" "delete"
        ${If} $R0 == "1"
          DetailPrint "Removing application-owned local configuration and data"
          ${If} $installMode == "all"
            SetShellVarContext current
          ${EndIf}
          Call un.RemoveInstalledDesktopData
          StrCmp $R8 "0" uninstall_data_removed
            MessageBox MB_OK|MB_ICONEXCLAMATION "$(UninstallDataDeleteFailed)"
          uninstall_data_removed:
          ${If} $installMode == "all"
            SetShellVarContext all
          ${EndIf}
        ${Else}
          DetailPrint "Preserving application-owned local configuration and data"
        ${EndIf}
      ${EndIf}
    ${EndIf}
  !macroend
!endif
