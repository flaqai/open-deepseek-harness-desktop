[CmdletBinding()]
param(
  [string] $PreviousInstaller = $env:DSH_WINDOWS_PREVIOUS_INSTALLER,
  [string] $PreviousVersion = '0.2.1-alpha.2',
  [ValidateSet('currentuser', 'allusers')] [string] $InstallationMode = $(if ($env:DSH_WINDOWS_INSTALLATION_MODE) { $env:DSH_WINDOWS_INSTALLATION_MODE } else { 'currentuser' }),
  [switch] $ChangeUpgradeDirectory = ($env:DSH_WINDOWS_CHANGE_DIRECTORY -eq '1'),
  [switch] $InteractiveUpgrade = ($env:DSH_WINDOWS_INTERACTIVE -eq '1')
)

$ErrorActionPreference = 'Stop'

function Select-DesktopUninstallProcesses($Rows, [int] $LauncherId, [bool] $LauncherExited, [string] $InstallerTemporary, [hashtable] $TrackedProcesses = @{}) {
  $owned = [Collections.Generic.HashSet[int]]::new()
  $byId = @{}
  foreach ($row in $Rows) { $byId[[int]$row.ProcessId] = $row }
  # A helper can outlive its parent. Carry only matching process identities
  # into the next sample; a recycled PID establishes no ownership.
  foreach ($processId in @($TrackedProcesses.Keys)) {
    $row = $byId[[int]$processId]
    if ($null -eq $row) { $TrackedProcesses.Remove($processId); continue }
    if ($null -eq $row.CreationDate) { throw 'Tracked uninstall process identity metadata unavailable.' }
    if ($TrackedProcesses[$processId] -ne ([datetime]$row.CreationDate).ToUniversalTime().Ticks) {
      $TrackedProcesses.Remove($processId)
      continue
    }
    $null = $owned.Add([int]$processId)
  }
  if (-not $LauncherExited) { $null = $owned.Add($LauncherId) }
  $prefix = $InstallerTemporary.TrimEnd('\') + '\'
  foreach ($row in $Rows) {
    if ($row.Name -notlike 'Un_*.exe') { continue }
    if ([string]::IsNullOrEmpty($row.ExecutablePath)) { throw 'Temporary uninstaller process metadata unavailable.' }
    if ($row.ExecutablePath.StartsWith($prefix, [StringComparison]::OrdinalIgnoreCase)) {
      $null = $owned.Add([int]$row.ProcessId)
    }
  }
  do {
    $added = $false
    foreach ($row in $Rows) {
      if ($owned.Contains([int]$row.ProcessId) -or -not $owned.Contains([int]$row.ParentProcessId)) { continue }
      $parent = $byId[[int]$row.ParentProcessId]
      if ($null -eq $parent.CreationDate -or $null -eq $row.CreationDate) { throw 'Uninstall process ancestry metadata unavailable.' }
      if (([datetime]$parent.CreationDate).ToUniversalTime().Ticks -gt ([datetime]$row.CreationDate).ToUniversalTime().Ticks) { continue }
      if ($owned.Add([int]$row.ProcessId)) { $added = $true }
    }
  } while ($added)
  $result = @($Rows | Where-Object { $owned.Contains([int]$_.ProcessId) })
  foreach ($row in $result) {
    if ($null -eq $row.CreationDate) { throw 'Uninstall process identity metadata unavailable.' }
    $TrackedProcesses[[int]$row.ProcessId] = ([datetime]$row.CreationDate).ToUniversalTime().Ticks
  }
  return $result
}

function Wait-DesktopUninstallCompletion {
  param(
    [scriptblock] $ReadSnapshot, [scriptblock] $ElapsedMilliseconds,
    [scriptblock] $Pause, [scriptblock] $Report,
    [int] $BudgetMilliseconds = 300000, [int] $StallMilliseconds = 60000
  )
  $previousActivity = @{}
  $previousState = @{}
  $lastProgress = 0L
  $lastReport = -10000L
  while ($true) {
    try { $snapshot = & $ReadSnapshot } catch { throw 'Windows uninstall observation metadata unavailable.' }
    $elapsed = [long](& $ElapsedMilliseconds)
    $progress = $false
    $activity = @{}
    foreach ($process in $snapshot.Processes) {
      $activity[$process.Identity] = [decimal]$process.Activity
      if (-not $previousActivity.ContainsKey($process.Identity) -or $activity[$process.Identity] -gt $previousActivity[$process.Identity]) { $progress = $true }
    }
    foreach ($identity in $previousActivity.Keys) {
      if (-not $activity.ContainsKey($identity)) { $progress = $true }
    }
    foreach ($field in @('LauncherExited', 'PathRestored', 'RegistrationRemoved', 'InstallationRemoved')) {
      if ($snapshot.$field -and -not $previousState[$field]) { $progress = $true }
      $previousState[$field] = $snapshot.$field
    }
    if ($progress) { $lastProgress = $elapsed }
    $previousActivity = $activity
    $outcome = 'observing'
    if ($snapshot.LauncherExited -and $snapshot.LauncherExitCode -ne 0) { $outcome = 'launcher-failed' }
    elseif ($elapsed -ge $BudgetMilliseconds) { $outcome = 'timeout' }
    elseif ($snapshot.LauncherExited -and @($snapshot.Processes).Count -eq 0 -and
      $snapshot.PathRestored -and $snapshot.RegistrationRemoved -and $snapshot.InstallationRemoved) { $outcome = 'passed' }
    elseif ($elapsed - $lastProgress -ge $StallMilliseconds) { $outcome = 'stalled' }
    if ($outcome -ne 'observing' -or $elapsed - $lastReport -ge 10000) {
      & $Report ([ordered]@{
        elapsedMs = $elapsed; outcome = $outcome; launcherExited = [bool]$snapshot.LauncherExited
        launcherExitCode = $snapshot.LauncherExitCode
        ownedProcessIds = @($snapshot.Processes.ProcessId | Sort-Object -Unique | Select-Object -First 32)
        pathRestored = [bool]$snapshot.PathRestored; registrationRemoved = [bool]$snapshot.RegistrationRemoved
        installationRemoved = [bool]$snapshot.InstallationRemoved; noProgressMs = $elapsed - $lastProgress
      })
      $lastReport = $elapsed
    }
    switch ($outcome) {
      'passed' { return }
      'launcher-failed' { throw "Windows uninstall launcher exited with $($snapshot.LauncherExitCode)." }
      'timeout' { throw "Windows uninstall exceeded its total budget of $([int]($BudgetMilliseconds / 1000)) seconds; preserve the active removal and evidence." }
      'stalled' { throw 'Windows uninstall made no progress for one minute; preserve the active removal and evidence.' }
    }
    & $Pause 1000
  }
}

if ([string]::IsNullOrWhiteSpace($PreviousInstaller) -and ($ChangeUpgradeDirectory -or $InteractiveUpgrade -or $InstallationMode -ne 'currentuser')) {
  throw 'PreviousInstaller is required for historical, changed-directory, interactive, or all-users qualification.'
}
. (Join-Path $PSScriptRoot 'windows-upgrade-qualification.ps1')

function Assert-HarnessStartupHealthy([string] $LogText) {
  # Only terminal supervisor errors fail qualification; plugin stderr and
  # recoverable diagnostic-mode transitions are not terminal failures.
  if ($LogText -match '(?m)^\[[^\r\n]+\] \[desktop-supervisor\] \[error\] (Harness process owner (?:failed|could not start)[^\r\n]*|Harness process range did not become idle[^\r\n]*|Harness startup failed after[^\r\n]*)') {
    throw "Installed Harness startup failed: $($Matches[1])"
  }
  if ($LogText -match 'Diagnostic Profile readiness does not verify the active Profile') {
    throw 'Installed application entered diagnostic mode instead of normal Profile readiness.'
  }
}

function Test-InstalledDesktopReady([string] $LogText, [bool] $FirstStart) {
  $webReady = $LogText -match '(?m)^\[[^\r\n]+\] \[harness-stdout\] \[info\] dsh web: http://127\.0\.0\.1:\d+(?:/[^\r\n]*)?\r?$'
  $clientReady = $LogText -match '(?m)^\[[^\r\n]+\] \[desktop-startup\] \[info\] client ready\r?$'
  $eventsReady = $LogText -match '(?m)^\[[^\r\n]+\] \[desktop-startup\] \[info\] event-dispatch is ready\r?$'
  $firstStartCommitted = -not $FirstStart -or $LogText -match '(?m)^\[[^\r\n]+\] \[desktop-startup\] \[info\] First-start bundled plugin preparation committed after normal readiness\.\r?$'
  return $webReady -and $clientReady -and $eventsReady -and $firstStartCommitted
}

. (Join-Path $PSScriptRoot 'windows-smoke-journal.ps1')
$smokeJournalPath = Join-Path $env:RUNNER_TEMP 'DeepSeek-Harness-smoke-status.json'
Initialize-SmokeJournal -Path $smokeJournalPath

try {
Start-SmokePhase -Name 'package-contract'
$runtimeArch = [Runtime.InteropServices.RuntimeInformation]::OSArchitecture.ToString().ToLowerInvariant()
if ($runtimeArch -notin @('arm64', 'x64')) { throw 'Unsupported native Windows architecture' }
$installer = (Resolve-Path (Join-Path $PSScriptRoot "../../../.artifacts/desktop-windows/DeepSeek-Harness-windows-$runtimeArch.exe")).Path
$fixtureDirectories = Get-DesktopQualificationInstallDirectories -Root $env:RUNNER_TEMP -ChangeDirectory:$ChangeUpgradeDirectory
$installRoot = $fixtureDirectories.Candidate
$dshHome = Join-Path $env:RUNNER_TEMP 'DeepSeek Harness Home'
$desktopAppDataRoot = Join-Path $env:RUNNER_TEMP 'DeepSeek Harness AppData'
$desktopDataRoot = Join-Path $desktopAppDataRoot 'open-deepseek-harness-desktop'
$harnessLog = Join-Path $desktopDataRoot 'logs/harness.log'
$desktopEntryLog = Join-Path $desktopAppDataRoot 'desktop-entry.log'
$cliDirectory = Join-Path $installRoot 'resources/cli-bin'
$originalUserPath = [Environment]::GetEnvironmentVariable('Path', 'User')
$processGuardDiagnostic = Join-Path $env:TEMP 'DeepSeek-Harness-process-guard.log'
Remove-Item -LiteralPath $processGuardDiagnostic -Force -ErrorAction SilentlyContinue
$similarRoot = "$installRoot-old"
$installerTemporary = $env:TEMP
if ($InstallationMode -eq 'allusers' -and $ChangeUpgradeDirectory) {
  # Allocate before baseline setup, but only candidate processes receive this
  # TEMP. The immutable alpha.2 extractor still runs in the original short TEMP.
  $installerTemporary = Get-DesktopQualificationLongTempPath $env:RUNNER_TEMP
  New-Item -ItemType Directory -Path $installerTemporary -ErrorAction Stop | Out-Null
}

$previousQualification = $null
$previousReleaseLocker = $null
$oldInstallationMetadata = $null
$shortLockBeforeMain = $null
if (-not [string]::IsNullOrWhiteSpace($PreviousInstaller)) {
  Start-SmokePhase -Name 'previous-release-persistent-lock'
  $PreviousInstaller = (Resolve-Path -LiteralPath $PreviousInstaller).Path
  $previousRoot = $fixtureDirectories.Previous
  $candidateStart = New-DesktopQualificationInstallerStart -Installer $installer -Directory $installRoot -Mode $InstallationMode -Interactive:$InteractiveUpgrade
  $candidateStart.Environment['TEMP'] = $installerTemporary
  $candidateStart.Environment['TMP'] = $installerTemporary
  $previousQualification = Initialize-DesktopPreviousReleaseQualification -Installer $PreviousInstaller -Version $PreviousVersion `
    -Directory $previousRoot -CandidateStart $candidateStart -EvidenceRoot $env:RUNNER_TEMP -Mode $InstallationMode
  $shortLockDirectory = Join-Path $env:RUNNER_TEMP 'previous-release-short-lock'
  New-Item -ItemType Directory -Path $shortLockDirectory -ErrorAction Stop | Out-Null
  $oldInstallationMetadata = Get-DesktopInstallationPathMetadata -Directory $previousRoot -OwnerRoot $env:RUNNER_TEMP
  $previousReleaseLocker = Start-DesktopUpgradeLock -Executable (Join-Path $previousRoot 'Open DeepSeek Harness Desktop.exe') -Directory $shortLockDirectory
  $shortLockBeforeMain = Get-DesktopShortLockMetadata -Process $previousReleaseLocker
}

Start-SmokePhase -Name 'install'
$installStart = New-DesktopQualificationInstallerStart -Installer $installer -Directory $installRoot -Mode $InstallationMode -Interactive:$InteractiveUpgrade
$installStart.Environment['TEMP'] = $installerTemporary
$installStart.Environment['TMP'] = $installerTemporary
$mainDiagnosticDirectories = @()
$mainSnapshotAvailable = $false
try {
  $mainDiagnosticDirectories = @(Get-DesktopUpgradeDiagnosticDirectories -Root $installerTemporary)
  $mainSnapshotAvailable = $true
} catch { Write-Warning 'Pre-install diagnostic snapshot unavailable; installation will still be checked.' }
try {
$install = [System.Diagnostics.Process]::Start($installStart)
if ($InteractiveUpgrade -and $env:DSH_WINDOWS_GUI_AUTOMATION -eq '1') {
  . (Join-Path $PSScriptRoot 'windows-installer-ui-automation.ps1')
  $null = Invoke-DesktopWizardAutomation -Process $install -EvidenceDirectory $env:RUNNER_TEMP
}
$installDeadline = (Get-Date).AddMinutes(15)
$nextInstallProgress = (Get-Date).AddSeconds(30)
while (-not $install.HasExited -and (Get-Date) -lt $installDeadline) {
  Start-Sleep -Milliseconds 500
  $install.Refresh()
  if ((Get-Date) -ge $nextInstallProgress) {
    $installedExecutable = Test-Path (Join-Path $installRoot 'Open DeepSeek Harness Desktop.exe')
    $installedHarness = Test-Path (Join-Path $installRoot 'resources/harness/lib/bin.js')
    $elapsed = [Math]::Round(((Get-Date) - $install.StartTime).TotalSeconds)
    Write-Host "Installer still running after ${elapsed}s (executable=$installedExecutable, harness=$installedHarness)."
    $nextInstallProgress = (Get-Date).AddSeconds(30)
  }
}
if (-not $install.HasExited) {
  if ($null -ne $previousQualification) {
    throw "Previous-release upgrade PID $($install.Id) is still running after 15 minutes; outcome is unknown. Do not reuse this host until it settles."
  }
  $install.Kill($true)
  $install.WaitForExit()
  throw 'Windows installer did not exit within 15 minutes'
}
if ($install.ExitCode -ne 0) {
  throw "Windows installer exited with $($install.ExitCode)"
}
} finally {
  Save-DesktopMainInstallerDiagnostics -Root $installerTemporary -PreviousDirectories $mainDiagnosticDirectories -SnapshotAvailable $mainSnapshotAvailable -OldInstallationMetadata $oldInstallationMetadata -ShortLocker $previousReleaseLocker -ShortLockBeforeMain $shortLockBeforeMain
}
if ($null -ne $previousQualification) {
  if (-not $previousReleaseLocker.WaitForExit(30000) -or $previousReleaseLocker.ExitCode -ne 0) {
    throw 'Previous-release short lock did not finish normally.'
  }
  $candidateVersion = Get-DesktopInstalledVersion -Directory $installRoot
  $expectedCandidateVersion = (Get-Content -LiteralPath (Join-Path $PSScriptRoot '../package.json') -Raw | ConvertFrom-Json).version
  $expectedHarnessVersion = (Get-Content -LiteralPath (Join-Path $PSScriptRoot '../../cli/package.json') -Raw | ConvertFrom-Json).version
  $installedHarnessVersion = (Get-Content -LiteralPath (Join-Path $installRoot 'resources/harness/package.json') -Raw | ConvertFrom-Json).version
  $candidateRegistrations = @(Get-DesktopUpgradeRegistrations)
  Assert-DesktopRegisteredVersion -InstalledVersion $candidateVersion -ExpectedVersion $expectedCandidateVersion -Registrations $candidateRegistrations
  if ($installedHarnessVersion -cne $expectedHarnessVersion) {
    throw 'Previous-release upgrade did not publish the expected desktop, Harness, and uninstall versions.'
  }
  if ((Get-Content -LiteralPath $previousQualification.Sentinel -Raw) -ne $previousQualification.SentinelText) {
    throw 'Successful previous-release upgrade changed user data.'
  }
  if ($ChangeUpgradeDirectory -and (Test-Path -LiteralPath (Join-Path $previousRoot 'Open DeepSeek Harness Desktop.exe'))) {
    throw 'Changed-directory upgrade retained an executable in the old installation.'
  }
  if ([DshRemovalNative]::Exists($previousQualification.Boundary.Payload) -or [DshRemovalNative]::Exists($previousQualification.Boundary.EmptyDirectory)) { throw 'Successful upgrade retained the old long-path qualification payload.' }
  if ($InteractiveUpgrade -and $env:DSH_WINDOWS_GUI_AUTOMATION -ne '1') {
    if ((Read-Host 'Confirm that both candidate installers displayed their wizard, persistent-lock failure was actionable, and the second upgrade succeeded. Type observed') -ne 'observed') {
      throw 'Interactive upgrade requires a human GUI observation; automatic process exit is not GUI acceptance.'
    }
  }
}
[ordered]@{
  schema = 'open-dsh/windows-qualification-paths/v1'
  candidate = Get-DesktopInstallationPathMetadata -Directory $installRoot -OwnerRoot $env:RUNNER_TEMP
  previous = $oldInstallationMetadata
} | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath (Join-Path $env:RUNNER_TEMP 'qualification-paths.json') -Encoding utf8

# Keep an unrelated executable alive in another prefix-similar sibling. The
# precise guard must neither report nor terminate it.
New-Item -ItemType Directory -Path $similarRoot -Force | Out-Null
$decoyExecutable = Join-Path $similarRoot 'unrelated-process.exe'
Copy-Item -LiteralPath (Join-Path $env:WINDIR 'System32\ping.exe') -Destination $decoyExecutable -Force
$decoyStart = [System.Diagnostics.ProcessStartInfo]::new()
$decoyStart.FileName = $decoyExecutable
$decoyStart.UseShellExecute = $false
$decoyStart.ArgumentList.Add('-t')
$decoyStart.ArgumentList.Add('127.0.0.1')
$decoy = [System.Diagnostics.Process]::Start($decoyStart)

$required = @(
  (Join-Path $installRoot 'resources/windows-update.ps1'),
  (Join-Path $installRoot 'resources/windows-registration.ps1'),
  (Join-Path $installRoot 'Open DeepSeek Harness Desktop.exe'),
  (Join-Path $installRoot 'resources/harness/lib/bin.js'),
  (Join-Path $installRoot 'resources/harness/node_modules'),
  (Join-Path $installRoot "resources/runtime/win32-$runtimeArch/node.exe"),
  (Join-Path $installRoot "resources/runtime/win32-$runtimeArch/pnpm.cmd"),
  (Join-Path $installRoot "resources/runtime/win32-$runtimeArch/node_modules/pnpm/bin/pnpm.mjs"),
  (Join-Path $installRoot 'resources/cli/desktop-cli.mjs'),
  (Join-Path $cliDirectory 'dsh.cmd'),
  (Join-Path $cliDirectory 'manage-path.ps1'),
  (Join-Path $installRoot 'resources/bundled-plugins/manifest.json'),
  (Join-Path $installRoot 'resources/prebuilt-profile.tar'),
  (Join-Path $installRoot 'resources/prebuilt-profile.tar.sha256')
)
foreach ($path in $required) {
  if (-not (Test-Path $path)) { throw "Installed package is missing $path" }
}
# The installed application verifies and deploys this archive before reporting
# Harness readiness. Keep this split-job smoke independent of source build output.
$registeredUserPath = [Environment]::GetEnvironmentVariable('Path', 'User')
$registeredEntries = @($registeredUserPath.Split(';') | Where-Object { -not [string]::IsNullOrWhiteSpace($_) })
if (-not ($registeredEntries | Where-Object { [string]::Equals($_.TrimEnd('\', '/'), $cliDirectory.TrimEnd('\', '/'), [StringComparison]::OrdinalIgnoreCase) })) {
  throw "Silent installer did not register the exact desktop CLI directory: $cliDirectory"
}
$cliRegistration = Get-ItemProperty -Path 'HKCU:\Software\FLAQ.AI\DeepSeek Harness' -ErrorAction Stop
if ($cliRegistration.CliPathRegistered -ne 1 -or
    -not [string]::Equals($cliRegistration.CliPathDirectory, $cliDirectory, [StringComparison]::OrdinalIgnoreCase)) {
  throw 'Silent installer and Settings do not share the expected CLI registration marker.'
}

Start-SmokePhase -Name 'native-entry'
$env:DSH_HOME = $dshHome
Remove-Item -LiteralPath $desktopAppDataRoot -Recurse -Force -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Path $desktopAppDataRoot -Force | Out-Null
Remove-Item -LiteralPath $harnessLog -Force -ErrorAction SilentlyContinue
$nativeSmokeRoot = Join-Path $env:RUNNER_TEMP 'DeepSeek Harness Native Smoke AppData'
Remove-Item -LiteralPath $nativeSmokeRoot -Recurse -Force -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Path $nativeSmokeRoot -Force | Out-Null
$nativeSmokeStart = [System.Diagnostics.ProcessStartInfo]::new()
$nativeSmokeStart.FileName = Join-Path $installRoot 'Open DeepSeek Harness Desktop.exe'
$nativeSmokeStart.UseShellExecute = $false
$nativeSmokeStart.RedirectStandardOutput = $true
$nativeSmokeStart.RedirectStandardError = $true
$nativeSmokeStart.ArgumentList.Add('--dsh-native-smoke')
$nativeSmokeStart.ArgumentList.Add("--dsh-package-smoke-root=$nativeSmokeRoot")
$nativeSmoke = [System.Diagnostics.Process]::Start($nativeSmokeStart)
$nativeSmokeStdout = $nativeSmoke.StandardOutput.ReadToEndAsync()
$nativeSmokeStderr = $nativeSmoke.StandardError.ReadToEndAsync()
if (-not $nativeSmoke.WaitForExit(30000)) {
  $nativeSmoke.Kill($true)
  $nativeSmoke.WaitForExit()
  throw "Installed Electron entry smoke did not exit within 30 seconds.`nstdout:`n$($nativeSmokeStdout.GetAwaiter().GetResult())`nstderr:`n$($nativeSmokeStderr.GetAwaiter().GetResult())"
}
$nativeSmokeOutput = $nativeSmokeStdout.GetAwaiter().GetResult()
$nativeSmokeError = $nativeSmokeStderr.GetAwaiter().GetResult()
if ($nativeSmoke.ExitCode -ne 0 -or $nativeSmokeOutput -notmatch 'DSH_NATIVE_SMOKE_READY') {
  throw "Installed Electron entry smoke failed with $($nativeSmoke.ExitCode).`nstdout:`n$nativeSmokeOutput`nstderr:`n$nativeSmokeError"
}
Write-Host "Installed Electron entry smoke passed.`n$nativeSmokeOutput"
Start-SmokePhase -Name 'first-start'
$appStart = [System.Diagnostics.ProcessStartInfo]::new()
$appStart.FileName = Join-Path $installRoot 'Open DeepSeek Harness Desktop.exe'
$appStart.UseShellExecute = $false
$appStart.RedirectStandardOutput = $true
$appStart.RedirectStandardError = $true
$appStart.Environment['ELECTRON_ENABLE_LOGGING'] = '1'
$appStart.ArgumentList.Add("--dsh-package-smoke-root=$desktopAppDataRoot")
$app = [System.Diagnostics.Process]::Start($appStart)
$appStdout = $app.StandardOutput.ReadToEndAsync()
$appStderr = $app.StandardError.ReadToEndAsync()
$orphanStart = [System.Diagnostics.ProcessStartInfo]::new()
$orphanStart.FileName = Join-Path $installRoot "resources/runtime/win32-$runtimeArch/node.exe"
$orphanStart.UseShellExecute = $false
$orphanStart.ArgumentList.Add('-e')
$orphanStart.ArgumentList.Add('setInterval(() => {}, 1000)')
$orphanNode = [System.Diagnostics.Process]::Start($orphanStart)
$deadline = (Get-Date).AddSeconds(480)
$nextStartupProgress = (Get-Date).AddSeconds(30)
$ready = $false
try {
  while ((Get-Date) -lt $deadline) {
    Start-Sleep -Milliseconds 500
    $app.Refresh()
    if ($app.HasExited) {
      $entryLog = if (Test-Path -LiteralPath $desktopEntryLog) { Get-Content -LiteralPath $desktopEntryLog -Raw } else { 'No desktop-entry.log was created.' }
      throw "Installed application exited before Harness readiness with $($app.ExitCode).`n$entryLog`nstdout:`n$($appStdout.GetAwaiter().GetResult())`nstderr:`n$($appStderr.GetAwaiter().GetResult())"
    }
    $logExists = Test-Path -LiteralPath $harnessLog
    $startupLog = if ($logExists) { Get-Content -LiteralPath $harnessLog -Raw } else { '' }
    Assert-HarnessStartupHealthy $startupLog
    if (Test-InstalledDesktopReady -LogText $startupLog -FirstStart $true) {
      $ready = $true
      break
    }
    if ((Get-Date) -ge $nextStartupProgress) {
      $profileCreated = Test-Path (Join-Path $dshHome 'profiles/web/package.json')
      Write-Host "Waiting for first packaged startup (log=$logExists, profile=$profileCreated)."
      $nextStartupProgress = (Get-Date).AddSeconds(30)
    }
  }
  if (-not $ready) {
    if (-not $app.HasExited) {
      $app.Kill($true)
      $app.WaitForExit()
    }
    $tail = if (-not (Test-Path -LiteralPath $harnessLog)) { 'No harness.log was created.' } else { (Get-Content -LiteralPath $harnessLog -Tail 80) -join "`n" }
    $entryLog = if (Test-Path -LiteralPath $desktopEntryLog) { Get-Content -LiteralPath $desktopEntryLog -Raw } else { 'No desktop-entry.log was created.' }
    throw "Installed application did not reach Harness readiness within 480 seconds.`n$tail`n$entryLog`nstdout:`n$($appStdout.GetAwaiter().GetResult())`nstderr:`n$($appStderr.GetAwaiter().GetResult())"
  }
  # This fresh CI-only home contains no user credentials. Preserve first-boot
  # evidence before the restart clears the log.
  Write-Host "First installed startup log:`n$((Get-Content -LiteralPath $harnessLog -Tail 200) -join "`n")"
  # Verify the shipped helper against the installed registration. EOF is never permission to install.
  $probe = [System.Diagnostics.ProcessStartInfo]::new()
  $probe.FileName = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
  $probe.UseShellExecute = $false
  $probe.RedirectStandardInput = $true
  $probe.RedirectStandardOutput = $true
  $probe.RedirectStandardError = $true
  $version = (Get-Content -LiteralPath (Join-Path $PSScriptRoot '../package.json') -Raw | ConvertFrom-Json).version
  $hash = (Get-FileHash -LiteralPath $installer -Algorithm SHA256).Hash
  foreach ($arg in @('-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'RemoteSigned',
      '-File', (Join-Path $installRoot 'resources/windows-update.ps1'), '-DesktopPid', $app.Id,
      '-Executable', $appStart.FileName, '-Installer', $installer, '-Checksum', $hash,
      '-CurrentVersion', $version, '-TargetVersion', $version)) {
    $probe.ArgumentList.Add([string]$arg)
  }
  $handoff = [Diagnostics.Process]::Start($probe)
  $handoff.StandardInput.Close()
  $probeOut = $handoff.StandardOutput.ReadToEndAsync()
  $probeError = $handoff.StandardError.ReadToEndAsync()
  if (-not $handoff.WaitForExit(120000)) {
    $handoff.Kill($true)
    throw 'Silent update preflight timed out.'
  }
  $handshake = $probeOut.GetAwaiter().GetResult().Trim()
  if ($handoff.ExitCode -ne 0 -or $handshake -cne 'READY' -or $app.HasExited) {
    throw "Silent update cancellation failed (exit=$($handoff.ExitCode), ready=$($handshake -ceq 'READY'), desktopExited=$($app.HasExited)). $($probeError.GetAwaiter().GetResult())"
  }
  Write-Host 'Installed update helper verified the package and cancelled without stopping Desktop.'
  Start-SmokePhase -Name 'process-guard'
  $guardScript = Join-Path $PSScriptRoot '../build/installer-process-guard.ps1'
  $guardOutput = & "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass -File $guardScript -Action inspect -InstallDirectory $installRoot -AppExecutable 'Open DeepSeek Harness Desktop.exe' -ExcludeProcessId $PID 2>&1
  $guardExitCode = $LASTEXITCODE
  Write-Host "Pre-upgrade process guard (exit $guardExitCode):`n$($guardOutput -join "`n")"
  if ($guardExitCode -ne 10) { throw "Process guard did not detect the running packaged application (exit $guardExitCode)" }
  $stopOutput = & "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass -File $guardScript -Action stop -InstallDirectory $installRoot -AppExecutable 'Open DeepSeek Harness Desktop.exe' -ExcludeProcessId $PID 2>&1
  if ($LASTEXITCODE -ne 0) { throw "Process guard failed to close packaged processes:`n$($stopOutput -join "`n")" }
  if (-not $app.WaitForExit(30000)) { throw 'Process guard did not close the installed desktop application' }
  if (-not $orphanNode.WaitForExit(30000)) { throw 'Process guard did not close the installation-owned orphan Node process' }
  $decoy.Refresh()
  if ($decoy.HasExited) { throw 'Process guard incorrectly closed an unrelated process from a prefix-similar directory' }

  # Reproduce the user-visible upgrade failure without launching the installed
  # app. An external process briefly holds the top-level executable, just as a
  # virus scanner or indexer can after reboot. The installer's bounded recovery
  # must wait for release and complete the same-directory atomic upgrade.
  Start-SmokePhase -Name 'upgrade'
  $lockedExecutable = Join-Path $installRoot 'Open DeepSeek Harness Desktop.exe'
  $lockReady = Join-Path $env:RUNNER_TEMP 'dsh-upgrade-lock-ready.txt'
  Remove-Item -LiteralPath $lockReady -Force -ErrorAction SilentlyContinue
  $lockStart = [System.Diagnostics.ProcessStartInfo]::new()
  $lockStart.FileName = "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe"
  $lockStart.UseShellExecute = $false
  $lockStart.ArgumentList.Add('-NoLogo')
  $lockStart.ArgumentList.Add('-NoProfile')
  $lockStart.ArgumentList.Add('-NonInteractive')
  $lockStart.ArgumentList.Add('-File')
  $lockStart.ArgumentList.Add((Join-Path $PSScriptRoot 'hold-file-lock.ps1'))
  $lockStart.ArgumentList.Add('-Path')
  $lockStart.ArgumentList.Add($lockedExecutable)
  $lockStart.ArgumentList.Add('-ReadyPath')
  $lockStart.ArgumentList.Add($lockReady)
  $lockStart.ArgumentList.Add('-Seconds')
  $lockStart.ArgumentList.Add('20')
  $fileLocker = [System.Diagnostics.Process]::Start($lockStart)
  $lockDeadline = (Get-Date).AddSeconds(15)
  while (-not (Test-Path -LiteralPath $lockReady) -and (Get-Date) -lt $lockDeadline) {
    Start-Sleep -Milliseconds 100
    $fileLocker.Refresh()
    if ($fileLocker.HasExited) { throw "Upgrade lock fixture exited with $($fileLocker.ExitCode)" }
  }
  if (-not (Test-Path -LiteralPath $lockReady)) { throw 'Upgrade lock fixture did not acquire the installed executable' }

  $upgradeDiagnosticDirectories = @(Get-DesktopUpgradeDiagnosticDirectories -Root $installerTemporary)
  try {
    $upgradeExit = Invoke-DesktopQualificationInstaller -Start $installStart
    if ($upgradeExit -ne 0) { throw "Same-directory Windows upgrade exited with $upgradeExit" }
  } finally {
    Save-DesktopMainInstallerDiagnostics -Root $installerTemporary -PreviousDirectories $upgradeDiagnosticDirectories -SnapshotAvailable $true -ReportName 'same-directory-installer-diagnostics.json'
  }
  if (-not $fileLocker.WaitForExit(30000)) {
    $fileLocker.Kill($true)
    throw 'Upgrade lock fixture did not release the installed executable'
  }
  if (-not (Test-Path -LiteralPath $lockedExecutable)) { throw 'Same-directory Windows upgrade did not restore the application executable' }
  $decoy.Refresh()
  if ($decoy.HasExited) { throw 'Same-directory Windows upgrade closed the prefix-similar decoy process' }

  Start-SmokePhase -Name 'restart'
  Remove-Item -LiteralPath $harnessLog -Force -ErrorAction SilentlyContinue
  $app = [System.Diagnostics.Process]::Start($appStart)
  $appStdout = $app.StandardOutput.ReadToEndAsync()
  $appStderr = $app.StandardError.ReadToEndAsync()
  $deadline = (Get-Date).AddSeconds(300)
  $ready = $false
  while ((Get-Date) -lt $deadline) {
    Start-Sleep -Milliseconds 500
    $app.Refresh()
    if ($app.HasExited) { throw "Restarted application exited before Harness readiness with $($app.ExitCode)" }
    $startupLog = if (Test-Path -LiteralPath $harnessLog) { Get-Content -LiteralPath $harnessLog -Raw } else { '' }
    Assert-HarnessStartupHealthy $startupLog
    if (Test-InstalledDesktopReady -LogText $startupLog -FirstStart $false) {
      $ready = $true
      break
    }
  }
  if (-not $ready) { throw 'Restarted Windows application did not reach Harness readiness within 300 seconds' }
  Write-Host "Restarted installed startup log:`n$((Get-Content -LiteralPath $harnessLog -Tail 200) -join "`n")"
} finally {
  if (-not $app.HasExited) {
    $null = $app.CloseMainWindow()
    if (-not $app.WaitForExit(10000)) { Stop-Process -Id $app.Id -Force }
  }
  if (-not $orphanNode.HasExited) { Stop-Process -Id $orphanNode.Id -Force }
  if (-not $decoy.HasExited) { Stop-Process -Id $decoy.Id -Force }
}

Start-SmokePhase -Name 'cli'
$cliStart = [System.Diagnostics.ProcessStartInfo]::new()
$cliStart.FileName = Join-Path $cliDirectory 'dsh.cmd'
$cliStart.UseShellExecute = $false
$cliStart.RedirectStandardOutput = $true
$cliStart.RedirectStandardError = $true
# The packaged command resolves its setup record through %APPDATA%, just as a
# normal terminal launched by the same Windows user would. Keep that lookup in
# the same private AppData root used by the installed desktop smoke above.
$cliStart.Environment['APPDATA'] = $desktopAppDataRoot
$cliStart.ArgumentList.Add('--help')
$cli = [System.Diagnostics.Process]::Start($cliStart)
if (-not $cli.WaitForExit(30000)) {
  $cli.Kill($true)
  throw 'Installed desktop dsh command did not exit within 30 seconds'
}
$cliOutput = "$($cli.StandardOutput.ReadToEnd())`n$($cli.StandardError.ReadToEnd())"
if ($cli.ExitCode -ne 0) {
  throw "Installed desktop dsh command exited with $($cli.ExitCode).`n$cliOutput"
}
if ($cliOutput -notmatch '(?i)deepseek|dsh|usage') {
  throw "Installed desktop dsh command did not print recognizable help.`n$cliOutput"
}

Start-SmokePhase -Name 'plugins'
$profileDirectory = Join-Path $dshHome 'profiles/web'
$profileManifestPath = Join-Path $profileDirectory 'package.json'
$profileLockPath = Join-Path $profileDirectory 'pnpm-lock.yaml'
if (-not (Test-Path $profileManifestPath)) { throw "Bundled plugin seed did not create $profileManifestPath" }
if (-not (Test-Path $profileLockPath)) { throw "Bundled plugin seed did not create $profileLockPath" }
$profileManifest = Get-Content $profileManifestPath -Raw | ConvertFrom-Json
$quarantinePath = Join-Path $dshHome 'quarantine/profile-plugins.json'
if (Test-Path -LiteralPath $quarantinePath) {
  Write-Host "Installed smoke quarantine evidence:`n$(Get-Content -LiteralPath $quarantinePath -Raw)"
}
$bundledManifestPath = Join-Path $installRoot 'resources/bundled-plugins/manifest.json'
$bundledManifest = Get-Content $bundledManifestPath -Raw | ConvertFrom-Json
$bundledPlugins = @($bundledManifest.plugins)
foreach ($packageName in @(
  'dshmarket', '@xmanrui/dsh-im',
  '@agents-anywhere/dsh-bridge-next', 'dsh-whale-widget', 'dsh-context'
)) {
  if ($bundledPlugins.PackageName -notcontains $packageName) {
    throw "Bundled plugin manifest is missing required preset $packageName"
  }
}
if ($bundledPlugins.PackageName -contains 'dsh-skill-picker') {
  throw 'Retired dsh-skill-picker must not be bundled'
}
foreach ($onlineOnlyPackage in @(
  '@deepseek-ai/dsh-subagent-codex', '@deepseek-ai/dsh-subagent-claude-code'
)) {
  if ($bundledPlugins.PackageName -contains $onlineOnlyPackage) {
    throw "Online-only external tool connector must not be bundled: $onlineOnlyPackage"
  }
  if ($null -ne $profileManifest.dependencies.PSObject.Properties[$onlineOnlyPackage]) {
    throw "Online-only external tool connector was installed without user action: $onlineOnlyPackage"
  }
}
foreach ($plugin in @($bundledPlugins | Where-Object { $_.InstallPolicy -eq 'startup' })) {
  if ($null -eq $profileManifest.dependencies.PSObject.Properties[$plugin.PackageName]) {
    throw "Bundled plugin dependency $($plugin.PackageName) is absent from $profileManifestPath"
  }
  if ($profileManifest.dsh.profile.bundles -notcontains $plugin.PackageName) {
    throw "Bundled plugin $($plugin.PackageName) is absent from the Web profile bundle list"
  }
  $markerPath = Join-Path $dshHome "bundled-plugins/$($plugin.SeedId).seeded.json"
  if (-not (Test-Path $markerPath)) { throw "Bundled plugin seed marker is missing: $markerPath" }
  $marker = Get-Content $markerPath -Raw | ConvertFrom-Json
  if ($marker.schema -ne 4 `
    -or $marker.packageName -ne $plugin.PackageName `
    -or $marker.handledBundledVersion -ne $plugin.Version `
    -or $marker.installedVersion -ne $plugin.Version `
    -or $marker.state -ne 'installed') {
    throw "Bundled plugin seed marker has unexpected package metadata: $markerPath"
  }
  $installedManifestPath = Join-Path $profileDirectory "node_modules/$($plugin.PackageName)/package.json"
  if (-not (Test-Path $installedManifestPath)) {
    throw "Bundled plugin package metadata is missing: $installedManifestPath"
  }
  $installedManifest = Get-Content $installedManifestPath -Raw | ConvertFrom-Json
  if ($installedManifest.name -ne $plugin.PackageName -or $installedManifest.version -ne $marker.installedVersion) {
    throw "Bundled plugin marker does not match the installed package: $markerPath"
  }
}
foreach ($plugin in @($bundledPlugins | Where-Object { $_.InstallPolicy -eq 'manual' })) {
  $archivePath = Join-Path $installRoot "resources/bundled-plugins/$($plugin.Archive)"
  if (-not (Test-Path $archivePath)) { throw "Manual bundled plugin archive is missing: $archivePath" }
  $markerPath = Join-Path $dshHome "bundled-plugins/$($plugin.SeedId).seeded.json"
  if ($null -ne $profileManifest.dependencies.PSObject.Properties[$plugin.PackageName]) {
    throw "Manual bundled plugin $($plugin.PackageName) was installed without user action"
  }
  if (Test-Path $markerPath) { throw "Manual bundled plugin marker exists before user action: $markerPath" }
}
$bundledFailure = (Test-Path -LiteralPath $harnessLog) -and ((Get-Content -LiteralPath $harnessLog -Raw) -match '(?m)^\[bundled-plugin\]')
if ($bundledFailure) {
  throw "Bundled plugin failure was written to $harnessLog"
}

Start-SmokePhase -Name 'uninstall'
$uninstallBoundary = New-DesktopQualificationBoundaryPayload -InstallationRoot $installRoot -OwnerRoot $env:RUNNER_TEMP
$uninstaller = Join-Path $installRoot 'Uninstall Open DeepSeek Harness Desktop.exe'
if (-not (Test-Path $uninstaller)) { throw "Installed package is missing $uninstaller" }
$uninstallStart = [System.Diagnostics.ProcessStartInfo]::new()
$uninstallStart.FileName = $uninstaller
$uninstallStart.UseShellExecute = $false
$uninstallStart.Environment['TEMP'] = $installerTemporary
$uninstallStart.Environment['TMP'] = $installerTemporary
$uninstallStart.ArgumentList.Add('/S')
$uninstallClock = [Diagnostics.Stopwatch]::StartNew()
$uninstall = [System.Diagnostics.Process]::Start($uninstallStart)
# Electron Builder's installed uninstaller copies itself to a temporary Un_A
# process. Observe its helpers as well as owned state under one total budget;
# no diagnostic sample reads journals or exposes paths/command lines.
$uninstallTrackedProcesses = @{}
$readUninstall = {
  $uninstall.Refresh()
  $exited = $uninstall.HasExited
  $rows = @(Get-CimInstance Win32_Process -Property ProcessId, ParentProcessId, Name, ExecutablePath, CreationDate, KernelModeTime, UserModeTime, ReadTransferCount, WriteTransferCount -OperationTimeoutSec 5 -ErrorAction Stop)
  $processes = @(Select-DesktopUninstallProcesses -Rows $rows `
    -LauncherId $uninstall.Id -LauncherExited $exited -InstallerTemporary $installerTemporary -TrackedProcesses $uninstallTrackedProcesses)
  $restoredUserPath = [Environment]::GetEnvironmentVariable('Path', 'User')
  try { $remainingRegistration = Get-ItemProperty -Path 'HKCU:\Software\FLAQ.AI\DeepSeek Harness' -ErrorAction Stop }
  catch [Management.Automation.ItemNotFoundException] { $remainingRegistration = $null }
  [pscustomobject]@{
    LauncherExited = $exited; LauncherExitCode = $(if ($exited) { $uninstall.ExitCode } else { $null })
    PathRestored = $restoredUserPath -eq $originalUserPath
    RegistrationRemoved = $null -eq $remainingRegistration.CliPathRegistered -and $null -eq $remainingRegistration.CliPathDirectory
    InstallationRemoved = -not (Test-Path -LiteralPath $installRoot -ErrorAction Stop)
    Processes = @($processes | ForEach-Object {
      [pscustomobject]@{
        ProcessId = [int]$_.ProcessId; Identity = "$($_.ProcessId):$(([datetime]$_.CreationDate).ToUniversalTime().Ticks)"
        Activity = [decimal]$_.KernelModeTime + [decimal]$_.UserModeTime + [decimal]$_.ReadTransferCount + [decimal]$_.WriteTransferCount
      }
    })
  }
}
# Emulated NSIS and long-path cleanup take longer on native ARM64 runners.
# Keep the same no-progress budget and require the same restored-state checks.
$uninstallBudget = if ($runtimeArch -eq 'arm64') { 600000 } else { 300000 }
Wait-DesktopUninstallCompletion -ReadSnapshot $readUninstall -ElapsedMilliseconds { $uninstallClock.ElapsedMilliseconds } `
  -BudgetMilliseconds $uninstallBudget `
  -Pause { param($milliseconds) Start-Sleep -Milliseconds $milliseconds } `
  -Report { param($sample) Write-Host ('Windows uninstall observation: ' + ($sample | ConvertTo-Json -Compress -Depth 4)) }
if ([DshRemovalNative]::Exists($uninstallBoundary.Payload) -or [DshRemovalNative]::Exists($uninstallBoundary.EmptyDirectory)) { throw 'Uninstall retained the long-path payload or deep empty directory.' }
$pathEvidenceFile = Join-Path $env:RUNNER_TEMP 'qualification-paths.json'
$pathEvidence = Get-Content -LiteralPath $pathEvidenceFile -Raw | ConvertFrom-Json
$pathEvidence | Add-Member -NotePropertyName uninstallBoundary -NotePropertyValue @{ filePathLength = $uninstallBoundary.FilePathLength; emptyDirectoryPathLength = $uninstallBoundary.EmptyPathLength; sha256 = $uninstallBoundary.Sha256; removed = $true }
$pathEvidence | Add-Member -NotePropertyName installerTemporaryPathLength -NotePropertyValue $installerTemporary.Length
$pathEvidence | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath $pathEvidenceFile -Encoding utf8

Write-Host 'Installed and upgraded the Windows package, precisely cleaned owned processes without touching a prefix-similar decoy, reached Harness readiness, seeded startup plugins, ran desktop dsh, kept external tools online-only, and restored PATH on uninstall.'
if ($null -ne $previousQualification) {
  if ((Get-Content -LiteralPath $previousQualification.Sentinel -Raw) -ne $previousQualification.SentinelText) {
    throw 'Uninstall did not preserve previous-release qualification user data.'
  }
  $historicalEvidencePath = Join-Path $env:RUNNER_TEMP 'previous-release.json'
  $historicalEvidence = Get-Content -LiteralPath $historicalEvidencePath -Raw | ConvertFrom-Json
  $historicalEvidence | Add-Member -NotePropertyName candidateVersion -NotePropertyValue $candidateVersion
  $historicalEvidence | Add-Member -NotePropertyName candidateInstallerSha256 -NotePropertyValue (Get-FileHash -LiteralPath $installer -Algorithm SHA256).Hash
  $historicalEvidence | Add-Member -NotePropertyName qualification -NotePropertyValue 'passed'
  if ($InteractiveUpgrade) {
    $historicalEvidence.guiObservation = if ($env:DSH_WINDOWS_GUI_AUTOMATION -eq '1') { 'native-win32-observed' } else { 'human-confirmed' }
  }
  $historicalEvidence | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath $historicalEvidencePath -Encoding utf8
  Remove-Item -LiteralPath $previousQualification.Sentinel -ErrorAction Stop
  $ownedUserData = Split-Path -Parent $previousQualification.Sentinel
  if (@(Get-ChildItem -LiteralPath $ownedUserData -Force).Count -eq 0) { Remove-Item -LiteralPath $ownedUserData -ErrorAction Stop }
}
Complete-SmokeJournal -Outcome 'passed'
} catch {
  Complete-SmokeJournal -Outcome 'failed'
  throw
}
